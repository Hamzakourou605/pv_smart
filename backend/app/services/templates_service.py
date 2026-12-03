"""Modèles de PV : amorçage depuis les JSON, résolution des versions actives, édition versionnée."""
import datetime as dt

from app.models import Motif, PVTemplate

from . import motif_library
from .pv_builder import ALLOWED_VARS
from .text import TemplateError, placeholders, render

TYPES = ("annulation", "reimpression")
TEXT_KEYS = ("texte_singulier", "texte_pluriel")
EDITABLE_BLOCK_KEYS = {"texte_singulier", "texte_pluriel", "action_correction", "champs_obligatoires", "validation_requise"}


class TemplateRuleError(ValueError):
    pass


def seed(repos):
    """Idempotent : n'écrase jamais un contenu déjà présent."""
    if repos.motifs.count() == 0:
        for m in motif_library.load_motifs():
            repos.motifs.insert(Motif(_id=m["id"], libelle_original=m["libelle_original"], categorie=m["categorie"],
                                      statut=m["statut"], note_validation=m["note_validation"]).to_mongo())
            for t in TYPES:
                block = {k: v for k, v in m[t].items()}
                repos.templates.insert(PVTemplate(kind="motif", type=t, motif_id=m["id"], version=1, actif=True,
                                                  valide=not block["validation_requise"], contenu=block,
                                                  commentaire="Version initiale").to_mongo())
    for t, st in motif_library.load_structures().items():
        if not repos.templates.active_structure(t):
            repos.templates.insert(PVTemplate(kind="structure", type=t, version=1, actif=True, valide=True,
                                              contenu=st, commentaire="Version initiale").to_mongo())


def motif_for_build(repos, motif_id):
    """Motif complet pour pv_builder : bibliothèque + blocs actifs (avec version et validation)."""
    m = repos.motifs.get(motif_id) if motif_id else None
    if not m:
        return None
    out = {"id": m["_id"], "libelle_original": m["libelle_original"], "categorie": m["categorie"]}
    for t in TYPES:
        tpl = repos.templates.active_motif(motif_id, t)
        if not tpl:
            return None
        out[t] = dict(tpl["contenu"], valide=tpl["valide"], version=tpl["version"])
    return out


def structure_for_build(repos, pv_type):
    tpl = repos.templates.active_structure(pv_type)
    return dict(tpl["contenu"], version=tpl["version"]) if tpl else None


def _check_texts(block):
    for k in TEXT_KEYS:
        txt = block.get(k, "")
        if not isinstance(txt, str) or not txt.strip():
            raise TemplateRuleError(f"{k} ne peut pas être vide.")
        inconnues = placeholders(txt) - ALLOWED_VARS
        if inconnues:
            raise TemplateRuleError(f"Variables inconnues dans {k} : {', '.join(sorted(inconnues))}")
    sample = {v: "X" for v in ALLOWED_VARS}
    try:
        for k in TEXT_KEYS:
            render(block[k], sample)
    except TemplateError as e:
        raise TemplateRuleError(str(e)) from e


def update_motif_template(repos, user, motif_id, pv_type, changes, commentaire=""):
    """Crée une NOUVELLE version ; l'ancienne reste consultable. Un modèle à validation requise repasse en brouillon."""
    if pv_type not in TYPES:
        raise TemplateRuleError("Type de PV invalide.")
    cur = repos.templates.active_motif(motif_id, pv_type)
    if not cur:
        raise TemplateRuleError("Modèle introuvable.")
    unknown = set(changes) - EDITABLE_BLOCK_KEYS
    if unknown:
        raise TemplateRuleError(f"Champs non modifiables : {', '.join(sorted(unknown))}")
    block = dict(cur["contenu"], **changes)
    _check_texts(block)
    version = max(v["version"] for v in repos.templates.versions("motif", pv_type, motif_id)) + 1
    repos.templates.deactivate("motif", pv_type, motif_id)
    new = PVTemplate(kind="motif", type=pv_type, motif_id=motif_id, version=version, actif=True,
                     valide=not block.get("validation_requise", False), contenu=block,
                     commentaire=commentaire, cree_par=user["email"]).to_mongo()
    repos.templates.insert(new)
    refresh_motif_status(repos, motif_id)
    return new, cur


def validate_template(repos, user, motif_id, pv_type):
    cur = repos.templates.active_motif(motif_id, pv_type)
    if not cur:
        raise TemplateRuleError("Modèle introuvable.")
    repos.templates.set(cur["_id"], {"valide": True, "valide_par": user["email"],
                                     "valide_le": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")})
    refresh_motif_status(repos, motif_id)
    return cur


def refresh_motif_status(repos, motif_id):
    ok = all((repos.templates.active_motif(motif_id, t) or {}).get("valide") for t in TYPES)
    repos.motifs.set(motif_id, {"statut": "valide" if ok else "a_verifier"})


def update_structure(repos, user, pv_type, changes, commentaire=""):
    cur = repos.templates.active_structure(pv_type)
    if not cur:
        raise TemplateRuleError("Structure introuvable.")
    contenu = dict(cur["contenu"], **{k: v for k, v in changes.items() if k in cur["contenu"] and k not in ("type", "kind")})
    for k, v in contenu.items():
        for t in ([v] if isinstance(v, str) else v if isinstance(v, list) and v and isinstance(v[0], str) else []):
            inconnues = placeholders(t) - ALLOWED_VARS
            if inconnues:
                raise TemplateRuleError(f"Variables inconnues dans {k} : {', '.join(sorted(inconnues))}")
    version = max(v["version"] for v in repos.templates.versions("structure", pv_type)) + 1
    repos.templates.deactivate("structure", pv_type)
    new = PVTemplate(kind="structure", type=pv_type, version=version, actif=True, valide=True, contenu=contenu,
                     commentaire=commentaire, cree_par=user["email"]).to_mongo()
    return repos.templates.insert(new), cur

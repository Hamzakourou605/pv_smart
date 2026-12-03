"""Orchestration : prévisualisation et génération (traçables) des PV."""
import datetime as dt
import io
import re
import uuid
import zipfile

from app.models import PVGenere
from app.models.base import now

from . import audit, pv_builder, templates_service
from .docx_builder import render_docx
from .text import norm

CLASS = {"annulation": "A", "reimpression": "R"}


class PVError(ValueError):
    def __init__(self, message, details=None, status=422):
        super().__init__(message)
        self.details, self.status = details or [], status


def _params(req, structure_defaults):
    try:
        d = dt.date.fromisoformat(req.get("date_pv") or dt.date.today().isoformat())
    except ValueError as e:
        raise PVError("Date de rédaction invalide (AAAA-MM-JJ).") from e
    ville = (req.get("ville") or structure_defaults or "").strip()
    if not ville:
        raise PVError("Ville de rédaction manquante.")
    return {"date_pv": d, "ville": ville[:80]}


def _groups(repos, req):
    ids = req.get("groupes") or [req.get("diploma_ids") or []]
    if req.get("groupes") is None and req.get("auto_regrouper", True):
        docs = repos.diplomas.get_many(req.get("diploma_ids") or [])
        by_motif = {m["_id"]: {"categorie": m["categorie"]} for m in repos.motifs.find({})}
        return [[d["_id"] for d in g] for g in pv_builder.suggest_groups(docs, by_motif)]
    return ids


def _load(repos, ids):
    docs = repos.diplomas.get_many(ids)
    found = {d["_id"]: d for d in docs}
    missing = [i for i in ids if i not in found]
    if missing:
        raise PVError("Diplôme(s) introuvable(s).", missing, 404)
    return [found[i] for i in ids]


def preview(repos, req):
    types = [t for t in req.get("types", ["annulation", "reimpression"]) if t in templates_service.TYPES]
    if not types:
        raise PVError("Aucun type de PV sélectionné.")
    out = []
    groups = [g for g in _groups(repos, req) if g]
    if not groups:
        raise PVError("Aucun diplôme sélectionné.")
    for gi, ids in enumerate(groups):
        rows = _load(repos, ids)
        motif = templates_service.motif_for_build(repos, rows[0].get("motif_id"))
        res = {"index": gi, "diploma_ids": ids, "nb": len(rows), "pv": {},
               "incompatibilites": pv_builder.incompatibilities(rows, {motif["id"]: motif} if motif else {})}
        for t in types:
            st = templates_service.structure_for_build(repos, t)
            params = _params(req, st["ville_defaut"])
            r = pv_builder.build_content(t, rows, motif, st, params, req.get("compresser_series", True))
            res["pv"][t] = r
        out.append(res)
    return out


def generate(repos, user, req):
    """Tout ou rien : si un PV du lot est bloqué, rien n'est écrit."""
    conf = req.get("confirmations") or {}
    textes = {(t["groupe"], t["type"]): t["corps"] for t in (req.get("textes") or [])}
    can_force = user["role"] in ("administrateur", "gestionnaire")
    plan = []
    for g in preview(repos, req):
        for t, r in g["pv"].items():
            if r.get("erreurs"):
                raise PVError("Génération impossible : informations manquantes ou incohérentes.", r["erreurs"])
            statut = "valide"
            if r["validation_requise"] and not r["modele_valide"]:
                if not (conf.get("validation_manuelle") and can_force):
                    raise PVError("Ce modèle exige une validation administrative avant génération définitive.",
                                  ["VALIDATION_REQUISE"], 409)
                statut = "valide_manuellement"
            if r["incoherents"] and not conf.get("anomalies"):
                raise PVError("Des diplômes sont au statut INCOHÉRENT : confirmation explicite requise.",
                              ["ANOMALIES_NON_CONFIRMEES"], 409)
            contenu, modifie = r["contenu"], False
            override = textes.get((g["index"], t))
            if override is not None:
                manque = pv_builder.check_override(override, r["series_anciennes"] + r["series_nouvelles"])
                if manque or not override or not all(isinstance(p, str) and p.strip() for p in override):
                    raise PVError("Texte modifié invalide.", manque or ["Texte vide."])
                contenu, modifie = dict(contenu, corps=[p.strip() for p in override]), contenu["corps"] != override
            plan.append((g, t, r, contenu, modifie, statut))
    created = []
    for g, t, r, contenu, modifie, statut in plan:
        rows = _load(repos, g["diploma_ids"])
        motif = templates_service.motif_for_build(repos, rows[0]["motif_id"])
        date_pv = (req.get("date_pv") or dt.date.today().isoformat())
        ref = f"PV{CLASS[t]}-{date_pv.replace('-', '')}-{uuid.uuid4().hex[:6].upper()}"
        doc = PVGenere(
            reference=ref, type=t, motif_id=motif["id"], motif_libelle=motif["libelle_original"],
            version_modele=motif[t]["version"], diploma_ids=g["diploma_ids"],
            series_anciennes=r["series_anciennes"], series_nouvelles=r["series_nouvelles"],
            numeros_diplomes=r["numeros_diplomes"], filiere=rows[0]["filiere"], code_filiere=rows[0]["code_filiere"],
            annee=rows[0]["annee"], nb_laureats=len(rows), date_pv=date_pv,
            ville=_params(req, templates_service.structure_for_build(repos, t)["ville_defaut"])["ville"],
            contenu=contenu, texte_modifie=modifie, statut_validation=statut, genere_par=user["email"]).to_mongo()
        repos.pv.insert(doc)
        for d in rows:
            repos.diplomas.set(d["_id"], {"statut_dossier": "traite", "modifie_le": now()})
        audit.log(repos, user, "pv.generer", "pv", doc["_id"],
                  {"reference": ref, "type": t, "motif": motif["id"], "series": r["series_anciennes"],
                   "version_modele": motif[t]["version"], "texte_modifie": modifie, "validation": statut})
        created.append(doc)
    return created


def file_name(doc):
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", f"{doc['reference']}_{doc.get('code_filiere') or norm(doc['filiere'])}_{doc['annee']}")
    return base.strip("_") + ".docx"


def to_docx(doc):
    return render_docx(doc["contenu"])


def to_zip(docs):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for d in docs:
            z.writestr(f"{d['type']}/{file_name(d)}", to_docx(d))
    return buf.getvalue()

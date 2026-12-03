import re

from app.models.base import now
from app.repositories.base import clean_text

from . import audit, quality

PATCHABLE = {"nouvelle_serie", "nouveau_diplome", "genre", "option", "filiere", "code_filiere", "date_jury",
             "session", "annee", "date_edition", "statut_dossier"}
SERIE_RE = re.compile(r"^[0-9A-Za-z.\-]{1,20}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class DiplomaRuleError(ValueError):
    pass


def recompute_quality(repos):
    """Recalcule le statut qualité de TOUS les diplômes (le contexte — doublons, préfixes — est global)."""
    docs = repos.diplomas.find({})
    for d, res in zip(docs, quality.evaluate_all(docs)):
        if d.get("qualite") != res:
            repos.diplomas.set(d["_id"], {"qualite": res})
    return len(docs)


def patch(repos, user, diploma_id, changes: dict):
    d = repos.diplomas.get(diploma_id)
    if not d:
        raise DiplomaRuleError("Diplôme introuvable.")
    unknown = set(changes) - PATCHABLE
    if unknown:
        raise DiplomaRuleError(f"Champs non modifiables : {', '.join(sorted(unknown))}")
    clean = {}
    for k, v in changes.items():
        v = clean_text(v)
        if k in ("nouvelle_serie",) and v and not SERIE_RE.match(v):
            raise DiplomaRuleError("Nouvelle série invalide (lettres, chiffres, points et tirets, 20 max).")
        if k == "genre" and v not in ("", "F", "M"):
            raise DiplomaRuleError("Genre invalide (F ou M).")
        if k == "statut_dossier" and v not in ("en_attente", "traite"):
            raise DiplomaRuleError("Statut de dossier invalide.")
        if k in ("date_jury", "date_edition") and v and not DATE_RE.match(v):
            raise DiplomaRuleError("Date invalide (AAAA-MM-JJ).")
        if k == "annee" and v and not re.match(r"^\d{4}$", v):
            raise DiplomaRuleError("Année invalide.")
        clean[k] = v
    if "nouvelle_serie" in clean and clean["nouvelle_serie"]:
        other = repos.diplomas.find({"nouvelle_serie": clean["nouvelle_serie"], "_id": {"$ne": diploma_id}}, limit=1)
        if other:
            raise DiplomaRuleError("Cette nouvelle série est déjà attribuée à un autre diplôme.")
    avant = {k: d.get(k) for k in clean}
    if "genre" in clean:
        clean["genre_source"] = "manuel"
    clean["modifie_le"] = now()
    repos.diplomas.set(diploma_id, clean)
    recompute_quality(repos)
    audit.log(repos, user, "diplome.modifier", "diploma", diploma_id,
              {"serie": d["ancienne_serie"]}, avant, {k: clean[k] for k in avant})
    return repos.diplomas.get(diploma_id)


def facets(repos):
    docs = repos.diplomas.find({}, projection={"code_filiere": 1, "filiere": 1, "annee": 1, "motif_id": 1})
    uniq = lambda k: sorted({d.get(k) for d in docs if d.get(k)})
    return {"filieres": sorted({(d.get("code_filiere", ""), d.get("filiere", "")) for d in docs if d.get("filiere")}),
            "annees": uniq("annee"), "motifs": uniq("motif_id")}

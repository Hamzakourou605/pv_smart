from collections import Counter
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import admin, get_repos, out, reader
from app.schemas import TemplateUpdate
from app.services import audit, templates_service

router = APIRouter(prefix="/api", tags=["motifs"])


def _states(repos, motif_id):
    return {t: (lambda x: {"version": x["version"], "valide": x["valide"],
                           "validation_requise": x["contenu"]["validation_requise"]} if x else None)(
        repos.templates.active_motif(motif_id, t)) for t in templates_service.TYPES}


@router.get("/motifs")
def list_motifs(user=Depends(reader), repos=Depends(get_repos)):
    counts = Counter(d.get("motif_id") for d in repos.diplomas.find({}, projection={"motif_id": 1}))
    items = []
    for m in repos.motifs.find({}, sort=[("_id", 1)]):
        o = out(m)
        o.update(occurrences=counts.get(m["_id"], 0), modeles=_states(repos, m["_id"]))
        items.append(o)
    return items


@router.get("/motifs/{motif_id}")
def get_motif(motif_id: str, user=Depends(reader), repos=Depends(get_repos)):
    m = repos.motifs.get(motif_id)
    if not m:
        raise HTTPException(404, "Motif introuvable.")
    o = out(m)
    o["modeles"] = {t: out(repos.templates.active_motif(motif_id, t)) for t in templates_service.TYPES}
    o["versions"] = {t: [{"version": v["version"], "actif": v["actif"], "valide": v["valide"], "cree_par": v["cree_par"],
                          "cree_le": v["cree_le"], "commentaire": v["commentaire"]}
                         for v in repos.templates.versions("motif", t, motif_id)] for t in templates_service.TYPES}
    return o


@router.get("/templates/structure/{pv_type}")
def get_structure(pv_type: str, user=Depends(reader), repos=Depends(get_repos)):
    t = repos.templates.active_structure(pv_type)
    if not t:
        raise HTTPException(404, "Structure introuvable.")
    return out(t)


@router.put("/templates/structure/{pv_type}")
def put_structure(pv_type: str, body: TemplateUpdate, user=Depends(admin), repos=Depends(get_repos)):
    try:
        new, old = templates_service.update_structure(repos, user, pv_type, body.changes, body.commentaire)
    except templates_service.TemplateRuleError as e:
        raise HTTPException(422, str(e))
    audit.log(repos, user, "modele.structure.modifier", "pv_template", new["_id"], {"type": pv_type, "version": new["version"]})
    return out(new)


@router.put("/templates/motif/{motif_id}/{pv_type}")
def put_motif_template(motif_id: str, pv_type: str, body: TemplateUpdate, user=Depends(admin), repos=Depends(get_repos)):
    try:
        new, old = templates_service.update_motif_template(repos, user, motif_id, pv_type, body.changes, body.commentaire)
    except templates_service.TemplateRuleError as e:
        raise HTTPException(422, str(e))
    audit.log(repos, user, "modele.motif.modifier", "pv_template", new["_id"],
              {"motif": motif_id, "type": pv_type, "version": new["version"]},
              {"contenu": old["contenu"]}, {"contenu": new["contenu"]})
    return out(new)


@router.post("/templates/motif/{motif_id}/{pv_type}/validate")
def validate_motif_template(motif_id: str, pv_type: str, user=Depends(admin), repos=Depends(get_repos)):
    try:
        cur = templates_service.validate_template(repos, user, motif_id, pv_type)
    except templates_service.TemplateRuleError as e:
        raise HTTPException(404, str(e))
    audit.log(repos, user, "modele.motif.valider", "pv_template", cur["_id"], {"motif": motif_id, "type": pv_type, "version": cur["version"]})
    return {"ok": True, "version": cur["version"]}

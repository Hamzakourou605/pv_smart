from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.api.deps import get_repos, manager, out, page_out, reader
from app.schemas import PVRequest, ZipRequest
from app.services import audit, pv_builder, pv_service

router = APIRouter(prefix="/api", tags=["pv"])
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


@router.post("/pv/groups")
def groups(body: PVRequest, user=Depends(reader), repos=Depends(get_repos)):
    """Regroupements compatibles proposés pour une sélection de diplômes."""
    docs = repos.diplomas.get_many(body.diploma_ids)
    by = {m["_id"]: {"categorie": m["categorie"]} for m in repos.motifs.find({})}
    return [{"diploma_ids": [d["_id"] for d in g], "nb": len(g), "series": [d["ancienne_serie"] for d in g],
             "motif_id": g[0].get("motif_id"), "filiere": g[0].get("filiere"), "annee": g[0].get("annee")}
            for g in pv_builder.suggest_groups(docs, by)]


@router.post("/pv/preview")
def preview(body: PVRequest, user=Depends(reader), repos=Depends(get_repos)):
    try:
        return pv_service.preview(repos, body.to_req())
    except pv_service.PVError as e:
        raise HTTPException(e.status, {"message": str(e), "details": e.details})


@router.post("/pv/generate", status_code=201)
def generate(body: PVRequest, user=Depends(manager), repos=Depends(get_repos)):
    try:
        docs = pv_service.generate(repos, user, body.to_req())
    except pv_service.PVError as e:
        raise HTTPException(e.status, {"message": str(e), "details": e.details})
    return [out(d) for d in docs]


@router.get("/documents")
def list_documents(type: Optional[str] = None, motif_id: Optional[str] = None, genere_par: Optional[str] = None,
                   page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
                   user=Depends(reader), repos=Depends(get_repos)):
    flt = {}
    if type in ("annulation", "reimpression"):
        flt["type"] = type
    if motif_id:
        flt["motif_id"] = motif_id[:20]
    if genere_par:
        flt["genere_par"] = genere_par[:200].lower()
    return page_out(repos.pv.page(flt, page, page_size))


@router.get("/documents/{doc_id}")
def get_document(doc_id: str, user=Depends(reader), repos=Depends(get_repos)):
    d = repos.pv.get(doc_id)
    if not d:
        raise HTTPException(404, "Document introuvable.")
    return out(d)


@router.get("/documents/{doc_id}/download")
def download(doc_id: str, user=Depends(reader), repos=Depends(get_repos)):
    d = repos.pv.get(doc_id)
    if not d:
        raise HTTPException(404, "Document introuvable.")
    audit.log(repos, user, "pv.telecharger", "pv", doc_id, {"reference": d["reference"]})
    return Response(pv_service.to_docx(d), media_type=DOCX,
                    headers={"Content-Disposition": f'attachment; filename="{pv_service.file_name(d)}"'})


@router.post("/documents/zip")
def zip_documents(body: ZipRequest, user=Depends(reader), repos=Depends(get_repos)):
    docs = repos.pv.get_many(body.ids[:200])
    if not docs:
        raise HTTPException(404, "Aucun document.")
    audit.log(repos, user, "pv.telecharger_zip", "pv", "", {"references": [d["reference"] for d in docs]})
    return Response(pv_service.to_zip(docs), media_type="application/zip",
                    headers={"Content-Disposition": 'attachment; filename="PV_diplomaflow.zip"'})

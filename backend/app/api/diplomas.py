from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.deps import get_repos, manager, out, page_out, reader
from app.schemas import DiplomaPatch
from app.services import diplomas_service

router = APIRouter(prefix="/api/diplomas", tags=["diplomes"])


@router.get("")
def list_diplomas(q: Optional[str] = None, serie: Optional[str] = None, motif_id: Optional[str] = None,
                  code: Optional[str] = None, annee: Optional[str] = None, statut: Optional[str] = None,
                  statut_dossier: Optional[str] = None, pv_existant: Optional[bool] = None,
                  page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
                  user=Depends(reader), repos=Depends(get_repos)):
    flt = repos.diplomas.filter_from(q, serie, motif_id, code, annee, statut, statut_dossier, None, pv_existant)
    return page_out(repos.diplomas.page(flt, page, page_size))


@router.get("/facets")
def facets(user=Depends(reader), repos=Depends(get_repos)):
    return diplomas_service.facets(repos)


@router.get("/{diploma_id}")
def get_diploma(diploma_id: str, user=Depends(reader), repos=Depends(get_repos)):
    d = repos.diplomas.get(diploma_id)
    if not d:
        raise HTTPException(404, "Diplôme introuvable.")
    return out(d)


@router.patch("/{diploma_id}")
def patch_diploma(diploma_id: str, body: DiplomaPatch, user=Depends(manager), repos=Depends(get_repos)):
    return out(diplomas_service.patch(repos, user, diploma_id, body.model_dump(exclude_none=True)))

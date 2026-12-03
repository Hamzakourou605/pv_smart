from typing import Optional

from fastapi import APIRouter, Depends, Query

from app.api.deps import admin, get_repos, manager, page_out, reader
from app.services import diplomas_service, stats_service

router = APIRouter(prefix="/api", tags=["analyse"])


@router.get("/stats/dashboard")
def dashboard(user=Depends(reader), repos=Depends(get_repos)):
    return stats_service.dashboard(repos)


@router.get("/quality/summary")
def quality_summary(user=Depends(reader), repos=Depends(get_repos)):
    return stats_service.quality_summary(repos)


@router.get("/quality/anomalies")
def quality_anomalies(statut: Optional[str] = None, code: Optional[str] = None, page: int = Query(1, ge=1),
                      page_size: int = Query(50, ge=1, le=200), user=Depends(reader), repos=Depends(get_repos)):
    return stats_service.anomalies(repos, statut, code, page, page_size)


@router.post("/quality/recompute")
def recompute(user=Depends(manager), repos=Depends(get_repos)):
    return {"diplomes": diplomas_service.recompute_quality(repos)}


@router.get("/audit")
def audit_logs(user_email: Optional[str] = None, action: Optional[str] = None, entity: Optional[str] = None,
               page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
               user=Depends(admin), repos=Depends(get_repos)):
    return page_out(repos.audit.page(user_email, action, entity, page, page_size))

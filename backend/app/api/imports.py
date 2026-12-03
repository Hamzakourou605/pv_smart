import json
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.api.deps import get_repos, manager, out, reader
from app.schemas import ImportConfirm
from app.services import import_service, importer

router = APIRouter(prefix="/api/imports", tags=["imports"])


@router.post("/preview")
async def preview(file: UploadFile = File(...), mapping: Optional[str] = Form(None),
                  user=Depends(manager), repos=Depends(get_repos)):
    data = await file.read(importer.MAX_BYTES + 1)
    try:
        override = json.loads(mapping) if mapping else None
        if override is not None and not (isinstance(override, dict) and all(isinstance(v, str) for v in override.values())):
            raise ValueError
    except ValueError:
        raise HTTPException(400, "Correspondance de colonnes invalide.")
    try:
        return import_service.preview(repos, user, file.filename or "import.xlsx", data, override)
    except importer.ImportError_ as e:
        raise HTTPException(422, str(e))


@router.post("/{import_id}/confirm")
def confirm(import_id: str, body: ImportConfirm, user=Depends(manager), repos=Depends(get_repos)):
    try:
        return import_service.confirm(repos, user, import_id, body.on_conflict)
    except import_service.ImportRuleError as e:
        raise HTTPException(409, str(e))


@router.get("")
def history(user=Depends(reader), repos=Depends(get_repos)):
    items = repos.imports.find({}, sort=[("cree_le", -1)], limit=50, projection={"rows": 0})
    return [out({k: v for k, v in i.items() if k != "rows"}) for i in items]

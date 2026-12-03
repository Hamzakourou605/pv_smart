from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import auth, deps, diplomas, imports, insights, library, pv
from app.database import connection
from app.repositories import Repos
from app.services import diplomas_service, import_service, importer, pv_service, templates_service, users_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = deps.settings()
    s.require_secrets()                      # échoue vite si MONGODB_URI / JWT_SECRET manquent
    db = connection.get_db()
    connection.ensure_indexes(db)
    repos = Repos(db)
    templates_service.seed(repos)            # idempotent : n'écrase rien
    users_service.bootstrap_admin(repos, s.admin_email, s.admin_password)
    yield
    connection.close()


app = FastAPI(title="DiplomaFlow API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=deps.settings().cors_origins, allow_methods=["*"],
                   allow_headers=["Authorization", "Content-Type"], expose_headers=["Content-Disposition"])

for r in (auth.router, diplomas.router, library.router, imports.router, pv.router, insights.router):
    app.include_router(r)


def _json(status, message, details=None):
    return JSONResponse(status_code=status, content={"detail": {"message": message, "details": details or []}})


@app.exception_handler(pv_service.PVError)
async def _pv(_: Request, e):
    return _json(e.status, str(e), e.details)


@app.exception_handler(templates_service.TemplateRuleError)
async def _tpl(_: Request, e):
    return _json(422, str(e))


@app.exception_handler(diplomas_service.DiplomaRuleError)
async def _dip(_: Request, e):
    return _json(422, str(e))


@app.exception_handler(import_service.ImportRuleError)
async def _imp(_: Request, e):
    return _json(409, str(e))


@app.exception_handler(importer.ImportError_)
async def _imp2(_: Request, e):
    return _json(422, str(e))


@app.exception_handler(ValueError)
async def _val(_: Request, e):
    return _json(422, str(e))


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/health/db")
def health_db():
    connection.ping()
    return {"status": "ok", "database": deps.settings().mongodb_db}

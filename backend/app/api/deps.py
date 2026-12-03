from functools import lru_cache

from fastapi import Depends, Header, HTTPException

from app.core import security
from app.core.config import get_settings as _settings
from app.core.permissions import allowed
from app.database.connection import get_db
from app.repositories import Repos


@lru_cache
def settings():
    return _settings()


def get_repos() -> Repos:
    return Repos(get_db())


def current_user(authorization: str = Header(default=None), repos: Repos = Depends(get_repos)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Authentification requise.")
    uid = security.decode_token(authorization.split(" ", 1)[1].strip(), settings().jwt_secret)
    user = repos.users.get(uid) if uid else None
    if not user or not user.get("actif", True):
        raise HTTPException(401, "Session invalide ou expirée.")
    return user  # le rôle vient TOUJOURS de la base


def require(minimum: str):
    def dep(user=Depends(current_user)):
        if not allowed(user["role"], minimum):
            raise HTTPException(403, "Droits insuffisants pour cette opération.")
        return user
    return dep


reader, manager, admin = require("lecteur"), require("gestionnaire"), require("administrateur")


def out(doc):
    """_id -> id pour le JSON ; ne renvoie jamais le hash du mot de passe."""
    if doc is None:
        return None
    d = dict(doc)
    d["id"] = d.pop("_id", None)
    d.pop("password_hash", None)
    return d


def page_out(p):
    return dict(p, items=[out(i) for i in p["items"]])

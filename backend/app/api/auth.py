from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import admin, current_user, get_repos, out, settings
from app.core import security
from app.schemas import LoginIn, PasswordChange, UserCreate, UserPatch
from app.services import audit, users_service

router = APIRouter(prefix="/api", tags=["auth"])


@router.post("/auth/login")
def login(body: LoginIn, repos=Depends(get_repos)):
    try:
        u = users_service.authenticate(repos, body.email, body.password)
    except users_service.AuthError as e:
        raise HTTPException(401, str(e))
    s = settings()
    audit.log(repos, u, "auth.connexion", "user", u["_id"])
    return {"token": security.create_token(u["_id"], s.jwt_secret, s.jwt_minutes), "user": users_service.public(u)}


@router.get("/auth/me")
def me(user=Depends(current_user)):
    return users_service.public(user)


@router.post("/auth/password")
def change_password(body: PasswordChange, user=Depends(current_user), repos=Depends(get_repos)):
    if not security.verify_password(body.ancien, user["password_hash"]):
        raise HTTPException(400, "Ancien mot de passe incorrect.")
    repos.users.set(user["_id"], {"password_hash": security.hash_password(body.nouveau)})
    audit.log(repos, user, "auth.mot_de_passe", "user", user["_id"])
    return {"ok": True}


@router.get("/users")
def list_users(user=Depends(admin), repos=Depends(get_repos)):
    return [users_service.public(u) for u in repos.users.find({}, sort=[("email", 1)])]


@router.post("/users", status_code=201)
def create_user(body: UserCreate, user=Depends(admin), repos=Depends(get_repos)):
    try:
        return users_service.public(users_service.create_user(repos, user, body.email, body.nom, body.role, body.password))
    except users_service.AuthError as e:
        raise HTTPException(400, str(e))


@router.patch("/users/{user_id}")
def patch_user(user_id: str, body: UserPatch, user=Depends(admin), repos=Depends(get_repos)):
    target = repos.users.get(user_id)
    if not target:
        raise HTTPException(404, "Utilisateur introuvable.")
    changes = body.model_dump(exclude_none=True)
    if "role" in changes and changes["role"] not in users_service.ROLES:
        raise HTTPException(400, "Rôle invalide.")
    if target["_id"] == user["_id"] and (changes.get("actif") is False or changes.get("role", user["role"]) != user["role"]):
        raise HTTPException(400, "Vous ne pouvez pas modifier votre propre rôle ou désactiver votre compte.")
    repos.users.set(user_id, changes)
    audit.log(repos, user, "utilisateur.modifier", "user", user_id, {"email": target["email"]},
              {k: target.get(k) for k in changes}, changes)
    return users_service.public(repos.users.get(user_id))

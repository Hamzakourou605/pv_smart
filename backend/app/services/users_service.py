import time

from app.core import security
from app.models import User

from . import audit

ROLES = ("administrateur", "gestionnaire", "lecteur")
_FAILS: dict = {}          # email -> [timestamps] (limitation simple des tentatives, par instance)
MAX_FAILS, WINDOW = 5, 900


class AuthError(ValueError):
    pass


def bootstrap_admin(repos, email, password):
    """Crée le 1er administrateur depuis ADMIN_EMAIL / ADMIN_PASSWORD si aucun utilisateur n'existe."""
    if repos.users.count() or not email or not password:
        return None
    if len(password) < 12:
        raise RuntimeError("ADMIN_PASSWORD doit contenir au moins 12 caractères.")
    u = User(email=email, nom="Administrateur", role="administrateur", password_hash=security.hash_password(password))
    return repos.users.insert(u.to_mongo())


def authenticate(repos, email, password):
    email = (email or "").strip().lower()
    now = time.time()
    fails = [t for t in _FAILS.get(email, []) if now - t < WINDOW]
    if len(fails) >= MAX_FAILS:
        raise AuthError("Trop de tentatives : réessayez dans quelques minutes.")
    u = repos.users.by_email(email)
    if not u or not u.get("actif") or not security.verify_password(password or "", u["password_hash"]):
        _FAILS[email] = fails + [now]
        raise AuthError("Identifiants incorrects.")
    _FAILS.pop(email, None)
    return u


def create_user(repos, actor, email, nom, role, password):
    if role not in ROLES:
        raise AuthError("Rôle invalide.")
    if len(password or "") < 12:
        raise AuthError("Mot de passe trop court (12 caractères minimum).")
    if repos.users.by_email(email):
        raise AuthError("Un utilisateur avec cet e-mail existe déjà.")
    u = repos.users.insert(User(email=email, nom=nom, role=role, password_hash=security.hash_password(password)).to_mongo())
    audit.log(repos, actor, "utilisateur.creer", "user", u["_id"], {"email": u["email"], "role": role})
    return u


def public(u):
    return {"id": u["_id"], "email": u["email"], "nom": u.get("nom", ""), "role": u["role"], "actif": u.get("actif", True)}

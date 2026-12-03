"""Hachage des mots de passe (scrypt, bibliothèque standard) et jetons JWT."""
import base64
import datetime as dt
import hashlib
import hmac
import os

import jwt

_N, _R, _P = 2 ** 14, 8, 1


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    h = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(h).decode()


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt, h = stored.split("$")
        calc = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), n=_N, r=_R, p=_P)
        return hmac.compare_digest(calc, base64.b64decode(h))
    except Exception:
        return False


def create_token(user_id: str, secret: str, minutes: int = 480) -> str:
    now = dt.datetime.now(dt.timezone.utc)
    return jwt.encode({"sub": user_id, "iat": now, "exp": now + dt.timedelta(minutes=minutes)}, secret, algorithm="HS256")


def decode_token(token: str, secret: str):
    """-> user_id ou None. Le RÔLE n'est jamais lu dans le jeton : il vient toujours de la base."""
    try:
        return jwt.decode(token, secret, algorithms=["HS256"]).get("sub")
    except jwt.PyJWTError:
        return None

import re
from typing import Literal

from pydantic import Field, field_validator

from .base import Doc, now

Role = Literal["administrateur", "gestionnaire", "lecteur"]


class User(Doc):
    email: str
    nom: str = ""
    role: Role = "lecteur"
    password_hash: str
    actif: bool = True
    cree_le: str = Field(default_factory=now)

    @field_validator("email")
    @classmethod
    def _email(cls, v):
        v = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", v):
            raise ValueError("Adresse e-mail invalide.")
        return v

"""Configuration centralisée : tout vient des variables d'environnement (aucun secret dans le code)."""
import os
from dataclasses import dataclass, field

try:  # .env local (développement) ; en production, ce sont les variables Render
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


def _list(name, default=""):
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


@dataclass
class Settings:
    mongodb_uri: str = field(default_factory=lambda: os.getenv("MONGODB_URI", ""))
    mongodb_db: str = field(default_factory=lambda: os.getenv("MONGODB_DB", "diplomaflow"))
    jwt_secret: str = field(default_factory=lambda: os.getenv("JWT_SECRET", ""))
    jwt_minutes: int = field(default_factory=lambda: int(os.getenv("JWT_EXPIRE_MINUTES", "480")))
    cors_origins: list = field(default_factory=lambda: _list("CORS_ORIGINS", "http://localhost:5173"))
    admin_email: str = field(default_factory=lambda: os.getenv("ADMIN_EMAIL", ""))
    admin_password: str = field(default_factory=lambda: os.getenv("ADMIN_PASSWORD", ""))
    ville_defaut: str = field(default_factory=lambda: os.getenv("PV_VILLE", "Salé"))

    def require_secrets(self):
        if len(self.jwt_secret) < 32:
            raise RuntimeError("JWT_SECRET manquant ou trop court (32 caractères minimum).")
        if not self.mongodb_uri:
            raise RuntimeError("MONGODB_URI manquant : renseignez la chaîne de connexion MongoDB Atlas.")


def get_settings() -> Settings:
    return Settings()

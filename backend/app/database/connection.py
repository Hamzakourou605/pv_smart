"""Connexion MongoDB Atlas — SEUL point d'accès à la base.
Variables d'environnement : MONGODB_URI (obligatoire), MONGODB_DB (défaut : diplomaflow)."""
from pymongo import ASCENDING, DESCENDING, MongoClient

from app.core.config import get_settings

COLLECTIONS = ("diplomas", "motifs", "pv_templates", "pv_generes", "imports", "users", "audit_logs")
_client = None


def get_client() -> MongoClient:
    global _client
    if _client is None:
        s = get_settings()
        if not s.mongodb_uri:
            raise RuntimeError("MONGODB_URI manquant.")
        _client = MongoClient(s.mongodb_uri, serverSelectionTimeoutMS=8000, appname="diplomaflow",
                              retryWrites=True, tz_aware=True)
    return _client


def get_db():
    return get_client()[get_settings().mongodb_db]


def ping() -> bool:
    get_client().admin.command("ping")
    return True


def close():
    global _client
    if _client is not None:
        _client.close()
        _client = None


def ensure_indexes(db) -> None:
    """Index adaptés aux recherches : numéro de série, filière, année, motif. Idempotent."""
    d = db["diplomas"]
    d.create_index([("ancienne_serie", ASCENDING)], unique=True, name="uniq_ancienne_serie")
    d.create_index([("nouvelle_serie", ASCENDING)], name="idx_nouvelle_serie")
    d.create_index([("code_filiere", ASCENDING), ("annee", ASCENDING)], name="idx_filiere_annee")
    d.create_index([("motif_id", ASCENDING), ("annee", ASCENDING)], name="idx_motif_annee")
    d.create_index([("qualite.statut", ASCENDING)], name="idx_qualite")
    d.create_index([("statut_dossier", ASCENDING)], name="idx_statut_dossier")
    db["motifs"].create_index([("id", ASCENDING)], unique=True, name="uniq_motif_id")
    t = db["pv_templates"]
    t.create_index([("kind", ASCENDING), ("motif_id", ASCENDING), ("type", ASCENDING), ("version", DESCENDING)],
                   name="idx_template_version")
    t.create_index([("kind", ASCENDING), ("motif_id", ASCENDING), ("type", ASCENDING), ("actif", ASCENDING)],
                   name="idx_template_actif")
    g = db["pv_generes"]
    g.create_index([("reference", ASCENDING)], unique=True, name="uniq_reference")
    g.create_index([("genere_le", DESCENDING)], name="idx_genere_le")
    g.create_index([("motif_id", ASCENDING), ("type", ASCENDING)], name="idx_pv_motif_type")
    g.create_index([("series_anciennes", ASCENDING)], name="idx_pv_series")
    db["imports"].create_index([("cree_le", DESCENDING)], name="idx_import_date")
    db["users"].create_index([("email", ASCENDING)], unique=True, name="uniq_email")
    a = db["audit_logs"]
    a.create_index([("date", DESCENDING)], name="idx_audit_date")
    a.create_index([("user_email", ASCENDING), ("date", DESCENDING)], name="idx_audit_user")
    a.create_index([("entity", ASCENDING), ("entity_id", ASCENDING)], name="idx_audit_entity")

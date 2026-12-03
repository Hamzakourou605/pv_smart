from .base import Repository
from .diplomas import DiplomaRepository
from .others import AuditRepository, ImportRepository, MotifRepository, PVRepository, TemplateRepository, UserRepository


class Repos:
    """Regroupe les repositories sur une base MongoDB donnée."""

    def __init__(self, db):
        self.db = db
        self.diplomas = DiplomaRepository(db["diplomas"])
        self.motifs = MotifRepository(db["motifs"])
        self.templates = TemplateRepository(db["pv_templates"])
        self.pv = PVRepository(db["pv_generes"])
        self.imports = ImportRepository(db["imports"])
        self.users = UserRepository(db["users"])
        self.audit = AuditRepository(db["audit_logs"])

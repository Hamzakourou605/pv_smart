from .base import Repository, clean_text, esc


class MotifRepository(Repository):
    pass


class TemplateRepository(Repository):
    def active_motif(self, motif_id, pv_type):
        r = self.find({"kind": "motif", "motif_id": motif_id, "type": pv_type, "actif": True}, limit=1)
        return r[0] if r else None

    def active_structure(self, pv_type):
        r = self.find({"kind": "structure", "type": pv_type, "actif": True}, limit=1)
        return r[0] if r else None

    def versions(self, kind, pv_type, motif_id=None):
        flt = {"kind": kind, "type": pv_type}
        if motif_id:
            flt["motif_id"] = motif_id
        return sorted(self.find(flt), key=lambda d: -d["version"])

    def deactivate(self, kind, pv_type, motif_id=None):
        flt = {"kind": kind, "type": pv_type, "actif": True}
        if motif_id:
            flt["motif_id"] = motif_id
        for d in self.find(flt):
            self.set(d["_id"], {"actif": False})


class PVRepository(Repository):
    def page(self, flt, page=1, page_size=50):
        page, page_size = max(1, int(page)), min(200, max(1, int(page_size)))
        return {"items": self.find(flt, sort=[("genere_le", -1)], skip=(page - 1) * page_size, limit=page_size),
                "total": self.count(flt), "page": page, "page_size": page_size}


class ImportRepository(Repository):
    pass


class UserRepository(Repository):
    def by_email(self, email):
        r = self.find({"email": clean_text(email, 200).lower()}, limit=1)
        return r[0] if r else None


class AuditRepository(Repository):
    def page(self, user_email=None, action=None, entity=None, page=1, page_size=50):
        flt = {}
        if user_email:
            flt["user_email"] = clean_text(user_email, 200).lower()
        if action:
            flt["action"] = {"$regex": "^" + esc(clean_text(action, 50))}
        if entity:
            flt["entity"] = clean_text(entity, 50)
        page, page_size = max(1, int(page)), min(200, max(1, int(page_size)))
        return {"items": self.find(flt, sort=[("date", -1)], skip=(page - 1) * page_size, limit=page_size),
                "total": self.count(flt), "page": page, "page_size": page_size}

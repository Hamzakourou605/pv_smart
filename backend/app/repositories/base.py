"""Accès MongoDB (PyMongo) : toutes les requêtes passent par ces classes. Les filtres sont construits côté
serveur à partir de paramètres typés ; aucune entrée utilisateur n'est jamais injectée comme opérateur Mongo."""
import re
import uuid


def esc(s: str) -> str:
    return re.escape(str(s))


def clean_text(v, maxlen=200):
    """Valeur texte sûre (pas d'objet/opérateur Mongo)."""
    if v is None:
        return ""
    if not isinstance(v, (str, int, float)):
        raise ValueError("Valeur invalide.")
    return str(v).strip()[:maxlen]


class Repository:
    def __init__(self, collection):
        self.col = collection

    @staticmethod
    def new_id():
        return uuid.uuid4().hex

    def insert(self, doc: dict) -> dict:
        doc.setdefault("_id", self.new_id())
        self.col.insert_one(doc)
        return doc

    def insert_many(self, docs):
        for d in docs:
            d.setdefault("_id", self.new_id())
        if docs:
            self.col.insert_many(docs)
        return docs

    def get(self, _id):
        return self.col.find_one({"_id": clean_text(_id, 64)})

    def get_many(self, ids):
        return list(self.col.find({"_id": {"$in": [clean_text(i, 64) for i in ids]}}))

    def find(self, flt=None, sort=None, skip=0, limit=0, projection=None):
        cur = self.col.find(flt or {}, projection)
        if sort:
            cur = cur.sort(sort)
        if skip:
            cur = cur.skip(skip)
        if limit:
            cur = cur.limit(limit)
        return list(cur)

    def count(self, flt=None):
        return self.col.count_documents(flt or {})

    def set(self, _id, fields: dict):
        self.col.update_one({"_id": _id}, {"$set": fields})

    def delete_many(self, flt):
        return self.col.delete_many(flt)

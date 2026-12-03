"""Outils de test : chemin Python, base MongoDB factice (API PyMongo minimale), jeu de données."""
import copy
import datetime as dt
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "backend"))
try:
    import pydantic  # noqa
except ImportError:  # exécution hors ligne
    sys.path.append(str(ROOT / "stubs"))
SAMPLE = ROOT / "sample.xlsx"


def _get(doc, path):
    cur = doc
    for p in path.split("."):
        if not isinstance(cur, dict) or p not in cur:
            return None
        cur = cur[p]
    return cur


def _match_val(v, cond):
    if isinstance(cond, dict) and any(k.startswith("$") for k in cond):
        for op, arg in cond.items():
            if op == "$in" and v not in arg:
                return False
            if op == "$ne" and v == arg:
                return False
            if op == "$regex":
                flags = re.I if "i" in cond.get("$options", "") else 0
                if v is None or not re.search(arg, str(v), flags):
                    return False
            if op == "$exists" and (v is not None) != arg:
                return False
        return True
    return v == cond


def matches(doc, flt):
    for k, cond in flt.items():
        if k == "$or":
            if not any(matches(doc, c) for c in cond):
                return False
        elif k == "$and":
            if not all(matches(doc, c) for c in cond):
                return False
        elif not _match_val(_get(doc, k), cond):
            return False
    return True


class Cursor:
    def __init__(self, docs):
        self.docs = docs

    def sort(self, spec, direction=None):
        if isinstance(spec, str):
            spec = [(spec, direction or 1)]
        for key, d in reversed(spec):
            self.docs.sort(key=lambda x: (_get(x, key) is None, str(_get(x, key))), reverse=d < 0)
        return self

    def skip(self, n):
        self.docs = self.docs[n:]
        return self

    def limit(self, n):
        self.docs = self.docs[:n]
        return self

    def __iter__(self):
        return iter(self.docs)


class FakeCollection:
    def __init__(self):
        self.docs, self.uniques = [], []

    def create_index(self, keys, unique=False, name=None, **kw):
        if unique:
            self.uniques.append([k for k, _ in keys])

    def _check(self, doc):
        for keys in self.uniques:
            for d in self.docs:
                if all(d.get(k) == doc.get(k) for k in keys) and d.get("_id") != doc.get("_id"):
                    raise ValueError(f"E11000 duplicate key {keys}")

    def insert_one(self, doc):
        self._check(doc)
        self.docs.append(copy.deepcopy(doc))

    def insert_many(self, docs):
        for d in docs:
            self.insert_one(d)

    def find(self, flt=None, projection=None):
        return Cursor([copy.deepcopy(d) for d in self.docs if matches(d, flt or {})])

    def find_one(self, flt):
        for d in self.docs:
            if matches(d, flt):
                return copy.deepcopy(d)

    def count_documents(self, flt):
        return sum(1 for d in self.docs if matches(d, flt))

    def update_one(self, flt, upd):
        for d in self.docs:
            if matches(d, flt):
                for k, v in upd.get("$set", {}).items():
                    d[k] = copy.deepcopy(v)
                return

    def delete_many(self, flt):
        self.docs = [d for d in self.docs if not matches(d, flt)]


class FakeDB(dict):
    def __missing__(self, name):
        self[name] = FakeCollection()
        return self[name]


def make_repos():
    from app.database.connection import ensure_indexes  # noqa  (importe pymongo → stub ci-dessous)
    from app.repositories import Repos
    from app.services import templates_service
    db = FakeDB()
    repos = Repos(db)
    templates_service.seed(repos)
    return repos


ADMIN = {"_id": "u-admin", "email": "admin@test.ma", "role": "administrateur"}
MANAGER = {"_id": "u-gest", "email": "gest@test.ma", "role": "gestionnaire"}
READER = {"_id": "u-lect", "email": "lect@test.ma", "role": "lecteur"}


def dip(serie, **kw):
    base = dict(ancienne_serie=serie, nouvelle_serie="N" + serie, ancien_diplome="0801." + serie[-3:], nouveau_diplome="",
                nom="NOM", prenom="Yassine", genre="M", genre_source="excel", filiere="Computer Science : Big Data and Artificial Intelligence",
                code_filiere="BDAI", option="", date_jury="2025-07-01", session="Juillet 2025", annee="2025",
                motif_original="Bourrage papier", motif_id="MOTIF_011", date_edition="2025-07-22", observations="Sans PV",
                pv_existant=False, statut_dossier="en_attente", qualite={"statut": "VALIDE", "anomalies": []})
    base.update(kw)
    return base


def insert_dips(repos, rows):
    from app.models import Diploma
    out = []
    for r in rows:
        out.append(repos.diplomas.insert(Diploma(**r).to_mongo()))
    return out

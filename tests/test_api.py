"""Tests des routes HTTP (FastAPI TestClient) avec une base MongoDB simulée.
Ignorés automatiquement si fastapi/httpx ne sont pas installés ; exécutés en CI (requirements-dev.txt)."""
import io
import os
import unittest

import helpers
from helpers import SAMPLE, dip, insert_dips, make_repos

os.environ.setdefault("JWT_SECRET", "t" * 48)
try:
    from fastapi.testclient import TestClient
    HAS_FASTAPI = True
except ImportError:  # pragma: no cover
    HAS_FASTAPI = False

PWD = "Un-Mot-De-Passe-Long"


@unittest.skipUnless(HAS_FASTAPI, "fastapi/httpx non installés")
class ApiTests(unittest.TestCase):
    def setUp(self):
        from app.api import deps
        from app.main import app
        from app.services import users_service
        self.repos = make_repos()
        app.dependency_overrides[deps.get_repos] = lambda: self.repos
        self.client = TestClient(app)
        users_service.bootstrap_admin(self.repos, "admin@uir.ma", PWD)
        admin = self.repos.users.by_email("admin@uir.ma")
        users_service.create_user(self.repos, admin, "gest@uir.ma", "G", "gestionnaire", PWD)
        users_service.create_user(self.repos, admin, "lect@uir.ma", "L", "lecteur", PWD)
        users_service._FAILS.clear()

    def tearDown(self):
        from app.main import app
        app.dependency_overrides.clear()

    def login(self, email):
        r = self.client.post("/api/auth/login", json={"email": email, "password": PWD})
        self.assertEqual(r.status_code, 200, r.text)
        return {"Authorization": "Bearer " + r.json()["token"]}

    def test_auth_required_and_login_errors(self):
        self.assertEqual(self.client.get("/api/diplomas").status_code, 401)
        self.assertEqual(self.client.get("/api/diplomas", headers={"Authorization": "Bearer x"}).status_code, 401)
        r = self.client.post("/api/auth/login", json={"email": "admin@uir.ma", "password": "mauvais"})
        self.assertEqual(r.status_code, 401)
        self.assertNotIn("password_hash", self.client.get("/api/auth/me", headers=self.login("admin@uir.ma")).text)

    def test_roles_enforced(self):
        d = insert_dips(self.repos, [dip("011001")])[0]
        lect, gest = self.login("lect@uir.ma"), self.login("gest@uir.ma")
        self.assertEqual(self.client.get("/api/diplomas", headers=lect).status_code, 200)
        self.assertEqual(self.client.patch(f"/api/diplomas/{d['_id']}", json={"genre": "F"}, headers=lect).status_code, 403)
        self.assertEqual(self.client.patch(f"/api/diplomas/{d['_id']}", json={"genre": "F"}, headers=gest).status_code, 200)
        self.assertEqual(self.client.get("/api/audit", headers=gest).status_code, 403)
        self.assertEqual(self.client.get("/api/users", headers=gest).status_code, 403)
        self.assertEqual(self.client.post("/api/pv/generate", json={"diploma_ids": [d["_id"]]}, headers=lect).status_code, 403)
        self.assertEqual(self.client.put("/api/templates/motif/MOTIF_011/annulation", json={"changes": {}}, headers=gest).status_code, 403)

    def test_generate_download_zip(self):
        ids = [d["_id"] for d in insert_dips(self.repos, [dip("011001"), dip("011002", annee="2024")])]
        h = self.login("gest@uir.ma")
        pv = self.client.post("/api/pv/preview", json={"diploma_ids": ids, "date_pv": "2026-11-25"}, headers=h)
        self.assertEqual(pv.status_code, 200, pv.text)
        r = self.client.post("/api/pv/generate", json={"diploma_ids": ids, "date_pv": "2026-11-25"}, headers=h)
        self.assertEqual(r.status_code, 201, r.text)
        docs = r.json()
        self.assertEqual(len(docs), 4)  # 2 groupes (années différentes) x 2 types
        dl = self.client.get(f"/api/documents/{docs[0]['id']}/download", headers=self.login("lect@uir.ma"))
        self.assertEqual(dl.status_code, 200)
        self.assertEqual(dl.content[:2], b"PK")
        z = self.client.post("/api/documents/zip", json={"ids": [d["id"] for d in docs]}, headers=h)
        self.assertEqual(z.status_code, 200)
        self.assertEqual(z.content[:2], b"PK")
        self.assertEqual(self.client.get("/api/documents", headers=h).json()["total"], 4)

    def test_blocked_generation_returns_details(self):
        d = insert_dips(self.repos, [dip("011001", nouvelle_serie="")])[0]
        r = self.client.post("/api/pv/generate", json={"diploma_ids": [d["_id"]], "types": ["reimpression"]},
                             headers=self.login("gest@uir.ma"))
        self.assertEqual(r.status_code, 422)
        self.assertIn("nouvelle série", str(r.json()))
        self.assertEqual(self.repos.pv.count(), 0)

    def test_import_preview_then_confirm(self):
        h = self.login("gest@uir.ma")
        r = self.client.post("/api/imports/preview", headers=h,
                             files={"file": ("sample.xlsx", SAMPLE.read_bytes(),
                                             "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(self.repos.diplomas.count(), 0)
        imp = r.json()
        c = self.client.post(f"/api/imports/{imp['import_id']}/confirm", json={}, headers=h)
        self.assertEqual(c.status_code, 200, c.text)
        self.assertEqual(c.json()["inseres"], imp["rapport"]["total"])
        self.assertEqual(self.client.post(f"/api/imports/{imp['import_id']}/confirm", json={}, headers=h).status_code, 409)
        bad = self.client.post("/api/imports/preview", headers=h, files={"file": ("x.csv", b"a,b", "text/csv")})
        self.assertEqual(bad.status_code, 422)

    def test_template_edit_by_admin(self):
        h = self.login("admin@uir.ma")
        r = self.client.put("/api/templates/motif/MOTIF_011/annulation", headers=h, json={"changes": {
            "texte_singulier": "Le diplôme {SERIE_ANCIENNE} est annulé.", "texte_pluriel": "Les diplômes {SERIES_ANCIENNES} sont annulés."}})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["version"], 2)
        bad = self.client.put("/api/templates/motif/MOTIF_011/annulation", headers=h,
                              json={"changes": {"texte_singulier": "{INVENTE}", "texte_pluriel": "x"}})
        self.assertEqual(bad.status_code, 422)
        m = self.client.get("/api/motifs/MOTIF_011", headers=h).json()
        self.assertEqual(len(m["versions"]["annulation"]), 2)
        self.assertEqual(len(self.client.get("/api/motifs", headers=h).json()), 39)

    def test_injection_attempt_in_query_is_inert(self):
        insert_dips(self.repos, [dip("011001")])
        h = self.login("lect@uir.ma")
        r = self.client.get("/api/diplomas", params={"q": ".*", "motif_id[$ne]": ""}, headers=h)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["total"], 0)   # « .* » est échappé : aucune ligne ne contient ce texte

    def test_dashboard_and_quality(self):
        insert_dips(self.repos, [dip("011001")])
        h = self.login("lect@uir.ma")
        self.assertEqual(self.client.get("/api/stats/dashboard", headers=h).json()["kpi"]["total_diplomes"], 1)
        self.assertIn("statuts", self.client.get("/api/quality/summary", headers=h).json())
        self.assertEqual(self.client.get("/api/health").json()["status"], "ok")


if __name__ == "__main__":
    unittest.main()

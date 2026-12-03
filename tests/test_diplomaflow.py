"""Tests DiplomaFlow (unittest, exécutables aussi avec pytest). Base MongoDB simulée : voir helpers.py."""
import datetime as dt
import io
import json
import re
import unittest
import zipfile

import helpers
from helpers import ADMIN, MANAGER, READER, SAMPLE, dip, insert_dips, make_repos

from app.core import security
from app.core.permissions import allowed
from app.repositories.diplomas import DiplomaRepository
from app.services import (diplomas_service, docx_builder, import_service, importer, motif_library, pv_builder,
                          pv_service, quality, stats_service, templates_service, users_service)
from app.services.text import covered_tokens, listing, norm

MOTIFS = motif_library.load_motifs()
BY_ID = {m["id"]: m for m in MOTIFS}
REQ = {"date_pv": "2026-11-25", "ville": "Salé"}


def numbers_in(text):
    return set(re.findall(r"\d[\d./]*\d|\d", text))


class Base(unittest.TestCase):
    def setUp(self):
        self.repos = make_repos()

    def gen(self, ids, types=("annulation", "reimpression"), user=MANAGER, **extra):
        return pv_service.generate(self.repos, user, dict(REQ, diploma_ids=ids, types=list(types), **extra))


class T01_Library(unittest.TestCase):
    def test_39_motifs_ids_and_labels(self):
        self.assertEqual(len(MOTIFS), 39)
        self.assertEqual([m["id"] for m in MOTIFS], [f"MOTIF_{i:03d}" for i in range(1, 40)])
        self.assertEqual(MOTIFS[6]["libelle_original"], "Saisie erronée de la date du jury : 26/07/2024 au lieu du 17/07/2024")
        self.assertEqual(MOTIFS[3]["libelle_original"], "Intitulé de filière érroné")  # faute d'origine conservée
        self.assertEqual(MOTIFS[38]["libelle_original"], "Supression d'un membre de « Directeur de thèse »")
        self.assertEqual(MOTIFS[29]["libelle_original"] + ")", MOTIFS[30]["libelle_original"])  # variantes restent distinctes

    def test_78_templates_complete_and_distinct(self):
        textes = set()
        for m in MOTIFS:
            for t in ("annulation", "reimpression"):
                b = m[t]
                for k in ("texte_singulier", "texte_pluriel"):
                    self.assertTrue(b[k].strip(), (m["id"], t, k))
                    self.assertFalse(re.search(r"<\w+>", b[k]))
                    self.assertTrue(b[k].startswith(("Suite", "Après", "Dans le cadre")), b[k][:30])
                textes.add((t, b["texte_pluriel"]))
                self.assertIn("{SERIE_ANCIENNE}" if t == "annulation" else "concerné", b["texte_singulier"])
        self.assertEqual(len(textes), 78)  # aucun texte identique entre deux motifs

    def test_validation_flags(self):
        flagged = {m["id"] for m in MOTIFS if m["annulation"]["validation_requise"]}
        self.assertEqual(flagged, {"MOTIF_012", "MOTIF_016", "MOTIF_021", "MOTIF_023", "MOTIF_024", "MOTIF_038", "MOTIF_039"})
        for m in MOTIFS:
            self.assertEqual(m["statut"] == "a_verifier", m["id"] in flagged)


class T02_Rendering(Base):
    def test_all_39_motifs_render_correct_grammar(self):
        """Pour chaque motif × type × (1 ou 3 lauréats) : texte complet, accords, séries exactes."""
        for m in MOTIFS:
            for n in (1, 3):
                rows = [dip(f"01100{i}", motif_id=m["id"], motif_original=m["libelle_original"],
                            date_jury="2025-07-01", session="Juillet 2025") for i in range(n)]
                for t in ("annulation", "reimpression"):
                    motif = templates_service.motif_for_build(self.repos, m["id"])
                    st = templates_service.structure_for_build(self.repos, t)
                    r = pv_builder.build_content(t, rows, motif, st, {"date_pv": dt.date(2026, 11, 25), "ville": "Salé"})
                    self.assertEqual(r["erreurs"], [], (m["id"], t, n))
                    full = " ".join([r["contenu"]["titre"]] + r["contenu"]["entete"] + r["contenu"]["corps"])
                    self.assertNotIn("{", full)
                    self.assertNotRegex(full, r"le lauréats|les lauréat\b|les diplôme\b|le diplômes|\bdes diplôme\b")
                    if n == 1:
                        self.assertNotRegex(r["contenu"]["entete"][-1], r"numéros")
                    else:
                        self.assertRegex(r["contenu"]["entete"][-1], r"numéros de série")
                    self.assertEqual(covered_tokens(r["contenu"]["entete"][-1]) & {"011000", "011001", "011002"},
                                     {"011000", "011001", "011002"} if n == 3 else {"011000"})

    def test_single_laureate_annulation_exact(self):
        rows = [dip("011219", ancien_diplome="0801.380")]
        r = pv_builder.build_content("annulation", rows, templates_service.motif_for_build(self.repos, "MOTIF_011"),
                                     templates_service.structure_for_build(self.repos, "annulation"),
                                     {"date_pv": dt.date(2026, 11, 25), "ville": "Salé"})
        c = r["contenu"]
        self.assertEqual(c["titre"], "PV d’annulation de diplôme")
        self.assertEqual(c["entete"], ["Portant le numéro de série : 011219"])
        self.assertTrue(c["corps"][0].startswith("Suite à un incident de bourrage papier survenu lors de l’impression des diplômes de la promotion 2025 du programme BDAI « Computer Science : Big Data and Artificial Intelligence », le diplôme portant le numéro de série 011219 a été endommagé"))
        self.assertEqual(c["ligne_date"], "Fait à Salé, le 25 novembre 2026")

    def test_plural_reimpression_gender_and_closing(self):
        rows = [dip("011219", nouvelle_serie="011356", ancien_diplome="0801.380", genre="F"),
                dip("011225", nouvelle_serie="011342", ancien_diplome="0801.386", genre="F"),
                dip("011235", nouvelle_serie="011357", ancien_diplome="0801.396", genre="F")]
        motif = templates_service.motif_for_build(self.repos, "MOTIF_004")  # intitulé erroné
        r = pv_builder.build_content("reimpression", rows, motif, templates_service.structure_for_build(self.repos, "reimpression"),
                                     {"date_pv": dt.date(2026, 11, 25), "ville": "Salé"})
        c = r["contenu"]
        self.assertEqual(c["entete"][0], "Concernant les lauréates de la filière Computer Science : Big Data and Artificial Intelligence (BDAI) de l'année 2025")
        self.assertEqual(c["entete"][1], "Numéros de diplôme : de 0801.380 à 0801.386 et 0801.396".replace("de 0801.380 à 0801.386 et", "0801.380, 0801.386 et"))
        self.assertIn("Nous avons donc procédé à la correction de l’intitulé du programme et à la réimpression des diplômes des lauréates portant les numéros de série suivants : 011342, 011356 et 011357.", c["corps"][1])
        self.assertEqual(c["corps"][2], "Les numéros de diplôme demeurent inchangés.")

    def test_singular_masculine_and_feminine(self):
        for genre, art, du in (("M", "le lauréat", "du lauréat"), ("F", "la lauréate", "de la lauréate")):
            rows = [dip("010202", genre=genre, nouvelle_serie="010210")]
            r = pv_builder.build_content("reimpression", rows, templates_service.motif_for_build(self.repos, "MOTIF_011"),
                                         templates_service.structure_for_build(self.repos, "reimpression"),
                                         {"date_pv": dt.date(2026, 11, 25), "ville": "Salé"})
            self.assertTrue(r["contenu"]["entete"][0].startswith(f"Concernant {art} de la filière"))
            self.assertIn(f"réimpression du diplôme {du} portant le numéro de série suivant : 010210.", r["contenu"]["corps"][1])
            self.assertEqual(r["contenu"]["corps"][2], "Le numéro de diplôme demeure inchangé.")

    def test_diploma_numbers_changed_never_declared_unchanged(self):
        rows = [dip("011001", ancien_diplome="0203.158", nouveau_diplome="0203.158C"),
                dip("011002", ancien_diplome="0203.159", nouveau_diplome="0203.159C")]
        r = pv_builder.build_content("reimpression", rows, templates_service.motif_for_build(self.repos, "MOTIF_011"),
                                     templates_service.structure_for_build(self.repos, "reimpression"),
                                     {"date_pv": dt.date(2026, 11, 25), "ville": "Salé"})
        last = r["contenu"]["corps"][-1]
        self.assertNotIn("inchangé", last)
        self.assertEqual(last, "Les nouveaux numéros de diplôme sont : 0203.158C et 0203.159C.")


class T03_Grouping(Base):
    def test_groups_by_filiere_year_motif(self):
        rows = insert_dips(self.repos, [
            dip("011219"), dip("011225"), dip("011235"), dip("011237"),                   # BDAI 2025 bourrage
            dip("011300", code_filiere="CYB", filiere="Computer Science : Cyber Security"),  # autre filière, même motif
            dip("011301", annee="2024"),                                                  # même filière, autre année
            dip("011302", motif_id="MOTIF_010", motif_original="Diplôme endommagé"),      # autre motif
        ])
        by = {m["_id"]: {"categorie": "x"} for m in self.repos.motifs.find({})}
        groups = pv_builder.suggest_groups(rows, by)
        sizes = sorted(len(g) for g in groups)
        self.assertEqual(sizes, [1, 1, 1, 4])
        big = [g for g in groups if len(g) == 4][0]
        self.assertEqual({d["code_filiere"] for d in big}, {"BDAI"})

    def test_incompatible_never_merged(self):
        a, b = dip("011001"), dip("011002", annee="2024")
        self.assertIn("Années de diplomation différentes.", pv_builder.incompatibilities([a, b], {}))
        c = dip("011003", motif_id="MOTIF_018")
        self.assertIn("Motifs différents.", pv_builder.incompatibilities([a, c], {}))
        opt1, opt2 = dip("011004", option="IM"), dip("011005", option="ILSCM")
        m = {"MOTIF_011": {"categorie": "Erreur_filiere_option"}}
        self.assertIn("Options différentes pour un motif lié à l'option.", pv_builder.incompatibilities([opt1, opt2], m))

    def test_explicit_mixed_group_is_refused(self):
        ids = [d["_id"] for d in insert_dips(self.repos, [dip("011001"), dip("011002", annee="2024")])]
        with self.assertRaises(pv_service.PVError):
            pv_service.generate(self.repos, MANAGER, dict(REQ, groupes=[ids], types=["annulation"]))
        self.assertEqual(self.repos.pv.count(), 0)  # tout ou rien

    def test_auto_grouping_generates_distinct_documents(self):
        ids = [d["_id"] for d in insert_dips(self.repos, [
            dip("011001"), dip("011002"), dip("011003", code_filiere="CYB", filiere="Cyber"), dip("011004", annee="2024")])]
        docs = self.gen(ids, types=("annulation",))
        self.assertEqual(sorted(d["nb_laureats"] for d in docs), [1, 1, 2])
        self.assertTrue(all(d["version_modele"] == 1 and d["genere_par"] == MANAGER["email"] for d in docs))


class T04_ImportAndData(Base):
    def test_leading_zeros_kept_as_strings(self):
        res = importer.parse(SAMPLE.read_bytes(), "x.xlsx", motif_library.MotifIndex(
            [{"id": m["id"], "libelle_original": m["libelle_original"]} for m in MOTIFS]))
        s = {r["ancienne_serie"] for r in res["rows"]}
        self.assertIn("010202", s)
        self.assertIn("0012007", s)
        self.assertTrue(all(isinstance(x, str) for x in s))

    def test_numeric_serial_flagged(self):
        from openpyxl import Workbook
        wb = Workbook(); ws = wb.active
        ws.append(["Ancien N° de Série", "Ancien N° diplôme", "Filière", "Année de diplomation", "Motif"])
        ws.append([11219, "0801.380", "BDAI", 2025, "Bourrage"])
        buf = io.BytesIO(); wb.save(buf)
        res = importer.parse(buf.getvalue(), "n.xlsx", motif_library.MotifIndex(
            [{"id": m["id"], "libelle_original": m["libelle_original"]} for m in MOTIFS]))
        r = res["rows"][0]
        self.assertEqual(r["ancienne_serie"], "11219")
        self.assertTrue(r["notes_import"])
        self.assertEqual(r["motif_id"], "MOTIF_018")
        ctx = quality.build_context([r])
        self.assertEqual(quality.evaluate(r, ctx)["statut"], "INCOMPLET")  # nouvelle série manquante

    def test_excel_dates(self):
        d = importer._date
        self.assertEqual(d(dt.datetime(2025, 7, 22)), ("2025-07-22", None))
        self.assertEqual(d("22/07/2025"), ("2025-07-22", None))
        self.assertEqual(d(None), ("", None))
        self.assertEqual(d("pas une date")[0], "")
        self.assertIsNotNone(d("pas une date")[1])

    def test_sample_motifs_all_matched_and_preview_does_not_insert(self):
        out = import_service.preview(self.repos, ADMIN, "sample.xlsx", SAMPLE.read_bytes())
        rap = out["rapport"]
        self.assertGreater(rap["total"], 200)
        self.assertEqual(rap["motifs_inconnus"], {}, rap["motifs_inconnus"])
        self.assertEqual(self.repos.diplomas.count(), 0)  # aperçu avant toute insertion

    def test_confirm_inserts_once_and_never_overwrites(self):
        out = import_service.preview(self.repos, ADMIN, "sample.xlsx", SAMPLE.read_bytes())
        res = import_service.confirm(self.repos, ADMIN, out["import_id"])
        self.assertEqual(res["inseres"], out["rapport"]["total"])
        with self.assertRaises(import_service.ImportRuleError):
            import_service.confirm(self.repos, ADMIN, out["import_id"])
        d = self.repos.diplomas.find({"ancienne_serie": "010202"})[0]
        diplomas_service.patch(self.repos, MANAGER, d["_id"], {"nouvelle_serie": "019999"})
        out2 = import_service.preview(self.repos, ADMIN, "sample.xlsx", SAMPLE.read_bytes())
        self.assertGreater(len(out2["rapport"]["deja_en_base"]), 200)
        r2 = import_service.confirm(self.repos, ADMIN, out2["import_id"])  # défaut : ignorer
        self.assertEqual((r2["inseres"], r2["mis_a_jour"]), (0, 0))
        self.assertEqual(self.repos.diplomas.get(d["_id"])["nouvelle_serie"], "019999")

    def test_bad_files_rejected(self):
        for name, data in (("a.csv", b"x"), ("a.xlsx", b"not a zip"), ("a.xlsx", b"PK" + b"0" * 20)):
            with self.assertRaises(importer.ImportError_):
                importer.parse(data, name, motif_library.MotifIndex([]))
        with self.assertRaises(importer.ImportError_):
            importer.check_file("a.xlsx", b"PK" + b"0" * (importer.MAX_BYTES + 1))

    def test_quality_statuses(self):
        rows = [dip("011001"), dip("011001", nouvelle_serie="N2"), dip("011003", nouvelle_serie=""),
                dip("011004", nouvelle_serie="N011004", date_edition="", motif_id=None, motif_original="Inconnu"),
                dip("011005", nouvelle_serie="011005"), dip("011006", nouvelle_serie="N011001")]
        res = quality.evaluate_all(rows)
        self.assertEqual(res[0]["statut"], "INCOHERENT")   # doublon d'ancienne série
        self.assertEqual(res[2]["statut"], "INCOMPLET")    # nouvelle série absente
        self.assertEqual(res[3]["statut"], "A_VERIFIER")   # motif inconnu + date manquante
        self.assertEqual(res[4]["statut"], "INCOHERENT")   # nouvelle == ancienne
        self.assertEqual(res[5]["statut"], "INCOHERENT")   # nouvelle série réutilisée
        self.assertEqual(quality.evaluate_all([dip("011010")])[0]["statut"], "VALIDE")
        self.assertTrue(all(a["message"] for r in res for a in r["anomalies"]))


class T05_Validation(Base):
    def test_draft_motif_blocked_until_confirmed(self):
        d = insert_dips(self.repos, [dip("011001", motif_id="MOTIF_039", motif_original=MOTIFS[38]["libelle_original"])])[0]
        with self.assertRaises(pv_service.PVError) as cm:
            self.gen([d["_id"]], types=("annulation",))
        self.assertEqual(cm.exception.status, 409)
        with self.assertRaises(pv_service.PVError):  # un lecteur ne peut pas forcer
            self.gen([d["_id"]], types=("annulation",), user=READER, confirmations={"validation_manuelle": True})
        docs = self.gen([d["_id"]], types=("annulation",), confirmations={"validation_manuelle": True})
        self.assertEqual(docs[0]["statut_validation"], "valide_manuellement")

    def test_admin_validation_unlocks_without_confirmation(self):
        d = insert_dips(self.repos, [dip("011001", motif_id="MOTIF_039", motif_original="x")])[0]
        templates_service.validate_template(self.repos, ADMIN, "MOTIF_039", "annulation")
        docs = self.gen([d["_id"]], types=("annulation",))
        self.assertEqual(docs[0]["statut_validation"], "valide")

    def test_missing_new_serie_blocks_reimpression_never_invented(self):
        d = insert_dips(self.repos, [dip("011001", nouvelle_serie="")])[0]
        with self.assertRaises(pv_service.PVError) as cm:
            self.gen([d["_id"]], types=("reimpression",))
        self.assertTrue(any("nouvelle série" in e for e in cm.exception.details))
        diplomas_service.patch(self.repos, MANAGER, d["_id"], {"nouvelle_serie": "011360"})
        docs = self.gen([d["_id"]], types=("reimpression",))
        self.assertEqual(docs[0]["series_nouvelles"], ["011360"])

    def test_incoherent_requires_confirmation(self):
        rows = insert_dips(self.repos, [dip("011001", nouvelle_serie="011001")])
        diplomas_service.recompute_quality(self.repos)
        with self.assertRaises(pv_service.PVError) as cm:
            self.gen([rows[0]["_id"]], types=("annulation",))
        self.assertEqual(cm.exception.status, 409)
        self.gen([rows[0]["_id"]], types=("annulation",), confirmations={"anomalies": True})

    def test_template_edit_is_versioned_and_checked(self):
        new, old = templates_service.update_motif_template(
            self.repos, ADMIN, "MOTIF_011", "annulation",
            {"texte_singulier": "Suite à un bourrage, le diplôme portant le numéro de série {SERIE_ANCIENNE} est annulé.",
             "texte_pluriel": "Suite à un bourrage, les diplômes portant les numéros de série {SERIES_ANCIENNES} sont annulés."})
        self.assertEqual((new["version"], old["version"]), (2, 1))
        self.assertEqual(len(self.repos.templates.versions("motif", "annulation", "MOTIF_011")), 2)
        self.assertEqual(self.repos.templates.active_motif("MOTIF_011", "annulation")["version"], 2)
        with self.assertRaises(templates_service.TemplateRuleError):
            templates_service.update_motif_template(self.repos, ADMIN, "MOTIF_011", "annulation",
                                                    {"texte_singulier": "Bonjour {INVENTE}", "texte_pluriel": "x {SERIES_ANCIENNES}"})
        with self.assertRaises(templates_service.TemplateRuleError):
            templates_service.update_motif_template(self.repos, ADMIN, "MOTIF_011", "annulation", {"motif_id": "autre"})
        d = insert_dips(self.repos, [dip("011001")])[0]
        doc = self.gen([d["_id"]], types=("annulation",))[0]
        self.assertEqual(doc["version_modele"], 2)  # traçabilité de la version

    def test_edited_text_keeps_all_series(self):
        ids = [d["_id"] for d in insert_dips(self.repos, [dip("011001"), dip("011002")])]
        ok = ["Texte libre avec 011001 et 011002."]
        doc = self.gen(ids, types=("annulation",), textes=[{"groupe": 0, "type": "annulation", "corps": ok}])[0]
        self.assertTrue(doc["texte_modifie"])
        with self.assertRaises(pv_service.PVError):
            self.gen(ids, types=("annulation",), textes=[{"groupe": 0, "type": "annulation", "corps": ["Texte sans série 011001."]}])


class T06_Word(Base):
    def test_real_docx_both_types(self):
        ids = [d["_id"] for d in insert_dips(self.repos, [
            dip("011219", nouvelle_serie="011356", ancien_diplome="0801.380"),
            dip("011225", nouvelle_serie="011342", ancien_diplome="0801.386"),
            dip("011235", nouvelle_serie="011357", ancien_diplome="0801.396"),
            dip("011237", nouvelle_serie="011359", ancien_diplome="0801.398")])]
        docs = self.gen(ids)
        self.assertEqual({d["type"] for d in docs}, {"annulation", "reimpression"})
        for d in docs:
            data = pv_service.to_docx(d)
            self.assertEqual(data[:2], b"PK")
            z = zipfile.ZipFile(io.BytesIO(data))
            self.assertIn("word/document.xml", z.namelist())
            self.assertTrue(any(n.startswith("word/media/") for n in z.namelist()))  # logo institutionnel conservé
            txt = "\n".join(docx_builder.docx_text(data))
            tokens = covered_tokens(txt)
            self.assertTrue({"011219", "011225", "011235", "011237"} <= tokens)
            self.assertIn("Adil KAMEL", txt)
            self.assertIn("Responsable de la Scolarité", txt)
            self.assertIn("Lina BENNANI", txt)
            self.assertIn("Directrice de la Scolarité", txt)
            self.assertIn("Fait à Salé, le 25 novembre 2026", txt)
            if d["type"] == "reimpression":
                self.assertTrue({"011356", "011342", "011357", "011359"} <= tokens)
                self.assertTrue({"0801.380", "0801.386", "0801.396", "0801.398"} <= tokens)
            else:
                self.assertFalse({"011356", "011342"} & tokens)  # l'annulation ne cite que les anciennes séries

    def test_no_invented_information(self):
        ids = [d["_id"] for d in insert_dips(self.repos, [
            dip("011219", nouvelle_serie="011356", ancien_diplome="0801.380")])]
        allowed_nums = {"011219", "011356", "0801.380", "2025", "2026", "25"}
        for d in self.gen(ids):
            txt = " ".join(docx_builder.docx_text(pv_service.to_docx(d)))
            self.assertEqual(numbers_in(txt) - allowed_nums, set(), txt)
            self.assertNotIn("Yassine", txt)   # pas de données individuelles hors modèle
            self.assertNotIn("NOM", txt)

    def test_download_and_zip(self):
        ids = [d["_id"] for d in insert_dips(self.repos, [dip("011001"), dip("011002", annee="2024")])]
        docs = self.gen(ids)
        data = pv_service.to_zip(docs)
        z = zipfile.ZipFile(io.BytesIO(data))
        self.assertEqual(len(z.namelist()), len(docs))
        for n in z.namelist():
            self.assertTrue(n.endswith(".docx"))
            self.assertEqual(z.read(n)[:2], b"PK")
        self.assertEqual(len(set(z.namelist())), len(docs))

    def test_traceability(self):
        ids = [d["_id"] for d in insert_dips(self.repos, [dip("011001")])]
        doc = self.gen(ids, types=("annulation",))[0]
        for k in ("genere_par", "genere_le", "type", "motif_id", "series_anciennes", "version_modele", "reference"):
            self.assertTrue(doc[k], k)
        log = self.repos.audit.find({"action": "pv.generer"})[0]
        self.assertEqual(log["user_email"], MANAGER["email"])
        self.assertEqual(log["details"]["series"], ["011001"])
        self.assertEqual(self.repos.diplomas.get(ids[0])["statut_dossier"], "traite")


class T07_SecurityAndIsolation(Base):
    def test_roles(self):
        self.assertTrue(allowed("administrateur", "gestionnaire"))
        self.assertTrue(allowed("gestionnaire", "lecteur"))
        self.assertFalse(allowed("lecteur", "gestionnaire"))
        self.assertFalse(allowed("gestionnaire", "administrateur"))
        self.assertFalse(allowed("inconnu", "lecteur"))

    def test_token_cannot_carry_role(self):
        import jwt
        secret = "s" * 40
        forged = jwt.encode({"sub": "u-lect", "role": "administrateur"}, secret, algorithm="HS256")
        self.assertEqual(security.decode_token(forged, secret), "u-lect")   # seul l'identifiant est lu
        self.assertIsNone(security.decode_token(forged, "autre-secret" * 4))
        self.assertIsNone(security.decode_token("n'importe quoi", secret))
        expired = security.create_token("u1", secret, minutes=-5)
        self.assertIsNone(security.decode_token(expired, secret))

    def test_passwords_and_login(self):
        h = security.hash_password("MotDePasse-Solide-1")
        self.assertTrue(security.verify_password("MotDePasse-Solide-1", h))
        self.assertFalse(security.verify_password("faux", h))
        self.assertNotIn("MotDePasse", h)
        users_service.bootstrap_admin(self.repos, "admin@uir.ma", "Un-Mot-De-Passe-Long")
        self.assertTrue(users_service.authenticate(self.repos, "ADMIN@uir.ma", "Un-Mot-De-Passe-Long"))
        for _ in range(users_service.MAX_FAILS):
            with self.assertRaises(users_service.AuthError):
                users_service.authenticate(self.repos, "admin@uir.ma", "mauvais")
        with self.assertRaises(users_service.AuthError):   # verrouillage temporaire
            users_service.authenticate(self.repos, "admin@uir.ma", "Un-Mot-De-Passe-Long")
        users_service._FAILS.clear()

    def test_inactive_user_refused(self):
        u = users_service.create_user(self.repos, ADMIN, "a@b.ma", "A", "lecteur", "Un-Mot-De-Passe-Long")
        self.repos.users.set(u["_id"], {"actif": False})
        with self.assertRaises(users_service.AuthError):
            users_service.authenticate(self.repos, "a@b.ma", "Un-Mot-De-Passe-Long")

    def test_no_nosql_injection(self):
        r = DiplomaRepository(self.repos.db["diplomas"])
        with self.assertRaises(ValueError):
            r.filter_from(motif_id={"$ne": ""})
        with self.assertRaises(ValueError):
            r.filter_from(q={"$gt": ""})
        insert_dips(self.repos, [dip("011001"), dip("011002")])
        f = r.filter_from(q=".*")                      # regex échappée : ne correspond à rien
        self.assertEqual(r.count(f), 0)
        self.assertEqual(r.count(r.filter_from(serie="0110")), 2)

    def test_patch_only_whitelisted_fields_and_audited(self):
        d = insert_dips(self.repos, [dip("011001")])[0]
        with self.assertRaises(diplomas_service.DiplomaRuleError):
            diplomas_service.patch(self.repos, MANAGER, d["_id"], {"ancienne_serie": "999999"})
        with self.assertRaises(diplomas_service.DiplomaRuleError):
            diplomas_service.patch(self.repos, MANAGER, d["_id"], {"nouvelle_serie": "<script>"})
        diplomas_service.patch(self.repos, MANAGER, d["_id"], {"genre": "F"})
        log = self.repos.audit.find({"action": "diplome.modifier"})[0]
        self.assertEqual((log["avant"], log["apres"]), ({"genre": "M"}, {"genre": "F"}))
        self.assertEqual(self.repos.diplomas.get(d["_id"])["genre_source"], "manuel")

    def test_pagination_and_filters(self):
        insert_dips(self.repos, [dip(f"0110{i:02d}", annee="2025" if i % 2 else "2024") for i in range(10)])
        p = self.repos.diplomas.page(self.repos.diplomas.filter_from(annee="2024"), 1, 3)
        self.assertEqual((p["total"], len(p["items"])), (5, 3))

    def test_empty_selection_refused(self):
        with self.assertRaises(pv_service.PVError):
            self.gen([])

    def test_stats(self):
        ids = [d["_id"] for d in insert_dips(self.repos, [dip("011001"), dip("011002", code_filiere="CYB")])]
        self.gen(ids)
        s = stats_service.dashboard(self.repos)
        self.assertEqual(s["kpi"]["total_diplomes"], 2)
        self.assertEqual(s["kpi"]["pv_annulation"], 2)
        self.assertEqual(s["kpi"]["traites"], 2)
        self.assertEqual(s["kpi"]["motifs_distincts"], 1)


class T08_Backup(Base):
    def test_backup_export_has_no_password_hash(self):
        import sys, tempfile, pathlib
        sys.path.insert(0, str(pathlib.Path(helpers.ROOT).parent / "backend" / "scripts"))
        import backup_export
        users_service.bootstrap_admin(self.repos, "admin@uir.ma", "Un-Mot-De-Passe-Long")
        insert_dips(self.repos, [dip("011001")])
        with tempfile.TemporaryDirectory() as tmp:
            counts = backup_export.dump_collections(self.repos.db, tmp)
            self.assertEqual(counts["diplomas"], 1)
            self.assertEqual(counts["motifs"], 39)
            self.assertNotIn("password_hash", (pathlib.Path(tmp) / "users.jsonl").read_text(encoding="utf-8"))
            self.assertEqual(json.loads((pathlib.Path(tmp) / "diplomas.jsonl").read_text(encoding="utf-8").splitlines()[0])["ancienne_serie"], "011001")


if __name__ == "__main__":
    unittest.main(verbosity=2)

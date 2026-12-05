"""
Backend Flask pour DiplomaFlow / pv_gemerartiom.
Lancement direct sans environnement virtuel :
    python app.py
"""
from __future__ import annotations

import io
import os
import time
import uuid
import zipfile
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_file
from flask_cors import CORS

# Charger backend/.env avant d'importer les services
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

from app.database.connection import get_db, ensure_indexes
from app.services.docx_builder import render_docx
from app.services.importer import parse as parse_excel
from app.services.motif_classifier import get_classifier
from app.services.motif_library import MotifIndex, load_motifs, load_structures
from app.services.pv_builder import build_content as build_pv_content
from app.services.quality import build_context, evaluate as evaluate_diploma
from app.services.templates_service import seed as seed_templates_if_empty
from app.services.text import listing, norm

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

_MEMORY_DIPLOMAS: list[dict] = []
_MEMORY_PVS: list[dict] = []
_MEMORY_PV_LOGS: list[dict] = []
_MEMORY_IMPORTS: list[dict] = []
_MEMORY_LOGINS: dict[str, dict] = {}
_MEMORY_ONLINE: dict[str, dict] = {}
_MONGO_CHECKED = False
_MONGO_OK = False

DEFAULT_USERS_DB = {
    "intissar essakiati": {"username": "intissar essakiati", "full_name": "Intissar Essakiati", "password": "ESSA@2026essa!", "role": "operateur"},
    "hamza kourou": {"username": "hamza kourou", "full_name": "Hamza Kourou", "password": "HAM@2026ham!", "role": "admin"},
    "adil kamel": {"username": "Adil KAMEL", "full_name": "Adil KAMEL", "password": "AD@2026!", "role": "operateur"},
    "admin": {"username": "admin", "full_name": "Administrateur", "password": "HAM@2026ham!", "role": "admin"},
}
_MEMORY_USERS: dict[str, dict] = {k: dict(v) for k, v in DEFAULT_USERS_DB.items()}


def _get_mongo_db():
    """Retourne la base MongoDB Atlas si configurée et accessible, sinon None (mode mémoire)."""
    global _MONGO_CHECKED, _MONGO_OK
    if not os.getenv("MONGODB_URI"):
        return None
    if _MONGO_CHECKED and not _MONGO_OK:
        return None
    try:
        db = get_db()
        if not _MONGO_CHECKED:
            db.command("ping")
            ensure_indexes(db)
            seed_templates_if_empty(db)
            if db["motifs"].count_documents({}) == 0:
                motifs = load_motifs()
                if motifs:
                    db["motifs"].insert_many([{**m} for m in motifs])
            _MONGO_CHECKED = True
            _MONGO_OK = True
        return db
    except Exception as exc:
        app.logger.warning("MongoDB Atlas inaccessible, bascule en mode mémoire : %s", exc)
        _MONGO_CHECKED = True
        _MONGO_OK = False
        return None


def _load_word_reference_text() -> str:
    """Charge le texte du fichier Word de référence s'il existe à la racine du projet."""
    try:
        from docx import Document
        for p in BASE_DIR.parent.glob("*.docx"):
            doc = Document(str(p))
            return "\n".join(par.text.strip() for par in doc.paragraphs if par.text.strip())
    except Exception:
        pass
    return ""


_WORD_REF_TEXT = _load_word_reference_text()


def _get_motif_and_structure(motif_id: str, pv_type: str):
    motifs = {m["id"]: m for m in load_motifs()}
    motif = motifs.get(motif_id) or (list(motifs.values())[0] if motifs else None)
    structures = load_structures()
    structure = structures.get(pv_type) or structures.get(f"pv_{pv_type}") or {}
    return motif, structure


def _get_users_map() -> dict[str, dict]:
    """Retourne le dictionnaire des utilisateurs (MongoDB si dispo, sinon mémoire)."""
    db = _get_mongo_db()
    if db is not None:
        try:
            col = db["users"]
            if col.count_documents({}) == 0:
                col.insert_many([
                    {"key": k, "email": f"{k}@smartpv.local", **v}
                    for k, v in DEFAULT_USERS_DB.items()
                ])
            loaded: dict[str, dict] = {}
            for doc in col.find({}, {"_id": 0}):
                k = (doc.get("key") or doc.get("username") or "").strip().lower()
                if k:
                    loaded[k] = {
                        "username": doc.get("username", k),
                        "full_name": doc.get("full_name", k),
                        "password": doc.get("password", ""),
                        "role": doc.get("role", "operateur"),
                    }
            if loaded:
                _MEMORY_USERS.clear()
                _MEMORY_USERS.update(loaded)
                return loaded
        except Exception:
            pass
    return _MEMORY_USERS


def _mark_user_activity(raw_user: str, is_online: bool = True) -> None:
    """Met à jour l'état de présence en ligne d'un utilisateur."""
    key = (raw_user or "").strip().lower()
    if not key or key == "anonyme":
        return
    now_ts = time.time()
    now_str = datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M")
    _MEMORY_ONLINE[key] = {
        "last_seen_ts": now_ts,
        "last_seen": now_str,
        "is_online": is_online,
    }
    db = _get_mongo_db()
    if db is not None:
        try:
            db["user_activity"].update_one(
                {"username": key},
                {"$set": {"last_seen_ts": now_ts, "last_seen": now_str, "is_online": is_online}},
                upsert=True,
            )
        except Exception:
            pass


@app.post("/api/auth/login")
def auth_login():
    data = request.get_json(silent=True) or {}
    raw_user = str(data.get("username", "")).strip().lower()
    password = str(data.get("password", ""))
    users_map = _get_users_map()
    user = users_map.get(raw_user)
    if not user or user["password"] != password:
        return jsonify({"error": "Identifiant ou mot de passe incorrect."}), 401

    now_str = datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M")
    _mark_user_activity(raw_user, is_online=True)
    if raw_user != "admin":
        prev = _MEMORY_LOGINS.get(raw_user, {"count": 0, "last_login": ""})
        _MEMORY_LOGINS[raw_user] = {
            "count": prev["count"] + 1,
            "last_login": now_str,
        }
        db = _get_mongo_db()
        if db is not None:
            try:
                db["user_activity"].update_one(
                    {"username": raw_user},
                    {"$inc": {"count": 1}, "$set": {"last_login": now_str, "full_name": user["full_name"]}},
                    upsert=True,
                )
            except Exception:
                pass

    return jsonify({
        "username": user["username"],
        "full_name": user["full_name"],
        "role": user["role"],
    })


@app.post("/api/auth/ping")
def auth_ping():
    raw_user = (request.headers.get("X-User") or (request.get_json(silent=True) or {}).get("username") or "").strip().lower()
    if raw_user:
        _mark_user_activity(raw_user, is_online=True)
    return jsonify({"status": "ok"})


@app.post("/api/auth/logout")
def auth_logout():
    raw_user = (request.headers.get("X-User") or (request.get_json(silent=True) or {}).get("username") or "").strip().lower()
    if raw_user:
        _mark_user_activity(raw_user, is_online=False)
    return jsonify({"status": "ok"})


@app.get("/api/admin/users")
def admin_list_users():
    users_map = _get_users_map()
    return jsonify({
        "users": [
            {
                "key": k,
                "username": u["username"],
                "full_name": u["full_name"],
                "role": u["role"],
            }
            for k, u in users_map.items()
        ]
    })


@app.post("/api/admin/users")
def admin_create_user():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    full_name = str(data.get("full_name", "")).strip() or username
    password = str(data.get("password", "")).strip()
    role = str(data.get("role", "operateur")).strip().lower()
    if role not in ("operateur", "admin"):
        role = "operateur"

    key = username.lower()
    if not key or not password:
        return jsonify({"error": "Identifiant et mot de passe obligatoires."}), 400

    users_map = _get_users_map()
    if key in users_map:
        return jsonify({"error": "Cet identifiant existe déjà."}), 409

    user_doc = {
        "username": username,
        "full_name": full_name,
        "password": password,
        "role": role,
    }
    _MEMORY_USERS[key] = dict(user_doc)
    db = _get_mongo_db()
    if db is not None:
        try:
            db["users"].update_one(
                {"key": key},
                {"$set": {"key": key, "email": f"{key}@smartpv.local", **user_doc}},
                upsert=True,
            )
        except Exception as exc:
            app.logger.warning("Erreur création utilisateur MongoDB : %s", exc)
    return jsonify({"status": "ok", "user": {"key": key, "username": username, "full_name": full_name, "role": role}}), 201


@app.put("/api/admin/users/<path:target_user>/password")
def admin_change_password(target_user: str):
    data = request.get_json(silent=True) or {}
    new_password = str(data.get("password", "")).strip()
    if len(new_password) < 4:
        return jsonify({"error": "Le mot de passe doit contenir au moins 4 caractères."}), 400

    key = target_user.strip().lower()
    users_map = _get_users_map()
    if key not in users_map:
        return jsonify({"error": "Utilisateur introuvable."}), 404

    _MEMORY_USERS[key] = {**users_map[key], "password": new_password}
    db = _get_mongo_db()
    if db is not None:
        try:
            db["users"].update_one({"key": key}, {"$set": {"password": new_password}})
        except Exception:
            pass
    return jsonify({"status": "ok"})


@app.delete("/api/admin/users/<path:target_user>")
def admin_delete_user(target_user: str):
    key = target_user.strip().lower()
    if key == "admin":
        return jsonify({"error": "Impossible de supprimer le compte admin principal."}), 400
    users_map = _get_users_map()
    if key not in users_map:
        return jsonify({"error": "Utilisateur introuvable."}), 404

    _MEMORY_USERS.pop(key, None)
    db = _get_mongo_db()
    if db is not None:
        try:
            db["users"].delete_one({"key": key})
        except Exception:
            pass
    return jsonify({"status": "ok"})


@app.get("/api/admin/overview")
def admin_overview():
    db = _get_mongo_db()
    users_map = _get_users_map()
    activity = dict(_MEMORY_LOGINS)
    online_map = dict(_MEMORY_ONLINE)
    imports = list(_MEMORY_IMPORTS)
    pv_logs = list(_MEMORY_PV_LOGS) + list(_MEMORY_PVS)

    if db is not None:
        try:
            for doc in db["user_activity"].find({}, {"_id": 0}):
                u = (doc.get("username") or "").lower()
                if u:
                    activity[u] = {"count": doc.get("count", 0), "last_login": doc.get("last_login", "")}
                    if doc.get("last_seen_ts") is not None:
                        online_map[u] = {
                            "last_seen_ts": float(doc.get("last_seen_ts") or 0),
                            "last_seen": doc.get("last_seen", ""),
                            "is_online": bool(doc.get("is_online", False)),
                        }
            imports = list(db["imports"].find({}, {"_id": 0}).sort("created_at", -1).limit(500))
            db_pv_logs = list(db["pv_logs"].find({}, {"_id": 0}).sort("created_at", -1).limit(500))
            db_pvs = list(db["pv_generes"].find({}, {"_id": 0}).sort("created_at", -1).limit(500))
            pv_logs = db_pv_logs + db_pvs
        except Exception:
            pass

    now_ts = time.time()
    tracked_keys = [k for k in users_map.keys() if k != "admin"]
    users_summary = []
    active_users = 0
    total_logins = 0
    total_online = 0
    global_motifs_counter: Counter = Counter()
    global_series_total = 0
    global_pvs_total = 0
    global_rows_total = 0

    for k in tracked_keys:
        u_info = users_map[k]
        act = activity.get(k, {"count": 0, "last_login": ""})
        onl = online_map.get(k, {"last_seen_ts": 0, "last_seen": "", "is_online": False})
        is_online_now = bool(onl.get("is_online")) and (now_ts - float(onl.get("last_seen_ts") or 0) < 120)
        if is_online_now:
            total_online += 1

        user_imports = [i for i in imports if (i.get("owner") or "").lower() == k]
        user_files = [
            {
                "filename": i.get("filename"),
                "created_at": i.get("created_at"),
                "total_rows": i.get("total_rows", 0),
                "groups_count": i.get("groups_count", 0),
                "series_count": i.get("series_count", i.get("total_rows", 0)),
                "motifs_count": i.get("motifs_count", 0),
            }
            for i in user_imports
        ]

        user_motifs_counter: Counter = Counter()
        user_series_count = 0
        user_rows_count = 0
        for imp in user_imports:
            user_rows_count += int(imp.get("total_rows") or 0)
            user_series_count += int(imp.get("series_count") or imp.get("total_rows") or 0)
            mb = imp.get("motifs_breakdown") or {}
            if isinstance(mb, dict):
                for m_name, m_cnt in mb.items():
                    user_motifs_counter[m_name] += int(m_cnt or 0)
                    global_motifs_counter[m_name] += int(m_cnt or 0)

        user_pvs_events = [p for p in pv_logs if (p.get("owner") or "").lower() == k]
        user_pvs_count = sum(int(p.get("pv_count") or 1) for p in user_pvs_events)
        user_annul = sum(
            2 if p.get("type_pv") == "both" else (1 if p.get("type_pv") == "annulation" else 0)
            for p in user_pvs_events
        )
        # Note: when type_pv == "both", 1 annulation + 1 reimpression
        user_annul = sum(1 for p in user_pvs_events if p.get("type_pv") in ("annulation", "both"))
        user_reimp = sum(1 for p in user_pvs_events if p.get("type_pv") in ("reimpression", "both"))

        if act["count"] > 0 or len(user_files) > 0 or user_pvs_count > 0:
            active_users += 1
        total_logins += act["count"]
        global_series_total += user_series_count
        global_pvs_total += user_pvs_count
        global_rows_total += user_rows_count

        users_summary.append({
            "username": u_info["username"],
            "full_name": u_info["full_name"],
            "role": u_info.get("role", "operateur"),
            "online": is_online_now,
            "last_seen": onl.get("last_seen") or act["last_login"] or "Jamais connecté",
            "login_count": act["count"],
            "last_login": act["last_login"] or "Jamais connecté",
            "files_count": len(user_files),
            "files": user_files,
            "pvs_count": user_pvs_count,
            "pvs_annulation": user_annul,
            "pvs_reimpression": user_reimp,
            "series_count": user_series_count,
            "rows_count": user_rows_count,
            "motifs_count": len(user_motifs_counter),
            "motifs_list": [{"name": m, "count": c} for m, c in user_motifs_counter.most_common(10)],
        })

    users_chart = [
        {
            "name": u["full_name"].split()[0] if u["full_name"] else u["username"],
            "full_name": u["full_name"],
            "pvs": u["pvs_count"],
            "files": u["files_count"],
            "series": u["series_count"],
            "logins": u["login_count"],
        }
        for u in users_summary
    ]

    return jsonify({
        "total_users_active": active_users,
        "total_accounts": len(tracked_keys),
        "total_online": total_online,
        "total_logins": total_logins,
        "total_files": sum(u["files_count"] for u in users_summary),
        "total_pvs": global_pvs_total,
        "total_series": global_series_total,
        "total_rows": global_rows_total,
        "total_motifs": len(global_motifs_counter),
        "motifs_chart": [{"name": m, "count": c} for m, c in global_motifs_counter.most_common(8)],
        "users_chart": users_chart,
        "users": users_summary,
    })


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "backend": "flask", "ml": "tfidf+logreg+cosine"})


@app.get("/api/health/db")
def health_db():
    db = _get_mongo_db()
    if db is not None:
        return jsonify({"ok": True, "message": "MongoDB Atlas connecté"})
    return jsonify({"ok": True, "message": "Mode local (mémoire)"})


@app.get("/api/motifs")
def list_motifs():
    motifs = load_motifs()
    return jsonify({"motifs": motifs, "total": len(motifs)})


@app.post("/api/classify")
def classify_motif():
    data = request.get_json(silent=True) or {}
    text = str(data.get("text", "")).strip()
    if not text:
        return jsonify({"error": "Le champ 'text' est requis."}), 400
    clf = get_classifier()
    result = clf.classify(text, top_k=3)
    return jsonify(result)


@app.post("/api/import")
def import_excel():
    if "file" not in request.files:
        return jsonify({"error": "Aucun fichier Excel fourni (champ 'file')."}), 400
    f = request.files["file"]
    content = f.read()
    if not content:
        return jsonify({"error": "Le fichier est vide."}), 400

    motifs_list = load_motifs()
    motifs_by_id = {m["id"]: m for m in motifs_list}
    parsed = parse_excel(content, f.filename or "import.xlsx", MotifIndex(motifs_list))
    rows = parsed.get("rows", [])
    clf = get_classifier()
    ctx = build_context(rows)

    owner = (request.headers.get("X-User") or request.form.get("username") or "anonyme").strip().lower()
    _mark_user_activity(owner, is_online=True)

    # Remplacer uniquement les diplômes de cet utilisateur lors d'un nouvel import
    _MEMORY_DIPLOMAS[:] = [d for d in _MEMORY_DIPLOMAS if (d.get("owner") or "").lower() != owner]

    enriched_rows = []
    groups_map: dict[tuple[str, str, str], list[dict]] = defaultdict(list)

    for row in rows:
        raw_motif = str(row.get("motif_original") or row.get("motif_brut") or row.get("motif") or "").strip()
        exact_id = row.get("motif_id")
        if exact_id and exact_id in motifs_by_id:
            m_obj = motifs_by_id[exact_id]
            row["motif_id"] = exact_id
            row["motif_libelle"] = m_obj["libelle_original"]
            row["ml_methode"] = "exact"
            row["ml_confiance"] = 1.0
            row["ml_suggestions"] = [{"motif_id": exact_id, "libelle_original": row["motif_libelle"], "score": 1.0}]
            row["coherent_word"] = True
            row["word_statut"] = "Cohérent (modèle Word officiel)"
        else:
            cls_res = clf.classify(raw_motif)
            row["motif_id"] = cls_res["motif_id"] or "MOTIF_001"
            row["motif_libelle"] = cls_res["libelle_original"] or raw_motif
            row["ml_methode"] = cls_res["methode"]
            row["ml_confiance"] = cls_res["confiance"]
            row["ml_suggestions"] = cls_res["suggestions"]
            is_high = float(cls_res["confiance"] or 0) >= 0.70
            row["coherent_word"] = is_high
            row["word_statut"] = (
                "Cohérent (proposition ML haute confiance)"
                if is_high
                else "Non cohérent / À vérifier (absent du référentiel Word)"
            )

        qual = evaluate_diploma(row, ctx)
        row["qualite_statut"] = qual.get("statut", "A_VERIFIER")
        row["qualite_raisons"] = qual.get("raisons", [])

        row["owner"] = owner
        enriched_rows.append(row)
        filiere_key = norm(row.get("code_filiere") or row.get("filiere") or "non renseignee")
        raw_ed = row.get("date_edition") or ""
        date_ed_key = _parse_date_pv(raw_ed).strftime("%d/%m/%Y") if raw_ed else ""
        groups_map[(filiere_key, str(row["motif_id"]), date_ed_key)].append(row)

    _MEMORY_DIPLOMAS.extend(enriched_rows)

    q_counts = Counter(r.get("qualite_statut", "A_VERIFIER") for r in enriched_rows)
    motifs_breakdown = dict(Counter(r.get("motif_libelle") or r.get("motif_id") or "Inconnu" for r in enriched_rows))
    distinct_series = {r.get("ancienne_serie") for r in enriched_rows if r.get("ancienne_serie")}
    imp_record = {
        "import_id": str(uuid.uuid4())[:8].upper(),
        "owner": owner,
        "filename": f.filename or "import.xlsx",
        "sheet": parsed.get("sheet", ""),
        "total_rows": len(enriched_rows),
        "groups_count": len(groups_map),
        "series_count": len(distinct_series) or len(enriched_rows),
        "motifs_count": len(motifs_breakdown),
        "motifs_breakdown": motifs_breakdown,
        "valides": q_counts.get("VALIDE", 0),
        "a_verifier": q_counts.get("A_VERIFIER", 0),
        "incomplets": q_counts.get("INCOMPLET", 0),
        "incoherents": q_counts.get("INCOHERENT", 0),
        "statut": "Analysé",
        "created_at": datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M"),
    }
    _MEMORY_IMPORTS.insert(0, imp_record)

    db = _get_mongo_db()
    if db is not None:
        try:
            try:
                db["diplomas"].drop_index("uniq_ancienne_serie")
            except Exception:
                pass
            db["diplomas"].delete_many({"owner": owner})
            if enriched_rows:
                seen_s = set()
                docs = []
                for r in enriched_rows:
                    s = r.get("ancienne_serie")
                    if s and s not in seen_s:
                        seen_s.add(s)
                        docs.append({**r, "owner": owner, "import_id": imp_record["import_id"]})
                if docs:
                    db["diplomas"].insert_many(docs)
            db["imports"].insert_one({**imp_record})
        except Exception as exc:
            app.logger.warning("Erreur écriture MongoDB Atlas (import) : %s", exc)

    groups = []
    for (filiere_key, motif_id, date_ed_fr), items in groups_map.items():
        first_filiere = next((i.get("filiere") for i in items if i.get("filiere")), "") or "Non renseignée"
        first_code = next((i.get("code_filiere") for i in items if i.get("code_filiere")), "")
        first_annee = next((i.get("annee") for i in items if i.get("annee")), "") or "2025"
        motif_lib = items[0].get("motif_libelle", motif_id)
        series_resume = listing([i.get("ancienne_serie") for i in items if i.get("ancienne_serie")], True)
        groups.append({
            "group_key": f"{filiere_key}|{motif_id}|{date_ed_fr}",
            "filiere": first_filiere,
            "code_filiere": first_code,
            "annee": first_annee,
            "date_edition": date_ed_fr,
            "series_resume": series_resume,
            "motif_id": motif_id,
            "motif_libelle": motif_lib,
            "ml_methode": items[0].get("ml_methode", "exact"),
            "ml_confiance": items[0].get("ml_confiance", 1.0),
            "coherent_word": all(bool(i.get("coherent_word")) for i in items),
            "word_statut": items[0].get("word_statut", "Cohérent (modèle Word officiel)"),
            "count": len(items),
            "diplomas": items,
        })

    return jsonify({
        "import_id": imp_record["import_id"],
        "filename": f.filename,
        "sheet": parsed.get("sheet", ""),
        "mapping": parsed.get("mapping", {}),
        "colonnes_manquantes": parsed.get("colonnes_manquantes", []),
        "quality_summary": dict(q_counts),
        "total": len(enriched_rows),
        "columns_detected": list((parsed.get("mapping") or {}).keys()),
        "groups": groups,
        "rows": enriched_rows,
    })


def _parse_date_pv(raw: str) -> date:
    raw = (raw or "").strip()
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return datetime.now().date()


def _sanitize_diplomas_for_pv(diplomas: list[dict]) -> list[dict]:
    """Assure que chaque diplôme d'un groupe fusionné a des valeurs cohérentes pour la génération."""
    if not diplomas:
        return []
    canon_filiere = next((d.get("filiere") for d in diplomas if d.get("filiere")), "") or "Filière non renseignée"
    canon_code = next((d.get("code_filiere") for d in diplomas if d.get("code_filiere")), "")
    canon_annee = next((d.get("annee") for d in diplomas if d.get("annee")), "") or "2025"
    canon_option = next((d.get("option") for d in diplomas if d.get("option")), "") or "N/A"
    canon_jury = next((d.get("date_jury") for d in diplomas if d.get("date_jury")), "") or "N/A"
    canon_session = next((d.get("session") for d in diplomas if d.get("session")), "") or "N/A"

    sanitized = []
    seen_old = set()
    seen_new = set()
    for idx, d in enumerate(diplomas, start=1):
        item = dict(d)
        old_s = str(item.get("ancienne_serie") or item.get("serie") or f"SERIE_{idx}").strip()
        if old_s in seen_old:
            old_s = f"{old_s}_{idx}"
        seen_old.add(old_s)
        item["ancienne_serie"] = old_s

        new_s = str(item.get("nouvelle_serie") or old_s).strip()
        if new_s in seen_new:
            new_s = f"{new_s}_{idx}"
        seen_new.add(new_s)
        item["nouvelle_serie"] = new_s

        if not item.get("ancien_diplome"):
            item["ancien_diplome"] = item.get("diplome") or f"DIP_{idx}"
        item["filiere"] = canon_filiere
        item["code_filiere"] = canon_code
        item["annee"] = canon_annee
        item["option"] = item.get("option") or canon_option
        item["date_jury"] = item.get("date_jury") or canon_jury
        item["session"] = item.get("session") or canon_session
        sanitized.append(item)
    return sanitized


@app.post("/api/pv/generate")
def generate_pv():
    data = request.get_json(silent=True) or {}
    diplomas = _sanitize_diplomas_for_pv(data.get("diplomas") or [])
    motif_id = data.get("motif_id") or (diplomas[0].get("motif_id") if diplomas else "MOTIF_001")
    pv_type = data.get("type_pv") or "both"  # 'annulation', 'reimpression', 'both'
    excel_date = next((d.get("date_edition") for d in diplomas if d.get("date_edition")), "")
    date_edition = data.get("date_edition") or excel_date or datetime.now().strftime("%d/%m/%Y")
    ville = data.get("ville") or os.getenv("PV_VILLE", "Salé")

    if not diplomas:
        return jsonify({"error": "Aucun diplôme fourni pour générer le PV."}), 400

    date_pv_obj = _parse_date_pv(date_edition)
    results = {}

    types_to_build = ["annulation", "reimpression"] if pv_type == "both" else [pv_type]
    for t in types_to_build:
        motif_obj, structure_obj = _get_motif_and_structure(motif_id, t)
        built_res = build_pv_content(
            t,
            diplomas,
            motif_obj,
            structure_obj,
            {"date_pv": date_pv_obj, "ville": ville},
        )
        if built_res.get("erreurs"):
            return jsonify({"error": " | ".join(built_res["erreurs"])}), 400
        contenu = built_res.get("contenu", {})
        pv_id = str(uuid.uuid4())
        owner = (request.headers.get("X-User") or data.get("username") or "anonyme").strip().lower()
        doc = {
            "pv_id": pv_id,
            "owner": owner,
            "reference": f"PV-{pv_id[:8].upper()}",
            "type_pv": t,
            "motif_id": motif_id,
            "filiere": diplomas[0].get("filiere", ""),
            "annee": diplomas[0].get("annee", ""),
            "date_edition": date_edition,
            "ville": ville,
            "count": len(diplomas),
            "series_anciennes": [d.get("ancienne_serie") for d in diplomas],
            "contenu": contenu,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        _MEMORY_PVS.insert(0, doc)
        db = _get_mongo_db()
        if db is not None:
            try:
                db["pv_generes"].insert_one({**doc})
            except Exception as exc:
                app.logger.warning("Erreur écriture MongoDB Atlas (pv_generes) : %s", exc)
        results[t] = {"pv_id": pv_id, **contenu}

    return jsonify({"status": "ok", "pvs": results})


@app.post("/api/pv/download")
def download_pv():
    data = request.get_json(silent=True) or {}
    diplomas = _sanitize_diplomas_for_pv(data.get("diplomas") or [])
    motif_id = data.get("motif_id") or (diplomas[0].get("motif_id") if diplomas else "MOTIF_001")
    pv_type = data.get("type_pv") or "both"
    excel_date = next((d.get("date_edition") for d in diplomas if d.get("date_edition")), "")
    date_edition = data.get("date_edition") or excel_date or datetime.now().strftime("%d/%m/%Y")
    ville = data.get("ville") or os.getenv("PV_VILLE", "Salé")

    if not diplomas:
        return jsonify({"error": "Aucun diplôme fourni."}), 400

    owner = (request.headers.get("X-User") or data.get("username") or "anonyme").strip().lower()
    _mark_user_activity(owner, is_online=True)
    pv_log_doc = {
        "owner": owner,
        "type_pv": pv_type,
        "pv_count": 2 if pv_type == "both" else 1,
        "motif_id": motif_id,
        "filiere": diplomas[0].get("filiere", ""),
        "series_count": len(diplomas),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _MEMORY_PV_LOGS.insert(0, pv_log_doc)
    db = _get_mongo_db()
    if db is not None:
        try:
            db["pv_logs"].insert_one({**pv_log_doc})
        except Exception:
            pass

    date_pv_obj = _parse_date_pv(date_edition)

    if pv_type in ("annulation", "reimpression"):
        custom_content = data.get("custom_content")
        if custom_content and isinstance(custom_content, dict):
            contenu = custom_content
        else:
            motif_obj, structure_obj = _get_motif_and_structure(motif_id, pv_type)
            built_res = build_pv_content(
                pv_type,
                diplomas,
                motif_obj,
                structure_obj,
                {"date_pv": date_pv_obj, "ville": ville},
            )
            contenu = built_res.get("contenu", {})
        docx_bytes = render_docx(contenu)
        filename = f"PV_{pv_type}_{motif_id}.docx"
        return send_file(
            io.BytesIO(docx_bytes),
            mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            as_attachment=True,
            download_name=filename,
        )

    # Sinon ZIP contenant Annulation + Réimpression
    custom_pvs = data.get("custom_pvs") or {}
    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for t in ("annulation", "reimpression"):
            if isinstance(custom_pvs.get(t), dict):
                contenu = custom_pvs[t]
            else:
                motif_obj, structure_obj = _get_motif_and_structure(motif_id, t)
                built_res = build_pv_content(
                    t,
                    diplomas,
                    motif_obj,
                    structure_obj,
                    {"date_pv": date_pv_obj, "ville": ville},
                )
                contenu = built_res.get("contenu", {})
            docx_bytes = render_docx(contenu)
            zf.writestr(f"PV_{t}_{motif_id}.docx", docx_bytes)
    zip_buf.seek(0)
    return send_file(
        zip_buf,
        mimetype="application/zip",
        as_attachment=True,
        download_name=f"PV_{motif_id}.zip",
    )


@app.get("/api/stats")
def get_stats():
    req_user = (request.headers.get("X-User") or request.args.get("user") or "").strip().lower()
    show_all = request.args.get("all") == "1"
    q = {} if (show_all or not req_user) else {"owner": req_user}

    db = _get_mongo_db()
    if db is not None:
        try:
            diplomas = list(db["diplomas"].find(q, {"_id": 0}))
            pvs = list(db["pv_generes"].find(q, {"_id": 0}))
            imports = list(db["imports"].find(q, {"_id": 0}).sort("created_at", -1).limit(10))
        except Exception:
            diplomas = [d for d in _MEMORY_DIPLOMAS if show_all or not req_user or (d.get("owner") or "").lower() == req_user]
            pvs = [p for p in _MEMORY_PVS if show_all or not req_user or (p.get("owner") or "").lower() == req_user]
            imports = [i for i in _MEMORY_IMPORTS if show_all or not req_user or (i.get("owner") or "").lower() == req_user][:10]
    else:
        diplomas = [d for d in _MEMORY_DIPLOMAS if show_all or not req_user or (d.get("owner") or "").lower() == req_user]
        pvs = [p for p in _MEMORY_PVS if show_all or not req_user or (p.get("owner") or "").lower() == req_user]
        imports = [i for i in _MEMORY_IMPORTS if show_all or not req_user or (i.get("owner") or "").lower() == req_user][:10]

    by_filiere = Counter(d.get("filiere") or "Non renseignée" for d in diplomas)
    by_type = Counter(p.get("type_pv") or "annulation" for p in pvs)
    by_motif = Counter(d.get("motif_libelle") or d.get("motif_id") or "Inconnu" for d in diplomas)
    by_quality = Counter(d.get("qualite_statut") or "A_VERIFIER" for d in diplomas)

    auto_count = sum(1 for d in diplomas if d.get("ml_methode") == "exact" or float(d.get("ml_confiance") or 0) >= 0.7)
    a_verifier = sum(1 for d in diplomas if d.get("ml_methode") != "exact" and float(d.get("ml_confiance") or 0) < 0.7)

    return jsonify({
        "total_diplomas": len(diplomas),
        "total_pvs": len(pvs),
        "pv_annulation": by_type.get("annulation", 0),
        "pv_reimpression": by_type.get("reimpression", 0),
        "motifs_a_verifier": a_verifier,
        "taux_auto": round((auto_count / len(diplomas)) * 100) if diplomas else 0,
        "traitements_count": len(imports),
        "recent_imports": imports,
        "pv_par_filiere": [{"name": k, "count": v} for k, v in by_filiere.most_common(10)],
        "types_pv": [{"name": k, "count": v} for k, v in by_type.items()],
        "motifs_frequents": [{"name": k, "count": v} for k, v in by_motif.most_common(10)],
        "qualite_donnees": [{"name": k, "count": v} for k, v in by_quality.items()],
    })


@app.get("/api/history")
def get_history():
    req_user = (request.headers.get("X-User") or request.args.get("user") or "").strip().lower()
    show_all = request.args.get("all") == "1"
    db = _get_mongo_db()
    if db is not None:
        try:
            q = {} if (show_all or not req_user) else {"owner": req_user}
            imports = list(db["imports"].find(q, {"_id": 0}).sort("created_at", -1).limit(50))
            pvs = list(db["pv_generes"].find(q, {"_id": 0}).sort("created_at", -1).limit(50))
            return jsonify({"imports": imports, "pvs": pvs})
        except Exception:
            pass
    if show_all or not req_user:
        return jsonify({"imports": _MEMORY_IMPORTS[:50], "pvs": _MEMORY_PVS[:50]})
    return jsonify({
        "imports": [i for i in _MEMORY_IMPORTS if (i.get("owner") or "").lower() == req_user][:50],
        "pvs": [p for p in _MEMORY_PVS if (p.get("owner") or "").lower() == req_user][:50],
    })


@app.get("/api/pvs")
def list_pvs():
    req_user = (request.headers.get("X-User") or request.args.get("user") or "").strip().lower()
    if not req_user:
        return jsonify({"pvs": _MEMORY_PVS[:50]})
    return jsonify({
        "pvs": [p for p in _MEMORY_PVS if (p.get("owner") or "").lower() == req_user][:50]
    })


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    app.run(host="0.0.0.0", port=port, debug=True, use_reloader=False)

"""Sauvegarde logique : exporte chaque collection en JSON Lines (un fichier par collection).
Atlas M0 (gratuit) n'a PAS de sauvegarde automatique : planifiez ce script (ou passez à un cluster M10+).
Les mots de passe hachés ne sont pas exportés. Les fichiers contiennent des données personnelles : stockez-les chiffrés.
Usage : python backend/scripts/backup_export.py --out sauvegardes/2026-12-03"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

COLLECTIONS = ("diplomas", "motifs", "pv_templates", "pv_generes", "imports", "users", "audit_logs")


def dump_collections(db, out_dir) -> dict:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    counts = {}
    for name in COLLECTIONS:
        n = 0
        with (out / f"{name}.jsonl").open("w", encoding="utf-8") as fh:
            for doc in db[name].find({}):
                doc.pop("password_hash", None)
                fh.write(json.dumps(doc, ensure_ascii=False, default=str) + "\n")
                n += 1
        counts[name] = n
    return counts


if __name__ == "__main__":
    from app.database.connection import get_db
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    print(dump_collections(get_db(), ap.parse_args().out))

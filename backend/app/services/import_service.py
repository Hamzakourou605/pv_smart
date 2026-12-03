from app.models import Diploma, ImportRecord
from app.models.base import now

from . import audit, diplomas_service, importer, quality
from .motif_library import MotifIndex


class ImportRuleError(ValueError):
    pass


def _index(repos):
    return MotifIndex([{"id": m["_id"], "libelle_original": m["libelle_original"]} for m in repos.motifs.find({})])


def preview(repos, user, filename, data, mapping=None):
    """Analyse + rapport. RIEN n'est inséré dans `diplomas` à ce stade."""
    parsed = importer.parse(data, filename, _index(repos), mapping)
    existing = repos.diplomas.all_series()
    rapport = importer.build_report(parsed, existing)
    ctx_docs = repos.diplomas.find({}) + parsed["rows"]
    ctx = quality.build_context(ctx_docs)
    counts = {}
    for r in parsed["rows"]:
        res = quality.evaluate(r, ctx)
        r["qualite"] = res
        counts[res["statut"]] = counts.get(res["statut"], 0) + 1
    rapport["qualite"] = counts
    rec = ImportRecord(filename=filename, sheet=parsed["sheet"], mapping=parsed["mapping"], rapport=rapport,
                       rows=parsed["rows"], cree_par=user["email"]).to_mongo()
    repos.imports.insert(rec)
    audit.log(repos, user, "import.apercu", "import", rec["_id"], {"fichier": filename, "lignes": rapport["total"]})
    return {"import_id": rec["_id"], "filename": filename, "sheet": parsed["sheet"], "mapping": parsed["mapping"],
            "headers": parsed["headers"], "rapport": rapport, "apercu": parsed["rows"][:50]}


def confirm(repos, user, import_id, on_conflict="ignorer"):
    """Insertion après confirmation. `on_conflict` : 'ignorer' (défaut, rien n'est écrasé) | 'mettre_a_jour'."""
    rec = repos.imports.get(import_id)
    if not rec:
        raise ImportRuleError("Import introuvable.")
    if rec["statut"] != "apercu":
        raise ImportRuleError("Cet import a déjà été traité.")
    if on_conflict not in ("ignorer", "mettre_a_jour"):
        raise ImportRuleError("Option de conflit invalide.")
    existing = repos.diplomas.by_series([r["ancienne_serie"] for r in rec["rows"]])
    inserted = updated = skipped = 0
    seen, to_insert = set(), []
    for r in rec["rows"]:
        s = r["ancienne_serie"]
        if s in seen:
            skipped += 1  # doublon dans le fichier : seule la 1re occurrence est retenue
            continue
        seen.add(s)
        fields = {k: v for k, v in r.items() if k != "qualite"}
        fields["import_id"] = import_id
        if s in existing:
            if on_conflict == "mettre_a_jour":
                fields.pop("source_row", None)
                fields["modifie_le"] = now()
                repos.diplomas.set(existing[s]["_id"], fields)
                updated += 1
            else:
                skipped += 1
            continue
        to_insert.append(Diploma(**fields).to_mongo())
    repos.diplomas.insert_many(to_insert)
    inserted = len(to_insert)
    diplomas_service.recompute_quality(repos)
    resultat = {"inseres": inserted, "mis_a_jour": updated, "ignores": skipped}
    repos.imports.set(import_id, {"statut": "confirme", "resultat": resultat, "rows": []})
    audit.log(repos, user, "import.confirmer", "import", import_id, dict(resultat, conflit=on_conflict))
    return resultat

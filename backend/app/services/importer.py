"""Import Excel : détection des colonnes, normalisation, rapport. Aucune écriture en base ici."""
import datetime as dt
import io
import re
from collections import Counter

from openpyxl import load_workbook

from . import gender
from .text import norm

MAX_BYTES = 10 * 1024 * 1024
MAX_ROWS = 5000

FIELDS = {  # champ -> alias de titres (normalisés)
    "ancienne_serie": ["ancien n de serie"],
    "nouvelle_serie": ["nouveau n de serie"],
    "ancien_diplome": ["ancien n diplome"],
    "nouveau_diplome": ["nouveau n diplome"],
    "nom": ["nom"],
    "prenom": ["prenom"],
    "filiere": ["filiere"],
    "code_filiere": ["filiere agresso", "filiere agresse", "code filiere"],
    "option": ["option"],
    "date_jury": ["date de jury", "date du jury"],
    "session": ["session"],
    "annee": ["annee de diplomation", "annee"],
    "motif": ["motif"],
    "date_edition": ["date d edition diplome errone", "date d edition diplome erronee", "date edition diplome errone", "date d edition diplome", "date d edition", "date edition"],
    "observations": ["observations"],
    "genre": ["sexe", "genre"],
}
REQUIRED = ["ancienne_serie", "ancien_diplome", "filiere", "annee", "motif"]


class ImportError_(ValueError):
    pass


def check_file(filename: str, data: bytes):
    if not filename.lower().endswith((".xlsx", ".xlsm")):
        raise ImportError_("Format non supporté : fichier .xlsx attendu.")
    if len(data) > MAX_BYTES:
        raise ImportError_("Fichier trop volumineux (10 Mo maximum).")
    if data[:2] != b"PK":
        raise ImportError_("Le contenu ne correspond pas à un classeur Excel valide.")


def _s(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = str(v).strip()
    return "" if s == "-" else s


def _date(v):
    """-> (iso | '', erreur | None)"""
    if v in (None, ""):
        return "", None
    if isinstance(v, dt.datetime):
        return v.date().isoformat(), None
    if isinstance(v, dt.date):
        return v.isoformat(), None
    if isinstance(v, (int, float)) and v > 20000:
        try:
            base = dt.date(1899, 12, 30)
            return (base + dt.timedelta(days=int(v))).isoformat(), None
        except Exception:
            pass
    s = str(v).strip()
    token = s.split()[0] if " " in s else s
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y", "%d.%m.%Y", "%d/%m/%y"):
        try:
            return dt.datetime.strptime(token, fmt).date().isoformat(), None
        except ValueError:
            pass
    return "", f"Date illisible : « {s} »"


def detect(wb, mapping_override=None):
    for ws in wb.worksheets:
        for i, row in enumerate(ws.iter_rows(min_row=1, max_row=15, values_only=True), start=1):
            names = [norm(c) for c in row]
            if "ancien n de serie" in names or (mapping_override and mapping_override.get("ancienne_serie")):
                headers = [str(c).strip() if c is not None else "" for c in row]
                mapping = {}
                for field, aliases in FIELDS.items():
                    for a in aliases:
                        if a in names:
                            mapping[field] = names.index(a)  # 1re occurrence (« Observations » existe 2 fois)
                            break
                if "date_edition" not in mapping:
                    for idx, n in enumerate(names):
                        if "date" in n and "edition" in n:
                            mapping["date_edition"] = idx
                            break
                for field, header in (mapping_override or {}).items():
                    if header in headers:
                        mapping[field] = headers.index(header)
                return ws, i, headers, mapping
    raise ImportError_("Colonne « Ancien N° de Série » introuvable : indiquez la correspondance des colonnes.")


def parse(data: bytes, filename: str, motif_index, mapping_override=None):
    check_file(filename, data)
    try:
        wb = load_workbook(io.BytesIO(data), data_only=True, read_only=True)  # data_only : aucune formule exécutée
    except Exception as e:
        raise ImportError_("Fichier Excel illisible.") from e
    ws, hrow, headers, mapping = detect(wb, mapping_override)
    rows, anomalies_import = [], []
    for rnum, r in enumerate(ws.iter_rows(min_row=hrow + 1, values_only=True), start=hrow + 1):
        if len(rows) >= MAX_ROWS:
            raise ImportError_(f"Trop de lignes (maximum {MAX_ROWS}).")

        def g(k):
            i = mapping.get(k)
            return r[i] if i is not None and i < len(r) else None

        raw_serie = g("ancienne_serie")
        serie = _s(raw_serie)
        if not serie:
            continue
        prenom, filiere = _s(g("prenom")), _s(g("filiere"))
        if "test" in (norm(prenom), norm(filiere)):
            continue  # lignes de test du classeur source
        nouvelle = _s(g("nouvelle_serie"))
        if norm(nouvelle) == "test":
            nouvelle = ""
        notes = []
        if isinstance(raw_serie, (int, float)):
            notes.append("Série saisie comme nombre : zéros initiaux éventuellement perdus.")
        d_ed, e1 = _date(g("date_edition"))
        d_jury, e2 = _date(g("date_jury"))
        notes += [e for e in (e1, e2) if e]
        motif = _s(g("motif"))
        sx = gender.from_value(g("genre")) if "genre" in mapping else None
        genre_source = "excel" if sx else "deduit"
        sx = sx or gender.guess(prenom)
        annee = _s(g("annee"))
        rows.append({
            "source_row": rnum,
            "ancienne_serie": serie,
            "nouvelle_serie": nouvelle,
            "ancien_diplome": _s(g("ancien_diplome")),
            "nouveau_diplome": _s(g("nouveau_diplome")),
            "nom": _s(g("nom")),
            "prenom": prenom,
            "genre": sx or "",
            "genre_source": genre_source if sx else "inconnu",
            "filiere": filiere,
            "code_filiere": _s(g("code_filiere")),
            "option": _s(g("option")),
            "date_jury": d_jury,
            "session": _s(g("session")),
            "annee": annee if annee.isdigit() else "",
            "motif_original": motif,
            "motif_id": motif_index.match(motif),
            "date_edition": d_ed,
            "observations": _s(g("observations")),
            "pv_existant": norm(_s(g("observations"))).startswith("ok avec pv"),
            "notes_import": notes,
        })
    wb.close()
    missing = [f for f in REQUIRED if f not in mapping]
    return {
        "filename": filename, "sheet": ws.title, "headers": headers,
        "mapping": {f: headers[i] for f, i in mapping.items()},
        "colonnes_manquantes": missing, "rows": rows,
    }


def build_report(parsed, existing_series=()):
    rows = parsed["rows"]
    cnt = Counter(r["ancienne_serie"] for r in rows)
    dup_file = sorted(k for k, v in cnt.items() if v > 1)
    existing = set(existing_series)
    conflits = sorted(s for s in cnt if s in existing)
    inconnus = Counter(r["motif_original"] for r in rows if r["motif_original"] and not r["motif_id"])
    return {
        "total": len(rows),
        "doublons_dans_fichier": dup_file,
        "deja_en_base": conflits,
        "nouvelles_lignes": len([s for s in cnt if s not in existing]),
        "sans_motif": sum(1 for r in rows if not r["motif_original"]),
        "motifs_inconnus": dict(inconnus),
        "sans_nouvelle_serie": sum(1 for r in rows if not r["nouvelle_serie"]),
        "colonnes_manquantes": parsed["colonnes_manquantes"],
    }

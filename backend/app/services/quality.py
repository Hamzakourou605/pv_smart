"""Data Quality : règles déterministes et explicables. Aucune décision automatique d'annulation."""
import datetime as dt
import re
from collections import Counter, defaultdict

from .text import norm

VALIDE, A_VERIFIER, INCOMPLET, INCOHERENT = "VALIDE", "A_VERIFIER", "INCOMPLET", "INCOHERENT"
ORDER = {VALIDE: 0, A_VERIFIER: 1, INCOMPLET: 2, INCOHERENT: 3}

MESSAGES = {
    "SERIE_ANCIENNE_MANQUANTE": "Ancienne série manquante.",
    "NOUVELLE_SERIE_MANQUANTE": "Nouvelle série manquante (obligatoire pour un PV de réimpression).",
    "ANCIEN_DIPLOME_MANQUANT": "Ancien numéro de diplôme manquant.",
    "FILIERE_MANQUANTE": "Filière manquante.",
    "ANNEE_MANQUANTE": "Année de diplomation manquante.",
    "MOTIF_MANQUANT": "Motif manquant.",
    "MOTIF_INCONNU": "Motif absent de la bibliothèque des 39 motifs.",
    "DATE_MANQUANTE": "Date d'édition du diplôme erroné manquante.",
    "SERIE_ANCIENNE_DOUBLON": "Ancienne série présente plusieurs fois.",
    "SERIE_NOUVELLE_DOUBLON": "Nouvelle série utilisée pour plusieurs diplômes.",
    "SERIE_IDENTIQUE": "Nouvelle série identique à l'ancienne série.",
    "DIPLOME_PREFIXE": "Le préfixe du numéro de diplôme ne correspond pas aux autres diplômes de la filière.",
    "DIPLOME_MODIFIE": "Le nouveau numéro de diplôme diffère de l'ancien (hors suffixe) : à vérifier.",
    "FILIERE_LIBELLES": "Plusieurs intitulés de filière pour le même code : à harmoniser.",
    "FILIERE_CODES": "Plusieurs codes pour le même intitulé de filière.",
    "ANNEE_DATE_JURY": "L'année de diplomation ne correspond pas à l'année de la date de jury.",
    "DATE_EDITION_AVANT_JURY": "La date d'édition précède la date du jury.",
    "NOTE_IMPORT": "",
}
# niveau : sévérité de l'anomalie -> statut du dossier
LEVEL = {
    "SERIE_ANCIENNE_MANQUANTE": INCOMPLET, "NOUVELLE_SERIE_MANQUANTE": INCOMPLET, "ANCIEN_DIPLOME_MANQUANT": INCOMPLET,
    "FILIERE_MANQUANTE": INCOMPLET, "ANNEE_MANQUANTE": INCOMPLET, "MOTIF_MANQUANT": INCOMPLET,
    "MOTIF_INCONNU": A_VERIFIER, "DATE_MANQUANTE": A_VERIFIER,
    "SERIE_ANCIENNE_DOUBLON": INCOHERENT, "SERIE_NOUVELLE_DOUBLON": INCOHERENT, "SERIE_IDENTIQUE": INCOHERENT,
    "DIPLOME_PREFIXE": A_VERIFIER, "DIPLOME_MODIFIE": A_VERIFIER, "FILIERE_LIBELLES": A_VERIFIER,
    "FILIERE_CODES": A_VERIFIER, "ANNEE_DATE_JURY": A_VERIFIER, "DATE_EDITION_AVANT_JURY": INCOHERENT,
    "NOTE_IMPORT": A_VERIFIER,
}


def _prefix(num):
    m = re.match(r"^(.*?)\d+[A-Za-z]*$", num or "")
    return m.group(1) if m else None


def _base_num(num):  # 0203.158C -> 0203.158
    return re.sub(r"[A-Za-z]+$", "", num or "")


def build_context(diplomas):
    """Statistiques sur l'ensemble des diplômes (base + import en cours)."""
    anc = Counter(d.get("ancienne_serie") for d in diplomas if d.get("ancienne_serie"))
    nou = Counter(d.get("nouvelle_serie") for d in diplomas if d.get("nouvelle_serie"))
    pref, labels, codes = defaultdict(Counter), defaultdict(set), defaultdict(set)
    for d in diplomas:
        key = d.get("code_filiere") or norm(d.get("filiere"))
        p = _prefix(d.get("ancien_diplome"))
        if key and p is not None:
            pref[key][p] += 1
        if d.get("code_filiere") and d.get("filiere"):
            labels[d["code_filiere"]].add(d["filiere"].strip())
            codes[norm(d["filiere"])].add(d["code_filiere"])
    majority = {k: c.most_common(1)[0][0] for k, c in pref.items() if sum(c.values()) >= 3}
    return {"anc": anc, "nou": nou, "majority": majority, "labels": labels, "codes": codes}


def evaluate(d, ctx):
    """-> {'statut': ..., 'anomalies': [{code, niveau, message}]}"""
    codes = []
    add = codes.append
    if not d.get("ancienne_serie"):
        add("SERIE_ANCIENNE_MANQUANTE")
    elif ctx["anc"][d["ancienne_serie"]] > 1:
        add("SERIE_ANCIENNE_DOUBLON")
    ns = d.get("nouvelle_serie")
    if not ns:
        add("NOUVELLE_SERIE_MANQUANTE")
    else:
        if ctx["nou"][ns] > 1:
            add("SERIE_NOUVELLE_DOUBLON")
        if ns == d.get("ancienne_serie"):
            add("SERIE_IDENTIQUE")
    if not d.get("ancien_diplome"):
        add("ANCIEN_DIPLOME_MANQUANT")
    if not d.get("filiere"):
        add("FILIERE_MANQUANTE")
    if not d.get("annee"):
        add("ANNEE_MANQUANTE")
    if not d.get("motif_original"):
        add("MOTIF_MANQUANT")
    elif not d.get("motif_id"):
        add("MOTIF_INCONNU")
    if not d.get("date_edition"):
        add("DATE_MANQUANTE")
    key = d.get("code_filiere") or norm(d.get("filiere"))
    pref, maj = _prefix(d.get("ancien_diplome")), ctx["majority"].get(key)
    if maj is not None and pref is not None and pref != maj:
        add("DIPLOME_PREFIXE")
    nd, od = d.get("nouveau_diplome"), d.get("ancien_diplome")
    if nd and od and _base_num(nd) != _base_num(od):
        add("DIPLOME_MODIFIE")
    if d.get("code_filiere") and len(ctx["labels"].get(d["code_filiere"], ())) > 1:
        add("FILIERE_LIBELLES")
    if d.get("filiere") and len(ctx["codes"].get(norm(d["filiere"]), ())) > 1:
        add("FILIERE_CODES")
    try:
        if d.get("annee") and d.get("date_jury") and int(d["annee"]) != dt.date.fromisoformat(d["date_jury"]).year:
            add("ANNEE_DATE_JURY")
        if d.get("date_edition") and d.get("date_jury") and d["date_edition"] < d["date_jury"]:
            add("DATE_EDITION_AVANT_JURY")
    except ValueError:
        pass
    anomalies = [{"code": c, "niveau": LEVEL[c], "message": MESSAGES[c]} for c in codes]
    anomalies += [{"code": "NOTE_IMPORT", "niveau": A_VERIFIER, "message": n} for n in d.get("notes_import", [])]
    statut = max((a["niveau"] for a in anomalies), key=ORDER.get, default=VALIDE)
    return {"statut": statut, "anomalies": anomalies}


def evaluate_all(diplomas):
    ctx = build_context(diplomas)
    return [evaluate(d, ctx) for d in diplomas]

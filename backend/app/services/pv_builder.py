"""Moteur de rédaction des PV : regroupement, variables, accords singulier/pluriel, contrôles."""
import datetime as dt
from collections import OrderedDict

from .text import TemplateError, covered_tokens, date_fr, listing, norm, render

ALLOWED_VARS = {
    "SERIE_ANCIENNE", "SERIES_ANCIENNES", "SERIES_NOUVELLES", "NUMEROS_DIPLOMES", "NOUVEAUX_NUMEROS_DIPLOMES",
    "FILIERE", "FILIERE_TXT", "CODE_FILIERE", "PROGRAMME", "ANNEE", "SESSION", "DATE_JURY", "DATE_EDITION",
    "PROMOTION", "ACTION_CORRECTION", "LE_LAUREAT", "DU_LAUREAT", "LAUREAT", "VILLE", "DATE_PV",
}
OPTION_CATEGORIES = {"Erreur_filiere_option"}  # exige la même option au sein d'un groupe


# ───────────── regroupement ─────────────
def group_key(d, motif):
    key = [d.get("motif_id") or "", d.get("code_filiere") or norm(d.get("filiere")), norm(d.get("filiere")),
           d.get("annee") or ""]
    if motif and motif.get("categorie") in OPTION_CATEGORIES:
        key.append(norm(d.get("option")))
    return tuple(key)


def suggest_groups(diplomas, motifs_by_id):
    """Groupes compatibles : même motif, même filière/programme, même année (+ même option si motif d'option)."""
    groups = OrderedDict()
    for d in diplomas:
        groups.setdefault(group_key(d, motifs_by_id.get(d.get("motif_id"))), []).append(d)
    return list(groups.values())


def incompatibilities(diplomas, motifs_by_id):
    """Raisons pour lesquelles ces diplômes NE PEUVENT PAS figurer dans le même PV."""
    reasons = []
    if len({d.get("motif_id") for d in diplomas}) > 1:
        reasons.append("Motifs différents.")
    if len({d.get("code_filiere") or norm(d.get("filiere")) for d in diplomas}) > 1 or \
            len({norm(d.get("filiere")) for d in diplomas}) > 1:
        reasons.append("Filières ou intitulés de programme différents.")
    if len({d.get("annee") for d in diplomas}) > 1:
        reasons.append("Années de diplomation différentes.")
    m = motifs_by_id.get(diplomas[0].get("motif_id")) if diplomas else None
    if m and m.get("categorie") in OPTION_CATEGORIES and len({norm(d.get("option")) for d in diplomas}) > 1:
        reasons.append("Options différentes pour un motif lié à l'option.")
    return reasons


# ───────────── variables ─────────────
def _laureat_forms(rows):
    if len(rows) == 1:
        g = rows[0].get("genre")
        if g == "F":
            return "lauréate", "la lauréate", "de la lauréate"
        if g == "M":
            return "lauréat", "le lauréat", "du lauréat"
        return "lauréat(e)", "le/la lauréat(e)", "du/de la lauréat(e)"
    genres = {r.get("genre") or "" for r in rows}
    n = "lauréates" if genres == {"F"} else "lauréat(e)s" if genres == {""} else "lauréats"
    return n, f"les {n}", f"des {n}"


def build_variables(rows, motif_reimp, params, compresser=True, pv_type="reimpression"):
    first = rows[0]
    prog = ""
    if first.get("code_filiere") and first.get("filiere"):
        prog = f"{first['filiere']} ({first['code_filiere']})"
    elif first.get("filiere"):
        prog = first["filiere"]
    promo = ""
    if first.get("annee"):
        promo = f"de la promotion {first['annee']}"
    if prog and pv_type != "annulation":
        promo = (promo + " " if promo else "") + f"du programme {prog}"
    lau, le_lau, du_lau = _laureat_forms(rows)
    date_pv = params["date_pv"]
    nouveaux_num = [r.get("nouveau_diplome") or r.get("ancien_diplome") for r in rows]
    fil = first.get("filiere", "")
    if first.get("code_filiere"):
        fil = f"{fil} ({first['code_filiere']})"
    return {
        "SERIE_ANCIENNE": rows[0].get("ancienne_serie", ""),
        "SERIES_ANCIENNES": listing([r.get("ancienne_serie") for r in rows], compresser),
        "SERIES_NOUVELLES": listing([r.get("nouvelle_serie") for r in rows], compresser),
        "NUMEROS_DIPLOMES": listing([r.get("ancien_diplome") for r in rows], compresser),
        "NOUVEAUX_NUMEROS_DIPLOMES": listing(nouveaux_num, compresser),
        "FILIERE": first.get("filiere", ""), "FILIERE_TXT": fil, "CODE_FILIERE": first.get("code_filiere", ""),
        "PROGRAMME": prog, "ANNEE": first.get("annee", ""), "SESSION": first.get("session", ""),
        "DATE_JURY": first.get("date_jury", ""), "DATE_EDITION": first.get("date_edition", ""),
        "PROMOTION": promo,
        "ACTION_CORRECTION": (motif_reimp or {}).get("action_correction") or "",
        "LAUREAT": lau, "LE_LAUREAT": le_lau, "DU_LAUREAT": du_lau,
        "VILLE": params["ville"], "DATE_PV": date_fr(date_pv),
    }


FIELD_LABELS = {"ancienne_serie": "ancienne série", "nouvelle_serie": "nouvelle série",
                "ancien_diplome": "numéro de diplôme", "filiere": "filière", "annee": "année de diplomation",
                "date_jury": "date du jury", "session": "session"}


def required_missing(rows, champs):
    out = []
    for r in rows:
        for c in champs:
            if not str(r.get(c) or "").strip():
                out.append(f"{FIELD_LABELS.get(c, c)} manquant(e) pour la série {r.get('ancienne_serie') or '?'}")
    return out


# ───────────── contenu d'un PV ─────────────
def build_content(pv_type, rows, motif, structure, params, compresser=True):
    """Retourne {'contenu', 'erreurs', 'avertissements', 'validation_requise', 'texte_modele'}.
    `erreurs` = bloquantes (aucune génération). Rien n'est inventé : tout champ manquant bloque."""
    erreurs, avert = [], []
    if not rows:
        return {"erreurs": ["Aucun diplôme sélectionné."]}
    if not motif:
        return {"erreurs": ["Motif inconnu : sélectionnez un motif de la bibliothèque."]}
    erreurs += incompatibilities(rows, {motif["id"]: motif})
    block = motif[pv_type]
    erreurs += required_missing(rows, block["champs_obligatoires"])
    sing = len(rows) == 1
    if len({r.get("ancienne_serie") for r in rows}) != len(rows):
        erreurs.append("Une même ancienne série apparaît plusieurs fois.")
    if pv_type == "reimpression":
        ns = [r.get("nouvelle_serie") for r in rows if r.get("nouvelle_serie")]
        if len(set(ns)) != len(ns):
            erreurs.append("Une même nouvelle série est attribuée à plusieurs diplômes.")
    bad = [r for r in rows if r.get("qualite", {}).get("statut") == "INCOHERENT"]
    if bad:
        avert.append(f"{len(bad)} diplôme(s) au statut INCOHÉRENT : confirmation explicite requise.")
    if any(r.get("genre_source") in ("deduit", "inconnu") or not r.get("genre") for r in rows) and pv_type == "reimpression":
        avert.append("Genre (lauréat/lauréate) déduit du prénom ou inconnu : à confirmer.")
    if erreurs:
        return {"erreurs": erreurs, "avertissements": avert}

    v = build_variables(rows, block, params, compresser, pv_type=pv_type)
    if pv_type == "reimpression" and not block.get("action_correction"):
        v["ACTION_CORRECTION"] = ""
    suffix = "singulier" if sing else "pluriel"
    try:
        corps = render(block[f"texte_{suffix}"], v)
        entete = [render(t, v) for t in structure[f"entete_{suffix}"]]
        body = [corps]
        if pv_type == "reimpression":
            key = "cloture_avec_correction" if block.get("action_correction") else "cloture_sans_correction"
            body.append(render(structure[f"{key}_{suffix}"], v))
            changed = any((r.get("nouveau_diplome") or r.get("ancien_diplome")) != r.get("ancien_diplome") for r in rows)
            body.append(render(structure[f"diplome_{'modifie' if changed else 'inchange'}_{suffix}"], v))
        contenu = {
            "titre": structure[f"titre_{suffix}"], "entete": entete, "corps": body,
            "ligne_date": render(structure["formule_date"], v), "signataires": structure["signataires"],
        }
    except TemplateError as e:
        return {"erreurs": [str(e)]}
    return {
        "contenu": contenu, "erreurs": [], "avertissements": avert,
        "validation_requise": bool(block.get("validation_requise")),
        "modele_valide": bool(block.get("valide", not block.get("validation_requise"))),
        "series_anciennes": [r["ancienne_serie"] for r in rows],
        "series_nouvelles": [r["nouvelle_serie"] for r in rows if r.get("nouvelle_serie")] if pv_type == "reimpression" else [],
        "numeros_diplomes": [r.get("ancien_diplome") for r in rows],
        "incoherents": bool(bad),
    }


def check_override(corps_override, series):
    """Un texte modifié à la main doit contenir toutes les séries du PV."""
    couvert = covered_tokens(" ".join(corps_override))
    return [f"La série {s} a disparu du texte modifié." for s in series if s not in couvert]

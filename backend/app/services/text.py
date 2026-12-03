"""Utilitaires de texte : normalisation, séries, dates, grammaire."""
import datetime as dt
import re
import unicodedata

MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
        "août", "septembre", "octobre", "novembre", "décembre"]


def norm(s) -> str:
    """minuscule, sans accents, apostrophes/ponctuation -> espace (sert UNIQUEMENT aux comparaisons)."""
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def date_fr(d: dt.date) -> str:
    return f"{d.day} {MOIS[d.month - 1]} {d.year}"


def _split(token):
    m = re.match(r"^(.*?)(\d+)$", token)
    return (m.group(1), int(m.group(2)), len(m.group(2))) if m else None


def natural_key(t):
    p = _split(t)
    return (0, p[0], p[1]) if p else (1, t, 0)


def compress(values, min_run=3):
    """Regroupe les suites consécutives : 0012007..0012010 -> 'de 0012007 à 0012010'."""
    seen, vals = set(), []
    for v in values:
        v = str(v).strip()
        if v and v not in seen:
            seen.add(v)
            vals.append(v)
    vals.sort(key=natural_key)
    runs, cur = [], []
    for v in vals:
        p = _split(v)
        if cur and p:
            q = _split(cur[-1])
            if q and p[0] == q[0] and p[1] == q[1] + 1 and (p[2] == q[2] or p[0] == ""):
                cur.append(v)
                continue
        if cur:
            runs.append(cur)
        cur = [v]
    if cur:
        runs.append(cur)
    out = []
    for r in runs:
        if len(r) >= min_run:
            out.append(f"de {r[0]} à {r[-1]}")
        else:
            out.extend(r)
    return out


def join_fr(items):
    items = list(items)
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " et " + items[-1]


def listing(values, compresser=True):
    vals = list(dict.fromkeys(str(v).strip() for v in values if str(v).strip()))
    if compresser:
        return join_fr(compress(vals))
    return join_fr(sorted(vals, key=natural_key))


def covered_tokens(text: str):
    """Ensemble des numéros couverts par un texte (numéros explicites + plages « de X à Y »)."""
    found = set(re.findall(r"[0-9][0-9.]*[0-9A-Za-z]?", text))
    for a, b in re.findall(r"de\s+(\S+?)\s+à\s+(\S+?)(?=[\s,.;]|$)", text):
        pa, pb = _split(a.strip(",.;")), _split(b.strip(",.;"))
        if pa and pb and pa[0] == pb[0] and 0 <= pb[1] - pa[1] < 10000:
            for n in range(pa[1], pb[1] + 1):
                found.add(f"{pa[0]}{n:0{pa[2]}d}")
    return {f.rstrip(".,") for f in found}


# ── gabarits {VARIABLE} ──
VAR_RE = re.compile(r"\{([A-Z][A-Z0-9_]*)\}")


class TemplateError(ValueError):
    pass


def placeholders(template: str):
    return set(VAR_RE.findall(template or ""))


def render(template: str, variables: dict) -> str:
    missing = [v for v in placeholders(template) if v not in variables]
    if missing:
        raise TemplateError(f"Variables inconnues : {', '.join(sorted(missing))}")
    out = VAR_RE.sub(lambda m: str(variables[m.group(1)]), template)
    out = re.sub(r"[ \t]+", " ", out)
    out = re.sub(r" ([,.])", r"\1", out)
    return out.strip()

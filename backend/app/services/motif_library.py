"""Bibliothèque des motifs : chargement JSON + rapprochement des libellés Excel."""
import json
from pathlib import Path

from .text import norm

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


def load_motifs():
    return json.loads((DATA_DIR / "motifs.json").read_text(encoding="utf-8"))


def load_structures():
    return {t: json.loads((DATA_DIR / "templates" / f"pv_{t}.json").read_text(encoding="utf-8"))
            for t in ("annulation", "reimpression")}


class MotifIndex:
    """Rapproche un libellé d'Excel d'un motif : comparaison tolérante (espaces, apostrophes, casse)
    uniquement pour l'appariement. Le libellé d'origine n'est jamais modifié."""

    def __init__(self, motifs):
        self.by_id = {m["id"]: m for m in motifs}
        self._by_norm = {norm(m["libelle_original"]): m["id"] for m in motifs}

    def match(self, libelle):
        return self._by_norm.get(norm(libelle)) if libelle else None

"""
Classificateur de motifs hybride :
  - Niveau 1 : Correspondance exacte (normalisée) dans la base de motifs.
  - Niveau 2 : Machine Learning (TF-IDF + LogisticRegression + Similarité Cosinus)
               pour proposer le motif le plus proche avec un score de confiance.
"""
from __future__ import annotations

import re
import unicodedata
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics.pairwise import cosine_similarity

from app.services.motif_library import load_motifs


def _normalize(text: str) -> str:
    text = (text or "").strip().lower()
    text = unicodedata.normalize("NFKD", text)
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


class MotifClassifier:
    """Classificateur TF-IDF + LogisticRegression + Cosine Similarity sur les 39 motifs."""

    def __init__(self, motifs: list[dict[str, Any]] | None = None) -> None:
        self.motifs = motifs if motifs is not None else load_motifs()
        self._exact_map: dict[str, dict[str, Any]] = {}
        self._by_id: dict[str, dict[str, Any]] = {}
        self._vectorizer: TfidfVectorizer | None = None
        self._clf: LogisticRegression | None = None
        self._matrix = None
        self._motif_ids: list[str] = []
        self._fit()

    def _fit(self) -> None:
        texts: list[str] = []
        labels: list[str] = []

        for m in self.motifs:
            mid = m["id"]
            self._by_id[mid] = m
            lib = m.get("libelle_original", "")
            norm_lib = _normalize(lib)
            if norm_lib:
                self._exact_map[norm_lib] = m

            cat = (m.get("categorie") or "").replace("_", " ")
            action = (m.get("reimpression") or {}).get("action_correction", "")
            ann_txt = (m.get("annulation") or {}).get("texte_singulier", "")

            # Plusieurs exemples d'entraînement par motif pour robustesse
            samples = [
                lib,
                f"{lib} {cat}",
                f"{lib} {action}",
                f"{lib} {ann_txt[:180]}",
            ]
            for s in samples:
                norm_s = _normalize(s)
                if norm_s:
                    texts.append(norm_s)
                    labels.append(mid)

            self._motif_ids.append(mid)

        if not texts:
            return

        self._vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
        X = self._vectorizer.fit_transform(texts)
        self._clf = LogisticRegression(max_iter=1000, C=5.0)
        self._clf.fit(X, labels)

        # Matrice de référence (1 vecteur par motif) pour la similarité cosinus
        ref_texts = [_normalize(m.get("libelle_original", "")) for m in self.motifs]
        self._matrix = self._vectorizer.transform(ref_texts)

    def classify(self, text: str, top_k: int = 3) -> dict[str, Any]:
        """
        Classifie un texte de motif.
        Retourne :
          - motif_id, libelle_original, methode ('exact' | 'ml_tfidf'), confiance (0..1)
          - suggestions: liste des top_k motifs les plus proches
        """
        norm = _normalize(text)
        if not norm:
            return {
                "motif_id": None,
                "libelle_original": "",
                "methode": "aucune",
                "confiance": 0.0,
                "suggestions": [],
            }

        # Niveau 1 : Correspondance exacte
        if norm in self._exact_map:
            m = self._exact_map[norm]
            return {
                "motif_id": m["id"],
                "libelle_original": m["libelle_original"],
                "methode": "exact",
                "confiance": 1.0,
                "suggestions": [
                    {
                        "motif_id": m["id"],
                        "libelle_original": m["libelle_original"],
                        "score": 1.0,
                    }
                ],
            }

        # Niveau 2 : TF-IDF + LogisticRegression + Cosine Similarity
        if self._vectorizer is None or self._clf is None or self._matrix is None:
            return {
                "motif_id": None,
                "libelle_original": "",
                "methode": "aucune",
                "confiance": 0.0,
                "suggestions": [],
            }

        vec = self._vectorizer.transform([norm])
        probs = self._clf.predict_proba(vec)[0]
        sims = cosine_similarity(vec, self._matrix)[0]

        # Score combiné : moyenne pondérée probabilité LogisticRegression + similarité cosinus
        combined: list[tuple[str, float]] = []
        classes = list(self._clf.classes_)
        for idx, m in enumerate(self.motifs):
            mid = m["id"]
            p = float(probs[classes.index(mid)]) if mid in classes else 0.0
            s = float(sims[idx])
            score = round(0.45 * p + 0.55 * s, 4)
            combined.append((mid, score))

        combined.sort(key=lambda x: x[1], reverse=True)
        best_id, best_score = combined[0]
        best_motif = self._by_id[best_id]

        suggestions = [
            {
                "motif_id": mid,
                "libelle_original": self._by_id[mid]["libelle_original"],
                "score": score,
            }
            for mid, score in combined[:top_k]
        ]

        return {
            "motif_id": best_id,
            "libelle_original": best_motif["libelle_original"],
            "methode": "ml_tfidf",
            "confiance": best_score,
            "suggestions": suggestions,
        }


_classifier_instance: MotifClassifier | None = None


def get_classifier() -> MotifClassifier:
    global _classifier_instance
    if _classifier_instance is None:
        _classifier_instance = MotifClassifier()
    return _classifier_instance

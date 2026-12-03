from typing import List, Optional

from pydantic import BaseModel, Field

from .base import Doc, now


class TexteBloc(BaseModel):
    titre: str = ""
    texte_singulier: str
    texte_pluriel: str
    action_correction: Optional[str] = None
    champs_obligatoires: List[str] = Field(default_factory=list)
    validation_requise: bool = False


class Motif(Doc):
    """Collection `motifs` : bibliothèque ; _id = MOTIF_001 … MOTIF_039 (libellé d'origine jamais modifié)."""
    libelle_original: str
    categorie: str
    statut: str = "valide"        # valide | a_verifier
    note_validation: str = ""


class PVTemplate(Doc):
    """Collection `pv_templates` : modèles versionnés.
    kind=motif  → un document par (motif_id, type) et par version
    kind=structure → structure commune du PV (titre, en-tête, signataires…)"""
    kind: str
    type: str                     # annulation | reimpression
    motif_id: Optional[str] = None
    version: int = 1
    actif: bool = True
    valide: bool = True           # False tant qu'un administrateur n'a pas validé un brouillon
    contenu: dict
    commentaire: str = ""
    cree_par: str = "systeme"
    cree_le: str = Field(default_factory=now)

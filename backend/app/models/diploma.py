from typing import List, Optional

from pydantic import BaseModel, Field

from .base import Doc, now


class Anomalie(BaseModel):
    code: str
    niveau: str
    message: str


class Qualite(BaseModel):
    statut: str = "INCOMPLET"  # VALIDE | A_VERIFIER | INCOMPLET | INCOHERENT
    anomalies: List[Anomalie] = Field(default_factory=list)


class Diploma(Doc):
    ancienne_serie: str            # toujours une chaîne : zéros initiaux conservés
    nouvelle_serie: str = ""
    ancien_diplome: str = ""
    nouveau_diplome: str = ""
    nom: str = ""
    prenom: str = ""
    genre: str = ""
    genre_source: str = "inconnu"  # excel | deduit | manuel | inconnu
    filiere: str = ""
    code_filiere: str = ""
    option: str = ""
    date_jury: str = ""
    session: str = ""
    annee: str = ""
    motif_original: str = ""
    motif_id: Optional[str] = None
    date_edition: str = ""
    observations: str = ""
    pv_existant: bool = False
    statut_dossier: str = "en_attente"   # en_attente | traite
    qualite: Qualite = Field(default_factory=Qualite)
    import_id: Optional[str] = None
    source_row: Optional[int] = None
    notes_import: List[str] = Field(default_factory=list)
    cree_le: str = Field(default_factory=now)
    modifie_le: str = Field(default_factory=now)

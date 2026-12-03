from typing import List, Optional

from pydantic import Field

from .base import Doc, now


class PVGenere(Doc):
    reference: str
    type: str
    motif_id: str
    motif_libelle: str
    version_modele: int
    diploma_ids: List[str]
    series_anciennes: List[str]
    series_nouvelles: List[str] = Field(default_factory=list)
    numeros_diplomes: List[str] = Field(default_factory=list)
    filiere: str = ""
    code_filiere: str = ""
    annee: str = ""
    nb_laureats: int
    date_pv: str
    ville: str
    contenu: dict
    texte_modifie: bool = False
    statut_validation: str = "valide"   # valide | valide_manuellement
    genere_par: str
    genere_le: str = Field(default_factory=now)


class ImportRecord(Doc):
    filename: str
    sheet: str = ""
    statut: str = "apercu"              # apercu | confirme | annule
    mapping: dict = Field(default_factory=dict)
    rapport: dict = Field(default_factory=dict)
    rows: List[dict] = Field(default_factory=list)
    cree_par: str = ""
    cree_le: str = Field(default_factory=now)
    resultat: Optional[dict] = None

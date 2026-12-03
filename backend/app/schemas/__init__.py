from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class LoginIn(BaseModel):
    email: str
    password: str


class PasswordChange(BaseModel):
    ancien: str
    nouveau: str = Field(min_length=12)


class UserCreate(BaseModel):
    email: str
    nom: str = ""
    role: str = "lecteur"
    password: str = Field(min_length=12)


class UserPatch(BaseModel):
    nom: Optional[str] = None
    role: Optional[str] = None
    actif: Optional[bool] = None


class DiplomaPatch(BaseModel):
    nouvelle_serie: Optional[str] = None
    nouveau_diplome: Optional[str] = None
    genre: Optional[str] = None
    option: Optional[str] = None
    filiere: Optional[str] = None
    code_filiere: Optional[str] = None
    date_jury: Optional[str] = None
    session: Optional[str] = None
    annee: Optional[str] = None
    date_edition: Optional[str] = None
    statut_dossier: Optional[str] = None


class TemplateUpdate(BaseModel):
    changes: dict
    commentaire: str = ""


class ImportConfirm(BaseModel):
    on_conflict: str = "ignorer"


class TexteOverride(BaseModel):
    groupe: int
    type: str
    corps: List[str]


class Confirmations(BaseModel):
    validation_manuelle: bool = False
    anomalies: bool = False


class PVRequest(BaseModel):
    diploma_ids: List[str] = Field(default_factory=list)
    groupes: Optional[List[List[str]]] = None
    types: List[str] = Field(default_factory=lambda: ["annulation", "reimpression"])
    date_pv: Optional[str] = None
    ville: Optional[str] = None
    compresser_series: bool = True
    confirmations: Confirmations = Field(default_factory=Confirmations)
    textes: List[TexteOverride] = Field(default_factory=list)

    def to_req(self) -> dict:
        d = self.model_dump()
        d["confirmations"] = dict(d["confirmations"])
        return d


class ZipRequest(BaseModel):
    ids: List[str]

import datetime as dt
import uuid

from pydantic import BaseModel, ConfigDict, Field


def new_id() -> str:
    return uuid.uuid4().hex


def now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


class Doc(BaseModel):
    """Document MongoDB : identifiant texte (uuid) stocké dans _id."""
    model_config = ConfigDict(populate_by_name=True, extra="ignore")
    id: str = Field(default_factory=new_id, alias="_id")

    def to_mongo(self) -> dict:
        return self.model_dump(by_alias=True)

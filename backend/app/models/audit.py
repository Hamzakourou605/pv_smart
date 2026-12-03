from typing import Optional

from pydantic import Field

from .base import Doc, now


class AuditLog(Doc):
    date: str = Field(default_factory=now)
    user_id: str = ""
    user_email: str = ""
    action: str
    entity: str = ""
    entity_id: str = ""
    details: dict = Field(default_factory=dict)
    avant: Optional[dict] = None
    apres: Optional[dict] = None

from typing import Literal

from pydantic import BaseModel, Field


ElementType = Literal["text", "image", "document", "arrow", "shape", "drawing"]


class BoardElementCreate(BaseModel):
    # Sent when undoing a deletion, so that links between elements stay valid.
    id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_-]{16}$")
    type: ElementType
    x: float
    y: float
    width: float = Field(ge=0)
    height: float = Field(ge=0)
    rotation: float = 0
    z_index: int = 0
    evidence_id: str | None = None
    content: dict = Field(default_factory=dict)


class BoardElementUpdate(BaseModel):
    version: int = Field(ge=1)
    x: float | None = None
    y: float | None = None
    width: float | None = Field(default=None, ge=0)
    height: float | None = Field(default=None, ge=0)
    rotation: float | None = None
    z_index: int | None = None
    evidence_id: str | None = None
    content: dict | None = None


class BoardElementResponse(BaseModel):
    id: str
    board_id: str
    evidence_id: str | None
    type: str
    x: float
    y: float
    width: float
    height: float
    rotation: float
    z_index: int
    content: dict
    version: int
    created_by: str
    created_at: str
    updated_at: str


class BoardResponse(BaseModel):
    id: str
    session_id: str
    name: str
    elements: list[BoardElementResponse]

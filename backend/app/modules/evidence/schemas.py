from typing import Literal

from pydantic import BaseModel, Field


class EvidenceCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=5000)
    media_file_id: str | None = None
    visibility_status: Literal["hidden", "revealed"] = "hidden"
    board_x: float = 24
    board_y: float = 24


class EvidenceUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    media_file_id: str | None = None
    board_x: float | None = None
    board_y: float | None = None


class EvidenceElementCreate(BaseModel):
    id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_-]{16}$")
    type: Literal["text", "image", "document", "arrow", "shape", "drawing"]
    x: float
    y: float
    width: float = Field(ge=0)
    height: float = Field(ge=0)
    rotation: float = 0
    z_index: int = 0
    content: dict = Field(default_factory=dict)


class EvidenceElementUpdate(BaseModel):
    version: int = Field(ge=1)
    x: float | None = None
    y: float | None = None
    width: float | None = Field(default=None, ge=0)
    height: float | None = Field(default=None, ge=0)
    rotation: float | None = None
    z_index: int | None = None
    content: dict | None = None


class EvidenceElementResponse(BaseModel):
    id: str
    evidence_id: str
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


class EvidenceResponse(BaseModel):
    id: str
    session_id: str
    title: str
    description: str
    media_file_id: str | None
    visibility_status: str
    board_x: float
    board_y: float
    created_by: str
    created_at: str
    updated_at: str

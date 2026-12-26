from pydantic import BaseModel, Field


class SessionResponse(BaseModel):
    id: str
    name: str
    status: str
    icon: str | None = None


class PlayerResponse(BaseModel):
    id: str
    display_name: str
    role: str
    last_seen_at: str | None


class AuthResponse(BaseModel):
    token: str
    expires_at: str
    session: SessionResponse
    player: PlayerResponse


class UpdateSessionRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    # A square image as a data URL; empty removes the icon.
    icon: str | None = Field(default=None, max_length=1_000_000, pattern=r"^(data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)?$")

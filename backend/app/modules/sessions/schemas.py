from pydantic import BaseModel, Field


class CreateSessionRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    master_name: str = Field(min_length=1, max_length=50)
    master_password: str = Field(min_length=6, max_length=128)


class SessionResponse(BaseModel):
    id: str
    name: str
    access_code: str | None = None
    status: str


class JoinSessionRequest(BaseModel):
    access_code: str = Field(min_length=6, max_length=12)
    display_name: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    session_id: str
    display_name: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=6, max_length=128)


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

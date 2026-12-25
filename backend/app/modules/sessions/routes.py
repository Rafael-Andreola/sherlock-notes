from fastapi import APIRouter, Header, HTTPException, status

from app.modules.sessions.schemas import (
    AuthResponse,
    CreateSessionRequest,
    JoinSessionRequest,
    LoginRequest,
    PlayerResponse,
    SessionResponse,
    UpdateSessionRequest,
)
from app.modules.sessions.service import (
    authenticate_token,
    close_session,
    create_session,
    delete_player,
    get_session,
    join_session,
    list_players,
    login,
    logout,
    update_session,
)


router = APIRouter(prefix="/api", tags=["sessions"])


def require_player(authorization: str | None, session_id: str) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token de acesso obrigatório")

    token = authorization.removeprefix("Bearer ").strip()
    player = authenticate_token(token, session_id)
    if player is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido ou expirado")
    return player


def require_master(authorization: str | None, session_id: str) -> dict:
    player = require_player(authorization, session_id)
    if player["role"] != "master":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permissão exclusiva do mestre")
    return player


@router.post("/sessions", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def create(payload: CreateSessionRequest) -> dict:
    session, player, access_code, token, expires_at = create_session(
        payload.name,
        payload.master_name,
        payload.master_password,
    )
    return {
        "token": token,
        "expires_at": expires_at,
        "session": {**session, "access_code": access_code},
        "player": player,
    }


@router.post("/sessions/join", response_model=AuthResponse)
def join(payload: JoinSessionRequest) -> dict:
    result = join_session(payload.access_code, payload.display_name, payload.password)
    if result is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Código inválido ou nome já utilizado")

    session, player, token, expires_at = result
    return {
        "token": token,
        "expires_at": expires_at,
        "session": session,
        "player": player,
    }


@router.post("/auth/login", response_model=AuthResponse)
def authenticate(payload: LoginRequest) -> dict:
    result = login(payload.session_id, payload.display_name, payload.password)
    if result is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciais inválidas")

    session, player, token, expires_at = result
    return {
        "token": token,
        "expires_at": expires_at,
        "session": session,
        "player": player,
    }


@router.get("/sessions/{session_id}", response_model=SessionResponse)
def retrieve_session(session_id: str, authorization: str | None = Header(default=None)) -> dict:
    require_player(authorization, session_id)
    session = get_session(session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sessão não encontrada")
    return {"id": session["id"], "name": session["name"], "status": session["status"], "icon": session["icon"]}


@router.patch("/sessions/{session_id}", response_model=SessionResponse)
def edit_session(
    session_id: str,
    payload: UpdateSessionRequest,
    authorization: str | None = Header(default=None),
) -> dict:
    require_master(authorization, session_id)
    session = update_session(session_id, payload.name, payload.icon)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sessão não encontrada")
    return {"id": session["id"], "name": session["name"], "status": session["status"], "icon": session["icon"]}


@router.post("/sessions/{session_id}/close", response_model=SessionResponse)
def terminate_session(session_id: str, authorization: str | None = Header(default=None)) -> dict:
    require_master(authorization, session_id)
    session = close_session(session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sessão não encontrada")
    return {"id": session["id"], "name": session["name"], "status": session["status"]}


@router.get("/sessions/{session_id}/players", response_model=list[PlayerResponse])
def players(session_id: str, authorization: str | None = Header(default=None)) -> list[dict]:
    require_master(authorization, session_id)
    return list_players(session_id)


@router.delete("/sessions/{session_id}/players/{player_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_player(
    session_id: str,
    player_id: str,
    authorization: str | None = Header(default=None),
) -> None:
    require_master(authorization, session_id)
    if not delete_player(session_id, player_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participante não encontrado")


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def sign_out(authorization: str | None = Header(default=None)) -> None:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token de acesso obrigatório")
    logout(authorization.removeprefix("Bearer ").strip())

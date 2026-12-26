from fastapi import APIRouter, Header, HTTPException, status

from app.modules.sessions.schemas import SessionResponse, UpdateSessionRequest
from app.modules.sessions.service import authenticate_token, close_session, update_session


router = APIRouter(prefix="/api", tags=["sessions"])


def require_player(authorization: str | None, session_id: str) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token de acesso obrigatório")

    token = authorization.removeprefix("Bearer ").strip()
    player = authenticate_token(token, session_id)
    if player is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido ou expirado")
    return player


@router.patch("/sessions/{session_id}", response_model=SessionResponse)
def edit_session(
    session_id: str,
    payload: UpdateSessionRequest,
    authorization: str | None = Header(default=None),
) -> dict:
    require_player(authorization, session_id)
    session = update_session(session_id, payload.name, payload.icon)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sessão não encontrada")
    return {"id": session["id"], "name": session["name"], "status": session["status"], "icon": session["icon"]}


@router.post("/sessions/{session_id}/close", response_model=SessionResponse)
def terminate_session(session_id: str, authorization: str | None = Header(default=None)) -> dict:
    require_player(authorization, session_id)
    session = close_session(session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sessão não encontrada")
    return {"id": session["id"], "name": session["name"], "status": session["status"]}

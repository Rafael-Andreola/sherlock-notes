import sqlite3

from fastapi import APIRouter, Header, HTTPException, status

from app.modules.boards.schemas import BoardElementCreate, BoardElementUpdate, BoardResponse
from app.modules.boards.service import create_element, delete_element, get_board, get_element, list_case_images, update_element
from app.modules.sessions.routes import require_player
from app.modules.evidence.service import get_evidence


router = APIRouter(prefix="/api/board", tags=["boards"])


def authenticated_player(authorization: str | None, session_id: str) -> dict:
    return require_player(authorization, session_id)


@router.get("", response_model=BoardResponse)
def retrieve_board(session_id: str, authorization: str | None = Header(default=None)) -> dict:
    player = authenticated_player(authorization, session_id)
    if player["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A sessão não está ativa")
    return get_board(session_id, player["role"])


@router.get("/images")
def retrieve_images(session_id: str, authorization: str | None = Header(default=None)) -> list[dict]:
    player = authenticated_player(authorization, session_id)
    if player["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A sessão não está ativa")
    return list_case_images(session_id, player["role"])


@router.get("/elements/{element_id}")
def retrieve_element(
    session_id: str,
    element_id: str,
    authorization: str | None = Header(default=None),
) -> dict:
    player = authenticated_player(authorization, session_id)
    if player["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A sessão não está ativa")
    element = get_element(session_id, element_id, player["role"])
    if element is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Elemento não encontrado")
    return element


@router.post("/elements", status_code=status.HTTP_201_CREATED)
def add_element(
    session_id: str,
    payload: BoardElementCreate,
    authorization: str | None = Header(default=None),
) -> dict:
    player = authenticated_player(authorization, session_id)
    if player["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A sessão não está ativa")
    data = payload.model_dump()
    if data.get("evidence_id"):
        evidence = get_evidence(session_id, data["evidence_id"], player["role"])
        if evidence is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada ou não revelada")
    try:
        return create_element(session_id, player["id"], data)
    except sqlite3.IntegrityError as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Elemento já existe") from error


@router.patch("/elements/{element_id}")
def edit_element(
    session_id: str,
    element_id: str,
    payload: BoardElementUpdate,
    authorization: str | None = Header(default=None),
) -> dict:
    player = authenticated_player(authorization, session_id)
    if player["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A sessão não está ativa")

    data = payload.model_dump()
    if data.get("evidence_id"):
        evidence = get_evidence(session_id, data["evidence_id"], player["role"])
        if evidence is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada ou não revelada")

    outcome, element = update_element(session_id, element_id, data)
    if outcome == "not_found":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Elemento não encontrado")
    if outcome == "conflict":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Elemento foi atualizado por outra operação", headers={"X-Resource-Version": str(element["version"])} )
    return element


@router.delete("/elements/{element_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_element(
    session_id: str,
    element_id: str,
    authorization: str | None = Header(default=None),
) -> None:
    player = authenticated_player(authorization, session_id)
    if player["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A sessão não está ativa")
    if not delete_element(session_id, element_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Elemento não encontrado")

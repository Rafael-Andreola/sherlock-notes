import sqlite3

from fastapi import APIRouter, Header, HTTPException, status

from app.modules.evidence.schemas import (
    EvidenceCreate,
    EvidenceElementCreate,
    EvidenceElementResponse,
    EvidenceElementUpdate,
    EvidenceResponse,
    EvidenceUpdate,
)
from app.modules.evidence.service import (
    create_evidence,
    delete_evidence,
    get_evidence,
    list_evidences,
    set_evidence_visibility,
    update_evidence,
    list_evidence_elements,
    create_evidence_element,
    update_evidence_element,
    delete_evidence_element,
    copy_evidence_element_to_board,
)
from app.modules.sessions.routes import require_master, require_player


router = APIRouter(prefix="/api/evidence", tags=["evidence"])


@router.get("", response_model=list[EvidenceResponse])
def retrieve_evidences(session_id: str, authorization: str | None = Header(default=None)) -> list[dict]:
    player = require_player(authorization, session_id)
    if player["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A sessão não está ativa")
    return list_evidences(session_id, player["role"])


@router.get("/{evidence_id}", response_model=EvidenceResponse)
def retrieve_evidence(
    evidence_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> dict:
    player = require_player(authorization, session_id)
    if player["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A sessão não está ativa")
    evidence = get_evidence(session_id, evidence_id, player["role"])
    if evidence is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")
    return evidence


@router.delete("/{evidence_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_evidence(
    evidence_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> None:
    require_master(authorization, session_id)
    if not delete_evidence(session_id, evidence_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")


@router.post("", response_model=EvidenceResponse, status_code=status.HTTP_201_CREATED)
def add_evidence(
    session_id: str,
    payload: EvidenceCreate,
    authorization: str | None = Header(default=None),
) -> dict:
    master = require_master(authorization, session_id)
    if master["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A sessão não está ativa")
    return create_evidence(session_id, master["id"], payload.model_dump())


@router.patch("/{evidence_id}", response_model=EvidenceResponse)
def edit_evidence(
    evidence_id: str,
    session_id: str,
    payload: EvidenceUpdate,
    authorization: str | None = Header(default=None),
) -> dict:
    require_master(authorization, session_id)
    evidence = update_evidence(session_id, evidence_id, payload.model_dump())
    if evidence is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")
    return evidence


@router.delete("/{evidence_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_evidence(
    evidence_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> None:
    require_master(authorization, session_id)
    if not delete_evidence(session_id, evidence_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")


@router.get("/{evidence_id}/elements", response_model=list[EvidenceElementResponse])
def retrieve_evidence_elements(
    evidence_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> list[dict]:
    player = require_player(authorization, session_id)
    elements = list_evidence_elements(session_id, evidence_id, player["role"])
    if elements is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")
    return elements


@router.post("/{evidence_id}/elements", response_model=EvidenceElementResponse, status_code=status.HTTP_201_CREATED)
def add_evidence_element(
    evidence_id: str,
    session_id: str,
    payload: EvidenceElementCreate,
    authorization: str | None = Header(default=None),
) -> dict:
    master = require_master(authorization, session_id)
    try:
        element = create_evidence_element(session_id, evidence_id, master["id"], payload.model_dump())
    except sqlite3.IntegrityError as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Elemento já existe") from error
    if element is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")
    return element


@router.patch("/{evidence_id}/elements/{element_id}", response_model=EvidenceElementResponse)
def edit_evidence_element(
    evidence_id: str,
    element_id: str,
    session_id: str,
    payload: EvidenceElementUpdate,
    authorization: str | None = Header(default=None),
) -> dict:
    require_master(authorization, session_id)
    outcome, element = update_evidence_element(session_id, evidence_id, element_id, payload.model_dump())
    if outcome == "not_found":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Elemento não encontrado")
    if outcome == "conflict":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Elemento foi atualizado por outra operação")
    return element


@router.delete("/{evidence_id}/elements/{element_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_evidence_element(
    evidence_id: str,
    element_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> None:
    require_master(authorization, session_id)
    if not delete_evidence_element(session_id, evidence_id, element_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Elemento não encontrado")


@router.post("/{evidence_id}/elements/{element_id}/copy")
def copy_evidence_element(
    evidence_id: str,
    element_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> dict:
    player = require_player(authorization, session_id)
    element = copy_evidence_element_to_board(session_id, evidence_id, element_id, player["id"], player["role"])
    if element is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evidência ou elemento não disponível")
    return element


@router.post("/{evidence_id}/reveal", response_model=EvidenceResponse)
def reveal_evidence(
    evidence_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> dict:
    require_master(authorization, session_id)
    evidence = set_evidence_visibility(session_id, evidence_id, "revealed")
    if evidence is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")
    return evidence


@router.delete("/{evidence_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_evidence(
    evidence_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> None:
    require_master(authorization, session_id)
    if not delete_evidence(session_id, evidence_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")


@router.post("/{evidence_id}/hide", response_model=EvidenceResponse)
def hide_evidence(
    evidence_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> dict:
    require_master(authorization, session_id)
    evidence = set_evidence_visibility(session_id, evidence_id, "hidden")
    if evidence is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")
    return evidence


@router.delete("/{evidence_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_evidence(
    evidence_id: str,
    session_id: str,
    authorization: str | None = Header(default=None),
) -> None:
    require_master(authorization, session_id)
    if not delete_evidence(session_id, evidence_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pista não encontrada")

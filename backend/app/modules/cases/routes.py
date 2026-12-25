import ipaddress
import secrets

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Request, Response, status

from app.core.config import settings
from app.modules.cases.backup import InvalidBackup, export_case, import_case
from app.modules.cases.schemas import CaseResponse, CreateCaseRequest
from app.modules.cases.service import create_case, delete_case, get_case, list_cases, open_case, restore_case
from app.modules.sessions.schemas import AuthResponse


def is_loopback(host: str) -> bool:
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def require_desktop(request: Request, x_desktop_token: str | None = Header(default=None)) -> None:
    """Allow passwordless access only to the desktop app that started this backend.

    Electron generates the token at startup. Without it the routes do not exist, and even
    with it other machines are refused.
    """
    if not settings.desktop_token or request.client is None or not is_loopback(request.client.host):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rota da API não encontrada")
    if not secrets.compare_digest((x_desktop_token or "").encode(), settings.desktop_token.encode()):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso exclusivo do aplicativo desktop")


router = APIRouter(prefix="/api/cases", tags=["cases"], dependencies=[Depends(require_desktop)])


@router.get("", response_model=list[CaseResponse])
def retrieve_cases() -> list[dict]:
    return list_cases()


@router.post("", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def add_case(payload: CreateCaseRequest) -> dict:
    return create_case(payload.name)


@router.post("/import", response_model=CaseResponse, status_code=status.HTTP_201_CREATED)
def upload_case(data: bytes = Body(media_type="application/zip")) -> dict:
    try:
        return import_case(data)
    except InvalidBackup as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)) from error


@router.get("/{case_id}/export")
def download_case(case_id: str) -> Response:
    data = export_case(case_id)
    if data is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado")
    return Response(data, media_type="application/zip")


@router.post("/{case_id}/open", response_model=AuthResponse)
def enter_case(case_id: str) -> dict:
    case = get_case(case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado")
    if case["status"] != "active":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="O caso está arquivado")
    auth = open_case(case_id)
    if auth is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso sem perfil local")
    return auth


@router.delete("/{case_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_case(case_id: str) -> None:
    if not delete_case(case_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado")


@router.post("/{case_id}/restore", response_model=CaseResponse)
def unarchive_case(case_id: str) -> dict:
    case = restore_case(case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado")
    return case

import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import initialize_database
from app.main import app


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as directory:
        root = Path(directory)
        monkeypatch.setattr(settings, "database_path", root / "test.db")
        monkeypatch.setattr(settings, "uploads_path", root / "uploads")
        initialize_database()
        with TestClient(app) as test_client:
            yield test_client


def create_session(client: TestClient) -> tuple[dict, str]:
    response = client.post(
        "/api/sessions",
        json={
            "name": "Caso do Relógio",
            "master_name": "Mestre",
            "master_password": "senha-mestre",
        },
    )
    assert response.status_code == 201
    payload = response.json()
    return payload, payload["session"]["access_code"]


def test_create_join_login_and_master_permissions(client: TestClient) -> None:
    created, access_code = create_session(client)
    session_id = created["session"]["id"]
    master_token = created["token"]

    joined = client.post(
        "/api/sessions/join",
        json={
            "access_code": access_code,
            "display_name": "Ana",
            "password": "senha-ana",
        },
    )
    assert joined.status_code == 200
    player_token = joined.json()["token"]

    login = client.post(
        "/api/auth/login",
        json={
            "session_id": session_id,
            "display_name": "Ana",
            "password": "senha-ana",
        },
    )
    assert login.status_code == 200

    master_players = client.get(
        f"/api/sessions/{session_id}/players",
        headers={"Authorization": f"Bearer {master_token}"},
    )
    assert master_players.status_code == 200
    assert {player["display_name"] for player in master_players.json()} == {"Mestre", "Ana"}

    player_players = client.get(
        f"/api/sessions/{session_id}/players",
        headers={"Authorization": f"Bearer {player_token}"},
    )
    assert player_players.status_code == 403


def test_join_rejects_duplicate_name_and_wrong_code(client: TestClient) -> None:
    _, access_code = create_session(client)

    first = client.post(
        "/api/sessions/join",
        json={"access_code": access_code, "display_name": "Ana", "password": "senha-ana"},
    )
    assert first.status_code == 200

    duplicate = client.post(
        "/api/sessions/join",
        json={"access_code": access_code, "display_name": "Ana", "password": "outra-senha"},
    )
    assert duplicate.status_code == 409

    wrong = client.post(
        "/api/sessions/join",
        json={"access_code": "000000", "display_name": "Bruno", "password": "senha-bruno"},
    )
    assert wrong.status_code == 409


def test_close_invalidates_players_and_rejects_join(client: TestClient) -> None:
    created, access_code = create_session(client)
    session_id = created["session"]["id"]
    master_token = created["token"]

    joined = client.post(
        "/api/sessions/join",
        json={"access_code": access_code, "display_name": "Ana", "password": "senha-ana"},
    )
    player_token = joined.json()["token"]

    closed = client.post(
        f"/api/sessions/{session_id}/close",
        headers={"Authorization": f"Bearer {master_token}"},
    )
    assert closed.status_code == 200
    assert closed.json()["status"] == "closed"

    player_session = client.get(
        f"/api/sessions/{session_id}",
        headers={"Authorization": f"Bearer {player_token}"},
    )
    assert player_session.status_code == 401

    late_join = client.post(
        "/api/sessions/join",
        json={"access_code": access_code, "display_name": "Bruno", "password": "senha-bruno"},
    )
    assert late_join.status_code == 409

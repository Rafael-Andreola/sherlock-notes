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


def create_session(client: TestClient) -> tuple[str, str, str, str]:
    created = client.post(
        "/api/sessions",
        json={"name": "Caso", "master_name": "Mestre", "master_password": "senha-mestre"},
    )
    assert created.status_code == 201
    payload = created.json()
    session_id = payload["session"]["id"]
    master_token = payload["token"]
    access_code = payload["session"]["access_code"]

    joined = client.post(
        "/api/sessions/join",
        json={"access_code": access_code, "display_name": "Ana", "password": "senha-ana"},
    )
    assert joined.status_code == 200
    return session_id, master_token, joined.json()["token"], access_code


def test_evidence_has_internal_board_and_explicit_copy(client: TestClient) -> None:
    session_id, master_token, player_token, _ = create_session(client)
    master_headers = {"Authorization": f"Bearer {master_token}"}
    player_headers = {"Authorization": f"Bearer {player_token}"}

    evidence = client.post(
        f"/api/evidence?session_id={session_id}",
        headers=master_headers,
        json={"title": "Quadro 1", "description": "Fotos", "visibility_status": "revealed"},
    ).json()

    image = client.post(
        f"/api/evidence/{evidence['id']}/elements?session_id={session_id}",
        headers=master_headers,
        json={"type": "image", "x": 20, "y": 30, "width": 180, "height": 120, "content": {"src": "data:image/png;base64,AA=="}},
    )
    assert image.status_code == 201

    hidden_element_board = client.get(
        f"/api/evidence/{evidence['id']}/elements?session_id={session_id}",
        headers=player_headers,
    )
    assert hidden_element_board.status_code == 200
    assert len(hidden_element_board.json()) == 1

    copied = client.post(
        f"/api/evidence/{evidence['id']}/elements/{image.json()['id']}/copy?session_id={session_id}",
        headers=player_headers,
    )
    assert copied.status_code == 200

    main_board = client.get(f"/api/board?session_id={session_id}", headers=player_headers)
    assert len(main_board.json()["elements"]) == 1
    assert main_board.json()["elements"][0]["type"] == "image"


def test_hidden_evidence_is_not_visible_to_players(client: TestClient) -> None:
    session_id, master_token, player_token, _ = create_session(client)
    master_headers = {"Authorization": f"Bearer {master_token}"}
    player_headers = {"Authorization": f"Bearer {player_token}"}

    evidence = client.post(
        f"/api/evidence?session_id={session_id}",
        headers=master_headers,
        json={"title": "Relógio quebrado", "description": "Parou às 21h", "visibility_status": "hidden"},
    )
    assert evidence.status_code == 201
    evidence_id = evidence.json()["id"]

    hidden_for_player = client.get(f"/api/evidence/{evidence_id}?session_id={session_id}", headers=player_headers)
    assert hidden_for_player.status_code == 404

    player_list = client.get(f"/api/evidence?session_id={session_id}", headers=player_headers)
    assert player_list.status_code == 200
    assert player_list.json() == []


def test_only_master_can_create_reveal_or_hide_evidence(client: TestClient) -> None:
    session_id, master_token, player_token, _ = create_session(client)
    player_headers = {"Authorization": f"Bearer {player_token}"}

    rejected_create = client.post(
        f"/api/evidence?session_id={session_id}",
        headers=player_headers,
        json={"title": "Pista", "description": "Não autorizada", "visibility_status": "hidden"},
    )
    assert rejected_create.status_code == 403

    revealed = client.post(
        f"/api/evidence?session_id={session_id}",
        headers={"Authorization": f"Bearer {master_token}"},
        json={"title": "Pista", "description": "Revelada", "visibility_status": "hidden"},
    )
    assert revealed.status_code == 201
    evidence_id = revealed.json()["id"]

    rejected_reveal = client.post(
        f"/api/evidence/{evidence_id}/reveal?session_id={session_id}",
        headers=player_headers,
    )
    assert rejected_reveal.status_code == 403

    reveal = client.post(
        f"/api/evidence/{evidence_id}/reveal?session_id={session_id}",
        headers={"Authorization": f"Bearer {master_token}"},
    )
    assert reveal.status_code == 200

    player_list = client.get(f"/api/evidence?session_id={session_id}", headers=player_headers)
    assert player_list.status_code == 200
    assert [item["id"] for item in player_list.json()] == [evidence_id]


def test_player_can_take_only_revealed_evidence_to_board(client: TestClient) -> None:
    session_id, master_token, player_token, _ = create_session(client)
    master_headers = {"Authorization": f"Bearer {master_token}"}
    player_headers = {"Authorization": f"Bearer {player_token}"}

    hidden = client.post(
        f"/api/evidence?session_id={session_id}",
        headers=master_headers,
        json={"title": "Oculta", "description": "Não pode ser levada", "visibility_status": "hidden"},
    ).json()

    rejected = client.post(
        f"/api/board/elements?session_id={session_id}",
        headers=player_headers,
        json={"type": "text", "evidence_id": hidden["id"], "x": 20, "y": 20, "width": 200, "height": 80, "content": {"text": "Oculta"}},
    )
    assert rejected.status_code == 404

    revealed = client.post(
        f"/api/evidence?session_id={session_id}",
        headers=master_headers,
        json={"title": "Revelada", "description": "Pode ser levada", "visibility_status": "revealed"},
    ).json()

    taken = client.post(
        f"/api/board/elements?session_id={session_id}",
        headers=player_headers,
        json={"type": "text", "evidence_id": revealed["id"], "x": 20, "y": 20, "width": 220, "height": 80, "content": {"text": "Revelada"}},
    )
    assert taken.status_code == 201
    assert taken.json()["evidence_id"] == revealed["id"]


def test_hidden_evidence_board_elements_are_filtered_for_players(client: TestClient) -> None:
    session_id, master_token, player_token, _ = create_session(client)
    master_headers = {"Authorization": f"Bearer {master_token}"}
    player_headers = {"Authorization": f"Bearer {player_token}"}

    evidence = client.post(
        f"/api/evidence?session_id={session_id}",
        headers=master_headers,
        json={"title": "Impressão digital", "description": "Secreta", "visibility_status": "hidden"},
    ).json()

    created = client.post(
        f"/api/board/elements?session_id={session_id}",
        headers=master_headers,
        json={"type": "text", "evidence_id": evidence["id"], "x": 10, "y": 10, "width": 100, "height": 40, "content": {"text": "Secreto"}},
    )
    assert created.status_code == 201

    master_board = client.get(f"/api/board?session_id={session_id}", headers=master_headers)
    player_board = client.get(f"/api/board?session_id={session_id}", headers=player_headers)
    assert master_board.json()["elements"] == []
    assert player_board.json()["elements"] == []


def test_deleting_a_pin_in_a_clue_removes_its_strings(client: TestClient) -> None:
    payload = client.post(
        "/api/sessions",
        json={"name": "Caso", "master_name": "Mestre", "master_password": "senha-mestre"},
    ).json()
    query = f"session_id={payload['session']['id']}"
    headers = {"Authorization": f"Bearer {payload['token']}"}
    clue = client.post(f"/api/evidence?{query}", headers=headers, json={"title": "Pista"}).json()
    url = f"/api/evidence/{clue['id']}/elements"

    def create(content: dict) -> str:
        response = client.post(
            f"{url}?{query}",
            headers=headers,
            json={"type": "shape", "x": 0, "y": 0, "width": 0, "height": 0, "content": content},
        )
        assert response.status_code == 201
        return response.json()["id"]

    first = create({"shape": "pin"})
    second = create({"shape": "pin"})
    create({"shape": "string", "from_id": first, "to_id": second})

    assert client.delete(f"{url}/{first}?{query}", headers=headers).status_code == 204
    left = client.get(f"{url}?{query}", headers=headers).json()
    assert [element["id"] for element in left] == [second]
    assert client.delete(f"{url}/{first}?{query}", headers=headers).status_code == 404


def test_undo_restores_a_deleted_clue_element_with_its_id(client: TestClient) -> None:
    session_id, master_token, _, _ = create_session(client)
    headers = {"Authorization": f"Bearer {master_token}"}
    query = f"session_id={session_id}"
    clue = client.post(f"/api/evidence?{query}", headers=headers, json={"title": "Pista"}).json()
    url = f"/api/evidence/{clue['id']}/elements"
    payload = {"type": "shape", "x": 1, "y": 2, "width": 3, "height": 4, "content": {"shape": "pin"}}

    created = client.post(f"{url}?{query}", headers=headers, json=payload).json()
    again = {**payload, "id": created["id"]}
    assert client.post(f"{url}?{query}", headers=headers, json=again).status_code == 409
    assert client.delete(f"{url}/{created['id']}?{query}", headers=headers).status_code == 204
    restored = client.post(f"{url}?{query}", headers=headers, json=again)
    assert restored.status_code == 201
    assert restored.json()["id"] == created["id"]
    assert client.post(f"{url}?{query}", headers=headers, json={**payload, "id": "curto"}).status_code == 422

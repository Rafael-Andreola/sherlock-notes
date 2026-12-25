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


def create_session(client: TestClient) -> tuple[str, str]:
    response = client.post(
        "/api/sessions",
        json={"name": "Caso", "master_name": "Mestre", "master_password": "senha-mestre"},
    )
    assert response.status_code == 201
    payload = response.json()
    return payload["session"]["id"], payload["token"]


def test_board_crud_and_version_conflict(client: TestClient) -> None:
    session_id, token = create_session(client)
    headers = {"Authorization": f"Bearer {token}"}

    board = client.get(f"/api/board?session_id={session_id}", headers=headers)
    assert board.status_code == 200
    assert board.json()["session_id"] == session_id
    assert board.json()["elements"] == []

    created = client.post(
        f"/api/board/elements?session_id={session_id}",
        headers=headers,
        json={
            "type": "text",
            "x": 120,
            "y": 80,
            "width": 200,
            "height": 60,
            "rotation": 0,
            "z_index": 1,
            "content": {"text": "Relógio quebrado", "fontSize": 18},
        },
    )
    assert created.status_code == 201
    element = created.json()
    assert element["version"] == 1

    moved = client.patch(
        f"/api/board/elements/{element['id']}?session_id={session_id}",
        headers=headers,
        json={"version": 1, "x": 180},
    )
    assert moved.status_code == 200
    assert moved.json()["version"] == 2
    assert moved.json()["x"] == 180

    conflict = client.patch(
        f"/api/board/elements/{element['id']}?session_id={session_id}",
        headers=headers,
        json={"version": 1, "y": 300},
    )
    assert conflict.status_code == 409

    deleted = client.delete(
        f"/api/board/elements/{element['id']}?session_id={session_id}",
        headers=headers,
    )
    assert deleted.status_code == 204


def test_delete_object_removes_linked_arrows(client: TestClient) -> None:
    session_id, token = create_session(client)
    headers = {"Authorization": f"Bearer {token}"}

    origin = client.post(
        f"/api/board/elements?session_id={session_id}",
        headers=headers,
        json={"type": "shape", "x": 10, "y": 10, "width": 100, "height": 80, "content": {"shape": "rect"}},
    ).json()
    target = client.post(
        f"/api/board/elements?session_id={session_id}",
        headers=headers,
        json={"type": "shape", "x": 300, "y": 200, "width": 100, "height": 80, "content": {"shape": "rect"}},
    ).json()
    arrow = client.post(
        f"/api/board/elements?session_id={session_id}",
        headers=headers,
        json={"type": "arrow", "x": 110, "y": 50, "width": 190, "height": 150, "content": {"from_id": origin["id"], "to_id": target["id"]}},
    )
    assert arrow.status_code == 201

    deleted = client.delete(
        f"/api/board/elements/{origin['id']}?session_id={session_id}",
        headers=headers,
    )
    assert deleted.status_code == 204

    board = client.get(f"/api/board?session_id={session_id}", headers=headers)
    assert board.status_code == 200
    assert [element["id"] for element in board.json()["elements"]] == [target["id"]]


def test_board_requires_authenticated_player(client: TestClient) -> None:
    session_id, _ = create_session(client)

    response = client.get(f"/api/board?session_id={session_id}")
    assert response.status_code == 401


def test_pins_and_strings_follow_deletion_and_can_be_restored(client: TestClient) -> None:
    payload = client.post(
        "/api/sessions",
        json={"name": "Caso", "master_name": "Mestre", "master_password": "senha-mestre"},
    ).json()
    session_id = payload["session"]["id"]
    headers = {"Authorization": f"Bearer {payload['token']}"}
    url = f"/api/board/elements?session_id={session_id}"

    def create(content: dict, kind: str = "shape", **extra) -> dict:
        response = client.post(
            url, headers=headers, json={"type": kind, "x": 0, "y": 0, "width": 0, "height": 0, "content": content, **extra}
        )
        assert response.status_code == 201
        return response.json()

    def remaining() -> set[str]:
        board = client.get(f"/api/board?session_id={session_id}", headers=headers).json()
        return {element["id"] for element in board["elements"]}

    def delete(element_id: str) -> None:
        response = client.delete(f"/api/board/elements/{element_id}?session_id={session_id}", headers=headers)
        assert response.status_code == 204

    item = create({"text": "Foto"}, "text")
    stuck = create({"shape": "pin", "target_id": item["id"]})
    loose = create({"shape": "pin", "target_id": None})
    string = create({"shape": "string", "from_id": stuck["id"], "to_id": loose["id"]})
    everything = {item["id"], stuck["id"], loose["id"], string["id"]}

    delete(string["id"])
    assert remaining() == everything - {string["id"]}
    assert create(string["content"], id=string["id"])["id"] == string["id"]

    delete(loose["id"])
    assert remaining() == {item["id"], stuck["id"]}
    create(loose["content"], id=loose["id"])
    create(string["content"], id=string["id"])
    assert remaining() == everything

    delete(item["id"])
    assert remaining() == {loose["id"]}

    duplicate = client.post(
        url,
        headers=headers,
        json={"id": loose["id"], "type": "shape", "x": 0, "y": 0, "width": 0, "height": 0},
    )
    assert duplicate.status_code == 409


def test_case_images_come_from_the_board_and_the_clues(client: TestClient) -> None:
    session_id, token = create_session(client)
    headers = {"Authorization": f"Bearer {token}"}
    picture = {"type": "image", "x": 0, "y": 0, "width": 10, "height": 10,
               "content": {"src": "data:image/png;base64,iVBORw0KGgo=", "name": "print.png"}}

    assert client.get(f"/api/board/images?session_id={session_id}", headers=headers).json() == []
    on_board = []
    for _ in range(2):
        created = client.post(f"/api/board/elements?session_id={session_id}", headers=headers, json=picture)
        assert created.status_code == 201
        on_board.append(created.json()["id"])
    clue = client.post(
        f"/api/evidence?session_id={session_id}", headers=headers,
        json={"title": "Bilhete", "description": "", "visibility_status": "hidden"},
    ).json()
    added = client.post(f"/api/evidence/{clue['id']}/elements?session_id={session_id}", headers=headers, json=picture)
    assert added.status_code == 201

    images = client.get(f"/api/board/images?session_id={session_id}", headers=headers).json()
    assert len(images) == 1
    assert images[0]["name"] == "print.png"
    assert sorted(images[0]["places"]) == ["Bilhete", "Quadro"]
    assert images[0]["element_id"] in on_board
    assert images[0]["label"] == ""

    content = {**picture["content"], "label": "A faca", "folder": "Armas"}
    renamed = client.patch(f"/api/board/elements/{on_board[0]}?session_id={session_id}", headers=headers,
                           json={"version": 1, "content": content})
    assert renamed.status_code == 200
    image = client.get(f"/api/board/images?session_id={session_id}", headers=headers).json()[0]
    assert (image["label"], image["folder"]) == ("A faca", "Armas")
    assert client.get(f"/api/board/images?session_id={session_id}").status_code == 401

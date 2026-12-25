import base64
import io
import json
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import initialize_database
from app.main import app


TOKEN = "token-do-app"
PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=="
ZIP = {"Content-Type": "application/zip"}


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch, tmp_path):
    monkeypatch.setattr(settings, "database_path", tmp_path / "test.db")
    monkeypatch.setattr(settings, "uploads_path", tmp_path / "uploads")
    monkeypatch.setattr(settings, "desktop_token", TOKEN)
    initialize_database()
    with TestClient(app, client=("127.0.0.1", 50000), headers={"X-Desktop-Token": TOKEN}) as test_client:
        yield test_client


def element(type_: str, content: dict) -> dict:
    return {"type": type_, "x": 1, "y": 2, "width": 3, "height": 4, "content": content}


def open_case(client: TestClient, case_id: str) -> dict:
    token = client.post(f"/api/cases/{case_id}/open").json()["token"]
    return {"Authorization": f"Bearer {token}"}


def board(client: TestClient, case_id: str) -> list[dict]:
    return client.get(f"/api/board?session_id={case_id}", headers=open_case(client, case_id)).json()["elements"]


def build_case(client: TestClient) -> str:
    case_id = client.post("/api/cases", json={"name": "Mansão"}).json()["session"]["id"]
    headers = open_case(client, case_id)
    url = f"/api/board/elements?session_id={case_id}"

    def add(payload: dict) -> dict:
        response = client.post(url, headers=headers, json=payload)
        assert response.status_code == 201
        return response.json()

    photo = add(element("image", {"src": PIXEL, "caption": "Relógio"}))
    add(element("shape", {"shape": "pin", "target_id": photo["id"]}))
    add(element("text", {"text": f"Ver #{photo['id']} e [o relógio](#{photo['id']})"}))
    clue = client.post(f"/api/evidence?session_id={case_id}", headers=headers, json={"title": "Bilhete"}).json()
    client.post(f"/api/evidence/{clue['id']}/elements?session_id={case_id}", headers=headers,
                json=element("image", {"src": PIXEL}))
    client.patch(f"/api/sessions/{case_id}", headers=headers, json={"icon": PIXEL})
    return case_id


def test_exported_case_comes_back_complete_with_its_images(client: TestClient) -> None:
    case_id = build_case(client)
    exported = client.get(f"/api/cases/{case_id}/export")
    assert exported.status_code == 200
    original = board(client, case_id)

    assert client.delete(f"/api/cases/{case_id}").status_code == 204
    assert list(settings.uploads_path.iterdir()) == []

    imported = client.post("/api/cases/import", content=exported.content, headers=ZIP)
    assert imported.status_code == 201
    case = imported.json()
    assert (case["name"], case["clue_count"], case["status"]) == ("Mansão", 1, "active")
    assert client.get(case["icon"]).content == base64.b64decode(PIXEL.split(",")[1])

    photo, pin, text = board(client, case["id"])
    assert photo["id"] != original[0]["id"]
    assert photo["content"] == original[0]["content"]
    assert pin["content"]["target_id"] == photo["id"]
    assert text["content"]["text"] == f"Ver #{photo['id']} e [o relógio](#{photo['id']})"
    assert client.get(photo["content"]["src"]).status_code == 200


def test_importing_next_to_the_original_makes_a_second_case(client: TestClient) -> None:
    case_id = build_case(client)
    data = client.get(f"/api/cases/{case_id}/export").content

    copy = client.post("/api/cases/import", content=data, headers=ZIP).json()

    assert copy["name"] == "Mansão (2)"
    assert len(board(client, copy["id"])) == len(board(client, case_id)) == 3


def zipped(files: dict[str, str]) -> bytes:
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        for name, text in files.items():
            archive.writestr(name, text)
    return output.getvalue()


MANIFEST = json.dumps({"format": "sherlock-notes-case", "version": 1, "name": "Caso"})


@pytest.mark.parametrize("data", [
    b"isto nao e um zip",
    zipped({"outro.txt": "x"}),
    zipped({"case.json": "{}"}),
    zipped({"case.json": MANIFEST, "media/../fora.png": "x"}),
    zipped({"case.json": MANIFEST, f"media/{'0' * 64}.png": "conteudo trocado"}),
])
def test_a_file_that_is_not_a_backup_changes_nothing(client: TestClient, data: bytes) -> None:
    response = client.post("/api/cases/import", content=data, headers=ZIP)

    assert response.status_code == 400
    assert client.get("/api/cases").json() == []
    assert list(settings.uploads_path.iterdir()) == []

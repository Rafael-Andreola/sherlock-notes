import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import initialize_database
from app.main import app


PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=="


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch, tmp_path):
    monkeypatch.setattr(settings, "database_path", tmp_path / "test.db")
    monkeypatch.setattr(settings, "uploads_path", tmp_path / "uploads")
    initialize_database()
    with TestClient(app) as test_client:
        yield test_client


def new_session(client: TestClient) -> tuple[str, dict]:
    created = client.post(
        "/api/sessions",
        json={"name": "Caso", "master_name": "Mestre", "master_password": "senha-mestre"},
    ).json()
    return created["session"]["id"], {"Authorization": f"Bearer {created['token']}"}


def image_element(src: str) -> dict:
    return {"type": "image", "x": 0, "y": 0, "width": 10, "height": 10, "content": {"src": src}}


def test_inline_images_are_stored_as_files(client: TestClient) -> None:
    session_id, headers = new_session(client)
    url = f"/api/board/elements?session_id={session_id}"

    first = client.post(url, headers=headers, json=image_element(PIXEL)).json()
    second = client.post(url, headers=headers, json=image_element(PIXEL)).json()

    src = first["content"]["src"]
    assert src.startswith("/api/media/") and second["content"]["src"] == src
    assert len(list(settings.uploads_path.iterdir())) == 1
    served = client.get(src)
    assert served.status_code == 200
    assert served.headers["content-type"] == "image/png"
    assert client.get("/api/media/..%2Ftest.db").status_code == 404


def test_master_of_another_session_cannot_delete_clue_elements(client: TestClient) -> None:
    session_id, headers = new_session(client)
    other_id, other_headers = new_session(client)
    evidence = client.post(
        f"/api/evidence?session_id={session_id}", headers=headers, json={"title": "Pista"}
    ).json()
    elements = f"/api/evidence/{evidence['id']}/elements"
    element = client.post(f"{elements}?session_id={session_id}", headers=headers, json=image_element(PIXEL)).json()

    refused = client.delete(f"{elements}/{element['id']}?session_id={other_id}", headers=other_headers)

    assert refused.status_code == 404
    assert len(client.get(f"{elements}?session_id={session_id}", headers=headers).json()) == 1

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import database_connection, initialize_database
from app.main import app


TOKEN = "token-do-app"
DESKTOP = {"X-Desktop-Token": TOKEN}


@pytest.fixture
def database(monkeypatch: pytest.MonkeyPatch, tmp_path):
    monkeypatch.setattr(settings, "database_path", tmp_path / "test.db")
    monkeypatch.setattr(settings, "uploads_path", tmp_path / "uploads")
    monkeypatch.setattr(settings, "desktop_token", TOKEN)
    initialize_database()


@pytest.fixture
def client(database):
    with TestClient(app, client=("127.0.0.1", 50000), headers=DESKTOP) as test_client:
        yield test_client


def bearer(auth: dict) -> dict:
    return {"Authorization": f"Bearer {auth['token']}"}


def create_table_session(client: TestClient, name: str = "Caso antigo") -> dict:
    response = client.post(
        "/api/sessions",
        json={"name": name, "master_name": "Mestre", "master_password": "senha-mestre"},
    )
    assert response.status_code == 201
    return response.json()


def test_create_and_open_case_without_credentials(client: TestClient) -> None:
    created = client.post("/api/cases", json={"name": "  Caso novo  "})
    assert created.status_code == 201
    auth = created.json()
    assert auth["session"]["name"] == "Caso novo"
    assert auth["session"]["access_code"] is None

    case_id = auth["session"]["id"]
    opened = client.post(f"/api/cases/{case_id}/open")
    assert opened.status_code == 200
    board = client.get(f"/api/board?session_id={case_id}", headers=bearer(opened.json()))
    assert board.status_code == 200


def test_blank_name_is_rejected(client: TestClient) -> None:
    assert client.post("/api/cases", json={"name": "   "}).status_code == 422


def test_existing_session_keeps_its_content(client: TestClient) -> None:
    old = create_table_session(client)
    case_id = old["session"]["id"]
    clue = client.post(
        f"/api/evidence?session_id={case_id}",
        headers=bearer(old),
        json={"title": "Relógio parado", "description": "", "visibility_status": "hidden"},
    )
    assert clue.status_code == 201

    listed = client.get("/api/cases").json()
    assert [(case["id"], case["clue_count"]) for case in listed] == [(case_id, 1)]

    opened = client.post(f"/api/cases/{case_id}/open").json()
    assert opened["player"]["id"] == old["player"]["id"]
    clues = client.get(f"/api/evidence?session_id={case_id}", headers=bearer(opened)).json()
    assert [item["title"] for item in clues] == ["Relógio parado"]


def test_list_orders_by_most_recent_activity(client: TestClient) -> None:
    ids = [create_table_session(client, name)["session"]["id"] for name in ("A", "B", "C")]
    with database_connection() as connection:
        # Same day in the two formats found in real databases.
        for case_id, moment in zip(
            ids, ("2026-12-20 10:00:00", "2026-12-20T12:00:00+00:00", "2026-12-20 11:00:00")
        ):
            connection.execute("UPDATE sessions SET updated_at = ? WHERE id = ?", (moment, case_id))
        connection.execute("UPDATE players SET last_seen_at = NULL")
        connection.commit()
    assert [case["name"] for case in client.get("/api/cases").json()] == ["B", "C", "A"]


def test_archived_case_is_listed_and_can_be_restored(client: TestClient) -> None:
    auth = client.post("/api/cases", json={"name": "Caso"}).json()
    case_id = auth["session"]["id"]
    assert client.post(f"/api/sessions/{case_id}/close", headers=bearer(auth)).status_code == 200

    assert client.get("/api/cases").json()[0]["status"] == "closed"
    assert client.post(f"/api/cases/{case_id}/open").status_code == 409
    assert client.post(f"/api/cases/{case_id}/restore").json()["status"] == "active"
    assert client.post(f"/api/cases/{case_id}/open").status_code == 200


def test_deleting_a_case_erases_its_contents_and_unused_images(client: TestClient) -> None:
    shared = "data:image/png;base64,iVBORw0KGgo="
    own = "data:image/png;base64,iVBORw0KGgoAAAA="
    doomed, kept = (client.post("/api/cases", json={"name": name}).json() for name in ("Sai", "Fica"))

    def paste(auth: dict, src: str) -> str:
        picture = {"type": "image", "x": 0, "y": 0, "width": 10, "height": 10, "content": {"src": src}}
        url = f"/api/board/elements?session_id={auth['session']['id']}"
        created = client.post(url, headers=bearer(auth), json=picture)
        assert created.status_code == 201
        return created.json()["content"]["src"]

    own_url, shared_url = paste(doomed, own), paste(doomed, shared)
    paste(kept, shared)
    case_id = doomed["session"]["id"]
    clue = client.post(f"/api/evidence?session_id={case_id}", headers=bearer(doomed),
                       json={"title": "Bilhete", "description": "", "visibility_status": "hidden"})
    assert clue.status_code == 201

    assert client.delete(f"/api/cases/{case_id}").status_code == 204
    assert [case["name"] for case in client.get("/api/cases").json()] == ["Fica"]
    assert client.get(own_url).status_code == 404
    assert client.get(shared_url).status_code == 200
    with database_connection() as connection:
        counts = [connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
                  for table in ("players", "investigation_boards", "board_elements", "evidences")]
    assert counts == [1, 1, 1, 0]
    assert client.delete(f"/api/cases/{case_id}").status_code == 404


def test_unknown_case(client: TestClient) -> None:
    assert client.post("/api/cases/nada/open").status_code == 404
    assert client.post("/api/cases/nada/restore").status_code == 404


SOLO_ROUTES = [
    ("GET", "/api/cases"),
    ("POST", "/api/cases"),
    ("POST", "/api/cases/x/open"),
    ("POST", "/api/cases/x/restore"),
    ("DELETE", "/api/cases/x"),
    ("GET", "/api/cases/x/export"),
    ("POST", "/api/cases/import"),
]


@pytest.mark.parametrize(("method", "path"), SOLO_ROUTES)
def test_solo_routes_are_closed_outside_the_desktop_app(database, monkeypatch, method: str, path: str) -> None:
    body = {"name": "Invasão"}

    local = TestClient(app, client=("127.0.0.1", 50000))
    assert local.request(method, path, json=body).status_code == 403
    assert local.request(method, path, json=body, headers={"X-Desktop-Token": "errado"}).status_code == 403

    remote = TestClient(app, client=("192.168.0.20", 50000))
    assert remote.request(method, path, json=body, headers=DESKTOP).status_code == 404

    # Backend started by hand, as in table mode: no token configured.
    monkeypatch.setattr(settings, "desktop_token", None)
    assert local.request(method, path, json=body, headers=DESKTOP).status_code == 404
    assert local.request(method, path, json=body, headers={"X-Desktop-Token": ""}).status_code == 404


def test_case_icon_is_stored_as_a_file_and_can_be_removed(client: TestClient) -> None:
    auth = client.post("/api/cases", json={"name": "Caso"}).json()
    case_id = auth["session"]["id"]
    url = f"/api/sessions/{case_id}"

    saved = client.patch(url, headers=bearer(auth), json={"icon": "data:image/png;base64,iVBORw0KGgo="})
    assert saved.status_code == 200
    icon = saved.json()["icon"]
    assert icon.startswith("/api/media/")
    assert client.get(icon).status_code == 200
    assert client.get("/api/cases").json()[0]["icon"] == icon
    assert client.post(f"/api/cases/{case_id}/open").json()["session"]["icon"] == icon

    renamed = client.patch(url, headers=bearer(auth), json={"name": "Outro"})
    assert renamed.json()["icon"] == icon

    assert client.patch(url, headers=bearer(auth), json={"icon": "http://exemplo/a.png"}).status_code == 422
    assert client.patch(url, headers=bearer(auth), json={"icon": ""}).json()["icon"] is None

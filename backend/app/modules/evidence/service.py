import json
import secrets

from app.core.database import database_connection
from app.modules.boards.links import with_dependents
from app.modules.boards.service import create_element


def create_evidence(session_id: str, created_by: str, payload: dict) -> dict:
    evidence_id = secrets.token_urlsafe(12)
    with database_connection() as connection:
        connection.execute(
            """
            INSERT INTO evidences
                (id, session_id, title, description, media_file_id, visibility_status, board_x, board_y, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                evidence_id,
                session_id,
                payload["title"],
                payload["description"],
                payload.get("media_file_id"),
                payload["visibility_status"],
                payload["board_x"],
                payload["board_y"],
                created_by,
            ),
        )
        connection.commit()
        row = connection.execute("SELECT * FROM evidences WHERE id = ?", (evidence_id,)).fetchone()
    return dict(row)


def list_evidences(session_id: str, role: str) -> list[dict]:
    with database_connection() as connection:
        if role == "master":
            rows = connection.execute(
                "SELECT * FROM evidences WHERE session_id = ? ORDER BY created_at ASC",
                (session_id,),
            ).fetchall()
        else:
            rows = connection.execute(
                """
                SELECT * FROM evidences
                WHERE session_id = ? AND visibility_status = 'revealed'
                ORDER BY created_at ASC
                """,
                (session_id,),
            ).fetchall()
    return [dict(row) for row in rows]


def get_evidence(session_id: str, evidence_id: str, role: str) -> dict | None:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT * FROM evidences WHERE id = ? AND session_id = ?",
            (evidence_id, session_id),
        ).fetchone()
    if row is None:
        return None
    evidence = dict(row)
    if role != "master" and evidence["visibility_status"] != "revealed":
        return None
    return evidence


def set_evidence_visibility(session_id: str, evidence_id: str, visibility_status: str) -> dict | None:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT id FROM evidences WHERE id = ? AND session_id = ?",
            (evidence_id, session_id),
        ).fetchone()
        if row is None:
            return None
        connection.execute(
            """
            UPDATE evidences
            SET visibility_status = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND session_id = ?
            """,
            (visibility_status, evidence_id, session_id),
        )
        connection.commit()
        updated = connection.execute("SELECT * FROM evidences WHERE id = ?", (evidence_id,)).fetchone()
    return dict(updated)


def delete_evidence(session_id: str, evidence_id: str) -> bool:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT id FROM evidences WHERE id = ? AND session_id = ?",
            (evidence_id, session_id),
        ).fetchone()
        if row is None:
            return False
        connection.execute(
            "UPDATE board_elements SET evidence_id = NULL WHERE evidence_id = ?",
            (evidence_id,),
        )
        result = connection.execute(
            "DELETE FROM evidences WHERE id = ? AND session_id = ?",
            (evidence_id, session_id),
        )
        connection.commit()
    return result.rowcount > 0


def update_evidence(session_id: str, evidence_id: str, payload: dict) -> dict | None:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT id FROM evidences WHERE id = ? AND session_id = ?",
            (evidence_id, session_id),
        ).fetchone()
        if row is None:
            return None

        fields = ("title", "description", "media_file_id", "board_x", "board_y")
        updates = []
        values = []
        for field in fields:
            if payload[field] is not None:
                updates.append(f"{field} = ?")
                values.append(payload[field])

        if updates:
            updates.append("updated_at = CURRENT_TIMESTAMP")
            values.extend([evidence_id, session_id])
            connection.execute(
                f"UPDATE evidences SET {', '.join(updates)} WHERE id = ? AND session_id = ?",
                values,
            )
            connection.commit()

        updated = connection.execute("SELECT * FROM evidences WHERE id = ?", (evidence_id,)).fetchone()
    return dict(updated)


def delete_evidence(session_id: str, evidence_id: str) -> bool:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT id FROM evidences WHERE id = ? AND session_id = ?",
            (evidence_id, session_id),
        ).fetchone()
        if row is None:
            return False
        connection.execute(
            "UPDATE board_elements SET evidence_id = NULL WHERE evidence_id = ?",
            (evidence_id,),
        )
        result = connection.execute(
            "DELETE FROM evidences WHERE id = ? AND session_id = ?",
            (evidence_id, session_id),
        )
        connection.commit()
    return result.rowcount > 0


def list_evidence_elements(session_id: str, evidence_id: str, role: str) -> list[dict] | None:
    evidence = get_evidence(session_id, evidence_id, role)
    if evidence is None:
        return None
    with database_connection() as connection:
        rows = connection.execute(
            """
            SELECT * FROM evidence_elements
            WHERE evidence_id = ?
            ORDER BY z_index ASC, created_at ASC
            """,
            (evidence_id,),
        ).fetchall()
    elements = []
    for row in rows:
        item = dict(row)
        item["content"] = json.loads(item.pop("content_json"))
        elements.append(item)
    return elements


def create_evidence_element(session_id: str, evidence_id: str, created_by: str, payload: dict) -> dict | None:
    evidence = get_evidence(session_id, evidence_id, "master")
    if evidence is None:
        return None
    element_id = payload.get("id") or secrets.token_urlsafe(12)
    with database_connection() as connection:
        connection.execute(
            """
            INSERT INTO evidence_elements
                (id, evidence_id, type, x, y, width, height, rotation, z_index,
                 content_json, version, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                element_id,
                evidence_id,
                payload["type"],
                payload["x"],
                payload["y"],
                payload["width"],
                payload["height"],
                payload["rotation"],
                payload["z_index"],
                json.dumps(payload["content"], ensure_ascii=False),
                created_by,
            ),
        )
        connection.commit()
        row = connection.execute("SELECT * FROM evidence_elements WHERE id = ?", (element_id,)).fetchone()
    item = dict(row)
    item["content"] = json.loads(item.pop("content_json"))
    return item


def update_evidence_element(session_id: str, evidence_id: str, element_id: str, payload: dict) -> tuple[str, dict | None]:
    if get_evidence(session_id, evidence_id, "master") is None:
        return "not_found", None
    with database_connection() as connection:
        row = connection.execute(
            "SELECT * FROM evidence_elements WHERE id = ? AND evidence_id = ?",
            (element_id, evidence_id),
        ).fetchone()
        if row is None:
            return "not_found", None
        if row["version"] != payload["version"]:
            item = dict(row)
            item["content"] = json.loads(item.pop("content_json"))
            return "conflict", item

        fields = ("x", "y", "width", "height", "rotation", "z_index", "content")
        updates = []
        values = []
        for field in fields:
            if payload[field] is not None:
                if field == "content":
                    updates.append("content_json = ?")
                    values.append(json.dumps(payload[field], ensure_ascii=False))
                else:
                    updates.append(f"{field} = ?")
                    values.append(payload[field])
        updates.extend(["version = version + 1", "updated_at = CURRENT_TIMESTAMP"])
        values.extend([element_id, evidence_id])
        connection.execute(
            f"UPDATE evidence_elements SET {', '.join(updates)} WHERE id = ? AND evidence_id = ?",
            values,
        )
        connection.commit()
        updated = connection.execute("SELECT * FROM evidence_elements WHERE id = ?", (element_id,)).fetchone()
    item = dict(updated)
    item["content"] = json.loads(item.pop("content_json"))
    return "updated", item


def delete_evidence_element(session_id: str, evidence_id: str, element_id: str) -> bool:
    if get_evidence(session_id, evidence_id, "master") is None:
        return False
    with database_connection() as connection:
        rows = connection.execute(
            "SELECT id, content_json FROM evidence_elements WHERE evidence_id = ?", (evidence_id,)
        ).fetchall()
        if element_id not in {row["id"] for row in rows}:
            return False
        doomed = with_dependents(((row["id"], json.loads(row["content_json"])) for row in rows), element_id)
        connection.executemany("DELETE FROM evidence_elements WHERE id = ?", ((doomed_id,) for doomed_id in doomed))
        connection.commit()
    return True


def copy_evidence_element_to_board(session_id: str, evidence_id: str, element_id: str, created_by: str, role: str) -> dict | None:
    evidence = get_evidence(session_id, evidence_id, role)
    if evidence is None:
        return None
    with database_connection() as connection:
        row = connection.execute(
            "SELECT * FROM evidence_elements WHERE id = ? AND evidence_id = ?",
            (element_id, evidence_id),
        ).fetchone()
    if row is None:
        return None
    item = dict(row)
    content = json.loads(item.pop("content_json"))
    return create_element(session_id, created_by, {
        "type": item["type"],
        "x": item["x"] + 24,
        "y": item["y"] + 24,
        "width": item["width"],
        "height": item["height"],
        "rotation": item["rotation"],
        "z_index": item["z_index"],
        "evidence_id": None,
        "content": content,
    })


def evidence_is_visible_to_player(session_id: str, evidence_id: str) -> bool:
    with database_connection() as connection:
        row = connection.execute(
            """
            SELECT 1 FROM evidences
            WHERE id = ? AND session_id = ? AND visibility_status = 'revealed'
            """,
            (evidence_id, session_id),
        ).fetchone()
    return row is not None

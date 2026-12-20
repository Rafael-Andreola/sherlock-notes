import json
import secrets

from app.core.database import database_connection


ELEMENT_TYPES = {"text", "image", "document", "arrow", "shape", "drawing"}


def ensure_board(session_id: str) -> dict:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT id, session_id, name, created_at, updated_at FROM investigation_boards WHERE session_id = ?",
            (session_id,),
        ).fetchone()
        if row is None:
            board_id = secrets.token_urlsafe(12)
            connection.execute(
                "INSERT INTO investigation_boards (id, session_id, name) VALUES (?, ?, 'Quadro de investigação')",
                (board_id, session_id),
            )
            connection.commit()
            row = connection.execute(
                "SELECT id, session_id, name, created_at, updated_at FROM investigation_boards WHERE id = ?",
                (board_id,),
            ).fetchone()
        return dict(row)


def get_board(session_id: str, role: str = "master") -> dict:
    board = ensure_board(session_id)
    with database_connection() as connection:
        if role == "master":
            rows = connection.execute(
                """
                SELECT id, board_id, evidence_id, type, x, y, width, height,
                       rotation, z_index, content_json, version, created_by,
                       created_at, updated_at
                FROM board_elements
                WHERE board_id = ? AND evidence_id IS NULL
                ORDER BY z_index ASC, created_at ASC
                """,
                (board["id"],),
            ).fetchall()
        else:
            rows = connection.execute(
                """
                SELECT be.id, be.board_id, be.evidence_id, be.type, be.x, be.y,
                       be.width, be.height, be.rotation, be.z_index,
                       be.content_json, be.version, be.created_by,
                       be.created_at, be.updated_at
                FROM board_elements AS be
                LEFT JOIN evidences AS ev ON ev.id = be.evidence_id
                WHERE be.board_id = ?
                  AND be.evidence_id IS NULL
                ORDER BY be.z_index ASC, be.created_at ASC
                """,
                (board["id"],),
            ).fetchall()

    elements = []
    for row in rows:
        item = dict(row)
        item["content"] = json.loads(item.pop("content_json"))
        elements.append(item)
    return {**board, "elements": elements}


def get_element(session_id: str, element_id: str, role: str = "master") -> dict | None:
    board = ensure_board(session_id)
    with database_connection() as connection:
        row = connection.execute(
            """
            SELECT board_elements.* FROM board_elements
            LEFT JOIN evidences ON evidences.id = board_elements.evidence_id
            WHERE board_elements.id = ?
              AND board_elements.board_id = ?
              AND (
                ? = 'master'
                OR board_elements.evidence_id IS NULL
                OR evidences.visibility_status = 'revealed'
              )
            """,
            (element_id, board["id"], role),
        ).fetchone()
    if row is None:
        return None
    item = dict(row)
    item["content"] = json.loads(item.pop("content_json"))
    return item


def create_element(session_id: str, created_by: str, payload: dict) -> dict:
    board = ensure_board(session_id)
    if payload["type"] not in ELEMENT_TYPES:
        raise ValueError("Tipo de elemento inválido")

    element_id = secrets.token_urlsafe(12)
    with database_connection() as connection:
        connection.execute(
            """
            INSERT INTO board_elements
                (id, board_id, evidence_id, type, x, y, width, height,
                 rotation, z_index, content_json, version, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                element_id,
                board["id"],
                payload.get("evidence_id"),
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
        row = connection.execute(
            "SELECT * FROM board_elements WHERE id = ?",
            (element_id,),
        ).fetchone()
    item = dict(row)
    item["content"] = json.loads(item.pop("content_json"))
    return item


def update_element(session_id: str, element_id: str, payload: dict) -> tuple[str, dict | None]:
    board = ensure_board(session_id)
    with database_connection() as connection:
        row = connection.execute(
            "SELECT * FROM board_elements WHERE id = ? AND board_id = ?",
            (element_id, board["id"]),
        ).fetchone()
        if row is None:
            return "not_found", None

        if row["version"] != payload["version"]:
            current = dict(row)
            current["content"] = json.loads(current.pop("content_json"))
            return "conflict", current

        fields = ("x", "y", "width", "height", "rotation", "z_index", "evidence_id", "content")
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

        updates.append("version = version + 1")
        updates.append("updated_at = CURRENT_TIMESTAMP")
        values.extend([element_id, board["id"]])
        connection.execute(
            f"UPDATE board_elements SET {', '.join(updates)} WHERE id = ? AND board_id = ?",
            values,
        )
        connection.commit()
        updated = connection.execute(
            "SELECT * FROM board_elements WHERE id = ?",
            (element_id,),
        ).fetchone()

    item = dict(updated)
    item["content"] = json.loads(item.pop("content_json"))
    return "updated", item


def delete_element(session_id: str, element_id: str) -> bool:
    board = ensure_board(session_id)
    with database_connection() as connection:
        row = connection.execute(
            "SELECT id FROM board_elements WHERE id = ? AND board_id = ?",
            (element_id, board["id"]),
        ).fetchone()
        if row is None:
            return False

        linked_arrows = connection.execute(
            """
            SELECT id, content_json
            FROM board_elements
            WHERE board_id = ? AND type = 'arrow'
            """,
            (board["id"],),
        ).fetchall()

        arrow_ids = []
        for arrow in linked_arrows:
            content = json.loads(arrow["content_json"])
            if content.get("from_id") == element_id or content.get("to_id") == element_id:
                arrow_ids.append(arrow["id"])

        if arrow_ids:
            connection.executemany(
                "DELETE FROM board_elements WHERE id = ? AND board_id = ?",
                ((arrow_id, board["id"]) for arrow_id in arrow_ids),
            )

        connection.execute("DELETE FROM board_elements WHERE id = ?", (element_id,))
        connection.commit()
        return True

import secrets
from datetime import datetime, timedelta, timezone

from app.core.config import settings
from app.core.database import database_connection
from app.core.media import FILE_NAME
from app.modules.sessions.service import create_session, issue_token, now_iso


LOCAL_PROFILE_NAME = "Perfil local"
# The app can stay open beside a game for days, so solo tokens outlive table-mode ones.
SOLO_TOKEN_LIFETIME = timedelta(days=30)

# updated_at mixes SQLite and ISO 8601 formats, so both sides are normalized before comparing.
CASE_QUERY = """
    SELECT s.id, s.name, s.status, s.icon,
           (SELECT COUNT(*) FROM evidences e WHERE e.session_id = s.id) AS clue_count,
           MAX(
               strftime('%Y-%m-%dT%H:%M:%fZ', s.updated_at),
               COALESCE(
                   (SELECT MAX(strftime('%Y-%m-%dT%H:%M:%fZ', p.last_seen_at))
                    FROM players p WHERE p.session_id = s.id AND p.role = 'master'),
                   ''
               )
           ) AS last_activity_at
    FROM sessions s
"""


def list_cases() -> list[dict]:
    with database_connection() as connection:
        rows = connection.execute(
            f"{CASE_QUERY} ORDER BY last_activity_at DESC, s.rowid DESC"
        ).fetchall()
        return [dict(row) for row in rows]


def get_case(case_id: str) -> dict | None:
    with database_connection() as connection:
        row = connection.execute(f"{CASE_QUERY} WHERE s.id = ?", (case_id,)).fetchone()
        return dict(row) if row else None


def create_case(name: str) -> dict:
    # Solo access uses neither password nor access code, so none is hashed.
    session, *_ = create_session(name, LOCAL_PROFILE_NAME, None)
    return open_case(session["id"])


def open_case(case_id: str) -> dict | None:
    """Authenticate as the case owner, whether created in solo or in table mode."""
    with database_connection() as connection:
        session = connection.execute(
            "SELECT id, name, status, icon FROM sessions WHERE id = ? AND status = 'active'", (case_id,)
        ).fetchone()
        profile = connection.execute(
            """
            SELECT id, display_name, role FROM players
            WHERE session_id = ? AND role = 'master' ORDER BY created_at LIMIT 1
            """,
            (case_id,),
        ).fetchone()
        if session is None or profile is None:
            return None
        connection.execute(
            "DELETE FROM auth_tokens WHERE player_id = ? AND expires_at <= ?",
            (profile["id"], datetime.now(timezone.utc).isoformat()),
        )
        token, expires_at = issue_token(connection, case_id, profile["id"], SOLO_TOKEN_LIFETIME)

    return {
        "token": token,
        "expires_at": expires_at,
        "session": dict(session),
        "player": {**dict(profile), "last_seen_at": now_iso()},
    }


# Everything in the database that can name a stored image.
CASE_MEDIA_QUERY = """
    SELECT icon AS text, id AS session_id FROM sessions
    UNION ALL
    SELECT be.content_json, b.session_id
    FROM board_elements be JOIN investigation_boards b ON b.id = be.board_id
    UNION ALL
    SELECT ee.content_json, e.session_id
    FROM evidence_elements ee JOIN evidences e ON e.id = ee.evidence_id
"""


def delete_case(case_id: str) -> bool:
    """Erase the case, its contents and the image files that no other case uses."""
    with database_connection() as connection:
        if connection.execute("SELECT 1 FROM sessions WHERE id = ?", (case_id,)).fetchone() is None:
            return False
        own: set[str] = set()
        others: set[str] = set()
        for row in connection.execute(CASE_MEDIA_QUERY):
            names = own if row["session_id"] == case_id else others
            names.update(match[0] for match in FILE_NAME.finditer(row["text"] or ""))
        # Clues and the board go first: their rows point at the players the session takes with it.
        connection.execute("DELETE FROM evidences WHERE session_id = ?", (case_id,))
        connection.execute("DELETE FROM investigation_boards WHERE session_id = ?", (case_id,))
        connection.execute("DELETE FROM sessions WHERE id = ?", (case_id,))
        connection.commit()

    for name in own - others:
        (settings.uploads_path / name).unlink(missing_ok=True)
    return True


def restore_case(case_id: str) -> dict | None:
    with database_connection() as connection:
        connection.execute(
            "UPDATE sessions SET status = 'active', updated_at = ? WHERE id = ?",
            (now_iso(), case_id),
        )
        connection.commit()
    return get_case(case_id)

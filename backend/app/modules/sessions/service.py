import secrets
import sqlite3
from datetime import datetime, timedelta, timezone

from app.core.database import database_connection
from app.core.media import store_inline_image
from app.modules.sessions.security import hash_token


TOKEN_LIFETIME = timedelta(hours=12)
# Writing on every request would take the SQLite write lock even for reads.
LAST_SEEN_INTERVAL = timedelta(seconds=60)
# Cases have no password or access code, but the columns of older databases require a value.
NO_SECRET = "disabled"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_session(name: str, master_name: str) -> str:
    """Create a case with its owner profile and board, and return its id."""
    session_id = secrets.token_urlsafe(12)

    with database_connection() as connection:
        connection.execute("BEGIN")
        connection.execute(
            "INSERT INTO sessions (id, name, access_code_hash, status) VALUES (?, ?, ?, 'active')",
            (session_id, name.strip(), NO_SECRET),
        )
        connection.execute(
            "INSERT INTO players (id, session_id, display_name, role, credential_hash) VALUES (?, ?, ?, 'master', ?)",
            (secrets.token_urlsafe(12), session_id, master_name.strip(), NO_SECRET),
        )
        connection.execute(
            "INSERT INTO investigation_boards (id, session_id, name) VALUES (?, ?, 'Quadro de investigação')",
            (secrets.token_urlsafe(12), session_id),
        )
        connection.commit()

    return session_id


def issue_token(
    connection: sqlite3.Connection | None,
    session_id: str,
    player_id: str,
    lifetime: timedelta = TOKEN_LIFETIME,
) -> tuple[str, str]:
    token = secrets.token_urlsafe(32)
    expires_at = (datetime.now(timezone.utc) + lifetime).isoformat()

    owns_connection = connection is None
    if owns_connection:
        context = database_connection()
        connection = context.__enter__()

    try:
        assert connection is not None
        connection.execute(
            "INSERT INTO auth_tokens (token_hash, player_id, session_id, expires_at) VALUES (?, ?, ?, ?)",
            (hash_token(token), player_id, session_id, expires_at),
        )
        connection.execute(
            "UPDATE players SET last_seen_at = ? WHERE id = ?",
            (now_iso(), player_id),
        )
        connection.commit()
    finally:
        if owns_connection:
            context.__exit__(None, None, None)

    return token, expires_at


def authenticate_token(token: str, session_id: str) -> dict | None:
    with database_connection() as connection:
        row = connection.execute(
            """
            SELECT p.id, p.session_id, p.display_name, p.role,
                   p.last_seen_at, s.status, t.expires_at
            FROM auth_tokens t
            JOIN players p ON p.id = t.player_id
            JOIN sessions s ON s.id = t.session_id
            WHERE t.token_hash = ? AND t.session_id = ?
            """,
            (hash_token(token), session_id),
        ).fetchone()

        if row is None:
            return None

        now = datetime.now(timezone.utc)
        if datetime.fromisoformat(row["expires_at"]) <= now:
            connection.execute("DELETE FROM auth_tokens WHERE token_hash = ?", (hash_token(token),))
            connection.commit()
            return None

        last_seen = row["last_seen_at"]
        if last_seen is None or now - datetime.fromisoformat(last_seen) >= LAST_SEEN_INTERVAL:
            connection.execute("UPDATE players SET last_seen_at = ? WHERE id = ?", (now.isoformat(), row["id"]))
            connection.commit()

        player = dict(row)
        del player["expires_at"]
        return player


def update_session(session_id: str, name: str | None, icon: str | None = None) -> dict | None:
    with database_connection() as connection:
        row = connection.execute("SELECT id FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if row is None:
            return None
        if name is not None:
            connection.execute(
                "UPDATE sessions SET name = ?, updated_at = ? WHERE id = ?",
                (name.strip(), now_iso(), session_id),
            )
        if icon is not None:
            stored = store_inline_image({"src": icon})["src"] if icon else None
            connection.execute(
                "UPDATE sessions SET icon = ?, updated_at = ? WHERE id = ?",
                (stored, now_iso(), session_id),
            )
        connection.commit()
        updated = connection.execute(
            "SELECT id, name, status, icon, created_at, updated_at FROM sessions WHERE id = ?",
            (session_id,),
        ).fetchone()
        return dict(updated)


def close_session(session_id: str) -> dict | None:
    with database_connection() as connection:
        row = connection.execute("SELECT id FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if row is None:
            return None
        connection.execute(
            "UPDATE sessions SET status = 'closed', updated_at = ? WHERE id = ?",
            (now_iso(), session_id),
        )
        connection.execute("DELETE FROM auth_tokens WHERE session_id = ?", (session_id,))
        connection.commit()
        updated = connection.execute(
            "SELECT id, name, status, created_at, updated_at FROM sessions WHERE id = ?",
            (session_id,),
        ).fetchone()
        return dict(updated)

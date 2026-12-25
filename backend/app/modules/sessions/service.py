import secrets
import sqlite3
from datetime import datetime, timedelta, timezone

from app.core.database import database_connection
from app.core.media import store_inline_image
from app.modules.sessions.security import hash_secret, hash_token, verify_secret


TOKEN_LIFETIME = timedelta(hours=12)
# Writing on every request would take the SQLite write lock even for reads.
LAST_SEEN_INTERVAL = timedelta(seconds=60)
# Matches no secret: verify_secret rejects it.
NO_SECRET = "disabled"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_session(name: str, master_name: str, master_password: str | None) -> tuple[dict, dict, str, str, str]:
    session_id = secrets.token_urlsafe(12)
    master_id = secrets.token_urlsafe(12)
    access_code = "".join(str(secrets.randbelow(10)) for _ in range(6))

    with database_connection() as connection:
        connection.execute("BEGIN")
        connection.execute(
            "INSERT INTO sessions (id, name, access_code_hash, status) VALUES (?, ?, ?, 'active')",
            (session_id, name.strip(), NO_SECRET if master_password is None else hash_secret(access_code)),
        )
        connection.execute(
            "INSERT INTO players (id, session_id, display_name, role, credential_hash) VALUES (?, ?, ?, 'master', ?)",
            (master_id, session_id, master_name.strip(), NO_SECRET if master_password is None else hash_secret(master_password)),
        )
        connection.execute(
            "INSERT INTO investigation_boards (id, session_id, name) VALUES (?, ?, 'Quadro de investigação')",
            (secrets.token_urlsafe(12), session_id),
        )
        connection.commit()

    token, expires_at = issue_token(connection=None, session_id=session_id, player_id=master_id)
    session = {"id": session_id, "name": name.strip(), "status": "active"}
    master = {"id": master_id, "display_name": master_name.strip(), "role": "master", "last_seen_at": None}
    return session, master, access_code, token, expires_at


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


def login(session_id: str, display_name: str, password: str) -> tuple[dict, dict, str, str] | None:
    with database_connection() as connection:
        session = connection.execute(
            "SELECT id, name, status FROM sessions WHERE id = ?", (session_id,)
        ).fetchone()
        if session is None or session["status"] != "active":
            return None

        player = connection.execute(
            "SELECT id, display_name, role, credential_hash, last_seen_at FROM players WHERE session_id = ? AND display_name = ?",
            (session_id, display_name.strip()),
        ).fetchone()
        if player is None or not verify_secret(password, player["credential_hash"]):
            return None

    token, expires_at = issue_token(connection=None, session_id=session_id, player_id=player["id"])
    session_dict = dict(session)
    player_dict = {
        "id": player["id"],
        "display_name": player["display_name"],
        "role": player["role"],
        "last_seen_at": now_iso(),
    }
    return session_dict, player_dict, token, expires_at


def join_session(access_code: str, display_name: str, password: str) -> tuple[dict, dict, str, str] | None:
    with database_connection() as connection:
        sessions = connection.execute(
            "SELECT id, name, status, access_code_hash FROM sessions WHERE status = 'active'"
        ).fetchall()

        session = next(
            (row for row in sessions if verify_secret(access_code, row["access_code_hash"])),
            None,
        )
        if session is None:
            return None

        existing = connection.execute(
            "SELECT id FROM players WHERE session_id = ? AND display_name = ?",
            (session["id"], display_name.strip()),
        ).fetchone()
        if existing is not None:
            return None

        player_id = secrets.token_urlsafe(12)
        connection.execute(
            "INSERT INTO players (id, session_id, display_name, role, credential_hash) VALUES (?, ?, ?, 'player', ?)",
            (player_id, session["id"], display_name.strip(), hash_secret(password)),
        )
        connection.commit()

    token, expires_at = issue_token(connection=None, session_id=session["id"], player_id=player_id)
    session_dict = {"id": session["id"], "name": session["name"], "status": session["status"]}
    player_dict = {"id": player_id, "display_name": display_name.strip(), "role": "player", "last_seen_at": now_iso()}
    return session_dict, player_dict, token, expires_at


def get_session(session_id: str) -> dict | None:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT id, name, status, icon, created_at, updated_at FROM sessions WHERE id = ?",
            (session_id,),
        ).fetchone()
        return dict(row) if row else None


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


def list_players(session_id: str) -> list[dict]:
    with database_connection() as connection:
        rows = connection.execute(
            "SELECT id, display_name, role, last_seen_at FROM players WHERE session_id = ? ORDER BY created_at",
            (session_id,),
        ).fetchall()
        return [dict(row) for row in rows]


def delete_player(session_id: str, player_id: str) -> bool:
    with database_connection() as connection:
        player = connection.execute(
            "SELECT role FROM players WHERE id = ? AND session_id = ?",
            (player_id, session_id),
        ).fetchone()
        if player is None or player["role"] == "master":
            return False
        connection.execute("DELETE FROM players WHERE id = ? AND session_id = ?", (player_id, session_id))
        connection.commit()
        return True


def logout(token: str) -> None:
    with database_connection() as connection:
        connection.execute("DELETE FROM auth_tokens WHERE token_hash = ?", (hash_token(token),))
        connection.commit()

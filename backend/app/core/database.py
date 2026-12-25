import sqlite3
from contextlib import contextmanager
from collections.abc import Iterator

from app.core.config import settings


def initialize_database() -> None:
    settings.database_path.parent.mkdir(parents=True, exist_ok=True)
    settings.uploads_path.mkdir(parents=True, exist_ok=True)

    with sqlite3.connect(settings.database_path) as connection:
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY,
                applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                access_code_hash TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('active', 'closed')),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )

        session_columns = {row[1] for row in connection.execute("PRAGMA table_info(sessions)").fetchall()}
        if "icon" not in session_columns:
            connection.execute("ALTER TABLE sessions ADD COLUMN icon TEXT")

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS players (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                display_name TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('master', 'player')),
                credential_hash TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                last_seen_at TEXT,
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
                UNIQUE(session_id, display_name)
            )
            """
        )

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS auth_tokens (
                token_hash TEXT PRIMARY KEY,
                player_id TEXT NOT NULL,
                session_id TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
            )
            """
        )

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS investigation_boards (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
            )
            """
        )

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS evidences (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                media_file_id TEXT,
                visibility_status TEXT NOT NULL CHECK (visibility_status IN ('hidden', 'revealed')),
                board_x REAL NOT NULL DEFAULT 24,
                board_y REAL NOT NULL DEFAULT 24,
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
                FOREIGN KEY (created_by) REFERENCES players(id)
            )
            """
        )

        evidence_columns = {
            row[1]
            for row in connection.execute("PRAGMA table_info(evidences)").fetchall()
        }
        if "board_x" not in evidence_columns:
            connection.execute("ALTER TABLE evidences ADD COLUMN board_x REAL NOT NULL DEFAULT 24")
        if "board_y" not in evidence_columns:
            connection.execute("ALTER TABLE evidences ADD COLUMN board_y REAL NOT NULL DEFAULT 24")

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS evidence_elements (
                id TEXT PRIMARY KEY,
                evidence_id TEXT NOT NULL,
                type TEXT NOT NULL CHECK (type IN ('text', 'image', 'document', 'arrow', 'shape', 'drawing')),
                x REAL NOT NULL,
                y REAL NOT NULL,
                width REAL NOT NULL,
                height REAL NOT NULL,
                rotation REAL NOT NULL DEFAULT 0,
                z_index INTEGER NOT NULL DEFAULT 0,
                content_json TEXT NOT NULL,
                version INTEGER NOT NULL DEFAULT 1,
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (evidence_id) REFERENCES evidences(id) ON DELETE CASCADE,
                FOREIGN KEY (created_by) REFERENCES players(id)
            )
            """
        )

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS board_elements (
                id TEXT PRIMARY KEY,
                board_id TEXT NOT NULL,
                evidence_id TEXT,
                type TEXT NOT NULL CHECK (type IN ('text', 'image', 'document', 'arrow', 'shape', 'drawing')),
                x REAL NOT NULL,
                y REAL NOT NULL,
                width REAL NOT NULL,
                height REAL NOT NULL,
                rotation REAL NOT NULL DEFAULT 0,
                z_index INTEGER NOT NULL DEFAULT 0,
                content_json TEXT NOT NULL,
                version INTEGER NOT NULL DEFAULT 1,
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (board_id) REFERENCES investigation_boards(id) ON DELETE CASCADE,
                FOREIGN KEY (created_by) REFERENCES players(id)
            )
            """
        )

        # Columns used to filter or cascade. players(session_id) is covered by its UNIQUE constraint.
        for table, column in (
            ("auth_tokens", "player_id"),
            ("auth_tokens", "session_id"),
            ("evidences", "session_id"),
            ("evidence_elements", "evidence_id"),
            ("board_elements", "board_id"),
            ("board_elements", "evidence_id"),
        ):
            connection.execute(f"CREATE INDEX IF NOT EXISTS idx_{table}_{column} ON {table} ({column})")

        connection.execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES ('002_sessions_players')"
        )
        connection.execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES ('003_investigation_board')"
        )
        connection.execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES ('004_evidences')"
        )
        connection.commit()


@contextmanager
def database_connection() -> Iterator[sqlite3.Connection]:
    connection = sqlite3.connect(settings.database_path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
    finally:
        connection.close()

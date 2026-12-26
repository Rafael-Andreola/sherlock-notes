import pytest

from app.core.database import database_connection
from app.core.media import store_inline_image


@pytest.fixture
def add_clue():
    """Insert a clue as the table mode left it in older cases; the app has no route for it."""
    def add(case_id: str, title: str = "Bilhete", image: str | None = None) -> None:
        with database_connection() as connection:
            author = connection.execute("SELECT id FROM players WHERE session_id = ?", (case_id,)).fetchone()[0]
            clue_id = f"clue-{case_id}"
            connection.execute(
                "INSERT INTO evidences (id, session_id, title, visibility_status, created_by) VALUES (?, ?, ?, 'hidden', ?)",
                (clue_id, case_id, title, author),
            )
            if image:
                content = store_inline_image({"src": image})
                connection.execute(
                    """
                    INSERT INTO evidence_elements (id, evidence_id, type, x, y, width, height, content_json, created_by)
                    VALUES (?, ?, 'image', 0, 0, 10, 10, ?, ?)
                    """,
                    (f"element-{case_id}", clue_id, f'{{"src": "{content["src"]}"}}', author),
                )
            connection.commit()

    return add

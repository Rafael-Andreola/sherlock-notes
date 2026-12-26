"""A whole case as one zip file: `case.json` plus the images it uses under `media/`."""
import hashlib
import io
import json
import re
import secrets
import sqlite3
import zipfile
import zlib
from typing import Literal

from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.database import database_connection
from app.core.media import FILE_NAME, save_media, store_inline_image
from app.modules.boards.schemas import ElementType
from app.modules.cases.service import LOCAL_PROFILE_NAME, delete_case, get_case, list_cases
from app.modules.sessions.service import create_session


MANIFEST = "case.json"
MEDIA_FOLDER = "media/"
MAX_MANIFEST_BYTES = 50 * 1024 * 1024
MAX_MEDIA_BYTES = 1024 * 1024 * 1024
# The "#id" that a text uses to point at another element.
MENTION = re.compile(r"#([A-Za-z0-9_-]{16,36})")
# An image in a backup is a file inside it or inline data, never an address to fetch.
IMAGE_SOURCE = re.compile(rf"(/api/media/{FILE_NAME.pattern}|data:image/[^,]*,.*)?", re.DOTALL)


class BackupElement(BaseModel):
    id: str = Field(min_length=1)
    type: ElementType
    x: float
    y: float
    width: float = Field(ge=0)
    height: float = Field(ge=0)
    rotation: float = 0
    z_index: int = 0
    content: dict
    created_at: str
    updated_at: str


class BackupBoardElement(BackupElement):
    evidence_id: str | None = None


class BackupEvidence(BaseModel):
    id: str
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=5000)
    visibility_status: Literal["hidden", "revealed"] = "hidden"
    board_x: float = 24
    board_y: float = 24
    created_at: str
    updated_at: str
    elements: list[BackupElement] = []


class BackupCase(BaseModel):
    format: Literal["sherlock-notes-case"]
    version: Literal[1]
    name: str = Field(min_length=1, max_length=100)
    icon: str | None = Field(default=None, pattern=rf"^/api/media/{FILE_NAME.pattern}$")
    board: list[BackupBoardElement] = []
    evidences: list[BackupEvidence] = []


class InvalidBackup(ValueError):
    pass


def _element(row: sqlite3.Row) -> dict:
    item = dict(row)
    item["content"] = json.loads(item.pop("content_json"))
    return item


def export_case(case_id: str) -> bytes | None:
    with database_connection() as connection:
        # One transaction, so a save in the middle of the export cannot leave the file inconsistent.
        connection.execute("BEGIN")
        session = connection.execute("SELECT name, icon FROM sessions WHERE id = ?", (case_id,)).fetchone()
        if session is None:
            return None
        board = [
            _element(row)
            for row in connection.execute(
                """
                SELECT be.* FROM board_elements be JOIN investigation_boards b ON b.id = be.board_id
                WHERE b.session_id = ? ORDER BY be.z_index, be.created_at, be.rowid
                """,
                (case_id,),
            )
        ]
        evidences = [
            dict(row)
            for row in connection.execute(
                "SELECT * FROM evidences WHERE session_id = ? ORDER BY created_at, rowid", (case_id,)
            )
        ]
        for evidence in evidences:
            evidence["elements"] = [
                _element(row)
                for row in connection.execute(
                    "SELECT * FROM evidence_elements WHERE evidence_id = ? ORDER BY z_index, created_at, rowid",
                    (evidence["id"],),
                )
            ]

    manifest = BackupCase.model_validate({
        "format": "sherlock-notes-case",
        "version": 1,
        "name": session["name"],
        "icon": session["icon"],
        "board": board,
        "evidences": evidences,
    }).model_dump_json()

    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        archive.writestr(MANIFEST, manifest, compress_type=zipfile.ZIP_DEFLATED)
        for name in sorted({match[0] for match in FILE_NAME.finditer(manifest)}):
            path = settings.uploads_path / name
            # Images are already compressed, so they are only stored.
            if path.is_file():
                archive.write(path, MEDIA_FOLDER + name)
    return output.getvalue()


def _read_media(archive: zipfile.ZipFile, entry: zipfile.ZipInfo) -> tuple[bytes, str]:
    name = entry.filename.removeprefix(MEDIA_FOLDER)
    if not FILE_NAME.fullmatch(name):
        raise InvalidBackup(name)
    data = archive.read(entry)
    digest, extension = name.split(".")
    if hashlib.sha256(data).hexdigest() != digest:
        raise InvalidBackup(name)
    return data, extension


def _read_backup(archive: zipfile.ZipFile) -> tuple[BackupCase, list[zipfile.ZipInfo]]:
    """Check the whole file before anything is written."""
    if archive.getinfo(MANIFEST).file_size > MAX_MANIFEST_BYTES:
        raise InvalidBackup(MANIFEST)
    case = BackupCase.model_validate_json(archive.read(MANIFEST))
    for element in [*case.board, *(element for evidence in case.evidences for element in evidence.elements)]:
        src = element.content.get("src", "")
        if not isinstance(src, str) or not IMAGE_SOURCE.fullmatch(src):
            raise InvalidBackup("src")
    media = [entry for entry in archive.infolist() if entry.filename.startswith(MEDIA_FOLDER)]
    if sum(entry.file_size for entry in media) > MAX_MEDIA_BYTES:
        raise InvalidBackup(MEDIA_FOLDER)
    for entry in media:
        _read_media(archive, entry)
    return case, media


def _relink(value, ids: dict[str, str]):
    """Point every link and mention at the new ids of the imported elements."""
    if isinstance(value, str):
        if value in ids:
            return ids[value]
        return MENTION.sub(lambda match: f"#{ids.get(match[1], match[1])}", value)
    if isinstance(value, dict):
        return {key: _relink(item, ids) for key, item in value.items()}
    if isinstance(value, list):
        return [_relink(item, ids) for item in value]
    return value


def _free_name(name: str) -> str:
    taken = {case["name"] for case in list_cases()}
    candidate, number = name, 1
    while candidate in taken:
        number += 1
        suffix = f" ({number})"
        candidate = f"{name[:100 - len(suffix)]}{suffix}"
    return candidate


def _insert_case(connection: sqlite3.Connection, case: BackupCase, case_id: str) -> None:
    board_id = connection.execute(
        "SELECT id FROM investigation_boards WHERE session_id = ?", (case_id,)
    ).fetchone()["id"]
    author = connection.execute("SELECT id FROM players WHERE session_id = ?", (case_id,)).fetchone()["id"]
    connection.execute("UPDATE sessions SET icon = ? WHERE id = ?", (case.icon, case_id))

    # New ids, so the same backup can be imported next to the case it came from.
    elements = [*case.board, *(element for evidence in case.evidences for element in evidence.elements)]
    ids = {element.id: secrets.token_urlsafe(12) for element in elements}
    evidence_ids = {evidence.id: secrets.token_urlsafe(12) for evidence in case.evidences}

    def values(element: BackupElement) -> tuple:
        content = store_inline_image(_relink(element.content, ids))
        return (
            element.type, element.x, element.y, element.width, element.height, element.rotation,
            element.z_index, json.dumps(content, ensure_ascii=False), author,
            element.created_at, element.updated_at,
        )

    for evidence in case.evidences:
        connection.execute(
            """
            INSERT INTO evidences (id, session_id, title, description, visibility_status,
                                   board_x, board_y, created_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                evidence_ids[evidence.id], case_id, evidence.title, evidence.description,
                evidence.visibility_status, evidence.board_x, evidence.board_y, author,
                evidence.created_at, evidence.updated_at,
            ),
        )
        for element in evidence.elements:
            connection.execute(
                """
                INSERT INTO evidence_elements (id, evidence_id, type, x, y, width, height, rotation,
                                               z_index, content_json, created_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (ids[element.id], evidence_ids[evidence.id], *values(element)),
            )
    for element in case.board:
        connection.execute(
            """
            INSERT INTO board_elements (id, board_id, evidence_id, type, x, y, width, height, rotation,
                                        z_index, content_json, created_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (ids[element.id], board_id, evidence_ids.get(element.evidence_id), *values(element)),
        )


def import_case(data: bytes) -> dict:
    """Create a new case from an exported file. Raises InvalidBackup when the file is not one."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            case, media = _read_backup(archive)
            for entry in media:
                save_media(*_read_media(archive, entry))
    # What a damaged or foreign file raises while being read.
    except (zipfile.BadZipFile, zlib.error, KeyError, ValueError, RuntimeError, NotImplementedError, EOFError) as error:
        raise InvalidBackup("Este arquivo não é um backup de caso válido") from error

    case_id = create_session(_free_name(case.name), LOCAL_PROFILE_NAME)
    try:
        with database_connection() as connection:
            _insert_case(connection, case, case_id)
            connection.commit()
    except Exception as error:
        delete_case(case_id)
        if isinstance(error, sqlite3.IntegrityError):
            raise InvalidBackup("Este arquivo não é um backup de caso válido") from error
        raise
    return get_case(case_id)

"""Images are kept as files, so element content holds only a short URL."""
import base64
import binascii
import hashlib
import re

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import FileResponse

from app.core.config import settings


EXTENSIONS = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/bmp": "bmp"}
# The name is the hash of the file, so it cannot be guessed without already having the image.
FILE_NAME = re.compile(r"[0-9a-f]{64}\.(png|jpg|webp|gif|bmp)")
DATA_URL = re.compile(r"data:(image/[a-z]+);base64,")

router = APIRouter(prefix="/api/media", tags=["media"])


def store_inline_image(content: dict) -> dict:
    """Replace a base64 image in `content.src` with the URL of a stored file."""
    src = content.get("src")
    match = DATA_URL.match(src) if isinstance(src, str) else None
    extension = EXTENSIONS.get(match[1]) if match else None
    if extension is None:
        return content
    try:
        data = base64.b64decode(src[match.end():], validate=True)
    except binascii.Error:
        return content

    return {**content, "src": f"/api/media/{save_media(data, extension)}"}


def save_media(data: bytes, extension: str) -> str:
    """Keep the file under the name of its hash and return that name."""
    name = f"{hashlib.sha256(data).hexdigest()}.{extension}"
    path = settings.uploads_path / name
    if not path.exists():
        settings.uploads_path.mkdir(parents=True, exist_ok=True)
        partial = path.with_name(f"{name}.part")
        partial.write_bytes(data)
        partial.replace(path)
    return name


# No token: <img> cannot send one, and only who can read the element learns the name.
@router.get("/{name}")
def retrieve_media(name: str) -> FileResponse:
    path = settings.uploads_path / name
    if not FILE_NAME.fullmatch(name) or not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Arquivo não encontrado")
    return FileResponse(path, headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "max-age=31536000, immutable"})

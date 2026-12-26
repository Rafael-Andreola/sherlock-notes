from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.database import initialize_database
from app.core.media import router as media_router
from app.modules.cases.routes import router as cases_router
from app.modules.sessions.routes import router as sessions_router
from app.modules.boards.routes import router as boards_router


@asynccontextmanager
async def lifespan(application: FastAPI):
    initialize_database()
    yield


app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)
app.include_router(sessions_router)
app.include_router(cases_router)
app.include_router(boards_router)
app.include_router(media_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/info")
def info() -> dict[str, str]:
    return {"name": settings.app_name, "version": settings.app_version}


# The page loads only what the app itself serves, so nothing in a case can reach the internet.
CONTENT_SECURITY_POLICY = (
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
    "font-src 'self' data:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'; "
    "frame-ancestors 'none'; form-action 'self'"
)

if settings.frontend_dist_path.exists():
    app.mount("/assets", StaticFiles(directory=settings.frontend_dist_path / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def frontend(full_path: str) -> FileResponse:
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Rota da API não encontrada")
        dist = settings.frontend_dist_path.resolve()
        requested_file = (dist / full_path).resolve()
        # "../" in the URL must not reach files outside the built frontend, such as the database.
        if full_path and requested_file.is_relative_to(dist) and requested_file.is_file():
            return FileResponse(requested_file, headers={"Cache-Control": "no-cache"})
        return FileResponse(
            settings.frontend_dist_path / "index.html",
            # Without no-cache, the page of the previous version would still be shown after an update.
            headers={"Content-Security-Policy": CONTENT_SECURITY_POLICY, "Cache-Control": "no-cache"},
        )

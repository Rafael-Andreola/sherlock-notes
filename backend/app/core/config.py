from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    app_name: str = "sherlock-notes"
    app_version: str = "0.1.0"
    host: str = "0.0.0.0"
    port: int = 8000
    database_path: Path = PROJECT_ROOT / "data" / "database" / "investigation.db"
    uploads_path: Path = PROJECT_ROOT / "data" / "uploads"
    frontend_dist_path: Path = PROJECT_ROOT / "frontend" / "dist"
    # Set only by the desktop app, which generates a new value at each start.
    desktop_token: str | None = None
    cors_origins: list[str] = ["http://localhost:5173"]

    model_config = SettingsConfigDict(env_file=PROJECT_ROOT / ".env", extra="ignore")


settings = Settings()

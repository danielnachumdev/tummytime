from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

from tummytime import __version__
from tummytime.app_version import resolve_app_version

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "tummytime"
    debug: bool = False
    database_url: str = f"sqlite:///{ROOT / 'data' / 'tummytime.db'}"
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"
    session_secret: str = "dev-only-session-secret"
    token_pepper: str = "dev-only-change-me"
    session_cookie: str = "tummytime_session"
    session_max_age_seconds: int = 60 * 60 * 24 * 30
    session_cookie_secure: bool = False
    media_local_root: str = str(ROOT / "data" / "media")
    media_max_bytes: int = 20 * 1024 * 1024
    # CD release semver (X.Y.Z). Distinct from tummytime_build_id (git SHA).
    tummytime_version: str = ""
    # CD git SHA (same value baked into the web image / Vite bundle).
    tummytime_build_id: str = ""
    github_repo_owner: str = "danielnachumdev"
    github_repo_name: str = "tummytime"
    version_check_cache_ttl_seconds: float = 900.0
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:admin@example.com"
    reminder_tick_seconds: int = 60
    db_pool_size: int = 15
    db_pool_max_overflow: int = 30
    db_pool_timeout_seconds: float = 5.0
    db_pool_recycle_seconds: int = 1800
    # Official Lupa remote MCP (app/online albums). Empty redirect → first CORS origin.
    lupa_mcp_url: str = "https://mcp.lupa.co.il/mcp"
    lupa_oauth_redirect_uri: str = ""
    # Optional pre-registered / CIMD client id override (HTTPS URL or mcp-… id).
    lupa_oauth_client_id: str = ""


    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def running_version(self) -> str:
        """UI / ``/api/version`` semver — never a commit SHA."""
        return resolve_app_version(
            env_value=self.tummytime_version,
            package_version=__version__,
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()

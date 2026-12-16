"""Shared API TestClient boot and demo-family session helpers."""

from datetime import date
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from tummytime.main import create_app


class ApiTestCase:
    """Pytest base: temp SQLite app boot plus register / baby helpers."""

    default_password = "password1234"
    default_email = "parent@example.com"
    default_display_name = "Parent One"
    default_family_name = "Example Family"
    default_baby_name = "Demo Baby"

    def boot_client(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        token_pepper: str = "test-pepper",
        extra_env: dict[str, str] | None = None,
    ) -> TestClient:
        self._configure_env(tmp_path, monkeypatch, token_pepper=token_pepper, extra_env=extra_env)
        self._upgrade_schema()
        return TestClient(create_app())

    def fresh_client(self) -> TestClient:
        """Another client against the already-bound test database."""
        return TestClient(create_app())

    def register_parent(
        self,
        client: TestClient,
        *,
        email: str | None = None,
        password: str | None = None,
        display_name: str | None = None,
        family_name: str | None = None,
        expect_status: int = 200,
    ) -> dict:
        res = client.post(
            "/api/auth/register",
            json={
                "email": email or self.default_email,
                "password": password or self.default_password,
                "display_name": display_name or self.default_display_name,
                "family_name": family_name or self.default_family_name,
            },
        )
        assert res.status_code == expect_status, res.text
        return res.json() if res.content else {}

    def create_baby(
        self,
        client: TestClient,
        *,
        name: str | None = None,
        birth_date: date | None = None,
        sex: str = "female",
    ) -> int:
        res = client.post(
            "/api/babies",
            json={
                "name": name or self.default_baby_name,
                "birth_date": (birth_date or date.today()).isoformat(),
                "sex": sex,
            },
        )
        assert res.status_code == 200, res.text
        return res.json()["id"]

    def register_parent_with_baby(
        self,
        client: TestClient,
        *,
        email: str | None = None,
        password: str | None = None,
        display_name: str | None = None,
        family_name: str | None = None,
        baby_name: str | None = None,
        birth_date: date | None = None,
        sex: str = "female",
    ) -> tuple[dict, int]:
        user = self.register_parent(
            client,
            email=email,
            password=password,
            display_name=display_name,
            family_name=family_name,
        )
        baby_id = self.create_baby(client, name=baby_name, birth_date=birth_date, sex=sex)
        return user, baby_id

    def accept_invite(
        self,
        *,
        token: str,
        email: str,
        password: str | None = None,
        display_name: str = "Demo Parent",
    ) -> tuple[TestClient, dict]:
        client = self.fresh_client()
        res = client.post(
            "/api/auth/accept-invite",
            json={
                "token": token,
                "email": email,
                "password": password or self.default_password,
                "display_name": display_name,
            },
        )
        assert res.status_code == 200, res.text
        return client, res.json()

    def _configure_env(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        token_pepper: str,
        extra_env: dict[str, str] | None,
    ) -> None:
        monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test.db'}")
        monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
        monkeypatch.setenv("TOKEN_PEPPER", token_pepper)
        for key, value in (extra_env or {}).items():
            monkeypatch.setenv(key, value)
        from tummytime.config import get_settings
        from tummytime.db import database

        get_settings.cache_clear()
        database.rebind()

    def _upgrade_schema(self) -> None:
        from alembic.config import Config

        from alembic import command

        command.upgrade(Config("alembic.ini"), "head")

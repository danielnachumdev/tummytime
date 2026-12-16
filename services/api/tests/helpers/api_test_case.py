"""Shared API TestClient boot and demo-family session helpers."""

from datetime import date
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from tests.helpers.invite_creator import InviteCreator
from tests.helpers.migrated_sqlite_template import MigratedSqliteTemplate
from tummytime.main import create_app


class ApiTestCase:
    """Pytest base: temp SQLite app boot plus register / baby helpers."""

    default_password = "password1234"
    default_email = "parent@example.com"
    default_display_name = "Parent One"
    default_family_name = "Example Family"
    default_baby_name = "Demo Baby"
    default_partner_email = "partner@example.com"
    default_partner_name = "Parent Two"

    def boot_client(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        token_pepper: str = "test-pepper",
        extra_env: dict[str, str] | None = None,
    ) -> TestClient:
        db_path = tmp_path / "test.db"
        self._configure_env(tmp_path, monkeypatch, token_pepper=token_pepper, extra_env=extra_env)
        self._dispose_engine()
        MigratedSqliteTemplate().materialize(db_path)
        self._rebind_database()
        return TestClient(create_app())

    def fresh_client(self) -> TestClient:
        """Another client against the already-bound test database."""
        return TestClient(create_app())

    def boot_registered(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        email: str | None = None,
        password: str | None = None,
        display_name: str | None = None,
        family_name: str | None = None,
        token_pepper: str = "test-pepper",
        extra_env: dict[str, str] | None = None,
    ) -> tuple[TestClient, dict]:
        client = self.boot_client(
            tmp_path, monkeypatch, token_pepper=token_pepper, extra_env=extra_env
        )
        user = self.register_parent(
            client,
            email=email,
            password=password,
            display_name=display_name,
            family_name=family_name,
        )
        return client, user

    def boot_registered_with_baby(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        email: str | None = None,
        password: str | None = None,
        display_name: str | None = None,
        family_name: str | None = None,
        baby_name: str | None = None,
        birth_date: date | None = None,
        sex: str = "female",
        token_pepper: str = "test-pepper",
        extra_env: dict[str, str] | None = None,
    ) -> tuple[TestClient, dict, int]:
        client, user = self.boot_registered(
            tmp_path,
            monkeypatch,
            email=email,
            password=password,
            display_name=display_name,
            family_name=family_name,
            token_pepper=token_pepper,
            extra_env=extra_env,
        )
        baby_id = self.create_baby(client, name=baby_name, birth_date=birth_date, sex=sex)
        return client, user, baby_id

    def prepare_owner_and_partner(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        partner_email: str | None = None,
        partner_name: str | None = None,
        partner_password: str | None = None,
        with_baby: bool = True,
    ) -> tuple[TestClient, TestClient, dict, dict, int | None]:
        client, owner = self.boot_registered(tmp_path, monkeypatch)
        baby_id = self.create_baby(client) if with_baby else None
        invite = InviteCreator().create(client)
        partner_client, partner = self.accept_invite(
            token=invite["token"],
            email=partner_email or self.default_partner_email,
            password=partner_password or self.default_password,
            display_name=partner_name or self.default_partner_name,
        )
        return client, partner_client, owner, partner, baby_id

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

    def mint_api_token(
        self,
        client: TestClient,
        *,
        name: str = "agent",
        role_id: int | None = None,
    ) -> str:
        res = client.post("/api/tokens", json={"name": name, "role_id": role_id})
        assert res.status_code == 201, res.text
        return res.json()["token"]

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

    def _dispose_engine(self) -> None:
        from tummytime.db import database

        database.engine.dispose()

    def _rebind_database(self) -> None:
        from tummytime.config import get_settings
        from tummytime.db import database

        get_settings.cache_clear()
        database.rebind()

"""Declarative app-admin console setup for API tests."""

from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from tests.shared.http import HttpClient
from tests.unit.base.api_test_case import ApiTestCase
from tests.unit.base.invite_creator import InviteCreator
from tummytime.schemas import AdminFamilyOut, UserOut


class AppAdminFixture:
    """Boot an app admin (and optional co-parent) against a temp database."""

    admin_email = "admin@example.com"
    admin_display_name = "Admin One"
    admin_family_name = "Demo Family"
    parent_email = "parent@example.com"
    parent_display_name = "Demo Parent"

    def __init__(self, api: ApiTestCase | None = None) -> None:
        self._api = api or ApiTestCase()

    def boot(self, tmp_path: Path, monkeypatch: Any) -> TestClient:
        return self._api.boot_client(tmp_path, monkeypatch)

    def http_for(self, client: TestClient) -> HttpClient:
        return self._api.http_for(client)

    def register_admin(self, client: TestClient) -> UserOut:
        return self._api.register_parent(
            email=self.admin_email,
            display_name=self.admin_display_name,
            family_name=self.admin_family_name,
            client=client,
        )

    def boot_admin(self, tmp_path: Path, monkeypatch: Any) -> tuple[TestClient, UserOut]:
        client = self.boot(tmp_path, monkeypatch)
        return client, self.register_admin(client)

    def join_invite(
        self,
        token: str,
        *,
        email: str,
        display_name: str | None = None,
    ) -> tuple[TestClient, UserOut]:
        return self._api.accept_invite(
            token=token,
            email=email,
            display_name=display_name or self.parent_display_name,
        )

    def prepare_with_parent(
        self, tmp_path: Path, monkeypatch: Any
    ) -> tuple[TestClient, UserOut, TestClient, UserOut]:
        admin, admin_user = self.boot_admin(tmp_path, monkeypatch)
        parent, parent_user = self.join_invite(
            InviteCreator().create(self.http_for(admin)).token,
            email=self.parent_email,
        )
        return admin, admin_user, parent, parent_user

    def create_family(self, admin: TestClient | HttpClient, name: str) -> AdminFamilyOut:
        http = admin if isinstance(admin, HttpClient) else self.http_for(admin)
        return http.post(
            "/api/v1/admin/families",
            json={"name": name},
            expect_status=201,
        ).parse(AdminFamilyOut)

    def mint_token(
        self,
        client: TestClient,
        *,
        name: str = "agent",
        role_id: int | None = None,
    ) -> str:
        return self._api.mint_api_token(name=name, role_id=role_id, client=client)

    def fresh_client(self) -> TestClient:
        return self._api.fresh_client()

    @property
    def default_password(self) -> str:
        return self._api.default_password

    def open_db(self):
        from tummytime.db.session import database

        return database.SessionLocal()

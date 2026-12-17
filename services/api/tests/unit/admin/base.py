"""Admin-console declarative test base (folds AppAdminFixture)."""

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from tests.shared.http import HttpClient
from tests.unit.base import ApiTestCase, AppAdminFixture, InviteCreator
from tummytime.schemas import AdminFamilyOut, UserOut


class AdminTestCase(ApiTestCase):
    """Boot app-admin (+ optional co-parent) via context managers."""

    admin_email = AppAdminFixture.admin_email
    admin_display_name = AppAdminFixture.admin_display_name
    admin_family_name = AppAdminFixture.admin_family_name
    parent_email = AppAdminFixture.parent_email
    parent_display_name = AppAdminFixture.parent_display_name

    def setup_method(self) -> None:
        self.fx = AppAdminFixture(api=self)

    def teardown_method(self) -> None:
        for attr in (
            "admin",
            "parent",
            "admin_user",
            "parent_user",
            "admin_http",
            "parent_http",
            "fx",
        ):
            if hasattr(self, attr):
                setattr(self, attr, None)

    @contextmanager
    def admin_session(
        self, tmp_path: Path, monkeypatch: Any
    ) -> Iterator[tuple[TestClient, UserOut]]:
        admin, admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        self.admin = admin
        self.admin_user = admin_user
        self.admin_http = self.http_for(admin)
        try:
            yield admin, admin_user
        finally:
            self.logout(admin)

    @contextmanager
    def admin_with_parent(
        self, tmp_path: Path, monkeypatch: Any
    ) -> Iterator[tuple[TestClient, UserOut, TestClient, UserOut]]:
        admin, admin_user, parent, parent_user = self.fx.prepare_with_parent(tmp_path, monkeypatch)
        self.admin = admin
        self.admin_user = admin_user
        self.parent = parent
        self.parent_user = parent_user
        self.admin_http = self.http_for(admin)
        self.parent_http = self.http_for(parent)
        try:
            yield admin, admin_user, parent, parent_user
        finally:
            self.logout(admin)
            self.logout(parent)

    def create_admin_family(self, name: str = "Other Family") -> AdminFamilyOut:
        return self.fx.create_family(self.admin_http, name)

    def mint_admin_token(self, *, name: str = "agent", role_id: int | None = None) -> str:
        return self.fx.mint_token(self.admin, name=name, role_id=role_id)

    def invite_parent_token(self, *, family_id: int | None = None) -> str:
        return InviteCreator().create(self.admin_http, family_id=family_id).token

    def bearer_for(self, token: str) -> HttpClient:
        return self.bearer_http(token)

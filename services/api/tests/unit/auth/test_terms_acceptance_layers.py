"""Sign-up paths require ticking the terms and record which version was accepted."""

from __future__ import annotations

from datetime import UTC, datetime

import pytest
import sqlalchemy as sa
from alembic.config import Config

from alembic import command
from tests.unit.auth.base import AuthTestCase
from tummytime.db.models import User
from tummytime.schemas import AdminInviteCreatedOut, InvitePreviewOut, UserOut
from tummytime.terms import TERMS_VERSION

_REGISTER = {
    "email": "first@example.com",
    "password": "password1234",
    "display_name": "First Parent",
    "family_name": "Demo Family",
}


def _accept_body(token: str, email: str) -> dict[str, str]:
    return {
        "token": token,
        "email": email,
        "password": "password1234",
        "display_name": "Second Parent",
    }


class TestTermsAcceptanceApi(AuthTestCase):
    @pytest.mark.parametrize("accept_terms", [None, False, "yes"])
    def test_register_rejects_without_ticked_terms(
        self, tmp_path, monkeypatch, accept_terms
    ) -> None:
        self.boot_client(tmp_path, monkeypatch)
        body: dict[str, object] = dict(_REGISTER)
        if accept_terms is not None:
            body["accept_terms"] = accept_terms
        self.http.post("/api/v1/auth/register", json=body, expect_status=422)
        self.assert_row_count(User, 0)

    def test_register_records_terms_version_and_time(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        before = datetime.now(UTC)
        self.http.post("/api/v1/auth/register", json={**_REGISTER, "accept_terms": True}).parse(
            UserOut
        )
        user = self.assert_row_exists(User, email="first@example.com")
        assert user.terms_version == TERMS_VERSION
        assert user.terms_accepted_at is not None
        assert user.terms_accepted_at.replace(tzinfo=UTC) >= before.replace(microsecond=0)

    def test_accept_invite_rejects_without_ticked_terms(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        token = self.create_invite().token
        self.logout()
        body = _accept_body(token, "partner@example.com")
        self.http.post("/api/v1/auth/accept-invite", json=body, expect_status=422)
        self.http.post(
            "/api/v1/auth/accept-invite",
            json={**body, "accept_terms": False},
            expect_status=422,
        )
        self.assert_row_absent(User, email="partner@example.com")

    def test_each_invited_member_records_their_own_acceptance(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        token = self.create_invite().token
        self.logout()
        self.http.post(
            "/api/v1/auth/accept-invite",
            json={**_accept_body(token, "partner@example.com"), "accept_terms": True},
        ).parse(UserOut)
        partner = self.assert_row_exists(User, email="partner@example.com")
        assert partner.terms_version == TERMS_VERSION
        assert partner.terms_accepted_at is not None

    def test_invite_preview_flags_a_family_space_nobody_has_joined(
        self, tmp_path, monkeypatch
    ) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        coparent = self.create_invite().token
        new_family = self.http.post(
            "/api/v1/admin/invites/new-family",
            json={"family_name": "Rivera Household"},
            expect_status=201,
        ).parse(AdminInviteCreatedOut)
        anon = self.anon_http()
        existing = anon.get(f"/api/v1/auth/invites/{coparent}").parse(InvitePreviewOut)
        fresh = anon.get(f"/api/v1/auth/invites/{new_family.token}").parse(InvitePreviewOut)
        assert existing.new_family is False
        assert fresh.new_family is True

    def test_version_exposes_the_terms_version(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        assert self.http.get("/api/v1/version").json()["terms_version"] == TERMS_VERSION


def test_terms_migration_adds_nullable_columns_and_downgrades(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "terms.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings

    get_settings.cache_clear()
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "0031")
    engine = sa.create_engine(f"sqlite:///{db_path}")
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "INSERT INTO users (id, email, display_name, preferences_json) "
            "VALUES (1, 'legacy@example.com', 'Legacy Parent', '{}')"
        )

    command.upgrade(cfg, "0032")
    with engine.begin() as conn:
        legacy = conn.exec_driver_sql(
            "SELECT terms_accepted_at, terms_version FROM users WHERE id = 1"
        ).one()
    assert tuple(legacy) == (None, None)

    command.downgrade(cfg, "0031")
    with engine.begin() as conn:
        columns = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(users)")}
    assert "terms_accepted_at" not in columns
    assert "terms_version" not in columns
    engine.dispose()

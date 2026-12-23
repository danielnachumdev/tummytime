"""Admin usage overview — Authn / Authz / Api layers."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import select

from tests.unit.admin.base import AdminTestCase
from tummytime.db.models import (
    ApiToken,
    BetaAccessRequest,
    CareEvent,
    Family,
    FamilyInvite,
    Measurement,
    User,
)
from tummytime.schemas import AdminUsageOut

USAGE = "/api/v1/admin/usage"
BABY_NAME = "Mira Example"
SECOND_FAMILY = "Second Family"
BETA_EMAIL = "requester@example.com"
BETA_FAMILY = "The Requester family"
IDENTITY_KEYS = {"id", "email", "name", "display_name", "family_name", "birth_date", "notes"}


def _keys(value: Any) -> set[str]:
    if isinstance(value, dict):
        return set(value) | {key for item in value.values() for key in _keys(item)}
    if isinstance(value, list):
        return {key for item in value for key in _keys(item)}
    return set()


class AdminUsageTestCase(AdminTestCase):
    def seed_usage(self, tmp_path: Path) -> None:
        """Two families, one baby with care events across windows, mixed adoption settings."""
        second = self.create_admin_family(SECOND_FAMILY)
        baby_id = self.create_baby(name=BABY_NAME, birth_date=date(2025, 2, 3))
        now = datetime.now(UTC)
        with self.db_session() as db:
            parent = db.scalar(select(User).where(User.email == self.parent_email))
            parent.disabled_at = now
            for family in db.scalars(select(Family)).all():
                family.preferences_json = "{}"
            db.get(Family, second.id).preferences_json = json.dumps(
                {"onboarding_complete": False, "feed_logging": "timer", "pumping_enabled": True}
            )
            reporter = self.admin_user.id
            for kind, age in [
                ("pee", timedelta(minutes=1)),
                ("pee", timedelta(minutes=2)),
                ("pee", timedelta(minutes=3)),
                ("feed_left", timedelta(days=2)),
                ("poop", timedelta(days=40)),
            ]:
                db.add(
                    CareEvent(
                        baby_id=baby_id,
                        kind=kind,
                        recorded_at=now - age,
                        notes="private note",
                        reporter_user_id=reporter,
                    )
                )
            db.add(
                Measurement(
                    baby_id=baby_id,
                    recorded_at=now,
                    weight_kg=4.2,
                    created_by_user_id=reporter,
                )
            )
            for status in ("pending", "pending", "rejected"):
                db.add(BetaAccessRequest(email=BETA_EMAIL, family_name=BETA_FAMILY, status=status))
            db.add(
                FamilyInvite(
                    family_id=second.id,
                    token_hash="a" * 64,
                    email="open@example.com",
                    created_by_user_id=reporter,
                    expires_at=now + timedelta(days=3),
                )
            )
            db.add(
                ApiToken(
                    user_id=reporter, name="revoked agent", token_hash="b" * 64, revoked_at=now
                )
            )
            db.commit()
        media = tmp_path / "media" / "milestones"
        media.mkdir(parents=True, exist_ok=True)
        (media / "demo.bin").write_bytes(b"x" * 123)
        self.mint_admin_token(name="active agent")

    def usage(self, days: int | None = None) -> AdminUsageOut:
        path = USAGE if days is None else f"{USAGE}?days={days}"
        return self.admin_http.get(path).parse(AdminUsageOut)


class TestAdminUsageAuthn(AdminUsageTestCase):
    def test_usage_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", USAGE)


class TestAdminUsageAuthz(AdminUsageTestCase):
    def test_non_admin_parent_forbidden(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            self.assert_forbidden(self.parent_http, "GET", USAGE)

    def test_admin_api_token_forbidden(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            bearer = self.bearer_http(self.mint_admin_token(name="usage-agent"))
            self.assert_forbidden(bearer, "GET", USAGE)


class TestAdminUsageApi(AdminUsageTestCase):
    def test_counts_match_seeded_data(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            self.seed_usage(tmp_path)
            usage = self.usage(30)

            assert usage.window_days == 30
            assert usage.privacy_note
            assert (usage.families_count, usage.families_active_in_window) == (2, 1)
            assert (usage.users_count, usage.users_enabled, usage.users_disabled) == (2, 1, 1)
            assert usage.babies_count == 1
            assert {row.key: row.count for row in usage.beta_requests_by_status} == {
                "pending": 2,
                "approved": 0,
                "rejected": 1,
                "waitlisted": 0,
            }
            assert (usage.invites_open, usage.invites_consumed) == (1, 1)
            assert usage.care_events_in_window == 4
            assert [(row.key, row.count) for row in usage.care_events_by_kind] == [
                ("pee", 3),
                ("feed_left", 1),
            ]
            assert len(usage.care_events_by_day) == 30
            assert sum(row.count for row in usage.care_events_by_day) == 4
            assert usage.care_events_by_day[-1].day == datetime.now(UTC).date()
            assert usage.growth_entries_in_window == 1
            assert usage.onboarding_completed == 1
            assert usage.pumping_enabled == 1
            assert {row.key: row.count for row in usage.feed_logging_mix} == {
                "timestamp": 1,
                "timer": 1,
            }
            assert (usage.tokens_active, usage.tokens_revoked) == (1, 1)
            assert usage.media_bytes == 123

    def test_longer_window_includes_older_events(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            self.seed_usage(tmp_path)
            usage = self.usage(90)
            assert usage.care_events_in_window == 5
            assert len(usage.care_events_by_day) == 90
            assert sum(row.count for row in usage.care_events_by_day) == 5

    def test_window_is_clamped(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            assert self.usage(0).window_days == 1
            assert self.usage(-5).window_days == 1
            assert self.usage(500).window_days == 90
            assert len(self.usage(500).care_events_by_day) == 90
            assert self.usage().window_days == 30

    def test_response_carries_no_identity(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            self.seed_usage(tmp_path)
            payload = self.admin_http.get(f"{USAGE}?days=90").json()
            text = json.dumps(payload)
            for secret in (
                self.admin_email,
                self.parent_email,
                self.admin_display_name,
                self.parent_display_name,
                self.admin_family_name,
                SECOND_FAMILY,
                BABY_NAME,
                "2025-02-03",
                BETA_EMAIL,
                BETA_FAMILY,
                "open@example.com",
                "private note",
                "active agent",
                "revoked agent",
            ):
                assert secret not in text
            assert not _keys(payload) & IDENTITY_KEYS

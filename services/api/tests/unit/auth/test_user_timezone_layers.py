"""Per-user time zone preferences and day-boundary resolution."""

from __future__ import annotations

from datetime import UTC, datetime

from tests.unit.auth.base import AuthTestCase
from tummytime.db.models import User
from tummytime.schemas import CareStatsOut, UserOut
from tummytime.services.care.sleep_totals import window_start_at
from tummytime.utils.user_timezone import effective_timezone_name, iana_for_user


class TestUserTimeZoneApi(AuthTestCase):
    def test_existing_user_defaults_to_automatic(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            me = self.http.get("/api/v1/auth/me").parse(UserOut)
            assert me.preferences.timezone_mode == "auto"
            assert me.preferences.timezone is None
            assert me.preferences.detected_timezone is None
            assert me.preferences.effective_timezone == "UTC"
            row = self.assert_row_exists(User, id=fam.user.id)
            assert "timezone_mode" not in (row.preferences_json or "")

    def test_manual_override_and_unknown_zone(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            bad = self.http.patch(
                "/api/v1/me/preferences",
                json={"timezone_mode": "manual", "timezone": "Not/AZone"},
                expect_status=422,
            )
            assert bad.status == 422
            missing = self.http.patch(
                "/api/v1/me/preferences",
                json={"timezone_mode": "manual"},
                expect_status=422,
            )
            assert missing.status == 422
            saved = self.http.patch(
                "/api/v1/me/preferences",
                json={
                    "timezone_mode": "manual",
                    "timezone": "America/New_York",
                    "detected_timezone": "Asia/Jerusalem",
                },
            ).parse(UserOut)
            assert saved.preferences.timezone_mode == "manual"
            assert saved.preferences.timezone == "America/New_York"
            assert saved.preferences.detected_timezone == "Asia/Jerusalem"
            assert saved.preferences.effective_timezone == "America/New_York"
            auto = self.http.patch(
                "/api/v1/me/preferences",
                json={"timezone_mode": "auto"},
            ).parse(UserOut)
            assert auto.preferences.timezone_mode == "auto"
            assert auto.preferences.effective_timezone == "Asia/Jerusalem"

    def test_effective_zone_precedence(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            row = self.assert_row_exists(User, id=fam.user.id)
            assert iana_for_user(row) is None
            assert effective_timezone_name(row) == "UTC"
            self.http.patch(
                "/api/v1/me/preferences",
                json={"detected_timezone": "Europe/Paris"},
            )
            row = self.assert_row_exists(User, id=fam.user.id)
            assert iana_for_user(row) == "Europe/Paris"
            self.http.patch(
                "/api/v1/me/preferences",
                json={"timezone_mode": "manual", "timezone": "Pacific/Honolulu"},
            )
            row = self.assert_row_exists(User, id=fam.user.id)
            assert iana_for_user(row) == "Pacific/Honolulu"

    def test_stats_today_uses_jerusalem_dst_midnight(self, tmp_path, monkeypatch) -> None:
        # 2026-03-27 is Israel's spring-forward day. Midnight is still UTC+2.
        frozen = datetime(2026, 3, 27, 12, 0, tzinfo=UTC)
        _name, start = window_start_at("today", frozen, timezone="Asia/Jerusalem")
        assert start == datetime(2026, 3, 26, 22, 0, tzinfo=UTC)
        # A fixed offset taken after the clocks jump would land an hour early.
        _name, offset_start = window_start_at("today", frozen, tz_offset_minutes=-180)
        assert offset_start == datetime(2026, 3, 26, 21, 0, tzinfo=UTC)

        class _FrozenDateTime(datetime):
            @classmethod
            def now(cls, tz=None):
                return frozen if tz is None else frozen.astimezone(tz)

        monkeypatch.setattr("tummytime.services.care.stats.datetime", _FrozenDateTime)
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.patch(
                "/api/v1/me/preferences",
                json={"detected_timezone": "Asia/Jerusalem"},
            )
            self.log_care_event(
                baby_id,
                "pee",
                recorded_at=datetime(2026, 3, 26, 21, 30, tzinfo=UTC).isoformat(),
            )
            self.log_care_event(
                baby_id,
                "poop",
                recorded_at=datetime(2026, 3, 26, 22, 30, tzinfo=UTC).isoformat(),
            )
            stats = self.http.get(
                f"/api/v1/babies/{baby_id}/stats",
                params={"window": "today", "tz_offset_minutes": -180},
            ).parse(CareStatsOut)
            assert stats.counts["pee"] == 0
            assert stats.counts["poop"] == 1

    def test_api_token_uses_owner_zone(self, tmp_path, monkeypatch) -> None:
        frozen = datetime(2026, 3, 27, 12, 0, tzinfo=UTC)

        class _FrozenDateTime(datetime):
            @classmethod
            def now(cls, tz=None):
                return frozen if tz is None else frozen.astimezone(tz)

        monkeypatch.setattr("tummytime.services.care.stats.datetime", _FrozenDateTime)
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.patch(
                "/api/v1/me/preferences",
                json={"timezone_mode": "manual", "timezone": "Asia/Jerusalem"},
            )
            token = self.mint_api_token()
            bearer = self.bearer_http(token)
            me = bearer.get("/api/v1/auth/me").parse(UserOut)
            assert me.preferences.effective_timezone == "Asia/Jerusalem"
            self.log_care_event(
                baby_id,
                "pee",
                recorded_at=datetime(2026, 3, 26, 21, 30, tzinfo=UTC).isoformat(),
            )
            stats = bearer.get(
                f"/api/v1/babies/{baby_id}/stats",
                params={"window": "today", "tz_offset_minutes": 0},
            ).parse(CareStatsOut)
            assert stats.counts["pee"] == 0

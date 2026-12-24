"""Timers, routine checks, nudges — Db / Authn / Authz / Api layers."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.db.models import RoutineDayCheck, TummytimeTimer, User
from tummytime.schemas import (
    CareEventOut,
    CareEventUpdate,
    CareNudgesOut,
    PreferencesPatch,
    RoutineCheckBody,
    RoutineItemOut,
    RoutineTodayOut,
    TummytimeTimerOut,
    TummytimeTimerStart,
    TummytimeTimerStatusOut,
    UserOut,
)
from tummytime.services.care_nudges.prefs import CareNudgePrefs
from tummytime.services.care_nudges.service import CareNudgeService


class TestTummytimeTimerDb(CareTestCase):
    def test_start_persists_timer_stop_removes(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(f"/api/v1/babies/{baby_id}/tummytime-timer/start")
            self.assert_row_count(TummytimeTimer, 1, baby_id=baby_id)
            self.http.post(f"/api/v1/babies/{baby_id}/tummytime-timer/stop")
            self.assert_row_count(TummytimeTimer, 0, baby_id=baby_id)


class TestTummytimeTimerAuthn(CareTestCase):
    def test_get_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/tummytime-timer")

    def test_start_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("POST", "/api/v1/babies/1/tummytime-timer/start")


class TestTummytimeTimerAuthz(CareTestCase):
    def test_other_family_not_found(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="timer-a@example.com",
            family_name="Timer A",
            display_name="Timer Parent A",
            baby_name="Timer Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            with self.other_family(email="timer-b@example.com"):
                self.assert_not_found(
                    self.http, "POST", f"/api/v1/babies/{baby_a}/tummytime-timer/start"
                )
            self.assert_row_count(TummytimeTimer, 0, baby_id=baby_a)

    def test_agent_readonly_cannot_start(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(bearer, "POST", f"/api/v1/babies/{baby_id}/tummytime-timer/start")


class TestTummytimeTimerApi(CareTestCase):
    def test_tummytime_timer_start_stop_and_shared(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="owner@example.com",
            password="password123",
            display_name="Owner Parent",
            family_name="Timer Demo Family",
        ) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            assert (
                self.http.get(f"/api/v1/babies/{baby_id}/tummytime-timer")
                .parse(TummytimeTimerStatusOut)
                .timer
                is None
            )
            started = self.http.post(
                f"/api/v1/babies/{baby_id}/tummytime-timer/start",
                json=TummytimeTimerStart(),
            ).parse(TummytimeTimerOut)
            assert started.baby_id == baby_id
            assert started.started_by_display_name == "Owner Parent"
            self.http.post(
                f"/api/v1/babies/{baby_id}/tummytime-timer/start",
                json=TummytimeTimerStart(),
                expect_status=409,
            )
            invite = self.create_invite()
            (coparent, _) = self.accept_invite(
                token=invite.token,
                email="coparent@example.com",
                password="password123",
                display_name="Co Parent",
            )
            coparent_http = self.http_for(coparent)
            seen = coparent_http.get(f"/api/v1/babies/{baby_id}/tummytime-timer").parse(
                TummytimeTimerStatusOut
            )
            timer = seen.timer
            assert timer is not None
            assert timer.started_by_user_id == started.started_by_user_id
            db = self.open_db()
            try:
                row = db.query(TummytimeTimer).filter(TummytimeTimer.baby_id == baby_id).one()
                row.started_at = datetime.now(UTC) - timedelta(seconds=95)
                db.commit()
            finally:
                db.close()
            event = coparent_http.post(f"/api/v1/babies/{baby_id}/tummytime-timer/stop").parse(
                CareEventOut
            )
            assert event.kind == "tummytime"
            assert event.duration_seconds is not None
            assert event.duration_seconds >= 90
            assert event.reporter_display_name == "Co Parent"
            assert (
                self.http.get(f"/api/v1/babies/{baby_id}/tummytime-timer")
                .parse(TummytimeTimerStatusOut)
                .timer
                is None
            )
            self.http.post(f"/api/v1/babies/{baby_id}/tummytime-timer/stop", expect_status=404)
            event_id = event.id
            updated = self.http.patch(
                f"/api/v1/babies/{baby_id}/events/{event_id}",
                json=CareEventUpdate(duration_seconds=100, notes="edited"),
            ).parse(CareEventOut)
            assert updated.duration_seconds == 100
            self.http.delete(f"/api/v1/babies/{baby_id}/events/{event_id}")


class TestRoutineDb(CareTestCase):
    def test_check_persists_day_row(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            today = self.http.get(f"/api/v1/babies/{baby_id}/routine/today").parse(RoutineTodayOut)
            item_key = today.items[0].key
            self.http.post(
                f"/api/v1/babies/{baby_id}/routine/today/{item_key}/check",
                json=RoutineCheckBody(checked=True),
            )
            self.assert_row_count(RoutineDayCheck, 1, baby_id=baby_id, item_key=item_key)


class TestRoutineAuthn(CareTestCase):
    def test_today_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/routine/today")

    def test_check_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("POST", "/api/v1/babies/1/routine/today/1/check")


class TestRoutineAuthz(CareTestCase):
    def test_agent_readonly_cannot_check(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            today = self.http.get(f"/api/v1/babies/{baby_id}/routine/today").parse(RoutineTodayOut)
            item_key = today.items[0].key
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(
                bearer,
                "POST",
                f"/api/v1/babies/{baby_id}/routine/today/{item_key}/check",
                json=RoutineCheckBody(checked=True),
            )


class TestRoutineApi(CareTestCase):
    def test_routine_today_filters_by_age(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            newborn_id = self.create_baby(name="Demo Newborn")
            toddler_id = self.create_baby(
                name="Demo Toddler",
                birth_date=date.today() - timedelta(days=600),
                sex="male",
            )
            nb_data = self.http.get(f"/api/v1/babies/{newborn_id}/routine/today?locale=en").parse(
                RoutineTodayOut
            )
            assert nb_data.baby_id == newborn_id
            assert nb_data.age_days == 0
            assert nb_data.age_band == "0_3"
            assert nb_data.local_date == datetime.now(UTC).date()
            assert 5 <= nb_data.total_count <= 12
            nb_keys = {item.key for item in nb_data.items}
            assert "tummy_time_supervised" in nb_keys
            assert "share_books" in nb_keys
            assert "ball_kick_roll" not in nb_keys
            assert all(item.checked is False for item in nb_data.items)
            assert any(item.media for item in nb_data.items)
            td_data = self.http.get(f"/api/v1/babies/{toddler_id}/routine/today?locale=he").parse(
                RoutineTodayOut
            )
            assert td_data.age_band == "18_24"
            assert 5 <= td_data.total_count <= 12
            td_keys = {item.key for item in td_data.items}
            assert "active_play_outdoors" in td_keys
            assert "special_playtime" in td_keys
            he_title = next(i.title for i in td_data.items if i.key == "share_books")
            en = self.http.get(f"/api/v1/babies/{toddler_id}/routine/today?locale=en").parse(
                RoutineTodayOut
            )
            en_title = next(i.title for i in en.items if i.key == "share_books")
            assert he_title != en_title

    def test_routine_check_persists_for_family_day(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            today = self.http.get(f"/api/v1/babies/{baby_id}/routine/today").parse(RoutineTodayOut)
            key = today.items[0].key
            checked = self.http.post(
                f"/api/v1/babies/{baby_id}/routine/today/{key}/check",
                json=RoutineCheckBody(checked=True),
            ).parse(RoutineItemOut)
            assert checked.key == key
            assert checked.checked is True
            again = self.http.get(f"/api/v1/babies/{baby_id}/routine/today").parse(RoutineTodayOut)
            item = next(i for i in again.items if i.key == key)
            assert item.checked is True
            assert again.checked_count >= 1
            unchecked = self.http.post(
                f"/api/v1/babies/{baby_id}/routine/today/{key}/check",
                json=RoutineCheckBody(checked=False),
            ).parse(RoutineItemOut)
            assert unchecked.checked is False
            final = self.http.get(f"/api/v1/babies/{baby_id}/routine/today").parse(RoutineTodayOut)
            item = next(i for i in final.items if i.key == key)
            assert item.checked is False

    def test_routine_check_rejects_out_of_band_item(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(
                f"/api/v1/babies/{baby_id}/routine/today/ball_kick_roll/check",
                json=RoutineCheckBody(checked=True),
                expect_status=404,
            )


class TestNudgePreferencesDb(CareTestCase):
    def test_patch_preferences_persists(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            self.http.patch(
                "/api/v1/me/preferences",
                json=PreferencesPatch(locale="he", theme="dark").model_dump(exclude_none=True),
            )
            row = self.assert_row_exists(User, id=fam.user.id)
            prefs = json.loads(row.preferences_json)
            assert prefs.get("locale") == "he"
            assert prefs.get("theme") == "dark"
            patched = self.http.patch(
                "/api/v1/me/preferences",
                json={"settings_advanced": True},
            ).parse(UserOut)
            assert patched.preferences.settings_advanced is True
            row = self.assert_row_exists(User, id=fam.user.id)
            assert json.loads(row.preferences_json).get("settings_advanced") is True


class TestNudgeDb(CareTestCase):
    def test_collect_active_skips_when_master_off(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            db = self.open_db()
            try:
                prefs = {
                    "nudges_enabled": False,
                    "nudge_feed_gap": True,
                    "nudge_diaper_gap": True,
                    "nudge_measurement_gap": True,
                }
                assert CareNudgeService(db).collect_active(family_id=1, prefs=prefs) == []
            finally:
                db.close()


class TestNudgeAuthn(CareTestCase):
    def test_nudges_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/me/nudges")

    def test_preferences_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("PATCH", "/api/v1/me/preferences", json={"locale": "en"})


class TestNudgeApi(CareTestCase):
    def test_nudge_prefs_default_off(self) -> None:
        user = User(email="x@example.com", display_name="X", preferences_json="{}")
        prefs = CareNudgePrefs.public(user)
        assert prefs["nudges_enabled"] is False

    def test_me_nudges_respects_prefs_and_gaps(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            old = (datetime.now(UTC) - timedelta(hours=5)).isoformat().replace("+00:00", "Z")
            self.log_care_event(baby_id, "feed_left", recorded_at=old)
            assert self.http.get("/api/v1/me/nudges").parse(CareNudgesOut).nudges == []
            patched = self.http.patch(
                "/api/v1/me/preferences",
                json={
                    "locale": "en",
                    "nudges_enabled": True,
                    "nudges_in_app": True,
                    "nudge_feed_gap": True,
                    "nudge_diaper_gap": False,
                    "nudge_measurement_gap": False,
                },
            ).parse(UserOut)
            assert patched.preferences.nudges_enabled is True
            nudges = self.http.get("/api/v1/me/nudges").parse(CareNudgesOut).nudges
            assert len(nudges) == 1
            assert nudges[0].kind == "feed_gap"
            assert "No feed logged" in nudges[0].body

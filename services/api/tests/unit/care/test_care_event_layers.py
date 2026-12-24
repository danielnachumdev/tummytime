"""Care events, CSV, reporter push, brief, wrapped, family flow — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from fastapi.testclient import TestClient

from tests.unit.care.base import CareTestCase
from tummytime.db.models import CareEvent, Notification, PushSubscription
from tummytime.schemas import (
    BabyBriefOut,
    CareEventCreate,
    CareEventOut,
    CareEventUpdate,
    CareStatsOut,
    MeasurementOut,
    ReminderRuleOut,
    RoleOut,
    UserOut,
    WrappedReportOut,
)
from tummytime.utils.wrapped import (
    MAX_WRAPPED_PHOTOS,
    MIN_EVENTS_FOR_WRAPPED,
    YEAR_FALLBACK_THRESHOLD,
    CareEventRow,
    MeasurementRow,
    MilestoneRow,
    WrappedReporter,
)


def _wrapped_evt(
    kind: str,
    at: datetime,
    *,
    reporter_user_id: int = 1,
    reporter_display_name: str = "Parent One",
    duration_seconds: int | None = None,
) -> CareEventRow:
    return CareEventRow(
        kind=kind,
        recorded_at=at,
        duration_seconds=duration_seconds,
        reporter_user_id=reporter_user_id,
        reporter_display_name=reporter_display_name,
    )


class TestCareEventDb(CareTestCase):
    def test_create_persists_kind(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            event = self.log_care_event(baby_id, "poop", notes="demo")
            row = self.assert_row_exists(CareEvent, id=event.id)
            self.assert_columns(row, kind="poop", baby_id=baby_id, notes="demo")

    def test_update_persists_notes(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            event = self.log_care_event(baby_id, "pee")
            self.http.patch(
                f"/api/v1/babies/{baby_id}/events/{event.id}",
                json={"notes": "changed"},
            )
            row = self.assert_row_exists(CareEvent, id=event.id)
            self.assert_columns(row, notes="changed")

    def test_delete_removes_row(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            event = self.log_care_event(baby_id, "feed_left")
            self.http.delete(f"/api/v1/babies/{baby_id}/events/{event.id}")
            self.assert_row_absent(CareEvent, id=event.id)

    def test_import_backfill_persists_rows(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            csv_text = (
                "recorded_at,kind,duration_seconds,notes\n"
                "2026-02-10T08:15:00Z,poop,,first stool\n"
                "not-a-date,pee,,\n"
                "2026-02-10T09:00:00Z,formula,,\n"
                "2026-02-10T09:30:00Z,feed_right,300,\n"
                "2026-02-10T10:00:00Z,feed_bottle,180,expressed milk\n"
            )
            csv_text = csv_text.replace(
                "recorded_at,kind,duration_seconds,notes\n",
                "recorded_at,kind,duration_seconds,notes,amount\n",
            ).replace(
                "2026-02-10T10:00:00Z,feed_bottle,180,expressed milk\n",
                "2026-02-10T10:00:00Z,feed_bottle,180,expressed milk,90\n",
            )
            self.import_events_csv(baby_id, csv_text, filename="backfill.csv")
            self.assert_row_count(CareEvent, 3, baby_id=baby_id)
            with self.db_session() as db:
                kinds = {
                    row.kind
                    for row in db.query(CareEvent).filter(CareEvent.baby_id == baby_id).all()
                }
            assert kinds == {"poop", "feed_right", "feed_bottle"}


class TestCareEventAuthn(CareTestCase):
    def test_list_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/events")

    def test_create_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("POST", "/api/v1/babies/1/events", json={"kind": "poop"})


class TestCareEventAuthz(CareTestCase):
    def test_other_family_not_found(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="care-a@example.com",
            family_name="Care A",
            display_name="Care Parent A",
            baby_name="Care Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            event = self.log_care_event(baby_a, "poop")
            with self.other_family(email="care-b@example.com"):
                self.assert_not_found(self.http, "GET", f"/api/v1/babies/{baby_a}/events")
                self.assert_not_found(
                    self.http,
                    "POST",
                    f"/api/v1/babies/{baby_a}/events",
                    json={"kind": "poop"},
                )
                self.assert_not_found(
                    self.http, "DELETE", f"/api/v1/babies/{baby_a}/events/{event.id}"
                )
            self.assert_row_exists(CareEvent, id=event.id)

    def test_agent_readonly_cannot_write(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(
                bearer, "POST", f"/api/v1/babies/{baby_id}/events", json={"kind": "poop"}
            )
            self.assert_row_count(CareEvent, 0, baby_id=baby_id)

    def test_agent_care_can_write(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_care")
            body = bearer.post(f"/api/v1/babies/{baby_id}/events", json={"kind": "poop"}).json()
            self.assert_row_exists(CareEvent, id=body["id"], kind="poop")


class TestCareEventApi(CareTestCase):
    def test_wakeup_and_tummytime_crud(self, tmp_path, monkeypatch) -> None:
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
            wakeup = self.log_care_event(baby_id, "wakeup")
            wakeup_id = wakeup.id
            assert wakeup.kind == "wakeup"
            tummy = self.log_care_event(baby_id, "tummytime", duration_seconds=120, notes="mat")
            tummy_id = tummy.id
            assert tummy.duration_seconds == 120
            patched = self.http.patch(
                f"/api/v1/babies/{baby_id}/events/{tummy_id}",
                json=CareEventUpdate(duration_seconds=180, notes="mat longer"),
            ).parse(CareEventOut)
            assert patched.duration_seconds == 180
            assert patched.notes == "mat longer"
            body = self.http.get(f"/api/v1/babies/{baby_id}/stats").parse(CareStatsOut)
            assert body.counts["wakeup"] >= 1
            assert body.counts["tummytime"] >= 1
            assert body.last_by_kind["wakeup"] is not None
            assert body.last_by_kind["tummytime"] is not None
            self.http.delete(f"/api/v1/babies/{baby_id}/events/{wakeup_id}")
            self.http.delete(f"/api/v1/babies/{baby_id}/events/{tummy_id}")

    def test_export_csv_shape_and_import_roundtrip(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            event_id = self.log_care_event(
                baby_id,
                "feed_left",
                recorded_at="2026-03-01T10:00:00Z",
                duration_seconds=420,
                notes="morning feed",
            ).id
            self.log_care_event(baby_id, "pee", recorded_at="2026-03-01T12:30:00Z")
            export = self.export_events_csv(baby_id)
            assert "text/csv" in export.headers["content-type"]
            body = export.body
            lines = body.strip().split("\n")
            assert lines[0] == (
                "id,recorded_at,kind,duration_seconds,notes,"
                "amount,amount_unit,label,detail,milk_kind,start_side"
            )
            assert f"{event_id},2026-03-01T10:00:00Z,feed_left,420,morning feed,,,,,," in lines
            assert any(",pee,," in line for line in lines[1:])
            result = self.import_events_csv(baby_id, body)
            assert result.created == 0
            assert result.skipped == 2
            assert result.errors == []
            assert (
                len(self.http.get(f"/api/v1/babies/{baby_id}/events").parse_list(CareEventOut)) == 2
            )

    def test_import_reports_invalid_rows(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            csv_text = (
                "recorded_at,kind,duration_seconds,notes\n"
                "2026-02-10T08:15:00Z,poop,,first stool\n"
                "not-a-date,pee,,\n"
                "2026-02-10T09:00:00Z,formula,,\n"
                "2026-02-10T09:30:00Z,feed_right,300,\n"
                "2026-02-10T10:00:00Z,feed_bottle,180,expressed milk\n"
            )
            csv_text = csv_text.replace(
                "recorded_at,kind,duration_seconds,notes\n",
                "recorded_at,kind,duration_seconds,notes,amount\n",
            ).replace(
                "2026-02-10T10:00:00Z,feed_bottle,180,expressed milk\n",
                "2026-02-10T10:00:00Z,feed_bottle,180,expressed milk,90\n",
            )
            payload = self.import_events_csv(baby_id, csv_text, filename="backfill.csv")
            assert payload.created == 3
            assert payload.skipped == 0
            assert len(payload.errors) == 2
            assert any("invalid recorded_at" in err for err in payload.errors)
            assert any("invalid kind" in err for err in payload.errors)

    def test_export_date_range_filter(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.log_care_event(baby_id, "pee", recorded_at="2026-01-01T10:00:00Z")
            self.log_care_event(baby_id, "poop", recorded_at="2026-01-15T10:00:00Z")
            self.log_care_event(baby_id, "feed_left", recorded_at="2026-02-01T10:00:00Z")
            export = self.export_events_csv(
                baby_id,
                params={
                    "from": datetime(2026, 1, 10, tzinfo=UTC).isoformat(),
                    "to": datetime(2026, 1, 31, 23, 59, 59, tzinfo=UTC).isoformat(),
                },
            )
            lines = export.body.strip().split("\n")
            assert len(lines) == 2
            assert "poop" in lines[1]
            assert "pee" not in lines[1]
            assert "feed_left" not in lines[1]

    def test_wakeup_csv_import(self, tmp_path, monkeypatch) -> None:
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
            csv_body = (
                "recorded_at,kind,duration_seconds,notes\n"
                "2026-03-01T08:00:00Z,wakeup,,morning\n"
                "2026-03-01T08:15:00Z,tummytime,300,mat\n"
            )
            result = self.import_events_csv(baby_id, csv_body)
            assert result.created == 2
            assert result.errors == []
            kinds = {
                e.kind
                for e in self.http.get(f"/api/v1/babies/{baby_id}/events").parse_list(CareEventOut)
            }
            assert "wakeup" in kinds
            assert "tummytime" in kinds


class TestCareEventReporterApi(CareTestCase):
    def test_reporter_set_from_auth_user_on_create_and_update(self, tmp_path, monkeypatch) -> None:
        with self.family_with_partner(tmp_path, monkeypatch):
            body = self.owner_http.post(
                f"/api/v1/babies/{self.baby_id}/events",
                json=CareEventCreate(kind="feed_left"),
            ).parse(CareEventOut)
            assert body.reporter_user_id == self.owner.id
            assert body.reporter_display_name == "Parent One"
            updated = self.partner_http.patch(
                f"/api/v1/babies/{self.baby_id}/events/{body.id}",
                json=CareEventUpdate(notes="adjusted timing"),
            ).parse(CareEventOut)
            assert updated.reporter_user_id == self.partner.id
            assert updated.reporter_display_name == "Parent Two"
            assert updated.notes == "adjusted timing"


class TestCareEventActivityPushDb(CareTestCase):
    def test_notification_rows_for_partner_not_reporter(self, tmp_path, monkeypatch) -> None:
        with self.family_with_partner(tmp_path, monkeypatch):
            monkeypatch.setattr("tummytime.services.push.webpush", lambda **kwargs: None)
            self.owner_http.post(
                f"/api/v1/babies/{self.baby_id}/events",
                json=CareEventCreate(kind="poop"),
            )
            with self.db_session() as db:
                notes = db.query(Notification).order_by(Notification.id.asc()).all()
                recipients = {n.user_id for n in notes}
                assert self.partner.id in recipients
                assert self.owner.id not in recipients
                assert all(n.kind == "care_event_update" for n in notes)
                assert any("Parent One" in n.body for n in notes)

    def test_notification_without_subscriptions(self, tmp_path, monkeypatch) -> None:
        with self.family_with_partner(tmp_path, monkeypatch):
            monkeypatch.setattr("tummytime.services.push.webpush", lambda **kwargs: None)
            self.owner_http.post(
                f"/api/v1/babies/{self.baby_id}/events",
                json=CareEventCreate(kind="pee"),
            )
            with self.db_session() as db:
                notes = db.query(Notification).filter(Notification.user_id == self.partner.id).all()
                assert len(notes) == 1
                assert notes[0].kind == "care_event_update"
                assert db.query(PushSubscription).count() == 0

    def test_opt_out_skips_partner_notification(self, tmp_path, monkeypatch) -> None:
        with self.family_with_partner(tmp_path, monkeypatch):
            monkeypatch.setattr("tummytime.services.push.webpush", lambda **kwargs: None)
            opted = self.partner_http.patch(
                "/api/v1/me/preferences", json={"activity_updates": False}
            ).parse(UserOut)
            assert opted.preferences.activity_updates is False
            self.owner_http.post(
                f"/api/v1/babies/{self.baby_id}/events",
                json=CareEventCreate(kind="feed_bottle", amount=90),
            )
            with self.db_session() as db:
                assert (
                    db.query(Notification).filter(Notification.user_id == self.partner.id).count()
                    == 0
                )


class TestCareEventActivityPushApi(CareTestCase):
    def _subscribe(self, client: TestClient, *, endpoint: str) -> None:
        self.http_for(client).post(
            "/api/v1/me/push/subscriptions",
            json={"endpoint": endpoint, "p256dh": "BPc" + "A" * 84, "auth": "auth-secret-value"},
        )

    def test_webpush_targets_partner_subscription(self, tmp_path, monkeypatch) -> None:
        with self.family_with_partner(tmp_path, monkeypatch):
            sent: list[dict] = []
            monkeypatch.setattr(
                "tummytime.services.push.webpush", lambda **kwargs: sent.append(kwargs)
            )
            self._subscribe(self.client, endpoint="https://push.example.com/owner")
            self._subscribe(self.partner_client, endpoint="https://push.example.com/partner")
            self.owner_http.post(
                f"/api/v1/babies/{self.baby_id}/events",
                json=CareEventCreate(kind="poop"),
            )
            assert len(sent) == 1
            assert sent[0]["subscription_info"]["endpoint"] == "https://push.example.com/partner"

    def test_no_webpush_without_subscriptions(self, tmp_path, monkeypatch) -> None:
        with self.family_with_partner(tmp_path, monkeypatch):
            sent: list[dict] = []
            monkeypatch.setattr(
                "tummytime.services.push.webpush", lambda **kwargs: sent.append(kwargs)
            )
            self.owner_http.post(
                f"/api/v1/babies/{self.baby_id}/events",
                json=CareEventCreate(kind="pee"),
            )
            assert sent == []


class TestBabyBriefAuthn(CareTestCase):
    def test_brief_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/brief")


class TestBabyBriefAuthz(CareTestCase):
    def test_agent_care_omits_reminders(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.log_care_event(baby_id, "poop")
            roles = self.http.get("/api/v1/tokens/roles").parse_list(RoleOut)
            care_role_id = next(r.id for r in roles if r.name == "agent_care")
            raw = self.mint_api_token(name="Care Bot", role_id=care_role_id)
            self.logout()
            data = self.bearer_http(raw).get(f"/api/v1/babies/{baby_id}/brief").parse(BabyBriefOut)
            assert data.reminders is None
            assert len(data.recent_events) >= 1


class TestBabyBriefApi(CareTestCase):
    def test_brief_includes_recent_events_and_reminders(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            for kind in ("feed_left", "pee", "sleep"):
                fields = {"duration_seconds": 1800} if kind == "sleep" else {}
                self.log_care_event(baby_id, kind, **fields)
            data = self.http.get(f"/api/v1/babies/{baby_id}/brief").parse(BabyBriefOut)
            assert data.baby_id == baby_id
            assert data.baby_name == "Demo Baby"
            assert data.age_days >= 0
            assert data.as_of
            assert data.hours_since["feed_left"] is not None
            assert data.hours_since["pee"] is not None
            assert len(data.recent_events) == 3
            assert data.recent_events[0].reporter_display_name
            assert data.reminders is not None
            kinds = {r.kind for r in data.reminders}
            assert "feed_gap" in kinds


class TestWrappedAuthn(CareTestCase):
    def test_wrapped_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/wrapped")


class TestWrappedApi(CareTestCase):
    def test_local_parts_applies_js_timezone_offset(self) -> None:
        utc = datetime(2026, 3, 15, 2, 30, tzinfo=UTC)
        (d, hour) = WrappedReporter().local_parts(utc, -120)
        assert d == date(2026, 3, 15)
        assert hour == 4

    def test_build_wrapped_counts_and_night_share(self) -> None:
        base = datetime(2026, 6, 1, 10, 0, tzinfo=UTC)
        events = [
            _wrapped_evt("feed_left", base),
            _wrapped_evt("feed_right", base + timedelta(hours=1)),
            _wrapped_evt("feed_bottle", base + timedelta(hours=2)),
            _wrapped_evt("pee", base + timedelta(hours=3)),
            _wrapped_evt("poop", base + timedelta(hours=4)),
            _wrapped_evt("sleep", base + timedelta(hours=5), duration_seconds=3600),
            _wrapped_evt("feed_left", datetime(2026, 6, 2, 2, 0, tzinfo=UTC)),
            _wrapped_evt("pee", datetime(2026, 6, 2, 3, 0, tzinfo=UTC)),
            _wrapped_evt("poop", datetime(2026, 6, 3, 10, 0, tzinfo=UTC)),
            _wrapped_evt("feed_left", datetime(2026, 6, 3, 11, 0, tzinfo=UTC)),
            _wrapped_evt("feed_left", datetime(2026, 6, 4, 11, 0, tzinfo=UTC)),
            _wrapped_evt("feed_left", datetime(2026, 6, 5, 11, 0, tzinfo=UTC)),
        ]
        report = WrappedReporter().build(
            events, [], [], year=2026, tz_offset_minutes=0, now=datetime(2026, 12, 1, tzinfo=UTC)
        )
        assert report.period_kind == "year"
        assert report.year == 2026
        assert report.total_events == 12
        assert report.feeds_total == 7
        assert report.diapers_total == 4
        assert report.sleep_total == 1
        assert report.sleep_duration_seconds == 3600
        assert report.night_events == 2
        assert report.night_share == round(2 / 12, 4)
        assert report.feed_streak_days >= 3
        assert report.enough_data is True
        assert report.busiest_day is not None

    def test_sparse_year_falls_back_to_all_time(self) -> None:
        events = [
            _wrapped_evt("feed_left", datetime(2025, 3, 1, 12, 0, tzinfo=UTC)),
            _wrapped_evt("pee", datetime(2025, 3, 2, 12, 0, tzinfo=UTC)),
            _wrapped_evt("poop", datetime(2025, 4, 1, 12, 0, tzinfo=UTC)),
            _wrapped_evt("feed_left", datetime(2026, 1, 15, 12, 0, tzinfo=UTC)),
            _wrapped_evt("pee", datetime(2026, 2, 1, 12, 0, tzinfo=UTC)),
        ]
        assert YEAR_FALLBACK_THRESHOLD > 2
        report = WrappedReporter().build(
            events, [], [], year=2026, now=datetime(2026, 6, 1, tzinfo=UTC)
        )
        assert report.period_kind == "all_time"
        assert report.year is None
        assert report.total_events == 5
        assert report.enough_data is True

    def test_reporters_and_milestones_and_growth(self) -> None:
        events = [
            _wrapped_evt("feed_left", datetime(2026, 5, 1, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _wrapped_evt("pee", datetime(2026, 5, 2, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _wrapped_evt(
                "poop",
                datetime(2026, 5, 3, 12, 0, tzinfo=UTC),
                reporter_user_id=2,
                reporter_display_name="Parent Two",
            ),
            _wrapped_evt(
                "feed_bottle", datetime(2026, 5, 4, 12, 0, tzinfo=UTC), reporter_user_id=2
            ),
            _wrapped_evt("sleep", datetime(2026, 5, 5, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _wrapped_evt("feed_left", datetime(2026, 5, 6, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _wrapped_evt("pee", datetime(2026, 5, 7, 12, 0, tzinfo=UTC), reporter_user_id=2),
            _wrapped_evt("poop", datetime(2026, 5, 8, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _wrapped_evt("feed_right", datetime(2026, 5, 9, 12, 0, tzinfo=UTC), reporter_user_id=2),
            _wrapped_evt("feed_left", datetime(2026, 5, 10, 12, 0, tzinfo=UTC), reporter_user_id=1),
        ]
        milestones = [
            MilestoneRow(
                id=1,
                title="First smile",
                achieved_at=date(2026, 5, 15),
                media_urls=(
                    "/api/v1/babies/1/milestones/1/media/1/thumb",
                    "/api/v1/babies/1/milestones/1/media/2/thumb",
                ),
            ),
            MilestoneRow(id=2, title="Rolled over", achieved_at=date(2026, 8, 1), media_urls=()),
        ]
        measurements = [
            MeasurementRow(datetime(2026, 1, 10, 12, 0, tzinfo=UTC), 4.0, 52.0),
            MeasurementRow(datetime(2026, 6, 10, 12, 0, tzinfo=UTC), 6.5, 60.0),
        ]
        report = WrappedReporter().build(
            events, milestones, measurements, year=2026, now=datetime(2026, 12, 1, tzinfo=UTC)
        )
        assert len(report.reporters) == 2
        assert report.reporters[0].event_count >= report.reporters[1].event_count
        assert report.milestone_count == 2
        assert report.milestones[0].title == "First smile"
        assert report.milestones[0].image_url is not None
        assert [photo.image_url for photo in report.photos] == [
            "/api/v1/babies/1/milestones/1/media/1/thumb",
            "/api/v1/babies/1/milestones/1/media/2/thumb",
        ]
        assert report.growth is not None
        assert report.growth.start_weight_kg == 4.0
        assert report.growth.end_weight_kg == 6.5

    def test_not_enough_data_flag(self) -> None:
        events = [_wrapped_evt("pee", datetime(2026, 1, 1, 12, 0, tzinfo=UTC))]
        report = WrappedReporter().build(
            events, [], [], year=2026, now=datetime(2026, 6, 1, tzinfo=UTC)
        )
        assert report.total_events == 1
        assert report.enough_data is False
        assert MIN_EVENTS_FOR_WRAPPED > 1

    def test_wrapped_photos_are_a_curated_spread(self) -> None:
        events = [
            _wrapped_evt("pee", datetime(2026, 1, day, 12, 0, tzinfo=UTC)) for day in range(1, 7)
        ]
        milestones = [
            MilestoneRow(
                id=index + 1,
                title=f"Demo first {index + 1}",
                achieved_at=date(2026, 1, 1) + timedelta(days=index * 15),
                media_urls=tuple(
                    f"/api/v1/babies/1/milestones/{index + 1}/media/{index * 10 + n}/thumb"
                    for n in range(3)
                ),
            )
            for index in reversed(range(20))
        ]
        now = datetime(2026, 12, 31, tzinfo=UTC)
        report = WrappedReporter().build(events, milestones, [], year=2026, now=now)
        again = WrappedReporter().build(events, milestones, [], year=2026, now=now)
        assert len(report.photos) == MAX_WRAPPED_PHOTOS
        assert [photo.milestone_id for photo in report.photos] == [1, 3, 6, 9, 11, 14, 17, 20]
        assert all(photo.image_url.endswith("0/thumb") for photo in report.photos)
        assert report.photos == again.photos

    def test_wrapped_photos_fill_with_extra_shots_when_few_milestones(self) -> None:
        events = [
            _wrapped_evt("pee", datetime(2026, 1, day, 12, 0, tzinfo=UTC)) for day in range(1, 7)
        ]
        milestones = [
            MilestoneRow(
                id=index + 1,
                title=f"Demo first {index + 1}",
                achieved_at=date(2026, 2, 1) + timedelta(days=index * 30),
                media_urls=tuple(
                    f"/api/v1/babies/1/milestones/{index + 1}/media/{index * 10 + n}/thumb"
                    for n in range(5)
                ),
            )
            for index in range(3)
        ]
        report = WrappedReporter().build(
            events, milestones, [], year=2026, now=datetime(2026, 12, 31, tzinfo=UTC)
        )
        urls = [photo.image_url.rsplit("/media/", 1)[1] for photo in report.photos]
        assert len(urls) == MAX_WRAPPED_PHOTOS
        assert urls == [
            "0/thumb",
            "1/thumb",
            "3/thumb",
            "10/thumb",
            "12/thumb",
            "20/thumb",
            "21/thumb",
            "24/thumb",
        ]

    def test_wrapped_api_endpoint(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, birth_date=date(2025, 6, 1)) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            for i in range(12):
                kind = ("feed_left", "pee", "poop", "sleep")[i % 4]
                fields: dict = {"recorded_at": f"2026-03-{i % 28 + 1:02d}T12:00:00Z"}
                if kind == "sleep":
                    fields["duration_seconds"] = 1800
                self.log_care_event(baby_id, kind, **fields)
            self.create_milestone(baby_id, title="First smile", achieved_at="2026-04-01")
            self.http.post(
                f"/api/v1/babies/{baby_id}/measurements",
                json={"weight_kg": 5.0, "height_cm": 55.0, "recorded_at": "2026-02-01"},
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/measurements",
                json={"weight_kg": 7.0, "height_cm": 62.0, "recorded_at": "2026-08-01"},
            )
            data = self.http.get(
                f"/api/v1/babies/{baby_id}/wrapped?year=2026&tz_offset_minutes=0"
            ).parse(WrappedReportOut)
            assert data.baby_name == "Demo Baby"
            assert data.period_kind == "year"
            assert data.year == 2026
            assert data.total_events == 12
            assert data.enough_data is True
            assert data.milestone_count == 1
            assert data.growth is not None
            assert data.growth.start_weight_kg == 5.0
            assert data.growth.end_weight_kg == 7.0


class TestFamilyFlowApi(CareTestCase):
    def test_register_baby_and_log_events(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, password="password123") as fam:
            assert fam.user.family_name == "Example Family"
            baby_id = fam.baby_id
            assert baby_id is not None
            self.log_care_event(baby_id, "feed_left")
            self.log_care_event(baby_id, "feed_bottle")
            self.log_care_event(baby_id, "sleep", duration_seconds=3600)
            self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "feed_formula"},
                expect_status=422,
            )

            stats = self.http.get(f"/api/v1/babies/{baby_id}/stats").parse(CareStatsOut)
            assert stats.counts["feed_left"] >= 1
            assert stats.counts["feed_bottle"] >= 1
            assert stats.counts["sleep"] >= 1

            measurement = self.http.post(
                f"/api/v1/babies/{baby_id}/measurements",
                json={"weight_kg": 3.5, "height_cm": 50.0},
            ).parse(MeasurementOut)
            assert measurement.weight_percentile is not None

            reminders = self.http.get("/api/v1/reminders").parse_list(ReminderRuleOut)
            kinds = {r.kind for r in reminders}
            assert "feed_gap" in kinds
            assert "daily_tip" in kinds

            self.http.post(
                "/api/v1/tracks/external",
                json={
                    "title": "Lullaby",
                    "external_url": "https://open.spotify.com/track/demo",
                },
            )
            self.http.get("/api/v1/push/vapid-public-key")

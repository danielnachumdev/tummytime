"""Time-based celebrations — calendar, notify, recap, and API layers."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from io import BytesIO

from PIL import Image

from tests.unit.care.base import CareTestCase
from tummytime.db.models import Baby, BabyCelebration, Notification, User
from tummytime.i18n.notification_copy import NotificationCopy
from tummytime.schemas import CelebrationOut, WrappedReportOut
from tummytime.services.celebrations import CelebrationService
from tummytime.utils.celebrations import CelebrationCalendar
from tummytime.utils.media_thumbs import THUMB_LONG_EDGE
from tummytime.utils.wrapped.reporter import MAX_WRAPPED_PHOTOS, WrappedReporter
from tummytime.utils.wrapped.rows import CareEventRow


def _care_row(kind: str, recorded_at: datetime) -> CareEventRow:
    return CareEventRow(
        kind=kind,
        recorded_at=recorded_at,
        duration_seconds=None,
        reporter_user_id=1,
        reporter_display_name="Demo Parent",
    )


class TestCelebrationCalendar(CareTestCase):
    def test_milestones_cover_week_months_and_birthdays(self) -> None:
        birth = date(2024, 1, 31)
        keys = [row.key for row in CelebrationCalendar.milestones(birth)]
        assert keys[:4] == ["week1", "month1", "month3", "month6"]
        assert keys[-1] == "year18"
        assert CelebrationCalendar.add_months(birth, 1) == date(2024, 2, 29)
        assert CelebrationCalendar.add_years(date(2024, 2, 29), 1) == date(2025, 2, 28)
        assert CelebrationCalendar.get(birth, "nope") is None
        assert CelebrationCalendar.get(birth, "week1") is not None
        reached = CelebrationCalendar.reached(birth, date(2024, 2, 7))
        assert [row.key for row in reached] == ["week1"]
        assert CelebrationCalendar.within_grace(date(2024, 2, 7), date(2024, 2, 10))
        assert not CelebrationCalendar.within_grace(date(2024, 2, 7), date(2024, 2, 11))
        assert CelebrationCalendar.within_banner(date(2024, 2, 7), date(2024, 2, 14))

    def test_copy_covers_later_birthdays(self) -> None:
        title, body = NotificationCopy.celebration(key="year2", baby_name="Demo Baby", locale="en")
        assert "2" in title
        assert "recap" in body.lower()
        he_title, _ = NotificationCopy.celebration(key="week1", baby_name="Demo Baby", locale="he")
        assert "שבוע" in he_title
        fallback, _ = NotificationCopy.celebration(key="unknown", baby_name="Demo Baby", locale="en")
        assert "Demo Baby" in fallback


class TestCelebrationServiceDb(CareTestCase):
    def test_notifies_recent_milestone_and_skips_old_ones(self, tmp_path, monkeypatch) -> None:
        birth = date(2026, 3, 1)
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            monkeypatch.setattr("tummytime.services.push.webpush", lambda **kwargs: None)
            now = datetime(2026, 4, 1, 12, 0, tzinfo=UTC)
            with self.db_session() as db:
                fired = CelebrationService(db).evaluate(now)
                assert fired == 1
                rows = {
                    row.key: row
                    for row in db.query(BabyCelebration).filter(BabyCelebration.baby_id == baby_id)
                }
                assert rows["week1"].notified_at is None
                assert rows["month1"].notified_at is not None
                notes = db.query(Notification).filter(Notification.user_id == fam.user.id).all()
                assert any(note.kind == "celebration" for note in notes)
                assert CelebrationService(db).evaluate(now) == 0

    def test_defers_push_outside_daytime_window(self, tmp_path, monkeypatch) -> None:
        birth = date(2026, 3, 1)
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            pushes: list[dict] = []
            monkeypatch.setattr(
                "tummytime.services.push.webpush",
                lambda **kwargs: pushes.append(kwargs),
            )
            night = datetime(2026, 3, 8, 3, 0, tzinfo=UTC)
            day = datetime(2026, 3, 8, 12, 0, tzinfo=UTC)
            with self.db_session() as db:
                user = db.get(User, fam.user.id)
                assert user is not None
                CelebrationService(db).evaluate(night)
                row = (
                    db.query(BabyCelebration)
                    .filter(BabyCelebration.baby_id == baby_id, BabyCelebration.key == "week1")
                    .one()
                )
                assert row.notified_at is not None
                assert row.pushed_at is None
                assert pushes == []
                CelebrationService(db).evaluate(day)
                db.refresh(row)
                assert row.pushed_at is not None

    def test_range_wrapped_counts_birth_through_milestone(self) -> None:
        start = datetime(2026, 3, 1, tzinfo=UTC)
        events = [
            _care_row("feed_left", start + timedelta(days=1)),
            _care_row("pee", start + timedelta(days=2)),
            _care_row("poop", start + timedelta(days=3)),
            _care_row("sleep", start + timedelta(days=4)),
            _care_row("feed_bottle", start + timedelta(days=5)),
            _care_row("feed_left", start + timedelta(days=20)),
        ]
        report = WrappedReporter().build(
            events,
            [],
            [],
            range_start=start,
            range_end=start + timedelta(days=8),
        )
        assert report.period_kind == "range"
        assert report.year is None
        assert report.total_events == 5
        assert report.enough_data is True


class TestCelebrationApi(CareTestCase):
    def test_celebrations_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/celebrations")
        self.assert_requires_auth("GET", "/api/v1/babies/1/celebrations/week1/wrapped")

    def test_list_and_wrapped_for_reached_week(self, tmp_path, monkeypatch) -> None:
        today = datetime.now(UTC).date()
        birth = today - timedelta(days=7)
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            monkeypatch.setattr("tummytime.services.push.webpush", lambda **kwargs: None)
            for i in range(6):
                stamp = datetime.combine(
                    birth + timedelta(days=i + 1), datetime.min.time(), tzinfo=UTC
                ) + timedelta(hours=12)
                self.log_care_event(
                    baby_id,
                    "feed_left",
                    recorded_at=stamp.isoformat().replace("+00:00", "Z"),
                )
            rows = self.http.get(f"/api/v1/babies/{baby_id}/celebrations").parse_list(
                CelebrationOut
            )
            assert [row.key for row in rows] == ["week1"]
            assert rows[0].url == f"/babies/{baby_id}/celebrate/week1"
            report = self.http.get(
                f"/api/v1/babies/{baby_id}/celebrations/week1/wrapped?tz_offset_minutes=0"
            ).parse(WrappedReportOut)
            assert report.period_kind == "range"
            assert report.range_start == birth
            assert report.range_end == today
            assert report.total_events == 6
            self.http.get(
                f"/api/v1/babies/{baby_id}/celebrations/year1/wrapped",
                expect_status=404,
            )
            self.http.get(
                f"/api/v1/babies/{baby_id}/celebrations/nope/wrapped",
                expect_status=404,
            )

    def test_celebration_wrapped_serves_a_curated_set_of_previews(
        self, tmp_path, monkeypatch
    ) -> None:
        today = datetime.now(UTC).date()
        birth = today - timedelta(days=31)
        buffer = BytesIO()
        Image.effect_noise((2400, 1800), 64).convert("RGB").save(buffer, format="PNG")
        large = buffer.getvalue()
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            for i in range(6):
                stamp = datetime.combine(
                    birth + timedelta(days=i + 1), datetime.min.time(), tzinfo=UTC
                ) + timedelta(hours=12)
                self.log_care_event(
                    baby_id,
                    "feed_left",
                    recorded_at=stamp.isoformat().replace("+00:00", "Z"),
                )
            first_id, first_media = self.create_milestone_with_media(
                baby_id,
                title="Demo first 0",
                achieved_at=birth + timedelta(days=1),
                content=large,
            )
            self.upload_milestone_media(baby_id, first_id, filename="first-0b.png")
            for index in range(1, 12):
                self.create_milestone_with_media(
                    baby_id,
                    title=f"Demo first {index}",
                    achieved_at=birth + timedelta(days=index * 2),
                    filename=f"first-{index}.png",
                )
            report = self.http.get(
                f"/api/v1/babies/{baby_id}/celebrations/month1/wrapped?tz_offset_minutes=0"
            ).parse(WrappedReportOut)
            assert len(report.photos) == MAX_WRAPPED_PHOTOS
            assert report.photos[0].image_url == (
                f"/api/v1/babies/{baby_id}/milestones/{first_id}/media/{first_media}/thumb"
            )
            assert report.photos[-1].title == "Demo first 11"
            assert all(photo.image_url.endswith("/thumb") for photo in report.photos)
            preview = self.http.get(report.photos[0].image_url)
            assert preview.headers.get("content-type") == "image/jpeg"
            with Image.open(BytesIO(preview.raw.content)) as opened:
                assert max(opened.size) == THUMB_LONG_EDGE
            assert len(preview.raw.content) * 10 < len(large)

    def test_other_family_cannot_read_celebrations(self, tmp_path, monkeypatch) -> None:
        birth = datetime.now(UTC).date() - timedelta(days=7)
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            with self.other_family(email="celebrate-b@example.com"):
                self.assert_not_found(self.http, "GET", f"/api/v1/babies/{baby_id}/celebrations")
                self.assert_not_found(
                    self.http,
                    "GET",
                    f"/api/v1/babies/{baby_id}/celebrations/week1/wrapped",
                )

    def test_banner_hides_after_a_week(self, tmp_path, monkeypatch) -> None:
        birth = date(2026, 4, 1)
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            monkeypatch.setattr("tummytime.services.push.webpush", lambda **kwargs: None)
            reached = datetime(2026, 4, 8, 12, 0, tzinfo=UTC)
            later = reached + timedelta(days=8)
            with self.db_session() as db:
                baby = db.get(Baby, baby_id)
                assert baby is not None
                service = CelebrationService(db)
                assert [row.key for row in service.list_for_baby(baby, now=reached)] == ["week1"]
                baby.active = False
                db.commit()
                assert service.list_for_baby(baby, now=reached) == []
                baby.active = True
                db.commit()
                service.evaluate(later)
                assert service.list_for_baby(baby, now=later) == []

    def test_skips_disabled_parents_and_inactive_push(self, tmp_path, monkeypatch) -> None:
        birth = date(2026, 5, 1)
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            monkeypatch.setattr("tummytime.services.push.webpush", lambda **kwargs: None)
            now = datetime(2026, 5, 8, 12, 0)
            with self.db_session() as db:
                user = db.get(User, fam.user.id)
                baby = db.get(Baby, baby_id)
                assert user is not None and baby is not None
                user.disabled_at = now.replace(tzinfo=UTC)
                db.commit()
                CelebrationService(db).evaluate(now)
                notes = db.query(Notification).filter(Notification.kind == "celebration").all()
                assert notes == []
                user.disabled_at = None
                baby.active = False
                row = (
                    db.query(BabyCelebration)
                    .filter(BabyCelebration.baby_id == baby_id, BabyCelebration.key == "week1")
                    .one()
                )
                row.pushed_at = None
                db.commit()
                CelebrationService(db).evaluate(datetime(2026, 5, 8, 13, 0, tzinfo=UTC))
                db.refresh(row)
                assert row.pushed_at is not None

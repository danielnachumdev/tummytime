"""Care detail fields, head circumference, and pump sessions."""

from datetime import UTC, datetime

from tests.unit.care.base import CareTestCase
from tummytime.db.models import CareEvent
from tummytime.schemas import CareEventOut, MeasurementOut, PumpSessionOut


class TestCareRecordFields(CareTestCase):
    def test_bottle_solids_and_temperature_keep_their_details(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bottle = self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={
                    "kind": "feed_bottle",
                    "amount": 60,
                    "milk_kind": "expressed",
                    "recorded_at": "2026-03-01T08:00:00Z",
                },
            ).parse(CareEventOut)
            assert bottle.amount == 60
            assert bottle.amount_unit == "ml"
            assert bottle.milk_kind == "expressed"

            solids = self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={
                    "kind": "solids",
                    "label": "Pear",
                    "amount": 2,
                    "amount_unit": "tbsp",
                },
            ).parse(CareEventOut)
            assert solids.label == "Pear"
            assert solids.amount_unit == "tbsp"

            temp = self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "temperature", "amount": 36.7},
            ).parse(CareEventOut)
            assert temp.amount == 36.7
            assert temp.amount_unit == "C"

            self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "medication"},
                expect_status=400,
            )

    def test_bottle_requires_a_positive_amount(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "feed_bottle"},
                expect_status=400,
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "feed_bottle", "amount": 0},
                expect_status=400,
            )
            saved = self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "feed_bottle", "amount": 90, "amount_unit": "ml"},
            ).parse(CareEventOut)
            assert saved.amount == 90
            assert saved.amount_unit == "ml"
            self.http.patch(
                f"/api/v1/babies/{baby_id}/events/{saved.id}",
                json={"amount": None},
                expect_status=400,
            )

    def test_historical_bottle_without_amount_stays_readable(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            with self.db_session() as db:
                event = CareEvent(
                    baby_id=baby_id,
                    kind="feed_bottle",
                    recorded_at=datetime(2026, 3, 1, 8, 0, tzinfo=UTC),
                    reporter_user_id=fam.user.id,
                    amount=None,
                )
                db.add(event)
                db.commit()
                event_id = event.id
            listed = self.http.get(f"/api/v1/babies/{baby_id}/events").parse_list(CareEventOut)
            row = next(item for item in listed if item.id == event_id)
            assert row.kind == "feed_bottle"
            assert row.amount is None

    def test_head_only_measurement_is_stored(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            row = self.http.post(
                f"/api/v1/babies/{baby_id}/measurements",
                json={"head_cm": 41.8, "recorded_at": "2026-03-02"},
            ).parse(MeasurementOut)
            assert row.head_cm == 41.8
            assert row.weight_kg is None

    def test_pump_session_totals_and_family_scope(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            created = self.http.post(
                "/api/v1/pump-sessions",
                json={
                    "recorded_at": "2026-03-03T07:15:00Z",
                    "start_side": "left",
                    "left_duration_seconds": 600,
                    "right_duration_seconds": 480,
                    "left_amount_ml": 40,
                    "right_amount_ml": 35,
                    "notes": "morning",
                },
            ).parse(PumpSessionOut)
            assert created.total_duration_seconds == 1080
            assert created.total_amount_ml == 75
            listed = self.http.get("/api/v1/pump-sessions").parse_list(PumpSessionOut)
            assert [row.id for row in listed] == [created.id]
            self.http.delete(f"/api/v1/pump-sessions/{created.id}")
            assert self.http.get("/api/v1/pump-sessions").parse_list(PumpSessionOut) == []
            assert fam.baby_id is not None

    def test_pump_session_rejects_empty_and_negative_values(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            self.http.post("/api/v1/pump-sessions", json={}, expect_status=400)
            self.http.post(
                "/api/v1/pump-sessions",
                json={"left_amount_ml": -1, "notes": "Demo pump"},
                expect_status=400,
            )
            notes_only = self.http.post(
                "/api/v1/pump-sessions",
                json={"notes": "  Evening pump  "},
            ).parse(PumpSessionOut)
            assert notes_only.notes == "Evening pump"

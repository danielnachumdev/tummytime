from datetime import UTC, datetime

from tests.unit.care.base import CareTestCase
from tummytime.schemas import CareEventOut


class TestCareEventsCsv(CareTestCase):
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
            assert lines[0] == "id,recorded_at,kind,duration_seconds,notes"
            assert f"{event_id},2026-03-01T10:00:00Z,feed_left,420,morning feed" in lines
            assert any(line.endswith(",pee,,") or ",pee,," in line for line in lines[1:])
            result = self.import_events_csv(baby_id, body)
            assert result.created == 0
            assert result.skipped == 2
            assert result.errors == []
            assert len(self.http.get(f"/api/babies/{baby_id}/events").parse_list(CareEventOut)) == 2

    def test_import_creates_backfill_and_reports_invalid_rows(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            csv_text = "recorded_at,kind,duration_seconds,notes\n2026-02-10T08:15:00Z,poop,,first stool\nnot-a-date,pee,,\n2026-02-10T09:00:00Z,formula,,\n2026-02-10T09:30:00Z,feed_right,300,\n2026-02-10T10:00:00Z,feed_bottle,180,expressed milk\n"
            payload = self.import_events_csv(baby_id, csv_text, filename="backfill.csv")
            assert payload.created == 3
            assert payload.skipped == 0
            assert len(payload.errors) == 2
            assert any("invalid recorded_at" in err for err in payload.errors)
            assert any("invalid kind" in err for err in payload.errors)
            kinds = {
                e.kind
                for e in self.http.get(f"/api/babies/{baby_id}/events").parse_list(CareEventOut)
            }
            assert kinds == {"poop", "feed_right", "feed_bottle"}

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

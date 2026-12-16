from datetime import UTC, datetime
from io import BytesIO

from tests.unit.base import ApiTestCase


class TestCareEventsCsv(ApiTestCase):
    def test_export_csv_shape_and_import_roundtrip(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        _, baby_id = self.register_parent_with_baby(self.client)
        event_id = self.http.post(
            f"/api/babies/{baby_id}/events",
            json={
                "kind": "feed_left",
                "recorded_at": "2026-03-01T10:00:00Z",
                "duration_seconds": 420,
                "notes": "morning feed",
            },
        ).json()["id"]
        self.http.post(
            f"/api/babies/{baby_id}/events",
            json={"kind": "pee", "recorded_at": "2026-03-01T12:30:00Z"},
        )
        export = self.http.get(f"/api/babies/{baby_id}/events/export.csv")
        assert "text/csv" in export.headers["content-type"]
        body = export.body
        lines = body.strip().split("\n")
        assert lines[0] == "id,recorded_at,kind,duration_seconds,notes"
        assert f"{event_id},2026-03-01T10:00:00Z,feed_left,420,morning feed" in lines
        assert any(line.endswith(",pee,,") or ",pee,," in line for line in lines[1:])
        result = self.http.post(
            f"/api/babies/{baby_id}/events/import",
            files={"file": ("events.csv", BytesIO(body.encode("utf-8")), "text/csv")},
        ).json()
        assert result["created"] == 0
        assert result["skipped"] == 2
        assert result["errors"] == []
        assert len(self.http.get(f"/api/babies/{baby_id}/events").json()) == 2

    def test_import_creates_backfill_and_reports_invalid_rows(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        _, baby_id = self.register_parent_with_baby(self.client)
        csv_text = "recorded_at,kind,duration_seconds,notes\n2026-02-10T08:15:00Z,poop,,first stool\nnot-a-date,pee,,\n2026-02-10T09:00:00Z,formula,,\n2026-02-10T09:30:00Z,feed_right,300,\n2026-02-10T10:00:00Z,feed_bottle,180,expressed milk\n"
        payload = self.http.post(
            f"/api/babies/{baby_id}/events/import",
            files={"file": ("backfill.csv", BytesIO(csv_text.encode("utf-8")), "text/csv")},
        ).json()
        assert payload["created"] == 3
        assert payload["skipped"] == 0
        assert len(payload["errors"]) == 2
        assert any("invalid recorded_at" in err for err in payload["errors"])
        assert any("invalid kind" in err for err in payload["errors"])
        kinds = {e["kind"] for e in self.http.get(f"/api/babies/{baby_id}/events").json()}
        assert kinds == {"poop", "feed_right", "feed_bottle"}

    def test_export_date_range_filter(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        _, baby_id = self.register_parent_with_baby(self.client)
        self.http.post(
            f"/api/babies/{baby_id}/events",
            json={"kind": "pee", "recorded_at": "2026-01-01T10:00:00Z"},
        )
        self.http.post(
            f"/api/babies/{baby_id}/events",
            json={"kind": "poop", "recorded_at": "2026-01-15T10:00:00Z"},
        )
        self.http.post(
            f"/api/babies/{baby_id}/events",
            json={"kind": "feed_left", "recorded_at": "2026-02-01T10:00:00Z"},
        )
        export = self.http.get(
            f"/api/babies/{baby_id}/events/export.csv",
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

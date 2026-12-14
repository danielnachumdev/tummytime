from datetime import UTC, date, datetime
from io import BytesIO

from fastapi.testclient import TestClient

from tummytime.main import create_app


def _client(tmp_path, monkeypatch) -> TestClient:
    db_path = tmp_path / "csv.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings
    from tummytime.db import database

    get_settings.cache_clear()
    database.rebind()

    from alembic.config import Config

    from alembic import command

    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")
    return TestClient(create_app())


def _register_and_baby(client: TestClient) -> int:
    res = client.post(
        "/api/auth/register",
        json={
            "email": "csv-parent@example.com",
            "password": "password123",
            "display_name": "CSV Parent",
            "family_name": "CSV Demo Family",
        },
    )
    assert res.status_code == 200, res.text
    baby = client.post(
        "/api/babies",
        json={
            "name": "Demo CSV Baby",
            "birth_date": date.today().isoformat(),
            "sex": "female",
        },
    )
    assert baby.status_code == 200, baby.text
    return baby.json()["id"]


def test_export_csv_shape_and_import_roundtrip(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    baby_id = _register_and_baby(client)

    created = client.post(
        f"/api/babies/{baby_id}/events",
        json={
            "kind": "feed_left",
            "recorded_at": "2026-03-01T10:00:00Z",
            "duration_seconds": 420,
            "notes": "morning feed",
        },
    )
    assert created.status_code == 200, created.text
    event_id = created.json()["id"]

    client.post(
        f"/api/babies/{baby_id}/events",
        json={"kind": "pee", "recorded_at": "2026-03-01T12:30:00Z"},
    )

    export = client.get(f"/api/babies/{baby_id}/events/export.csv")
    assert export.status_code == 200, export.text
    assert "text/csv" in export.headers["content-type"]
    body = export.text
    lines = body.strip().split("\n")
    assert lines[0] == "id,recorded_at,kind,duration_seconds,notes"
    assert f"{event_id},2026-03-01T10:00:00Z,feed_left,420,morning feed" in lines
    assert any(line.endswith(",pee,,") or ",pee,," in line for line in lines[1:])

    # Re-import same file: existing ids should be skipped (updated), no duplicates.
    again = client.post(
        f"/api/babies/{baby_id}/events/import",
        files={"file": ("events.csv", BytesIO(body.encode("utf-8")), "text/csv")},
    )
    assert again.status_code == 200, again.text
    result = again.json()
    assert result["created"] == 0
    assert result["skipped"] == 2
    assert result["errors"] == []

    listed = client.get(f"/api/babies/{baby_id}/events")
    assert listed.status_code == 200
    assert len(listed.json()) == 2


def test_import_creates_backfill_and_reports_invalid_rows(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    baby_id = _register_and_baby(client)

    csv_text = (
        "recorded_at,kind,duration_seconds,notes\n"
        "2026-02-10T08:15:00Z,poop,,first stool\n"
        "not-a-date,pee,,\n"
        "2026-02-10T09:00:00Z,formula,,\n"
        "2026-02-10T09:30:00Z,feed_right,300,\n"
        "2026-02-10T10:00:00Z,feed_bottle,180,expressed milk\n"
    )
    res = client.post(
        f"/api/babies/{baby_id}/events/import",
        files={"file": ("backfill.csv", BytesIO(csv_text.encode("utf-8")), "text/csv")},
    )
    assert res.status_code == 200, res.text
    payload = res.json()
    assert payload["created"] == 3
    assert payload["skipped"] == 0
    assert len(payload["errors"]) == 2
    assert any("invalid recorded_at" in err for err in payload["errors"])
    assert any("invalid kind" in err for err in payload["errors"])

    events = client.get(f"/api/babies/{baby_id}/events").json()
    kinds = {e["kind"] for e in events}
    assert kinds == {"poop", "feed_right", "feed_bottle"}


def test_export_date_range_filter(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    baby_id = _register_and_baby(client)

    client.post(
        f"/api/babies/{baby_id}/events",
        json={"kind": "pee", "recorded_at": "2026-01-01T10:00:00Z"},
    )
    client.post(
        f"/api/babies/{baby_id}/events",
        json={"kind": "poop", "recorded_at": "2026-01-15T10:00:00Z"},
    )
    client.post(
        f"/api/babies/{baby_id}/events",
        json={"kind": "feed_left", "recorded_at": "2026-02-01T10:00:00Z"},
    )

    export = client.get(
        f"/api/babies/{baby_id}/events/export.csv",
        params={
            "from": datetime(2026, 1, 10, tzinfo=UTC).isoformat(),
            "to": datetime(2026, 1, 31, 23, 59, 59, tzinfo=UTC).isoformat(),
        },
    )
    assert export.status_code == 200
    lines = export.text.strip().split("\n")
    assert len(lines) == 2  # header + one row
    assert "poop" in lines[1]
    assert "pee" not in lines[1]
    assert "feed_left" not in lines[1]

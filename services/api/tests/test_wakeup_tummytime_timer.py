"""Wakeup/tummytime care kinds and shared family tummytime timer."""

from datetime import UTC, datetime, timedelta

from tests.helpers import ApiTestCase, InviteCreator
from tummytime.db import database
from tummytime.models import TummytimeTimer


class TestWakeupTummytimeTimer(ApiTestCase):
    def register_timer_owner(self, client) -> int:
        _, baby_id = self.register_parent_with_baby(
            client,
            email="owner@example.com",
            password="password123",
            display_name="Owner Parent",
            family_name="Timer Demo Family",
        )
        return baby_id

    def test_wakeup_and_tummytime_crud(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        baby_id = self.register_timer_owner(client)

        wakeup = client.post(f"/api/babies/{baby_id}/events", json={"kind": "wakeup"})
        assert wakeup.status_code == 200, wakeup.text
        wakeup_id = wakeup.json()["id"]
        assert wakeup.json()["kind"] == "wakeup"

        tummy = client.post(
            f"/api/babies/{baby_id}/events",
            json={"kind": "tummytime", "duration_seconds": 120, "notes": "mat"},
        )
        assert tummy.status_code == 200, tummy.text
        tummy_id = tummy.json()["id"]
        assert tummy.json()["duration_seconds"] == 120

        patched = client.patch(
            f"/api/babies/{baby_id}/events/{tummy_id}",
            json={"duration_seconds": 180, "notes": "mat longer"},
        )
        assert patched.status_code == 200, patched.text
        assert patched.json()["duration_seconds"] == 180
        assert patched.json()["notes"] == "mat longer"

        stats = client.get(f"/api/babies/{baby_id}/stats")
        assert stats.status_code == 200
        body = stats.json()
        assert body["counts"]["wakeup"] >= 1
        assert body["counts"]["tummytime"] >= 1
        assert body["last_by_kind"]["wakeup"] is not None
        assert body["last_by_kind"]["tummytime"] is not None
        assert client.delete(f"/api/babies/{baby_id}/events/{wakeup_id}").status_code == 200
        assert client.delete(f"/api/babies/{baby_id}/events/{tummy_id}").status_code == 200

    def test_tummytime_timer_start_stop_and_shared(self, tmp_path, monkeypatch) -> None:
        owner = self.boot_client(tmp_path, monkeypatch)
        baby_id = self.register_timer_owner(owner)

        empty = owner.get(f"/api/babies/{baby_id}/tummytime-timer")
        assert empty.status_code == 200
        assert empty.json()["timer"] is None

        started = owner.post(f"/api/babies/{baby_id}/tummytime-timer/start", json={})
        assert started.status_code == 200, started.text
        assert started.json()["baby_id"] == baby_id
        assert started.json()["started_by_display_name"] == "Owner Parent"

        conflict = owner.post(f"/api/babies/{baby_id}/tummytime-timer/start", json={})
        assert conflict.status_code == 409

        invite = InviteCreator().create(owner, email="coparent@example.com")
        coparent, _ = self.accept_invite(
            token=invite["token"],
            email="coparent@example.com",
            password="password123",
            display_name="Co Parent",
        )

        seen = coparent.get(f"/api/babies/{baby_id}/tummytime-timer")
        assert seen.status_code == 200, seen.text
        timer = seen.json()["timer"]
        assert timer is not None
        assert timer["started_by_user_id"] == started.json()["started_by_user_id"]

        db = database.SessionLocal()
        try:
            row = db.query(TummytimeTimer).filter(TummytimeTimer.baby_id == baby_id).one()
            row.started_at = datetime.now(UTC) - timedelta(seconds=95)
            db.commit()
        finally:
            db.close()

        stopped = coparent.post(f"/api/babies/{baby_id}/tummytime-timer/stop")
        assert stopped.status_code == 200, stopped.text
        event = stopped.json()
        assert event["kind"] == "tummytime"
        assert event["duration_seconds"] >= 90
        assert event["reporter_display_name"] == "Co Parent"

        cleared = owner.get(f"/api/babies/{baby_id}/tummytime-timer")
        assert cleared.json()["timer"] is None
        missing = owner.post(f"/api/babies/{baby_id}/tummytime-timer/stop")
        assert missing.status_code == 404

        event_id = event["id"]
        updated = owner.patch(
            f"/api/babies/{baby_id}/events/{event_id}",
            json={"duration_seconds": 100, "notes": "edited"},
        )
        assert updated.status_code == 200
        assert updated.json()["duration_seconds"] == 100
        assert owner.delete(f"/api/babies/{baby_id}/events/{event_id}").status_code == 200

    def test_wakeup_csv_import(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        baby_id = self.register_timer_owner(client)
        csv_body = (
            "recorded_at,kind,duration_seconds,notes\n"
            "2026-03-01T08:00:00Z,wakeup,,morning\n"
            "2026-03-01T08:15:00Z,tummytime,300,mat\n"
        )
        res = client.post(
            f"/api/babies/{baby_id}/events/import",
            files={"file": ("events.csv", csv_body.encode("utf-8"), "text/csv")},
        )
        assert res.status_code == 200, res.text
        assert res.json()["created"] == 2
        assert res.json()["errors"] == []
        listed = client.get(f"/api/babies/{baby_id}/events")
        kinds = {e["kind"] for e in listed.json()}
        assert "wakeup" in kinds
        assert "tummytime" in kinds

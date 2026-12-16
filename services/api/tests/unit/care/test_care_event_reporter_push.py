"""Care event reporter + co-parent activity push notifications."""

from fastapi.testclient import TestClient

from tests.unit.base import ApiTestCase
from tummytime.models import Notification, PushSubscription


class TestCareEventReporterPush(ApiTestCase):
    def _setup_family(self, tmp_path, monkeypatch):
        """Owner + partner + baby; stash clients/users on self."""
        client, partner_client, owner, partner, baby_id = self.prepare_owner_and_partner(
            tmp_path, monkeypatch
        )
        self.client = client
        self.partner_client = partner_client
        self.owner = owner
        self.partner = partner
        self.baby_id = baby_id
        self.owner_http = self.http_for(client)
        self.partner_http = self.http_for(partner_client)
        return client, partner_client, owner, partner, baby_id

    def _subscribe(self, client: TestClient, *, endpoint: str) -> None:
        self.http_for(client).post(
            "/api/me/push/subscriptions",
            json={
                "endpoint": endpoint,
                "p256dh": "BPc" + ("A" * 84),
                "auth": "auth-secret-value",
            },
        )

    def _stub_webpush(self, monkeypatch) -> list[dict]:
        sent: list[dict] = []
        monkeypatch.setattr("tummytime.push.webpush", lambda **kwargs: sent.append(kwargs))
        return sent

    def test_reporter_set_from_auth_user_on_create_and_update(self, tmp_path, monkeypatch) -> None:
        self._setup_family(tmp_path, monkeypatch)
        body = self.owner_http.post(
            f"/api/babies/{self.baby_id}/events", json={"kind": "feed_left"}
        ).json()
        assert body["reporter_user_id"] == self.owner["id"]
        assert body["reporter_display_name"] == "Parent One"
        updated = self.partner_http.patch(
            f"/api/babies/{self.baby_id}/events/{body['id']}", json={"notes": "adjusted timing"}
        ).json()
        assert updated["reporter_user_id"] == self.partner["id"]
        assert updated["reporter_display_name"] == "Parent Two"
        assert updated["notes"] == "adjusted timing"

    def test_activity_push_notifies_other_members_not_reporter(self, tmp_path, monkeypatch) -> None:
        self._setup_family(tmp_path, monkeypatch)
        sent = self._stub_webpush(monkeypatch)
        self._subscribe(self.client, endpoint="https://push.example.com/owner")
        self._subscribe(self.partner_client, endpoint="https://push.example.com/partner")
        self.owner_http.post(f"/api/babies/{self.baby_id}/events", json={"kind": "poop"})
        db = self.open_db()
        try:
            notes = db.query(Notification).order_by(Notification.id.asc()).all()
            recipients = {n.user_id for n in notes}
            assert self.partner["id"] in recipients
            assert self.owner["id"] not in recipients
            assert all(n.kind == "care_event_update" for n in notes)
            assert any("Parent One" in n.body for n in notes)
        finally:
            db.close()
        assert len(sent) == 1
        assert sent[0]["subscription_info"]["endpoint"] == "https://push.example.com/partner"

    def test_activity_push_no_crash_without_subscriptions(self, tmp_path, monkeypatch) -> None:
        self._setup_family(tmp_path, monkeypatch)
        sent = self._stub_webpush(monkeypatch)
        self.owner_http.post(f"/api/babies/{self.baby_id}/events", json={"kind": "pee"})
        db = self.open_db()
        try:
            notes = db.query(Notification).filter(Notification.user_id == self.partner["id"]).all()
            assert len(notes) == 1
            assert notes[0].kind == "care_event_update"
            assert db.query(PushSubscription).count() == 0
        finally:
            db.close()
        assert sent == []

    def test_activity_updates_preference_can_opt_out(self, tmp_path, monkeypatch) -> None:
        self._setup_family(tmp_path, monkeypatch)
        monkeypatch.setattr("tummytime.push.webpush", lambda **kwargs: None)
        opted = self.partner_http.patch(
            "/api/me/preferences", json={"activity_updates": False}
        ).json()
        assert opted["preferences"]["activity_updates"] is False
        self.owner_http.post(f"/api/babies/{self.baby_id}/events", json={"kind": "feed_bottle"})
        db = self.open_db()
        try:
            assert (
                db.query(Notification).filter(Notification.user_id == self.partner["id"]).count()
                == 0
            )
        finally:
            db.close()

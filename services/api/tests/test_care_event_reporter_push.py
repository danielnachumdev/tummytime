"""Care event reporter + co-parent activity push notifications."""

from __future__ import annotations

from datetime import date

from fastapi.testclient import TestClient

from tests.helpers import create_invite
from tummytime.main import create_app
from tummytime.models import Notification, PushSubscription

OWNER_PASSWORD = "password1234"
PARTNER_PASSWORD = "password1234"


def _prepare(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    monkeypatch.setenv("TOKEN_PEPPER", "test-pepper")
    from tummytime.config import get_settings
    from tummytime.db import database

    get_settings.cache_clear()
    database.rebind()

    from alembic.config import Config

    from alembic import command

    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")

    client = TestClient(create_app())
    res = client.post(
        "/api/auth/register",
        json={
            "email": "parent@example.com",
            "password": OWNER_PASSWORD,
            "display_name": "Parent One",
            "family_name": "Example Family",
        },
    )
    assert res.status_code == 200, res.text
    owner = res.json()

    baby = client.post(
        "/api/babies",
        json={
            "name": "Demo Baby",
            "birth_date": date.today().isoformat(),
            "sex": "female",
        },
    )
    assert baby.status_code == 200, baby.text

    invite = create_invite(client)
    partner_client = TestClient(create_app())
    accept = partner_client.post(
        "/api/auth/accept-invite",
        json={
            "token": invite["token"],
            "email": "partner@example.com",
            "password": PARTNER_PASSWORD,
            "display_name": "Parent Two",
        },
    )
    assert accept.status_code == 200, accept.text
    partner = accept.json()

    return client, partner_client, owner, partner, baby.json()["id"]


def _subscribe(client: TestClient, *, endpoint: str) -> None:
    res = client.post(
        "/api/me/push/subscriptions",
        json={
            "endpoint": endpoint,
            "p256dh": "BPc" + ("A" * 84),
            "auth": "auth-secret-value",
        },
    )
    assert res.status_code == 200, res.text


def test_reporter_set_from_auth_user_on_create_and_update(tmp_path, monkeypatch) -> None:
    client, partner_client, owner, partner, baby_id = _prepare(tmp_path, monkeypatch)

    created = client.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_left"})
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["reporter_user_id"] == owner["id"]
    assert body["reporter_display_name"] == "Parent One"

    patched = partner_client.patch(
        f"/api/babies/{baby_id}/events/{body['id']}",
        json={"notes": "adjusted timing"},
    )
    assert patched.status_code == 200, patched.text
    updated = patched.json()
    assert updated["reporter_user_id"] == partner["id"]
    assert updated["reporter_display_name"] == "Parent Two"
    assert updated["notes"] == "adjusted timing"


def test_activity_push_notifies_other_members_not_reporter(
    tmp_path, monkeypatch
) -> None:
    client, partner_client, owner, partner, baby_id = _prepare(tmp_path, monkeypatch)
    sent: list[dict] = []

    def fake_webpush(**kwargs):
        sent.append(kwargs)

    monkeypatch.setattr("tummytime.push.webpush", fake_webpush)

    _subscribe(client, endpoint="https://push.example.com/owner")
    _subscribe(partner_client, endpoint="https://push.example.com/partner")

    created = client.post(f"/api/babies/{baby_id}/events", json={"kind": "poop"})
    assert created.status_code == 200, created.text

    from tummytime.db import database

    db = database.SessionLocal()
    try:
        notes = db.query(Notification).order_by(Notification.id.asc()).all()
        recipients = {n.user_id for n in notes}
        assert partner["id"] in recipients
        assert owner["id"] not in recipients
        assert all(n.kind == "care_event_update" for n in notes)
        assert any("Parent One" in n.body for n in notes)
    finally:
        db.close()

    assert len(sent) == 1
    assert sent[0]["subscription_info"]["endpoint"] == "https://push.example.com/partner"


def test_activity_push_no_crash_without_subscriptions(tmp_path, monkeypatch) -> None:
    client, _partner_client, _owner, partner, baby_id = _prepare(tmp_path, monkeypatch)
    sent: list[dict] = []
    monkeypatch.setattr("tummytime.push.webpush", lambda **kwargs: sent.append(kwargs))

    created = client.post(f"/api/babies/{baby_id}/events", json={"kind": "pee"})
    assert created.status_code == 200, created.text

    from tummytime.db import database

    db = database.SessionLocal()
    try:
        notes = (
            db.query(Notification)
            .filter(Notification.user_id == partner["id"])
            .all()
        )
        assert len(notes) == 1
        assert notes[0].kind == "care_event_update"
        assert db.query(PushSubscription).count() == 0
    finally:
        db.close()

    assert sent == []


def test_activity_updates_preference_can_opt_out(tmp_path, monkeypatch) -> None:
    client, partner_client, _owner, partner, baby_id = _prepare(tmp_path, monkeypatch)
    monkeypatch.setattr("tummytime.push.webpush", lambda **kwargs: None)

    opted = partner_client.patch(
        "/api/me/preferences", json={"activity_updates": False}
    )
    assert opted.status_code == 200, opted.text
    assert opted.json()["preferences"]["activity_updates"] is False

    created = client.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_bottle"})
    assert created.status_code == 200, created.text

    from tummytime.db import database

    db = database.SessionLocal()
    try:
        assert (
            db.query(Notification)
            .filter(Notification.user_id == partner["id"])
            .count()
            == 0
        )
    finally:
        db.close()

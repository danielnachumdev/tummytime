from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from tummytime.main import create_app
from tummytime.models import FamilyInvite
from tummytime.security import api_token_hasher

OWNER_PASSWORD = "password1234"
INVITEE_PASSWORD = "password1234"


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
    return client


def test_create_invite_with_and_without_email(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)

    open_invite = client.post("/api/family/invites", json={})
    assert open_invite.status_code == 200, open_invite.text
    open_body = open_invite.json()
    assert open_body["token"]
    assert open_body["email"] is None
    assert open_body["accept_path"].startswith("/invite/")

    bound = client.post(
        "/api/family/invites", json={"email": "partner@example.com"}
    )
    assert bound.status_code == 200, bound.text
    bound_body = bound.json()
    assert bound_body["email"] == "partner@example.com"
    assert bound_body["token"] != open_body["token"]

    from tummytime.db import database

    db = database.SessionLocal()
    try:
        rows = list(db.scalars(select(FamilyInvite)))
        assert len(rows) == 2
        hashes = {row.token_hash for row in rows}
        assert api_token_hasher.hash(open_body["token"]) in hashes
        assert api_token_hasher.hash(bound_body["token"]) in hashes
        assert all(row.token_hash != open_body["token"] for row in rows)
    finally:
        db.close()


def test_preview_prefills_and_accept_enforces_bound_email(
    tmp_path, monkeypatch
) -> None:
    client = _prepare(tmp_path, monkeypatch)

    invite = client.post(
        "/api/family/invites", json={"email": "partner@example.com"}
    ).json()
    token = invite["token"]

    preview = client.get(f"/api/auth/invites/{token}")
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["valid"] is True
    assert body["email_bound"] is True
    assert body["email"] == "partner@example.com"
    assert body["family_name"] == "Example Family"

    client.post("/api/auth/logout")

    mismatch = client.post(
        "/api/auth/accept-invite",
        json={
            "token": token,
            "email": "wrong@example.com",
            "display_name": "Wrong",
            "password": INVITEE_PASSWORD,
        },
    )
    assert mismatch.status_code == 400
    assert "match" in mismatch.json()["detail"].lower()

    accepted = client.post(
        "/api/auth/accept-invite",
        json={
            "token": token,
            "email": "partner@example.com",
            "display_name": "Partner",
            "password": INVITEE_PASSWORD,
        },
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["email"] == "partner@example.com"
    assert accepted.json()["family_name"] == "Example Family"
    assert accepted.json()["role"] == "parent"

    reuse = client.post(
        "/api/auth/accept-invite",
        json={
            "token": token,
            "email": "partner@example.com",
            "display_name": "Again",
            "password": INVITEE_PASSWORD,
        },
    )
    assert reuse.status_code == 410


def test_open_invite_allows_any_email(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    invite = client.post("/api/family/invites", json={}).json()
    token = invite["token"]

    preview = client.get(f"/api/auth/invites/{token}")
    assert preview.status_code == 200
    assert preview.json()["email_bound"] is False
    assert preview.json()["email"] is None

    client.post("/api/auth/logout")
    accepted = client.post(
        "/api/auth/accept-invite",
        json={
            "token": token,
            "email": "anyone@example.com",
            "display_name": "Anyone",
            "password": INVITEE_PASSWORD,
        },
    )
    assert accepted.status_code == 200, accepted.text


def test_invalid_and_expired_invite(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)

    missing = client.get("/api/auth/invites/not-a-real-token-value")
    assert missing.status_code == 404

    created = client.post("/api/family/invites", json={}).json()
    token = created["token"]

    from tummytime.db import database

    db = database.SessionLocal()
    try:
        row = db.scalar(
            select(FamilyInvite).where(
                FamilyInvite.token_hash == api_token_hasher.hash(token)
            )
        )
        assert row is not None
        row.expires_at = datetime.now(UTC) - timedelta(hours=1)
        db.commit()
    finally:
        db.close()

    gone = client.get(f"/api/auth/invites/{token}")
    assert gone.status_code == 410

    client.post("/api/auth/logout")
    expired_accept = client.post(
        "/api/auth/accept-invite",
        json={
            "token": token,
            "email": "late@example.com",
            "display_name": "Late",
            "password": INVITEE_PASSWORD,
        },
    )
    assert expired_accept.status_code == 410

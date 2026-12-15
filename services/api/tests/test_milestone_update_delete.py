from datetime import date
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient

from tests.helpers import login_as, seed_additional_family
from tummytime.main import create_app

# Tiny synthetic 1x1 PNG (PII-safe demo bytes)
_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f"
    b"\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _boot(tmp_path, monkeypatch) -> TestClient:
    db_path = tmp_path / "test.db"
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


def _register(
    client: TestClient,
    *,
    email: str,
    family_name: str,
    display_name: str = "Parent",
) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "password1234",
            "display_name": display_name,
            "family_name": family_name,
        },
    )
    assert res.status_code == 200, res.text


def _create_baby(client: TestClient, name: str = "Demo Baby") -> int:
    baby = client.post(
        "/api/babies",
        json={"name": name, "birth_date": date.today().isoformat(), "sex": "female"},
    )
    assert baby.status_code == 200, baby.text
    return baby.json()["id"]


def test_update_and_delete_milestone(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client, email="parent@example.com", family_name="Example Family")
    baby_id = _create_baby(client)

    created = client.post(
        f"/api/babies/{baby_id}/milestones",
        json={
            "title": "First smile",
            "achieved_at": "2026-03-01",
            "notes": "at home",
        },
    )
    assert created.status_code == 200, created.text
    mid = created.json()["id"]

    updated = client.patch(
        f"/api/babies/{baby_id}/milestones/{mid}",
        json={
            "title": "First big smile",
            "achieved_at": "2026-03-05",
            "notes": "at grandma",
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["title"] == "First big smile"
    assert body["achieved_at"] == "2026-03-05"
    assert body["notes"] == "at grandma"

    cleared = client.patch(
        f"/api/babies/{baby_id}/milestones/{mid}",
        json={"notes": None},
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["notes"] is None
    assert cleared.json()["title"] == "First big smile"

    listed = client.get(f"/api/babies/{baby_id}/milestones")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["title"] == "First big smile"

    deleted = client.delete(f"/api/babies/{baby_id}/milestones/{mid}")
    assert deleted.status_code == 200
    assert deleted.json() == {"status": "ok"}

    after = client.get(f"/api/babies/{baby_id}/milestones")
    assert after.json() == []

    missing = client.delete(f"/api/babies/{baby_id}/milestones/{mid}")
    assert missing.status_code == 404


def test_update_milestone_rejects_blank_title(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client, email="parent@example.com", family_name="Example Family")
    baby_id = _create_baby(client)

    created = client.post(
        f"/api/babies/{baby_id}/milestones",
        json={"title": "Rolls over", "achieved_at": "2026-04-01"},
    )
    assert created.status_code == 200, created.text
    mid = created.json()["id"]

    bad = client.patch(
        f"/api/babies/{baby_id}/milestones/{mid}",
        json={"title": "   "},
    )
    assert bad.status_code == 400
    assert "Title" in bad.json()["detail"]


def test_delete_milestone_removes_media_files(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    media_root = Path(tmp_path / "media")
    _register(client, email="parent@example.com", family_name="Example Family")
    baby_id = _create_baby(client)

    created = client.post(
        f"/api/babies/{baby_id}/milestones",
        json={"title": "First steps", "achieved_at": "2026-05-01"},
    )
    assert created.status_code == 200, created.text
    mid = created.json()["id"]

    upload = client.post(
        f"/api/babies/{baby_id}/milestones/{mid}/media",
        files={"file": ("steps.png", BytesIO(_PNG), "image/png")},
    )
    assert upload.status_code == 200, upload.text
    media = upload.json()
    content_url = media["content_url"]

    listed = client.get(f"/api/babies/{baby_id}/milestones")
    assert len(listed.json()[0]["media"]) == 1
    files_before = list(media_root.rglob("*"))
    assert any(p.is_file() for p in files_before)

    deleted = client.delete(f"/api/babies/{baby_id}/milestones/{mid}")
    assert deleted.status_code == 200

    after = client.get(f"/api/babies/{baby_id}/milestones")
    assert after.json() == []
    assert client.get(content_url).status_code == 404
    assert not any(p.is_file() for p in media_root.rglob("*"))


def test_milestone_update_delete_cross_family_isolation(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client, email="a@example.com", family_name="Family A", display_name="Parent A")
    baby_a = _create_baby(client, "Baby A")
    created = client.post(
        f"/api/babies/{baby_a}/milestones",
        json={"title": "Sits up", "achieved_at": "2026-06-01"},
    )
    assert created.status_code == 200, created.text
    mid = created.json()["id"]

    client.post("/api/auth/logout")
    client.cookies.clear()

    seed_additional_family(
        email="b@example.com",
        password="password1234",
        display_name="Parent B",
        family_name="Family B",
    )
    login_as(client, email="b@example.com", password="password1234")
    baby_b = _create_baby(client, "Baby B")

    patch_wrong_baby = client.patch(
        f"/api/babies/{baby_b}/milestones/{mid}",
        json={"title": "Hijacked"},
    )
    assert patch_wrong_baby.status_code == 404

    patch_foreign = client.patch(
        f"/api/babies/{baby_a}/milestones/{mid}",
        json={"title": "Hijacked"},
    )
    assert patch_foreign.status_code == 404

    delete_foreign = client.delete(f"/api/babies/{baby_a}/milestones/{mid}")
    assert delete_foreign.status_code == 404

    client.post("/api/auth/logout")
    client.cookies.clear()
    login = client.post(
        "/api/auth/login",
        json={"email": "a@example.com", "password": "password1234"},
    )
    assert login.status_code == 200
    listed = client.get(f"/api/babies/{baby_a}/milestones")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["title"] == "Sits up"

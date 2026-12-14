from datetime import date
from io import BytesIO

from fastapi.testclient import TestClient

# Tiny synthetic 1x1 PNG (PII-safe demo bytes)
_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f"
    b"\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _client(tmp_path, monkeypatch) -> TestClient:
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

    return TestClient(__import__("tummytime.main", fromlist=["create_app"]).create_app())


def test_milestone_media_upload_get_delete(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)

    reg = client.post(
        "/api/auth/register",
        json={
            "email": "media-parent@example.com",
            "password": "password123",
            "display_name": "Media Parent",
            "family_name": "Media Family",
        },
    )
    assert reg.status_code == 200, reg.text

    baby = client.post(
        "/api/babies",
        json={
            "name": "Demo Infant",
            "birth_date": date.today().isoformat(),
            "sex": "female",
        },
    )
    assert baby.status_code == 200, baby.text
    baby_id = baby.json()["id"]

    milestone = client.post(
        f"/api/babies/{baby_id}/milestones",
        json={
            "title": "First smile",
            "achieved_at": date.today().isoformat(),
        },
    )
    assert milestone.status_code == 200, milestone.text
    body = milestone.json()
    assert body["media"] == []
    milestone_id = body["id"]

    upload = client.post(
        f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
        files={"file": ("first-smile.png", BytesIO(_PNG), "image/png")},
    )
    assert upload.status_code == 200, upload.text
    media = upload.json()
    assert media["content_type"] == "image/png"
    assert media["original_filename"] == "first-smile.png"
    assert media["content_url"].endswith(f"/media/{media['id']}/content")

    listed = client.get(f"/api/babies/{baby_id}/milestones")
    assert listed.status_code == 200
    rows = listed.json()
    assert len(rows) == 1
    assert len(rows[0]["media"]) == 1
    assert rows[0]["media"][0]["id"] == media["id"]

    content = client.get(media["content_url"])
    assert content.status_code == 200
    assert content.content == _PNG
    assert "image/png" in content.headers.get("content-type", "")

    rejected = client.post(
        f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
        files={"file": ("notes.txt", BytesIO(b"hello"), "text/plain")},
    )
    assert rejected.status_code == 400
    assert "image, video, or audio" in rejected.json()["detail"]

    deleted = client.delete(
        f"/api/babies/{baby_id}/milestones/{milestone_id}/media/{media['id']}"
    )
    assert deleted.status_code == 200
    assert deleted.json()["status"] == "ok"

    listed_after = client.get(f"/api/babies/{baby_id}/milestones")
    assert listed_after.json()[0]["media"] == []

    missing = client.get(media["content_url"])
    assert missing.status_code == 404

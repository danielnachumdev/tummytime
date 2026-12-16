from io import BytesIO
from pathlib import Path

from tests.unit.base import AdditionalFamilySeeder, ApiTestCase, SessionLogin

_PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"


class TestMilestoneUpdateDelete(ApiTestCase):
    def test_update_and_delete_milestone(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(client, email="parent@example.com", family_name="Example Family")
        baby_id = self.create_baby(client)
        mid = self.http.post(
            f"/api/babies/{baby_id}/milestones",
            json={"title": "First smile", "achieved_at": "2026-03-01", "notes": "at home"},
        ).json()["id"]
        body = self.http.patch(
            f"/api/babies/{baby_id}/milestones/{mid}",
            json={"title": "First big smile", "achieved_at": "2026-03-05", "notes": "at grandma"},
        ).json()
        assert body["title"] == "First big smile"
        assert body["achieved_at"] == "2026-03-05"
        assert body["notes"] == "at grandma"
        cleared = self.http.patch(
            f"/api/babies/{baby_id}/milestones/{mid}", json={"notes": None}
        ).json()
        assert cleared["notes"] is None
        assert cleared["title"] == "First big smile"
        listed = self.http.get(f"/api/babies/{baby_id}/milestones").json()
        assert len(listed) == 1
        assert listed[0]["title"] == "First big smile"
        deleted = self.http.delete(f"/api/babies/{baby_id}/milestones/{mid}").json()
        assert deleted == {"status": "ok"}
        after = self.http.get(f"/api/babies/{baby_id}/milestones").json()
        assert after == []
        self.http.delete(f"/api/babies/{baby_id}/milestones/{mid}", expect_status=404)

    def test_update_milestone_rejects_blank_title(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(client, email="parent@example.com", family_name="Example Family")
        baby_id = self.create_baby(client)
        mid = self.http.post(
            f"/api/babies/{baby_id}/milestones",
            json={"title": "Rolls over", "achieved_at": "2026-04-01"},
        ).json()["id"]
        bad = self.http.patch(
            f"/api/babies/{baby_id}/milestones/{mid}", json={"title": "   "}, expect_status=400
        )
        assert "Title" in bad.json()["detail"]

    def test_delete_milestone_removes_media_files(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        media_root = Path(tmp_path / "media")
        self.register_parent(client, email="parent@example.com", family_name="Example Family")
        baby_id = self.create_baby(client)
        mid = self.http.post(
            f"/api/babies/{baby_id}/milestones",
            json={"title": "First steps", "achieved_at": "2026-05-01"},
        ).json()["id"]
        media = self.http.post(
            f"/api/babies/{baby_id}/milestones/{mid}/media",
            files={"file": ("steps.png", BytesIO(_PNG), "image/png")},
        ).json()
        content_url = media["content_url"]
        listed = self.http.get(f"/api/babies/{baby_id}/milestones").json()
        assert len(listed[0]["media"]) == 1
        files_before = list(media_root.rglob("*"))
        assert any(p.is_file() for p in files_before)
        self.http.delete(f"/api/babies/{baby_id}/milestones/{mid}")
        after = self.http.get(f"/api/babies/{baby_id}/milestones").json()
        assert after == []
        self.http.get(content_url, expect_status=404)
        assert not any(p.is_file() for p in media_root.rglob("*"))

    def test_milestone_update_delete_cross_family_isolation(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(
            client, email="a@example.com", family_name="Family A", display_name="Parent A"
        )
        baby_a = self.create_baby(client, name="Baby A")
        mid = self.http.post(
            f"/api/babies/{baby_a}/milestones",
            json={"title": "Sits up", "achieved_at": "2026-06-01"},
        ).json()["id"]
        self.http.post("/api/auth/logout")
        client.cookies.clear()
        AdditionalFamilySeeder().seed(
            email="b@example.com",
            password="password1234",
            display_name="Parent B",
            family_name="Family B",
        )
        SessionLogin().login(client, email="b@example.com", password="password1234")
        baby_b = self.create_baby(client, name="Baby B")
        self.http.patch(
            f"/api/babies/{baby_b}/milestones/{mid}", json={"title": "Hijacked"}, expect_status=404
        )
        self.http.patch(
            f"/api/babies/{baby_a}/milestones/{mid}", json={"title": "Hijacked"}, expect_status=404
        )
        self.http.delete(f"/api/babies/{baby_a}/milestones/{mid}", expect_status=404)
        self.http.post("/api/auth/logout")
        client.cookies.clear()
        SessionLogin().login(client, email="a@example.com", password="password1234")
        listed = self.http.get(f"/api/babies/{baby_a}/milestones").json()
        assert len(listed) == 1
        assert listed[0]["title"] == "Sits up"

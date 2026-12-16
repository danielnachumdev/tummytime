from io import BytesIO
from pathlib import Path

from tests.shared.media import PNG_1X1
from tests.unit.base import AdditionalFamilySeeder, ApiTestCase


class TestMilestoneUpdateDelete(ApiTestCase):
    def _setup_with_baby(self, tmp_path, monkeypatch, **register_kwargs) -> int:
        _client, _user, baby_id = self.boot_registered_with_baby(
            tmp_path,
            monkeypatch,
            email=register_kwargs.get("email"),
            family_name=register_kwargs.get("family_name"),
            display_name=register_kwargs.get("display_name"),
            baby_name=register_kwargs.get("baby_name"),
        )
        return baby_id

    def test_update_and_delete_milestone(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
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
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        mid = self.http.post(
            f"/api/babies/{baby_id}/milestones",
            json={"title": "Rolls over", "achieved_at": "2026-04-01"},
        ).json()["id"]
        bad = self.http.patch(
            f"/api/babies/{baby_id}/milestones/{mid}", json={"title": "   "}, expect_status=400
        )
        assert "Title" in bad.json()["detail"]

    def test_delete_milestone_removes_media_files(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        media_root = Path(tmp_path / "media")
        mid = self.http.post(
            f"/api/babies/{baby_id}/milestones",
            json={"title": "First steps", "achieved_at": "2026-05-01"},
        ).json()["id"]
        media = self.http.post(
            f"/api/babies/{baby_id}/milestones/{mid}/media",
            files={"file": ("steps.png", BytesIO(PNG_1X1), "image/png")},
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
        baby_a = self._setup_with_baby(
            tmp_path,
            monkeypatch,
            email="a@example.com",
            family_name="Family A",
            display_name="Parent A",
            baby_name="Baby A",
        )
        mid = self.http.post(
            f"/api/babies/{baby_a}/milestones",
            json={"title": "Sits up", "achieved_at": "2026-06-01"},
        ).json()["id"]
        self.logout()
        AdditionalFamilySeeder().seed(
            email="b@example.com",
            password=self.default_password,
            display_name="Parent B",
            family_name="Family B",
        )
        self.login(self.client, email="b@example.com")
        baby_b = self.create_baby(self.client, name="Baby B")
        self.http.patch(
            f"/api/babies/{baby_b}/milestones/{mid}", json={"title": "Hijacked"}, expect_status=404
        )
        self.http.patch(
            f"/api/babies/{baby_a}/milestones/{mid}", json={"title": "Hijacked"}, expect_status=404
        )
        self.http.delete(f"/api/babies/{baby_a}/milestones/{mid}", expect_status=404)
        self.logout()
        self.login(self.client, email="a@example.com")
        listed = self.http.get(f"/api/babies/{baby_a}/milestones").json()
        assert len(listed) == 1
        assert listed[0]["title"] == "Sits up"

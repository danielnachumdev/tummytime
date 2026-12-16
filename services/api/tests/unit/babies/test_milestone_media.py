from datetime import date
from io import BytesIO

from tests.shared.media import PNG_1X1
from tests.unit.base import ApiTestCase


class TestMilestoneMedia(ApiTestCase):
    def _setup_with_baby(self, tmp_path, monkeypatch) -> int:
        _client, _user, baby_id = self.boot_registered_with_baby(
            tmp_path,
            monkeypatch,
            email="media-parent@example.com",
            password="password123",
            display_name="Media Parent",
            family_name="Media Family",
            baby_name="Demo Infant",
        )
        return baby_id

    def test_milestone_media_upload_get_delete(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        body = self.http.post(
            f"/api/babies/{baby_id}/milestones",
            json={"title": "First smile", "achieved_at": date.today().isoformat()},
        ).json()
        assert body["media"] == []
        milestone_id = body["id"]
        media = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("first-smile.png", BytesIO(PNG_1X1), "image/png")},
        ).json()
        assert media["content_type"] == "image/png"
        assert media["original_filename"] == "first-smile.png"
        assert media["content_url"].endswith(f"/media/{media['id']}/content")
        rows = self.http.get(f"/api/babies/{baby_id}/milestones").json()
        assert len(rows) == 1
        assert len(rows[0]["media"]) == 1
        assert rows[0]["media"][0]["id"] == media["id"]
        content = self.http.get(media["content_url"])
        assert content.raw.content == PNG_1X1
        assert "image/png" in content.headers.get("content-type", "")
        rejected = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("notes.txt", BytesIO(b"hello"), "text/plain")},
            expect_status=400,
        )
        assert "image, video, or audio" in rejected.json()["detail"]
        deleted = self.http.delete(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media/{media['id']}"
        ).json()
        assert deleted["status"] == "ok"
        listed_after = self.http.get(f"/api/babies/{baby_id}/milestones").json()
        assert listed_after[0]["media"] == []
        self.http.get(media["content_url"], expect_status=404)

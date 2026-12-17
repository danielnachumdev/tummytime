from pathlib import Path

from tests.unit.babies.base import BabiesTestCase


class TestMilestoneUpdateDelete(BabiesTestCase):
    def test_update_and_delete_milestone(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_milestone(
                baby_id, title="First smile", achieved_at="2026-03-01", notes="at home"
            )["id"]
            body = self.http.patch(
                f"/api/babies/{baby_id}/milestones/{mid}",
                json={
                    "title": "First big smile",
                    "achieved_at": "2026-03-05",
                    "notes": "at grandma",
                },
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
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_milestone(baby_id, title="Rolls over", achieved_at="2026-04-01")["id"]
            bad = self.http.patch(
                f"/api/babies/{baby_id}/milestones/{mid}", json={"title": "   "}, expect_status=400
            )
            assert "Title" in bad.json()["detail"]

    def test_delete_milestone_removes_media_files(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            media_root = Path(tmp_path / "media")
            mid = self.create_milestone(baby_id, title="First steps", achieved_at="2026-05-01")[
                "id"
            ]
            media = self.upload_milestone_media(baby_id, mid, filename="steps.png")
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
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="a@example.com",
            family_name="Family A",
            display_name="Parent A",
            baby_name="Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            mid = self.create_milestone(baby_a, title="Sits up", achieved_at="2026-06-01")["id"]
            with self.other_family() as baby_b:
                self.http.patch(
                    f"/api/babies/{baby_b}/milestones/{mid}",
                    json={"title": "Hijacked"},
                    expect_status=404,
                )
                self.http.patch(
                    f"/api/babies/{baby_a}/milestones/{mid}",
                    json={"title": "Hijacked"},
                    expect_status=404,
                )
                self.http.delete(f"/api/babies/{baby_a}/milestones/{mid}", expect_status=404)
            listed = self.http.get(f"/api/babies/{baby_a}/milestones").json()
            assert len(listed) == 1
            assert listed[0]["title"] == "Sits up"

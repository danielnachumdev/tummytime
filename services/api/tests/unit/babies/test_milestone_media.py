from datetime import date
from io import BytesIO

from tests.shared.media import PNG_1X1
from tests.unit.base import ApiTestCase
from tests.unit.base.exif_jpeg import jpeg_with_datetime_original, jpeg_without_exif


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

    def _create_milestone(
        self, baby_id: int, *, title: str = "First smile", achieved_at: str | None = None
    ) -> int:
        body: dict = {"title": title}
        if achieved_at is not None:
            body["achieved_at"] = achieved_at
        return self.http.post(f"/api/babies/{baby_id}/milestones", json=body).json()["id"]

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
        assert media["taken_at"] is None
        assert media["sort_index"] == 0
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

    def test_upload_sets_taken_at_from_exif(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        milestone_id = self._create_milestone(
            baby_id, achieved_at=date.today().isoformat()
        )
        jpeg = jpeg_with_datetime_original("2024:06:15 14:30:00")
        media = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("shot.jpg", BytesIO(jpeg), "image/jpeg")},
        ).json()
        assert media["taken_at"].startswith("2024-06-15T14:30:00")
        assert media["sort_index"] == 0

    def test_upload_soft_fills_achieved_at_when_null(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        milestone_id = self._create_milestone(baby_id, title="Undated moment")
        before = self.http.get(f"/api/babies/{baby_id}/milestones").json()
        assert before[0]["achieved_at"] is None
        jpeg = jpeg_with_datetime_original("2024:03:01 09:00:00")
        self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("shot.jpg", BytesIO(jpeg), "image/jpeg")},
        )
        after = self.http.get(f"/api/babies/{baby_id}/milestones").json()
        assert after[0]["achieved_at"] == "2024-03-01"

    def test_upload_does_not_overwrite_achieved_at(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        milestone_id = self._create_milestone(baby_id, achieved_at="2023-01-10")
        jpeg = jpeg_with_datetime_original("2024:06:15 14:30:00")
        self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("shot.jpg", BytesIO(jpeg), "image/jpeg")},
        )
        after = self.http.get(f"/api/babies/{baby_id}/milestones").json()
        assert after[0]["achieved_at"] == "2023-01-10"

    def test_no_exif_appends_sort_index(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        milestone_id = self._create_milestone(
            baby_id, achieved_at=date.today().isoformat()
        )
        first = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("a.png", BytesIO(PNG_1X1), "image/png")},
        ).json()
        second = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("b.jpg", BytesIO(jpeg_without_exif()), "image/jpeg")},
        ).json()
        assert first["sort_index"] == 0
        assert second["sort_index"] == 1
        assert first["taken_at"] is None
        assert second["taken_at"] is None

    def test_taken_at_places_among_siblings(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        milestone_id = self._create_milestone(
            baby_id, achieved_at=date.today().isoformat()
        )
        early = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={
                "file": (
                    "early.jpg",
                    BytesIO(jpeg_with_datetime_original("2024:01:01 10:00:00")),
                    "image/jpeg",
                )
            },
        ).json()
        late = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={
                "file": (
                    "late.jpg",
                    BytesIO(jpeg_with_datetime_original("2024:06:01 10:00:00")),
                    "image/jpeg",
                )
            },
        ).json()
        mid = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={
                "file": (
                    "mid.jpg",
                    BytesIO(jpeg_with_datetime_original("2024:03:01 10:00:00")),
                    "image/jpeg",
                )
            },
        ).json()
        listed = self.http.get(f"/api/babies/{baby_id}/milestones").json()[0]["media"]
        assert [m["id"] for m in listed] == [early["id"], mid["id"], late["id"]]
        assert [m["sort_index"] for m in listed] == [0, 1, 2]

    def test_list_sorts_by_sort_index(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        milestone_id = self._create_milestone(
            baby_id, achieved_at=date.today().isoformat()
        )
        a = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("a.png", BytesIO(PNG_1X1), "image/png")},
        ).json()
        b = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("b.png", BytesIO(PNG_1X1), "image/png")},
        ).json()
        reordered = self.http.put(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media/reorder",
            json={"media_ids": [b["id"], a["id"]]},
        ).json()
        assert [m["id"] for m in reordered["media"]] == [b["id"], a["id"]]
        assert [m["sort_index"] for m in reordered["media"]] == [0, 1]
        listed = self.http.get(f"/api/babies/{baby_id}/milestones").json()[0]["media"]
        assert [m["id"] for m in listed] == [b["id"], a["id"]]

    def test_reorder_rejects_id_mismatch(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        milestone_id = self._create_milestone(
            baby_id, achieved_at=date.today().isoformat()
        )
        a = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("a.png", BytesIO(PNG_1X1), "image/png")},
        ).json()
        err = self.http.put(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media/reorder",
            json={"media_ids": [a["id"], 99999]},
            expect_status=400,
        )
        assert "mismatch" in err.json()["detail"]

    def test_toggle_include_in_album(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        milestone_id = self._create_milestone(
            baby_id, achieved_at=date.today().isoformat()
        )
        media = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": ("keep.png", BytesIO(PNG_1X1), "image/png")},
        ).json()
        assert media["include_in_album"] is True
        excluded = self.http.patch(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media/{media['id']}",
            json={"include_in_album": False},
        ).json()
        assert excluded["include_in_album"] is False
        listed = self.http.get(f"/api/babies/{baby_id}/milestones").json()[0]["media"]
        assert listed[0]["include_in_album"] is False
        # Authenticated content still works for internal gallery.
        self.http.get(media["content_url"])
        summary = self.http.get(
            f"/api/lupa/babies/{baby_id}/album/photo-summary"
        ).json()
        assert summary["image_count"] == 0
        included = self.http.patch(
            f"/api/babies/{baby_id}/milestones/{milestone_id}/media/{media['id']}",
            json={"include_in_album": True},
        ).json()
        assert included["include_in_album"] is True
        assert (
            self.http.get(f"/api/lupa/babies/{baby_id}/album/photo-summary").json()[
                "image_count"
            ]
            == 1
        )

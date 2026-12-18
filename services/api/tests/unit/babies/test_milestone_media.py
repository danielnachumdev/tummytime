from datetime import date
from io import BytesIO
from typing import ClassVar

from PIL import Image

from tests.shared.media import PNG_1X1
from tests.unit.babies.base import BabiesTestCase
from tests.unit.base.exif_jpeg import jpeg_with_datetime_original, jpeg_without_exif
from tummytime.schemas import (
    AlbumPhotoSummaryOut,
    ErrorBody,
    MilestoneMediaOut,
    MilestoneOut,
    StatusOkOut,
)


class TestMilestoneMedia(BabiesTestCase):
    _media_family: ClassVar[dict[str, str]] = {
        "email": "media-parent@example.com",
        "password": "password123",
        "display_name": "Media Parent",
        "family_name": "Media Family",
        "baby_name": "Demo Infant",
    }

    def test_milestone_media_upload_get_delete(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            body = self.create_milestone(baby_id, title="First smile", achieved_at=date.today())
            assert body.media == []
            milestone_id = body.id
            media = self.upload_milestone_media(baby_id, milestone_id, filename="first-smile.png")
            assert media.content_type == "image/png"
            assert media.original_filename == "first-smile.png"
            assert media.content_url.endswith(f"/media/{media.id}/content")
            assert media.thumb_url is not None
            assert media.thumb_url.endswith(f"/media/{media.id}/thumb")
            assert media.taken_at is None
            assert media.width == 1
            assert media.height == 1
            assert media.sort_index == 0
            rows = self.http.get(f"/api/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            assert len(rows) == 1
            assert len(rows[0].media) == 1
            assert rows[0].media[0].id == media.id
            content = self.http.get(media.content_url)
            assert content.raw.content == PNG_1X1
            assert "image/png" in content.headers.get("content-type", "")
            # Tiny fixture PNG may not decode for resize; endpoint still 200
            # (JPEG thumb or graceful original fallback).
            thumb = self.http.get(media.thumb_url)
            assert thumb.headers.get("content-type", "").startswith("image/")
            assert len(thumb.raw.content) > 0
            rejected = self.http.post(
                f"/api/babies/{baby_id}/milestones/{milestone_id}/media",
                files={"file": ("notes.txt", BytesIO(b"hello"), "text/plain")},
                expect_status=400,
            )
            assert "image, video, or audio" in str(rejected.parse(ErrorBody).detail)
            deleted = self.http.delete(
                f"/api/babies/{baby_id}/milestones/{milestone_id}/media/{media.id}"
            ).parse(StatusOkOut)
            assert deleted.status == "ok"
            listed_after = self.http.get(f"/api/babies/{baby_id}/milestones").parse_list(
                MilestoneOut
            )
            assert listed_after[0].media == []
            self.http.get(media.content_url, expect_status=404)
            self.http.get(media.thumb_url, expect_status=404)

    def test_image_thumb_smaller_than_original(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            milestone_id = self.create_milestone(baby_id, achieved_at=date.today()).id
            buf = BytesIO()
            Image.new("RGB", (1600, 900), (10, 20, 30)).save(buf, format="JPEG", quality=95)
            large = buf.getvalue()
            media = self.upload_milestone_media(
                baby_id,
                milestone_id,
                filename="wide.jpg",
                content=large,
                content_type="image/jpeg",
            )
            assert media.thumb_url is not None
            original = self.http.get(media.content_url).raw.content
            thumb = self.http.get(media.thumb_url).raw.content
            assert len(thumb) < len(original)
            with Image.open(BytesIO(thumb)) as im:
                assert max(im.size) <= 640

    def test_upload_sets_taken_at_from_exif(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            milestone_id = self.create_milestone(baby_id, achieved_at=date.today()).id
            jpeg = jpeg_with_datetime_original("2024:06:15 14:30:00")
            media = self.upload_milestone_media(
                baby_id, milestone_id, filename="shot.jpg", content=jpeg, content_type="image/jpeg"
            )
            assert media.taken_at is not None
            assert media.taken_at.isoformat().startswith("2024-06-15T14:30:00")
            assert media.width == 8
            assert media.height == 8
            assert media.sort_index == 0

    def test_upload_soft_fills_achieved_at_when_null(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            milestone_id = self.create_milestone(baby_id, title="Undated moment").id
            before = self.http.get(f"/api/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            assert before[0].achieved_at is None
            jpeg = jpeg_with_datetime_original("2024:03:01 09:00:00")
            self.upload_milestone_media(
                baby_id, milestone_id, filename="shot.jpg", content=jpeg, content_type="image/jpeg"
            )
            after = self.http.get(f"/api/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            assert after[0].achieved_at is not None
            assert after[0].achieved_at.isoformat() == "2024-03-01"

    def test_upload_does_not_overwrite_achieved_at(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            milestone_id = self.create_milestone(baby_id, achieved_at="2023-01-10").id
            jpeg = jpeg_with_datetime_original("2024:06:15 14:30:00")
            self.upload_milestone_media(
                baby_id, milestone_id, filename="shot.jpg", content=jpeg, content_type="image/jpeg"
            )
            after = self.http.get(f"/api/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            assert after[0].achieved_at is not None
            assert after[0].achieved_at.isoformat() == "2023-01-10"

    def test_no_exif_appends_sort_index(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            milestone_id = self.create_milestone(baby_id, achieved_at=date.today()).id
            first = self.upload_milestone_media(baby_id, milestone_id, filename="a.png")
            second = self.upload_milestone_media(
                baby_id,
                milestone_id,
                filename="b.jpg",
                content=jpeg_without_exif(),
                content_type="image/jpeg",
            )
            assert first.sort_index == 0
            assert second.sort_index == 1
            assert first.taken_at is None
            assert second.taken_at is None

    def test_taken_at_places_among_siblings(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            milestone_id = self.create_milestone(baby_id, achieved_at=date.today()).id
            early = self.upload_milestone_media(
                baby_id,
                milestone_id,
                filename="early.jpg",
                content=jpeg_with_datetime_original("2024:01:01 10:00:00"),
                content_type="image/jpeg",
            )
            late = self.upload_milestone_media(
                baby_id,
                milestone_id,
                filename="late.jpg",
                content=jpeg_with_datetime_original("2024:06:01 10:00:00"),
                content_type="image/jpeg",
            )
            mid = self.upload_milestone_media(
                baby_id,
                milestone_id,
                filename="mid.jpg",
                content=jpeg_with_datetime_original("2024:03:01 10:00:00"),
                content_type="image/jpeg",
            )
            listed = (
                self.http.get(f"/api/babies/{baby_id}/milestones").parse_list(MilestoneOut)[0].media
            )
            assert [m.id for m in listed] == [early.id, mid.id, late.id]
            assert [m.sort_index for m in listed] == [0, 1, 2]

    def test_list_sorts_by_sort_index(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            milestone_id = self.create_milestone(baby_id, achieved_at=date.today()).id
            a = self.upload_milestone_media(baby_id, milestone_id, filename="a.png")
            b = self.upload_milestone_media(baby_id, milestone_id, filename="b.png")
            reordered = self.http.put(
                f"/api/babies/{baby_id}/milestones/{milestone_id}/media/reorder",
                json={"media_ids": [b.id, a.id]},
            ).parse(MilestoneOut)
            assert [m.id for m in reordered.media] == [b.id, a.id]
            assert [m.sort_index for m in reordered.media] == [0, 1]
            listed = (
                self.http.get(f"/api/babies/{baby_id}/milestones").parse_list(MilestoneOut)[0].media
            )
            assert [m.id for m in listed] == [b.id, a.id]

    def test_reorder_rejects_id_mismatch(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            milestone_id = self.create_milestone(baby_id, achieved_at=date.today()).id
            a = self.upload_milestone_media(baby_id, milestone_id, filename="a.png")
            err = self.http.put(
                f"/api/babies/{baby_id}/milestones/{milestone_id}/media/reorder",
                json={"media_ids": [a.id, 99999]},
                expect_status=400,
            )
            assert "mismatch" in str(err.parse(ErrorBody).detail)

    def test_toggle_include_in_album(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, **self._media_family) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            milestone_id = self.create_milestone(baby_id, achieved_at=date.today()).id
            media = self.upload_milestone_media(baby_id, milestone_id, filename="keep.png")
            assert media.include_in_album is True
            excluded = self.http.patch(
                f"/api/babies/{baby_id}/milestones/{milestone_id}/media/{media.id}",
                json={"include_in_album": False},
            ).parse(MilestoneMediaOut)
            assert excluded.include_in_album is False
            listed = (
                self.http.get(f"/api/babies/{baby_id}/milestones").parse_list(MilestoneOut)[0].media
            )
            assert listed[0].include_in_album is False
            self.http.get(media.content_url)
            summary = self.http.get(f"/api/lupa/babies/{baby_id}/album/photo-summary").parse(
                AlbumPhotoSummaryOut
            )
            assert summary.image_count == 0
            included = self.http.patch(
                f"/api/babies/{baby_id}/milestones/{milestone_id}/media/{media.id}",
                json={"include_in_album": True},
            ).parse(MilestoneMediaOut)
            assert included.include_in_album is True
            assert (
                self.http.get(f"/api/lupa/babies/{baby_id}/album/photo-summary")
                .parse(AlbumPhotoSummaryOut)
                .image_count
                == 1
            )

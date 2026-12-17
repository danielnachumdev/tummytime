from io import BytesIO

from tests.shared.media import PNG_1X1
from tests.unit.babies.base import BabiesTestCase
from tummytime.schemas import BabyOut, ErrorBody


class TestBabyAvatar(BabiesTestCase):
    def test_baby_without_avatar(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            listed = self.http.get("/api/babies").parse_list(BabyOut)
            assert listed[0].avatar_url is None
            self.http.get(f"/api/babies/{baby_id}/avatar", expect_status=404)

    def test_baby_avatar_upload_get_replace_delete(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            body = self.upload_baby_avatar(baby_id)
            assert body.avatar_url is not None
            assert body.avatar_url.startswith(f"/api/babies/{baby_id}/avatar?v=")
            content = self.http.get(body.avatar_url)
            assert content.raw.content == PNG_1X1
            assert "image/png" in content.headers.get("content-type", "")
            disposition = content.headers.get("content-disposition", "")
            assert disposition.startswith("inline")
            rejected = self.http.put(
                f"/api/babies/{baby_id}/avatar",
                files={"file": ("notes.txt", BytesIO(b"hello"), "text/plain")},
                expect_status=400,
            )
            assert "JPEG" in str(rejected.parse(ErrorBody).detail)
            empty = self.http.post(
                f"/api/babies/{baby_id}/avatar",
                files={"file": ("empty.png", BytesIO(b""), "image/png")},
                expect_status=400,
            )
            assert "Empty" in str(empty.parse(ErrorBody).detail)
            self.http.put(
                f"/api/babies/{baby_id}/avatar",
                files={
                    "file": (
                        "huge.png",
                        BytesIO(b"x" * (5 * 1024 * 1024 + 1)),
                        "image/png",
                    )
                },
                expect_status=413,
            )
            replace = self.upload_baby_avatar(baby_id, filename="avatar2.png", method="POST")
            assert replace.avatar_url is not None
            assert replace.avatar_url.startswith(f"/api/babies/{baby_id}/avatar?v=")
            deleted = self.http.delete(f"/api/babies/{baby_id}/avatar").parse(BabyOut)
            assert deleted.avatar_url is None
            self.http.get(f"/api/babies/{baby_id}/avatar", expect_status=404)

    def test_baby_avatar_accepts_jpg_alias_and_sniffs_missing_type(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            jpg_alias = self.upload_baby_avatar(
                baby_id, filename="avatar.jpg", content_type="image/jpg", method="POST"
            )
            assert jpg_alias.avatar_url is not None
            assert jpg_alias.avatar_url.startswith(f"/api/babies/{baby_id}/avatar?v=")
            sniffed = self.http.post(
                f"/api/babies/{baby_id}/avatar",
                files={"file": ("avatar.png", BytesIO(PNG_1X1), "")},
            ).parse(BabyOut)
            assert sniffed.avatar_url is not None
            content = self.http.get(sniffed.avatar_url)
            assert content.raw.content == PNG_1X1
            assert "image/png" in content.headers.get("content-type", "")

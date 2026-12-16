from io import BytesIO

from tests.shared.media import PNG_1X1
from tests.unit.base import ApiTestCase


class TestBabyAvatar(ApiTestCase):
    def _setup_with_baby(self, tmp_path, monkeypatch) -> int:
        _client, _user, baby_id = self.boot_registered_with_baby(tmp_path, monkeypatch)
        return baby_id

    def test_baby_without_avatar(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        listed = self.http.get("/api/babies").json()
        assert listed[0]["avatar_url"] is None
        self.http.get(f"/api/babies/{baby_id}/avatar", expect_status=404)

    def test_baby_avatar_upload_get_replace_delete(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        body = self.http.put(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("avatar.png", BytesIO(PNG_1X1), "image/png")},
        ).json()
        assert body["avatar_url"].startswith(f"/api/babies/{baby_id}/avatar?v=")
        content = self.http.get(body["avatar_url"])
        assert content.raw.content == PNG_1X1
        assert "image/png" in content.headers.get("content-type", "")
        disposition = content.headers.get("content-disposition", "")
        assert disposition.startswith("inline")
        rejected = self.http.put(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("notes.txt", BytesIO(b"hello"), "text/plain")},
            expect_status=400,
        )
        assert "JPEG" in rejected.json()["detail"]
        empty = self.http.post(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("empty.png", BytesIO(b""), "image/png")},
            expect_status=400,
        )
        assert "Empty" in empty.json()["detail"]
        self.http.put(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("huge.png", BytesIO(b"x" * (5 * 1024 * 1024 + 1)), "image/png")},
            expect_status=413,
        )
        replace = self.http.post(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("avatar2.png", BytesIO(PNG_1X1), "image/png")},
        ).json()
        assert replace["avatar_url"].startswith(f"/api/babies/{baby_id}/avatar?v=")
        deleted = self.http.delete(f"/api/babies/{baby_id}/avatar").json()
        assert deleted["avatar_url"] is None
        self.http.get(f"/api/babies/{baby_id}/avatar", expect_status=404)

    def test_baby_avatar_accepts_jpg_alias_and_sniffs_missing_type(
        self, tmp_path, monkeypatch
    ) -> None:
        baby_id = self._setup_with_baby(tmp_path, monkeypatch)
        jpg_alias = self.http.post(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("avatar.jpg", BytesIO(PNG_1X1), "image/jpg")},
        ).json()
        assert jpg_alias["avatar_url"].startswith(f"/api/babies/{baby_id}/avatar?v=")
        sniffed = self.http.post(
            f"/api/babies/{baby_id}/avatar", files={"file": ("avatar.png", BytesIO(PNG_1X1), "")}
        ).json()
        content = self.http.get(sniffed["avatar_url"])
        assert content.raw.content == PNG_1X1
        assert "image/png" in content.headers.get("content-type", "")

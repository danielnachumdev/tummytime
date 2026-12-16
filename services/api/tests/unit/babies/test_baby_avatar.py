from io import BytesIO

from tests.unit.base import ApiTestCase

_PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"


class TestBabyAvatar(ApiTestCase):
    def test_baby_without_avatar(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        _, baby_id = self.register_parent_with_baby(client)
        listed = self.http.get("/api/babies").json()
        assert listed[0]["avatar_url"] is None
        self.http.get(f"/api/babies/{baby_id}/avatar", expect_status=404)

    def test_baby_avatar_upload_get_replace_delete(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        _, baby_id = self.register_parent_with_baby(client)
        body = self.http.put(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("avatar.png", BytesIO(_PNG), "image/png")},
        ).json()
        assert body["avatar_url"].startswith(f"/api/babies/{baby_id}/avatar?v=")
        content = self.http.get(body["avatar_url"])
        assert content.raw.content == _PNG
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
            files={"file": ("avatar2.png", BytesIO(_PNG), "image/png")},
        ).json()
        assert replace["avatar_url"].startswith(f"/api/babies/{baby_id}/avatar?v=")
        deleted = self.http.delete(f"/api/babies/{baby_id}/avatar").json()
        assert deleted["avatar_url"] is None
        self.http.get(f"/api/babies/{baby_id}/avatar", expect_status=404)

    def test_baby_avatar_accepts_jpg_alias_and_sniffs_missing_type(
        self, tmp_path, monkeypatch
    ) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        _, baby_id = self.register_parent_with_baby(client)
        jpg_alias = self.http.post(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("avatar.jpg", BytesIO(_PNG), "image/jpg")},
        ).json()
        assert jpg_alias["avatar_url"].startswith(f"/api/babies/{baby_id}/avatar?v=")
        sniffed = self.http.post(
            f"/api/babies/{baby_id}/avatar", files={"file": ("avatar.png", BytesIO(_PNG), "")}
        ).json()
        content = self.http.get(sniffed["avatar_url"])
        assert content.raw.content == _PNG
        assert "image/png" in content.headers.get("content-type", "")

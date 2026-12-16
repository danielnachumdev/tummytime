from io import BytesIO

from tests.helpers import ApiTestCase

_PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"


class TestBabyAvatar(ApiTestCase):
    def test_baby_without_avatar(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        _, baby_id = self.register_parent_with_baby(client)
        listed = client.get("/api/babies")
        assert listed.status_code == 200
        assert listed.json()[0]["avatar_url"] is None
        missing = client.get(f"/api/babies/{baby_id}/avatar")
        assert missing.status_code == 404

    def test_baby_avatar_upload_get_replace_delete(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        _, baby_id = self.register_parent_with_baby(client)
        upload = client.put(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("avatar.png", BytesIO(_PNG), "image/png")},
        )
        assert upload.status_code == 200, upload.text
        body = upload.json()
        assert body["avatar_url"].startswith(f"/api/babies/{baby_id}/avatar?v=")
        content = client.get(body["avatar_url"])
        assert content.status_code == 200
        assert content.content == _PNG
        assert "image/png" in content.headers.get("content-type", "")
        disposition = content.headers.get("content-disposition", "")
        assert disposition.startswith("inline")
        rejected = client.put(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("notes.txt", BytesIO(b"hello"), "text/plain")},
        )
        assert rejected.status_code == 400
        assert "JPEG" in rejected.json()["detail"]
        empty = client.post(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("empty.png", BytesIO(b""), "image/png")},
        )
        assert empty.status_code == 400
        assert "Empty" in empty.json()["detail"]
        too_big = client.put(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("huge.png", BytesIO(b"x" * (5 * 1024 * 1024 + 1)), "image/png")},
        )
        assert too_big.status_code == 413
        replace = client.post(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("avatar2.png", BytesIO(_PNG), "image/png")},
        )
        assert replace.status_code == 200, replace.text
        assert replace.json()["avatar_url"].startswith(f"/api/babies/{baby_id}/avatar?v=")
        deleted = client.delete(f"/api/babies/{baby_id}/avatar")
        assert deleted.status_code == 200
        assert deleted.json()["avatar_url"] is None
        missing = client.get(f"/api/babies/{baby_id}/avatar")
        assert missing.status_code == 404

    def test_baby_avatar_accepts_jpg_alias_and_sniffs_missing_type(
        self, tmp_path, monkeypatch
    ) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        _, baby_id = self.register_parent_with_baby(client)
        jpg_alias = client.post(
            f"/api/babies/{baby_id}/avatar",
            files={"file": ("avatar.jpg", BytesIO(_PNG), "image/jpg")},
        )
        assert jpg_alias.status_code == 200, jpg_alias.text
        assert jpg_alias.json()["avatar_url"].startswith(f"/api/babies/{baby_id}/avatar?v=")
        sniffed = client.post(
            f"/api/babies/{baby_id}/avatar", files={"file": ("avatar.png", BytesIO(_PNG), "")}
        )
        assert sniffed.status_code == 200, sniffed.text
        content = client.get(sniffed.json()["avatar_url"])
        assert content.status_code == 200
        assert content.content == _PNG
        assert "image/png" in content.headers.get("content-type", "")

from datetime import UTC, date, datetime, timedelta
from io import BytesIO

from tests.shared.media import PNG_1X1
from tests.unit.base import ApiTestCase
from tummytime.models import AlbumShareLink
from tummytime.security import api_token_hasher


class TestAlbumShareLinks(ApiTestCase):
    def _setup(self, tmp_path, monkeypatch) -> int:
        _client, _user, baby_id = self.boot_registered_with_baby(
            tmp_path,
            monkeypatch,
            email="share-parent@example.com",
            baby_name="Demo Baby",
        )
        return baby_id

    def _create_milestone_with_media(self, baby_id: int) -> tuple[int, int]:
        milestone = self.http.post(
            f"/api/babies/{baby_id}/milestones",
            json={"title": "First smile", "achieved_at": date.today().isoformat()},
        ).json()
        media = self.http.post(
            f"/api/babies/{baby_id}/milestones/{milestone['id']}/media",
            files={"file": ("smile.png", BytesIO(PNG_1X1), "image/png")},
        ).json()
        return milestone["id"], media["id"]

    def test_create_lists_without_token_and_public_view(
        self, tmp_path, monkeypatch
    ) -> None:
        baby_id = self._setup(tmp_path, monkeypatch)
        self._create_milestone_with_media(baby_id)

        created = self.http.post(
            f"/api/babies/{baby_id}/album/shares",
            json={"name": "Grandma"},
            expect_status=201,
        ).json()
        raw = created["token"]
        assert raw.startswith("as_")
        assert created["name"] == "Grandma"
        assert created["active"] is True
        assert created["share_path"] == f"/share/album/{raw}"
        assert created["token_prefix"]
        assert "token" in created
        self._assert_token_hashed(created["id"], raw)

        listed = self.http.get(f"/api/babies/{baby_id}/album/shares").json()
        assert len(listed) == 1
        assert "token" not in listed[0]
        assert listed[0]["token_prefix"] == created["token_prefix"]
        assert listed[0]["active"] is True

        public = self.http_for(self.fresh_client()).get(
            f"/api/public/album-shares/{raw}"
        ).json()
        assert public["baby"]["name"] == "Demo Baby"
        assert public["share_name"] == "Grandma"
        assert len(public["milestones"]) == 1
        media_url = public["milestones"][0]["media"][0]["content_url"]
        assert media_url.startswith(f"/api/public/album-shares/{raw}/media/")
        content = self.http_for(self.fresh_client()).get(media_url)
        assert content.raw.content == PNG_1X1

    def test_public_404_when_revoked_expired_or_invalid(
        self, tmp_path, monkeypatch
    ) -> None:
        baby_id = self._setup(tmp_path, monkeypatch)
        created = self.http.post(
            f"/api/babies/{baby_id}/album/shares",
            json={"name": "Passover guests"},
            expect_status=201,
        ).json()
        raw = created["token"]
        bare = self.http_for(self.fresh_client())

        revoked = self.http.post(
            f"/api/babies/{baby_id}/album/shares/{created['id']}/revoke"
        ).json()
        assert revoked["revoked_at"] is not None
        assert revoked["active"] is False
        bare.get(f"/api/public/album-shares/{raw}", expect_status=404)
        bare.get(
            f"/api/public/album-shares/{raw}/media/1/content", expect_status=404
        )

        expired = self.http.post(
            f"/api/babies/{baby_id}/album/shares",
            json={
                "name": "Weekend",
                "expires_at": (datetime.now(UTC) + timedelta(hours=1)).isoformat(),
            },
            expect_status=201,
        ).json()
        from tummytime.db import database

        session = database.session()
        try:
            row = session.get(AlbumShareLink, expired["id"])
            assert row is not None
            row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
            session.commit()
        finally:
            session.close()
        bare.get(
            f"/api/public/album-shares/{expired['token']}", expect_status=404
        )
        bare.get("/api/public/album-shares/as_not-a-real-token", expect_status=404)
        self.http.post(
            f"/api/babies/{baby_id}/album/shares",
            json={
                "name": "Past",
                "expires_at": (datetime.now(UTC) - timedelta(days=1)).isoformat(),
            },
            expect_status=400,
        )

    def test_public_media_isolated_to_share_baby(
        self, tmp_path, monkeypatch
    ) -> None:
        baby_id = self._setup(tmp_path, monkeypatch)
        _ms_id, media_id = self._create_milestone_with_media(baby_id)
        other_baby = self.http.post(
            "/api/babies",
            json={"name": "Demo Sibling", "birth_date": date.today().isoformat()},
        ).json()
        other_ms = self.http.post(
            f"/api/babies/{other_baby['id']}/milestones",
            json={"title": "Other", "achieved_at": date.today().isoformat()},
        ).json()
        other_media = self.http.post(
            f"/api/babies/{other_baby['id']}/milestones/{other_ms['id']}/media",
            files={"file": ("other.png", BytesIO(PNG_1X1), "image/png")},
        ).json()

        share = self.http.post(
            f"/api/babies/{baby_id}/album/shares",
            json={"name": "Family"},
            expect_status=201,
        ).json()
        raw = share["token"]
        bare = self.http_for(self.fresh_client())
        ok = bare.get(f"/api/public/album-shares/{raw}/media/{media_id}/content")
        assert ok.raw.content == PNG_1X1
        bare.get(
            f"/api/public/album-shares/{raw}/media/{other_media['id']}/content",
            expect_status=404,
        )

    def test_auth_required_and_cross_family_isolation(
        self, tmp_path, monkeypatch
    ) -> None:
        baby_id = self._setup(tmp_path, monkeypatch)
        share = self.http.post(
            f"/api/babies/{baby_id}/album/shares",
            json={"name": "Aunt"},
            expect_status=201,
        ).json()

        stranger = self.fresh_client()
        self.http_for(stranger).get(
            f"/api/babies/{baby_id}/album/shares", expect_status=401
        )
        self.http_for(stranger).post(
            f"/api/babies/{baby_id}/album/shares",
            json={"name": "Nope"},
            expect_status=401,
        )

        from tests.unit.base.additional_family_seeder import AdditionalFamilySeeder

        AdditionalFamilySeeder().seed(
            email="other-parent@example.com",
            password=self.default_password,
            display_name="Other Parent",
            family_name="Other Family",
        )
        other = self.fresh_client()
        self.login(other, email="other-parent@example.com")
        other_http = self.http_for(other)
        other_http.get(f"/api/babies/{baby_id}/album/shares", expect_status=404)
        other_http.post(
            f"/api/babies/{baby_id}/album/shares",
            json={"name": "Stolen"},
            expect_status=404,
        )
        other_http.post(
            f"/api/babies/{baby_id}/album/shares/{share['id']}/revoke",
            expect_status=404,
        )

    def test_public_share_omits_internal_only_media(
        self, tmp_path, monkeypatch
    ) -> None:
        baby_id = self._setup(tmp_path, monkeypatch)
        ms_id, media_id = self._create_milestone_with_media(baby_id)
        self.http.patch(
            f"/api/babies/{baby_id}/milestones/{ms_id}/media/{media_id}",
            json={"include_in_album": False},
        )
        share = self.http.post(
            f"/api/babies/{baby_id}/album/shares",
            json={"name": "Guests"},
            expect_status=201,
        ).json()
        raw = share["token"]
        bare = self.http_for(self.fresh_client())
        public = bare.get(f"/api/public/album-shares/{raw}").json()
        assert public["milestones"][0]["media"] == []
        bare.get(
            f"/api/public/album-shares/{raw}/media/{media_id}/content",
            expect_status=404,
        )

    def _assert_token_hashed(self, share_id: int, raw: str) -> None:
        from tummytime.db import database

        session = database.session()
        try:
            stored = session.get(AlbumShareLink, share_id)
            assert stored is not None
            assert stored.token_hash == api_token_hasher.hash(raw)
            assert stored.token_hash != raw
        finally:
            session.close()

from datetime import UTC, datetime, timedelta

from tests.shared.media import PNG_1X1
from tests.unit.album.base import AlbumTestCase
from tummytime.models import AlbumShareLink
from tummytime.schemas import AlbumShareOut, PublicAlbumShareOut
from tummytime.security import api_token_hasher


class TestAlbumShareLinks(AlbumTestCase):
    def test_create_lists_without_token_and_public_view(self, tmp_path, monkeypatch) -> None:
        with self.share_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.create_milestone_with_media(baby_id)
            created = self.create_share(baby_id, name="Grandma")
            raw = created.token
            assert raw.startswith("as_")
            assert created.name == "Grandma"
            assert created.active is True
            assert created.share_path == f"/share/album/{raw}"
            assert created.token_prefix
            assert created.token
            self._assert_token_hashed(created.id, raw)
            listed = self.http.get(f"/api/babies/{baby_id}/album/shares").parse_list(AlbumShareOut)
            assert len(listed) == 1
            assert listed[0].token_prefix == created.token_prefix
            assert listed[0].active is True
            public = (
                self.http_for(self.fresh_client())
                .get(f"/api/public/album-shares/{raw}")
                .parse(PublicAlbumShareOut)
            )
            assert public.baby.name == "Demo Baby"
            assert public.share_name == "Grandma"
            assert len(public.milestones) == 1
            media = public.milestones[0].media[0]
            media_url = media.content_url
            assert media_url.startswith(f"/api/public/album-shares/{raw}/media/")
            assert media.thumb_url is not None
            assert media.thumb_url.endswith("/thumb")
            bare = self.http_for(self.fresh_client())
            content = bare.get(media_url)
            assert content.raw.content == PNG_1X1
            thumb = bare.get(media.thumb_url)
            assert thumb.headers.get("content-type", "").startswith("image/")
            assert len(thumb.raw.content) > 0

    def test_public_404_when_revoked_expired_or_invalid(self, tmp_path, monkeypatch) -> None:
        with self.share_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            created = self.create_share(baby_id, name="Passover guests")
            raw = created.token
            bare = self.http_for(self.fresh_client())
            revoked = self.http.post(
                f"/api/babies/{baby_id}/album/shares/{created.id}/revoke"
            ).parse(AlbumShareOut)
            assert revoked.revoked_at is not None
            assert revoked.active is False
            bare.get(f"/api/public/album-shares/{raw}", expect_status=404)
            bare.get(f"/api/public/album-shares/{raw}/media/1/content", expect_status=404)
            expired = self.create_share(
                baby_id,
                name="Weekend",
                expires_at=(datetime.now(UTC) + timedelta(hours=1)).isoformat(),
            )
            session = self.open_db()
            try:
                row = session.get(AlbumShareLink, expired.id)
                assert row is not None
                row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
                session.commit()
            finally:
                session.close()
            bare.get(f"/api/public/album-shares/{expired.token}", expect_status=404)
            bare.get("/api/public/album-shares/as_not-a-real-token", expect_status=404)
            self.http.post(
                f"/api/babies/{baby_id}/album/shares",
                json={
                    "name": "Past",
                    "expires_at": (datetime.now(UTC) - timedelta(days=1)).isoformat(),
                },
                expect_status=400,
            )

    def test_public_media_isolated_to_share_baby(self, tmp_path, monkeypatch) -> None:
        with self.share_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            (_ms_id, media_id) = self.create_milestone_with_media(baby_id)
            other_baby_id = self.create_baby(name="Demo Sibling")
            (_other_ms_id, other_media_id) = self.create_milestone_with_media(
                other_baby_id, title="Other", filename="other.png"
            )
            share = self.create_share(baby_id, name="Family")
            raw = share.token
            bare = self.http_for(self.fresh_client())
            ok = bare.get(f"/api/public/album-shares/{raw}/media/{media_id}/content")
            assert ok.raw.content == PNG_1X1
            bare.get(
                f"/api/public/album-shares/{raw}/media/{other_media_id}/content", expect_status=404
            )

    def test_auth_required_and_cross_family_isolation(self, tmp_path, monkeypatch) -> None:
        with self.share_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            share = self.create_share(baby_id, name="Aunt")
            stranger = self.fresh_client()
            self.http_for(stranger).get(f"/api/babies/{baby_id}/album/shares", expect_status=401)
            self.http_for(stranger).post(
                f"/api/babies/{baby_id}/album/shares", json={"name": "Nope"}, expect_status=401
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
                f"/api/babies/{baby_id}/album/shares", json={"name": "Stolen"}, expect_status=404
            )
            other_http.post(
                f"/api/babies/{baby_id}/album/shares/{share.id}/revoke", expect_status=404
            )

    def test_public_share_omits_internal_only_media(self, tmp_path, monkeypatch) -> None:
        with self.share_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            (ms_id, media_id) = self.create_milestone_with_media(baby_id)
            self.http.patch(
                f"/api/babies/{baby_id}/milestones/{ms_id}/media/{media_id}",
                json={"include_in_album": False},
            )
            share = self.create_share(baby_id, name="Guests")
            raw = share.token
            bare = self.http_for(self.fresh_client())
            public = bare.get(f"/api/public/album-shares/{raw}").parse(PublicAlbumShareOut)
            assert public.milestones[0].media == []
            bare.get(f"/api/public/album-shares/{raw}/media/{media_id}/content", expect_status=404)

    def _assert_token_hashed(self, share_id: int, raw: str) -> None:
        session = self.open_db()
        try:
            stored = session.get(AlbumShareLink, share_id)
            assert stored is not None
            assert stored.token_hash == api_token_hasher.hash(raw)
            assert stored.token_hash != raw
        finally:
            session.close()

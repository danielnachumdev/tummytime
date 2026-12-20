"""Album shares — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.shared.media import PNG_1X1
from tests.unit.album.base import AlbumTestCase
from tummytime.auth.security import api_token_hasher
from tummytime.db.models import AlbumShareLink
from tummytime.schemas import AlbumShareOut, PublicAlbumShareOut


class TestAlbumShareDb(AlbumTestCase):
    def test_create_and_revoke_persist(self, tmp_path, monkeypatch) -> None:
        with self.share_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            created = self.create_share(baby_id, name="Grandma")
            row = self.assert_row_exists(AlbumShareLink, id=created.id)
            self.assert_columns(row, name="Grandma", baby_id=baby_id)
            assert row.revoked_at is None
            self.http.post(f"/api/v1/babies/{baby_id}/album/shares/{created.id}/revoke")
            revoked = self.assert_row_exists(AlbumShareLink, id=created.id)
            assert revoked.revoked_at is not None

    def test_token_stored_hashed(self, tmp_path, monkeypatch) -> None:
        with self.share_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            created = self.create_share(baby_id, name="Grandma")
            raw = created.token
            row = self.assert_row_exists(AlbumShareLink, id=created.id)
            assert row.token_hash == api_token_hasher.hash(raw)
            assert row.token_hash != raw


class TestAlbumShareAuthn(AlbumTestCase):
    def test_list_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/album/shares")

    def test_create_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("POST", "/api/v1/babies/1/album/shares", json={"name": "Grandma"})

    def test_public_share_is_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("GET", "/api/v1/public/album-shares/probe-token")


class TestAlbumShareAuthz(AlbumTestCase):
    def test_other_family_not_found(self, tmp_path, monkeypatch) -> None:
        with self.share_session(
            tmp_path,
            monkeypatch,
            email="share-a@example.com",
            family_name="Share A",
            display_name="Share Parent A",
            baby_name="Share Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            share = self.create_share(baby_a, name="Keep")
            with self.other_family(email="share-b@example.com"):
                self.assert_not_found(self.http, "GET", f"/api/v1/babies/{baby_a}/album/shares")
                self.assert_not_found(
                    self.http,
                    "POST",
                    f"/api/v1/babies/{baby_a}/album/shares",
                    json={"name": "Nope"},
                )
                self.assert_not_found(
                    self.http,
                    "POST",
                    f"/api/v1/babies/{baby_a}/album/shares/{share.id}/revoke",
                )
            self.assert_row_exists(AlbumShareLink, id=share.id)
            assert self.assert_row_exists(AlbumShareLink, id=share.id).revoked_at is None

    def test_agent_readonly_cannot_create(self, tmp_path, monkeypatch) -> None:
        with self.share_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(
                bearer,
                "POST",
                f"/api/v1/babies/{baby_id}/album/shares",
                json={"name": "Nope"},
            )


class TestAlbumShareApi(AlbumTestCase):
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
            localized = self.create_share(baby_id, name="Hebrew guests", lang="he")
            assert localized.share_path == f"/share/album/{localized.token}?lang=he"
            assert created.token_prefix
            listed = self.http.get(f"/api/v1/babies/{baby_id}/album/shares").parse_list(
                AlbumShareOut
            )
            assert len(listed) == 2
            assert {row.token_prefix for row in listed} == {
                created.token_prefix,
                localized.token_prefix,
            }
            assert all(row.active for row in listed)
            public = (
                self.http_for(self.fresh_client())
                .get(f"/api/v1/public/album-shares/{raw}")
                .parse(PublicAlbumShareOut)
            )
            assert public.baby.name == "Demo Baby"
            assert public.share_name == "Grandma"
            assert len(public.milestones) == 1
            media = public.milestones[0].media[0]
            media_url = media.content_url
            assert media_url.startswith(f"/api/v1/public/album-shares/{raw}/media/")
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
                f"/api/v1/babies/{baby_id}/album/shares/{created.id}/revoke"
            ).parse(AlbumShareOut)
            assert revoked.revoked_at is not None
            assert revoked.active is False
            bare.get(f"/api/v1/public/album-shares/{raw}", expect_status=404)
            bare.get(f"/api/v1/public/album-shares/{raw}/media/1/content", expect_status=404)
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
            bare.get(f"/api/v1/public/album-shares/{expired.token}", expect_status=404)
            bare.get("/api/v1/public/album-shares/as_not-a-real-token", expect_status=404)
            self.http.post(
                f"/api/v1/babies/{baby_id}/album/shares",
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
            ok = bare.get(f"/api/v1/public/album-shares/{raw}/media/{media_id}/content")
            assert ok.raw.content == PNG_1X1
            bare.get(
                f"/api/v1/public/album-shares/{raw}/media/{other_media_id}/content",
                expect_status=404,
            )

    def test_public_share_omits_internal_only_media(self, tmp_path, monkeypatch) -> None:
        with self.share_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            (ms_id, media_id) = self.create_milestone_with_media(baby_id)
            self.http.patch(
                f"/api/v1/babies/{baby_id}/milestones/{ms_id}/media/{media_id}",
                json={"include_in_album": False},
            )
            share = self.create_share(baby_id, name="Guests")
            raw = share.token
            bare = self.http_for(self.fresh_client())
            public = bare.get(f"/api/v1/public/album-shares/{raw}").parse(PublicAlbumShareOut)
            assert public.milestones[0].media == []
            bare.get(
                f"/api/v1/public/album-shares/{raw}/media/{media_id}/content", expect_status=404
            )

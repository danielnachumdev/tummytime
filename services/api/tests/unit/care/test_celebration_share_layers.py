"""Celebration share links — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.shared.media import PNG_1X1
from tests.unit.care.base import CareTestCase
from tummytime.auth.security import api_token_hasher
from tummytime.db.models import ShareLink
from tummytime.schemas import (
    AlbumShareCreatedOut,
    PublicCelebrationShareOut,
    ShareCreatedOut,
    ShareOut,
)


def _reached_birth() -> datetime:
    return datetime.now(UTC) - timedelta(days=7)


class TestCelebrationShareDb(CareTestCase):
    def test_mint_hashes_token_and_revoke_persists(self, tmp_path, monkeypatch) -> None:
        birth = _reached_birth().date()
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            created = self.http.post(
                f"/api/v1/babies/{baby_id}/celebrations/week1/shares",
                json={"name": "Grandma"},
                expect_status=201,
            ).parse(ShareCreatedOut)
            row = self.assert_row_exists(ShareLink, id=created.id)
            self.assert_columns(row, kind="celebration", resource_key="week1", name="Grandma")
            assert row.token_hash == api_token_hasher.hash(created.token)
            assert row.token_hash != created.token
            self.http.post(
                f"/api/v1/babies/{baby_id}/celebrations/week1/shares/{created.id}/revoke"
            )
            assert self.assert_row_exists(ShareLink, id=created.id).revoked_at is not None


class TestCelebrationShareAuthn(CareTestCase):
    def test_list_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/celebrations/week1/shares")

    def test_public_share_is_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("GET", "/api/v1/public/celebration-shares/probe-token")


class TestCelebrationShareAuthz(CareTestCase):
    def test_other_family_and_readonly_cannot_mint(self, tmp_path, monkeypatch) -> None:
        birth = _reached_birth().date()
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="celebrate-share-a@example.com",
            birth_date=birth,
        ) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            created = self.http.post(
                f"/api/v1/babies/{baby_id}/celebrations/week1/shares",
                json={"name": "Keep"},
                expect_status=201,
            ).parse(ShareCreatedOut)
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(
                bearer,
                "POST",
                f"/api/v1/babies/{baby_id}/celebrations/week1/shares",
                json={"name": "Nope"},
            )
            with self.other_family(email="celebrate-share-b@example.com"):
                self.assert_not_found(
                    self.http,
                    "GET",
                    f"/api/v1/babies/{baby_id}/celebrations/week1/shares",
                )
                self.assert_not_found(
                    self.http,
                    "POST",
                    f"/api/v1/babies/{baby_id}/celebrations/week1/shares/{created.id}/revoke",
                )
            assert self.assert_row_exists(ShareLink, id=created.id).revoked_at is None


class TestCelebrationShareApi(CareTestCase):
    def test_create_public_view_lang_and_kind_isolation(self, tmp_path, monkeypatch) -> None:
        birth = _reached_birth().date()
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.patch(
                f"/api/v1/babies/{baby_id}",
                json={"name_en": "Demo Baby", "name_he": "תינוק לדוגמה"},
            )
            self.upload_baby_avatar(baby_id)
            milestone_id, media_id = self.create_milestone_with_media(
                baby_id, achieved_at=birth
            )
            created = self.http.post(
                f"/api/v1/babies/{baby_id}/celebrations/week1/shares",
                json={"name": "Aunt", "lang": "he"},
                expect_status=201,
            ).parse(ShareCreatedOut)
            raw = created.token
            assert raw.startswith("cs_")
            assert created.kind == "celebration"
            assert created.resource_key == "week1"
            assert created.share_path == f"/share/celebration/{raw}?lang=he"
            listed = self.http.get(
                f"/api/v1/babies/{baby_id}/celebrations/week1/shares"
            ).parse_list(ShareOut)
            assert [row.id for row in listed] == [created.id]
            album = self.http.post(
                f"/api/v1/babies/{baby_id}/album/shares",
                json={"name": "Album guests"},
                expect_status=201,
            ).parse(AlbumShareCreatedOut)
            assert album.share_path == f"/share/album/{album.token}"
            bare = self.http_for(self.fresh_client())
            public = bare.get(
                f"/api/v1/public/celebration-shares/{raw}?lang=he"
            ).parse(PublicCelebrationShareOut)
            assert public.share_name == "Aunt"
            assert public.celebration_key == "week1"
            assert public.report.baby_name == "תינוק לדוגמה"
            assert public.report.avatar_url is not None
            assert public.report.avatar_url.startswith(
                f"/api/v1/public/celebration-shares/{raw}/avatar"
            )
            highlight = next(row for row in public.report.milestones if row.id == milestone_id)
            assert highlight.image_url == (
                f"/api/v1/public/celebration-shares/{raw}"
                f"/milestones/{milestone_id}/media/{media_id}/thumb"
            )
            assert public.report.photos
            assert public.report.photos[0].image_url == highlight.image_url
            avatar = bare.get(public.report.avatar_url)
            assert avatar.raw.content == PNG_1X1
            thumb = bare.get(highlight.image_url)
            assert thumb.headers.get("content-type", "").startswith("image/")
            photo = bare.get(
                f"/api/v1/public/celebration-shares/{raw}"
                f"/milestones/{milestone_id}/media/{media_id}/content"
            )
            assert photo.headers.get("content-type", "").startswith("image/")
            bare.get(f"/api/v1/public/album-shares/{raw}", expect_status=404)
            bare.get(
                f"/api/v1/public/celebration-shares/{album.token}",
                expect_status=404,
            )
            bare.get(
                f"/api/v1/public/celebration-shares/{raw}?lang=fr",
                expect_status=400,
            )
            english = bare.get(
                f"/api/v1/public/celebration-shares/{raw}?lang=en"
            ).parse(PublicCelebrationShareOut)
            assert english.report.baby_name == "Demo Baby"

    def test_unreached_revoked_and_album_list_stay_separate(
        self, tmp_path, monkeypatch
    ) -> None:
        birth = _reached_birth().date()
        with self.family_session(tmp_path, monkeypatch, birth_date=birth) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.get(
                f"/api/v1/babies/{baby_id}/celebrations/year1/shares",
                expect_status=404,
            )
            created = self.http.post(
                f"/api/v1/babies/{baby_id}/celebrations/week1/shares",
                json={"name": "Guests"},
                expect_status=201,
            ).parse(ShareCreatedOut)
            self.http.post(
                f"/api/v1/babies/{baby_id}/album/shares",
                json={"name": "Album"},
                expect_status=201,
            )
            album_rows = self.http.get(f"/api/v1/babies/{baby_id}/album/shares").json()
            assert all(row["name"] != "Guests" for row in album_rows)
            revoked = self.http.post(
                f"/api/v1/babies/{baby_id}/celebrations/week1/shares/{created.id}/revoke"
            ).parse(ShareOut)
            assert revoked.active is False
            self.http_for(self.fresh_client()).get(
                f"/api/v1/public/celebration-shares/{created.token}",
                expect_status=404,
            )
            other = self.create_baby(
                name="Demo Sibling",
                birth_date=birth,
            )
            other_ms, other_media = self.create_milestone_with_media(other, achieved_at=birth)
            live = self.http.post(
                f"/api/v1/babies/{baby_id}/celebrations/week1/shares",
                json={"name": "Live"},
                expect_status=201,
            ).parse(ShareCreatedOut)
            self.http_for(self.fresh_client()).get(
                f"/api/v1/public/celebration-shares/{live.token}"
                f"/milestones/{other_ms}/media/{other_media}/thumb",
                expect_status=404,
            )
            self.http_for(self.fresh_client()).get(
                f"/api/v1/public/celebration-shares/{live.token}"
                f"/milestones/{other_ms}/media/{other_media}/content",
                expect_status=404,
            )

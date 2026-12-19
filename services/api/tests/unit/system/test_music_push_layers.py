"""Music tracks and web-push subscriptions — Db / Authn / Authz / Api."""

from io import BytesIO

from tests.unit.base import ApiTestCase
from tummytime.db.models import PushSubscription, Track
from tummytime.schemas import PushSubscriptionOut, TrackOut, VapidPublicOut


class TestMusicDb(ApiTestCase):
    def test_upload_and_delete_persist(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            uploaded = self._upload_audio("Demo Upload")
            row = self.assert_row_exists(Track, id=uploaded.id)
            self.assert_columns(row, title="Demo Upload", source="upload")
            content = self.http.get(f"/api/v1/tracks/{uploaded.id}/content")
            assert content.status == 200
            self.http.delete(f"/api/v1/tracks/{uploaded.id}")
            self.assert_row_absent(Track, id=uploaded.id)

    def _upload_audio(self, title: str) -> TrackOut:
        return self.http.post(
            "/api/v1/tracks/upload",
            data={"title": title},
            files={"file": ("demo.mp3", BytesIO(b"ID3demo-audio"), "audio/mpeg")},
        ).parse(TrackOut)


class TestMusicAuthn(ApiTestCase):
    def test_list_upload_content_delete_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/tracks")
        self.assert_requires_auth("POST", "/api/v1/tracks/upload")
        self.assert_requires_auth("GET", "/api/v1/tracks/1/content")
        self.assert_requires_auth("DELETE", "/api/v1/tracks/1")


class TestMusicAuthz(ApiTestCase):
    def test_other_family_cannot_read_or_delete(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            track = self.http.post(
                "/api/v1/tracks/external",
                json={"title": "Family A Lullaby", "external_url": "https://example.com/a"},
            ).parse(TrackOut)
            with self.other_family(email="music-b@example.com"):
                listed = self.http.get("/api/v1/tracks").parse_list(TrackOut)
                assert all(row.id != track.id for row in listed)
                self.assert_not_found(self.http, "DELETE", f"/api/v1/tracks/{track.id}")
                self.assert_not_found(self.http, "GET", f"/api/v1/tracks/{track.id}/content")


class TestMusicApi(ApiTestCase):
    def test_list_rejects_non_audio_and_missing_content(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            listed = self.http.get("/api/v1/tracks").parse_list(TrackOut)
            assert listed == []
            self.http.post(
                "/api/v1/tracks/upload",
                data={"title": "Nope"},
                files={"file": ("note.txt", BytesIO(b"hello"), "text/plain")},
                expect_status=400,
            )
            self.http.get("/api/v1/tracks/99999/content", expect_status=404)
            self.http.delete("/api/v1/tracks/99999", expect_status=404)
            external = self.http.post(
                "/api/v1/tracks/external",
                json={"title": "Stream", "external_url": "https://example.com/s"},
            ).parse(TrackOut)
            self.http.get(f"/api/v1/tracks/{external.id}/content", expect_status=404)


class TestPushDb(ApiTestCase):
    def test_subscribe_update_and_unsubscribe(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False) as fam:
            body = {
                "endpoint": "https://push.example.com/demo",
                "p256dh": "demo-p256dh",
                "auth": "demo-auth",
            }
            created = self.http.post("/api/v1/me/push/subscriptions", json=body).parse(
                PushSubscriptionOut
            )
            row = self.assert_row_exists(PushSubscription, id=created.id)
            self.assert_columns(row, user_id=fam.user.id, endpoint=body["endpoint"])
            updated = self.http.post(
                "/api/v1/me/push/subscriptions",
                json={**body, "auth": "demo-auth-2"},
            ).parse(PushSubscriptionOut)
            assert updated.id == created.id
            listed = self.http.get("/api/v1/me/push/subscriptions").parse_list(PushSubscriptionOut)
            assert len(listed) == 1
            self.http.delete(f"/api/v1/me/push/subscriptions/{created.id}")
            self.assert_row_absent(PushSubscription, id=created.id)


class TestPushAuthn(ApiTestCase):
    def test_subscription_routes_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/me/push/subscriptions")
        self.assert_requires_auth(
            "POST",
            "/api/v1/me/push/subscriptions",
            json={"endpoint": "https://push.example.com/x", "p256dh": "a", "auth": "b"},
        )
        self.assert_requires_auth("DELETE", "/api/v1/me/push/subscriptions/1")
        self.assert_public("GET", "/api/v1/push/vapid-public-key")


class TestPushAuthz(ApiTestCase):
    def test_cannot_unsubscribe_another_users_row(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            created = self.http.post(
                "/api/v1/me/push/subscriptions",
                json={
                    "endpoint": "https://push.example.com/owner",
                    "p256dh": "k",
                    "auth": "a",
                },
            ).parse(PushSubscriptionOut)
            with self.other_family(email="push-b@example.com"):
                self.assert_not_found(
                    self.http, "DELETE", f"/api/v1/me/push/subscriptions/{created.id}"
                )
            self.assert_row_exists(PushSubscription, id=created.id)


class TestPushApi(ApiTestCase):
    def test_vapid_public_key_and_missing_unsubscribe(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            key = self.http.get("/api/v1/push/vapid-public-key").parse(VapidPublicOut)
            assert key.public_key
            self.http.delete("/api/v1/me/push/subscriptions/99999", expect_status=404)

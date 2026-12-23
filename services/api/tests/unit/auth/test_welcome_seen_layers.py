"""Co-parent welcome flag in user preferences — Db / Api layers."""

from __future__ import annotations

import json

from tests.unit.auth.base import AuthTestCase
from tummytime.db.models import User
from tummytime.schemas import FamilyPreferencesOut, UserOut


class TestWelcomeSeenDb(AuthTestCase):
    def test_missing_key_reads_as_seen(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False) as fam:
            row = self.assert_row_exists(User, id=fam.user.id)
            assert "welcome_seen" not in json.loads(row.preferences_json)
            me = self.http.get("/api/v1/auth/me").parse(UserOut)
            assert me.preferences.welcome_seen is True

    def test_accept_invite_stores_unseen(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            invite = self.create_invite(email="newparent@example.com")
            _client, joined = self.accept_invite(
                token=invite.token,
                email="newparent@example.com",
                display_name="New Parent",
            )
            assert joined.preferences.welcome_seen is False
            row = self.assert_row_exists(User, id=joined.id)
            stored = json.loads(row.preferences_json)
            assert stored["welcome_seen"] is False
            assert stored["locale"] == "he"


class TestWelcomeSeenApi(AuthTestCase):
    def test_patch_marks_welcome_seen(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            invite = self.create_invite(email="newparent@example.com")
            client, joined = self.accept_invite(
                token=invite.token,
                email="newparent@example.com",
                display_name="New Parent",
            )
            patched = (
                self.http_for(client)
                .patch("/api/v1/me/preferences", json={"welcome_seen": True})
                .parse(UserOut)
            )
            assert patched.preferences.welcome_seen is True
            row = self.assert_row_exists(User, id=joined.id)
            assert json.loads(row.preferences_json)["welcome_seen"] is True

    def test_patch_rejects_non_boolean(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            self.http.patch(
                "/api/v1/me/preferences",
                json={"welcome_seen": "later"},
                expect_status=422,
            )

    def test_finishing_onboarding_marks_only_that_parent(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False) as fam:
            invite = self.create_invite(email="newparent@example.com")
            _client, joined = self.accept_invite(
                token=invite.token,
                email="newparent@example.com",
                display_name="New Parent",
            )
            saved = self.http.patch(
                "/api/v1/family/preferences",
                json={"onboarding_complete": True},
            ).parse(FamilyPreferencesOut)
            assert saved.onboarding_complete is True
            owner = self.assert_row_exists(User, id=fam.user.id)
            assert json.loads(owner.preferences_json)["welcome_seen"] is True
            partner = self.assert_row_exists(User, id=joined.id)
            assert json.loads(partner.preferences_json)["welcome_seen"] is False

    def test_quick_action_save_leaves_welcome_alone(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False) as fam:
            self.http.patch("/api/v1/family/preferences", json={"quick_actions": ["pee"]})
            owner = self.assert_row_exists(User, id=fam.user.id)
            assert "welcome_seen" not in json.loads(owner.preferences_json)

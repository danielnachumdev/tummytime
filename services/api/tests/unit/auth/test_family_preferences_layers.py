"""Family quick-action preferences — Db / Authn / Authz / Api."""

import json

from tests.unit.base import ApiTestCase
from tummytime.db.models import Family
from tummytime.schemas import FamilyPreferencesOut
from tummytime.services.family_preferences import DEFAULT_QUICK_ACTIONS

_DEFAULT = list(DEFAULT_QUICK_ACTIONS)


class TestFamilyPreferencesDb(ApiTestCase):
    def test_new_family_starts_with_current_quick_actions(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            body = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert body.quick_actions == _DEFAULT
            assert body.onboarding_complete is False
            row = self.assert_row_exists(Family, id=fam.user.family_id)
            stored = json.loads(row.preferences_json)
            assert stored["quick_actions"] == _DEFAULT
            assert stored["onboarding_complete"] is False

    def test_missing_onboarding_flag_counts_as_finished(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            with self.db_session() as db:
                row = db.get(Family, fam.user.family_id)
                assert row is not None
                row.preferences_json = (
                    '{"quick_actions":["feed_left","feed_right","feed_bottle",'
                    '"pee","poop","sleep","wakeup","tummytime"]}'
                )
                db.commit()
            body = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert body.onboarding_complete is True

    def test_finishing_setup_keeps_quick_actions_and_stays_finished(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.family_session(tmp_path, monkeypatch):
            saved = self.http.patch(
                "/api/v1/family/preferences",
                json={"quick_actions": ["bath", "pee"], "onboarding_complete": True},
            ).parse(FamilyPreferencesOut)
            assert saved.quick_actions == ["pee", "bath"]
            assert saved.onboarding_complete is True
            later = self.http.patch(
                "/api/v1/family/preferences",
                json={"quick_actions": ["sleep"], "onboarding_complete": False},
            ).parse(FamilyPreferencesOut)
            assert later.quick_actions == ["sleep"]
            assert later.onboarding_complete is True

    def test_saving_quick_actions_does_not_finish_setup(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            saved = self.http.patch(
                "/api/v1/family/preferences",
                json={"quick_actions": ["bath"]},
            ).parse(FamilyPreferencesOut)
            assert saved.onboarding_complete is False

    def test_empty_preference_patch_is_rejected(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            self.http.patch("/api/v1/family/preferences", json={}, expect_status=422)

    def test_finish_setup_without_changing_quick_actions(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            saved = self.http.patch(
                "/api/v1/family/preferences",
                json={"onboarding_complete": True},
            ).parse(FamilyPreferencesOut)
            assert saved.quick_actions == _DEFAULT
            assert saved.onboarding_complete is True

    def test_unreadable_preferences_fall_back(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            with self.db_session() as db:
                row = db.get(Family, fam.user.family_id)
                assert row is not None
                row.preferences_json = "{bad"
                db.commit()
            broken = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert broken.quick_actions == _DEFAULT
            assert broken.onboarding_complete is True
            with self.db_session() as db:
                row = db.get(Family, fam.user.family_id)
                assert row is not None
                row.preferences_json = '{"quick_actions":"pee"}'
                db.commit()
            shaped = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert shaped.quick_actions == _DEFAULT
            with self.db_session() as db:
                row = db.get(Family, fam.user.family_id)
                assert row is not None
                row.preferences_json = "{bad"
                db.commit()
            repaired = self.http.patch(
                "/api/v1/family/preferences",
                json={"onboarding_complete": True},
            ).parse(FamilyPreferencesOut)
            assert repaired.quick_actions == _DEFAULT
            assert repaired.onboarding_complete is True

    def test_patch_persists_shared_quick_actions(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            saved = self.http.patch(
                "/api/v1/family/preferences",
                json={"quick_actions": ["bath", "pee", "solids"]},
            ).parse(FamilyPreferencesOut)
            assert saved.quick_actions == ["pee", "solids", "bath"]
            row = self.assert_row_exists(Family, id=fam.user.family_id)
            assert json.loads(row.preferences_json)["quick_actions"] == ["pee", "solids", "bath"]
            again = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert again.quick_actions == ["pee", "solids", "bath"]

    def test_feed_logging_is_not_a_family_preference(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            body = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert "feed_logging" not in body.model_dump()
            self.http.patch(
                "/api/v1/family/preferences",
                json={"feed_logging": "timer"},
                expect_status=422,
            )
            with self.db_session() as db:
                row = db.get(Family, fam.user.family_id)
                assert row is not None
                row.preferences_json = (
                    '{"quick_actions":["feed_left","feed_right","feed_bottle",'
                    '"pee","poop","sleep","wakeup","tummytime"],'
                    '"onboarding_complete":true,"feed_logging":"timer"}'
                )
                db.commit()
            stored = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert "feed_logging" not in stored.model_dump()
            assert stored.onboarding_complete is True

    def test_pumping_is_off_by_default_and_can_switch(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            body = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert body.pumping_enabled is False
            saved = self.http.patch(
                "/api/v1/family/preferences",
                json={"pumping_enabled": True},
            ).parse(FamilyPreferencesOut)
            assert saved.pumping_enabled is True
            assert saved.quick_actions == _DEFAULT
            row = self.assert_row_exists(Family, id=fam.user.family_id)
            assert json.loads(row.preferences_json)["pumping_enabled"] is True
            off = self.http.patch(
                "/api/v1/family/preferences",
                json={"pumping_enabled": False},
            ).parse(FamilyPreferencesOut)
            assert off.pumping_enabled is False

    def test_families_that_already_pump_keep_pumping_on(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            self.http.post(
                "/api/v1/pump-sessions",
                json={"recorded_at": "2026-01-02T08:00:00Z", "left_amount_ml": 40},
            )
            body = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert body.pumping_enabled is True
            saved = self.http.patch(
                "/api/v1/family/preferences",
                json={"pumping_enabled": False},
            ).parse(FamilyPreferencesOut)
            assert saved.pumping_enabled is False

    def test_empty_quick_actions_are_allowed(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            saved = self.http.patch(
                "/api/v1/family/preferences",
                json={"quick_actions": []},
            ).parse(FamilyPreferencesOut)
            assert saved.quick_actions == []


class TestFamilyPreferencesAuthn(ApiTestCase):
    def test_preferences_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/family/preferences")
        self.assert_requires_auth(
            "PATCH", "/api/v1/family/preferences", json={"quick_actions": ["pee"]}
        )


class TestFamilyPreferencesAuthz(ApiTestCase):
    def test_other_family_does_not_see_changes(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            self.http.patch(
                "/api/v1/family/preferences",
                json={"quick_actions": ["bath"]},
            ).parse(FamilyPreferencesOut)
            with self.other_family(email="prefs-b@example.com"):
                other = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
                assert other.quick_actions == _DEFAULT

    def test_api_token_can_read_but_not_change(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            token = self.as_bearer_role("agent_readonly")
            body = token.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
            assert body.quick_actions == _DEFAULT
            self.assert_forbidden(
                token,
                "PATCH",
                "/api/v1/family/preferences",
                json={"quick_actions": ["pee"]},
            )


class TestFamilyPreferencesApi(ApiTestCase):
    def test_unknown_kind_is_rejected(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            self.http.patch(
                "/api/v1/family/preferences",
                json={"quick_actions": ["pee", "snack"]},
                expect_status=422,
            )

    def test_partner_sees_the_same_quick_actions(self, tmp_path, monkeypatch) -> None:
        client, partner_client, _owner, _partner, _baby_id = self.prepare_owner_and_partner(
            tmp_path, monkeypatch
        )
        self.client = client
        self.http.patch(
            "/api/v1/family/preferences",
            json={"quick_actions": ["wakeup", "bath"]},
        ).parse(FamilyPreferencesOut)
        body = (
            self.http_for(partner_client)
            .get("/api/v1/family/preferences")
            .parse(FamilyPreferencesOut)
        )
        assert body.quick_actions == ["wakeup", "bath"]

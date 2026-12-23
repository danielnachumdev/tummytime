"""Family data deletion — Authn / Authz / Api layers."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

from sqlalchemy import func, select

from tests.unit.auth.base import AuthTestCase
from tests.unit.base import InviteCreator
from tummytime.db.models import (
    ApiToken,
    Baby,
    CareEvent,
    Family,
    FamilyInvite,
    FamilyMembership,
    FeedTimer,
    LupaOAuthConnection,
    Measurement,
    Milestone,
    MilestoneMedia,
    RoutineDayCheck,
    SleepTimer,
    Track,
    TummytimeTimer,
    User,
)
from tummytime.schemas import BabyOut, ErrorBody, MilestoneOut, RoutineTodayOut, UserOut


class FamilyDeleteCase(AuthTestCase):
    def _boot_other_family(self, tmp_path, monkeypatch) -> tuple[int, int]:
        self.boot_registered(tmp_path, monkeypatch)
        baby_id = self.seed_other_family_with_baby()
        me = self.http.get("/api/v1/auth/me").parse(UserOut)
        assert me.family_id is not None
        return me.family_id, baby_id


class TestFamilyDataDeleteAuthn(AuthTestCase):
    def test_delete_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("DELETE", "/api/v1/family", json={"confirm_name": "Family B"})


class TestFamilyDataDeleteAuthz(FamilyDeleteCase):
    def test_bearer_token_cannot_delete(self, tmp_path, monkeypatch) -> None:
        other_id, other_baby = self._boot_other_family(tmp_path, monkeypatch)
        token = self.mint_api_token()
        self.bearer_http(token).request(
            "DELETE",
            "/api/v1/family",
            json={"confirm_name": "Family B"},
            expect_status=403,
        )
        with self.db_session() as db:
            assert db.get(Family, other_id) is not None
            assert db.get(Baby, other_baby) is not None


class TestFamilyDataDeleteApi(FamilyDeleteCase):
    def test_wrong_confirmation_is_rejected(self, tmp_path, monkeypatch) -> None:
        other_id, _baby = self._boot_other_family(tmp_path, monkeypatch)
        denied = self.http.request(
            "DELETE",
            "/api/v1/family",
            json={"confirm_name": "family b"},
            expect_status=400,
        ).parse(ErrorBody)
        assert denied.detail == "Type the family name to confirm"
        with self.db_session() as db:
            assert db.get(Family, other_id) is not None

    def test_success_purges_family_media_and_sessions(self, tmp_path, monkeypatch) -> None:
        kept_user, kept_baby = self._boot_kept_family(tmp_path, monkeypatch)
        other_id, other_baby = self._seed_other_with_partner()
        other_user = self.http.get("/api/v1/auth/me").parse(UserOut)
        partner = self.fresh_client()
        self.login(partner, email="partner-b@example.com")
        token = self.mint_api_token()
        self._seed_family_content(other_baby)
        self._seed_lupa(other_user.id)
        media_dir = Path(tmp_path / "media" / str(other_id))
        assert any(path.is_file() for path in media_dir.rglob("*"))
        self.http.request(
            "DELETE",
            "/api/v1/family",
            json={"confirm_name": "Family B"},
            expect_status=204,
        )
        assert not media_dir.exists()
        self.http.get("/api/v1/babies", expect_status=401)
        assert self.http.get("/api/v1/auth/me").json() is None
        self.http_for(partner).get("/api/v1/babies", expect_status=401)
        self.http_for(self.fresh_client()).get(
            "/api/v1/babies",
            headers={"Authorization": f"Bearer {token}"},
            expect_status=401,
        )
        self._assert_other_family_gone(other_id, other_baby, other_user.id)
        self._assert_kept_family(kept_user, kept_baby)

    def test_other_family_invites_survive_admin_account_delete(self, tmp_path, monkeypatch) -> None:
        kept_user, kept_baby = self._boot_kept_family(tmp_path, monkeypatch)
        other_id, other_baby = self._seed_other_with_partner()
        other_user = self.http.get("/api/v1/auth/me").parse(UserOut)
        self.logout()
        self.login(email=self.default_email)
        invite = InviteCreator().create(self.http, family_id=other_id, email="later@example.com")
        self.http.patch(
            f"/api/v1/admin/users/{other_user.id}/app-admin",
            json={"is_app_admin": True},
        )
        self.http.request(
            "DELETE",
            "/api/v1/family",
            json={"confirm_name": self.default_family_name},
            expect_status=204,
        )
        with self.db_session() as db:
            assert db.get(User, kept_user.id) is None
            leftover = db.get(FamilyInvite, invite.id)
            assert leftover is not None
            assert leftover.family_id == other_id
            assert leftover.created_by_user_id == other_user.id
            assert db.get(Baby, kept_baby) is None
            assert db.get(Baby, other_baby) is not None

    def test_last_admin_keeps_account_after_family_delete(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            user_id = fam.user.id
            family_id = fam.user.family_id
            assert family_id is not None
            self.http.request(
                "DELETE",
                "/api/v1/family",
                json={"confirm_name": self.default_family_name},
                expect_status=204,
            )
            self.http.get("/api/v1/babies", expect_status=401)
            with self.db_session() as db:
                assert db.get(Family, family_id) is None
                kept = db.get(User, user_id)
                assert kept is not None
                assert kept.disabled_at is None
                assert (
                    db.scalar(
                        select(func.count())
                        .select_from(FamilyMembership)
                        .where(FamilyMembership.user_id == user_id)
                    )
                    == 0
                )
            self.login()
            me = self.http.get("/api/v1/auth/me").parse(UserOut)
            assert me.id == user_id
            assert me.family_id is None
            assert me.is_app_admin is True

    def _boot_kept_family(self, tmp_path, monkeypatch) -> tuple[UserOut, int]:
        _client, user = self.boot_registered(tmp_path, monkeypatch)
        baby_id = self.create_baby(name="Kept Baby")
        return user, baby_id

    def _seed_other_with_partner(self) -> tuple[int, int]:
        baby_id = self.seed_other_family_with_baby()
        me = self.http.get("/api/v1/auth/me").parse(UserOut)
        assert me.family_id is not None
        family_id = me.family_id
        self.logout()
        self.login(email=self.default_email)
        invite = InviteCreator().create(
            self.http, family_id=family_id, email="partner-b@example.com"
        )
        partner = self.fresh_client()
        self.http_for(partner).post(
            "/api/v1/auth/accept-invite",
            json={
                "token": invite.token,
                "email": "partner-b@example.com",
                "password": self.default_password,
                "display_name": "Parent Two",
                "accept_terms": True,
            },
        )
        self.logout()
        self.login(email="b@example.com")
        return family_id, baby_id

    def _seed_family_content(self, baby_id: int) -> None:
        self.upload_baby_avatar(baby_id, method="POST")
        self.http.post(f"/api/v1/babies/{baby_id}/events", json={"kind": "pee"})
        self.http.post(f"/api/v1/babies/{baby_id}/measurements", json={"weight_kg": 4.2})
        milestone = self.http.post(
            f"/api/v1/babies/{baby_id}/milestones", json={"title": "Demo milestone"}
        ).parse(MilestoneOut)
        self.upload_milestone_media(baby_id, milestone.id, filename="demo.png")
        self.http.post(
            "/api/v1/tracks/upload",
            data={"title": "Demo lullaby"},
            files={"file": ("demo.mp3", BytesIO(b"ID3demo"), "audio/mpeg")},
        )
        self.http.post(f"/api/v1/babies/{baby_id}/tummytime-timer/start", json={})
        today = self.http.get(f"/api/v1/babies/{baby_id}/routine/today").parse(RoutineTodayOut)
        self.http.post(
            f"/api/v1/babies/{baby_id}/routine/today/{today.items[0].key}/check",
            json={"checked": True},
        )

    def _seed_lupa(self, user_id: int) -> None:
        with self.db_session() as db:
            db.add(
                LupaOAuthConnection(
                    user_id=user_id,
                    client_id="demo-client",
                    access_token_enc="sealed",
                )
            )
            db.commit()

    def _assert_other_family_gone(self, family_id: int, baby_id: int, user_id: int) -> None:
        with self.db_session() as db:
            assert db.get(Family, family_id) is None
            assert db.get(Baby, baby_id) is None
            assert db.get(User, user_id) is None
            assert db.scalar(select(User).where(User.email == "b@example.com")) is None
            assert db.scalar(select(User).where(User.email == "partner-b@example.com")) is None
            for model in (
                CareEvent,
                Measurement,
                Milestone,
                TummytimeTimer,
                SleepTimer,
                FeedTimer,
                RoutineDayCheck,
            ):
                assert (
                    db.scalar(
                        select(func.count()).select_from(model).where(model.baby_id == baby_id)
                    )
                    == 0
                )
            assert db.scalar(select(func.count()).select_from(MilestoneMedia)) == 0
            assert (
                db.scalar(
                    select(func.count()).select_from(Track).where(Track.family_id == family_id)
                )
                == 0
            )
            assert (
                db.scalar(
                    select(func.count()).select_from(ApiToken).where(ApiToken.user_id == user_id)
                )
                == 0
            )
            assert (
                db.scalar(
                    select(func.count())
                    .select_from(LupaOAuthConnection)
                    .where(LupaOAuthConnection.user_id == user_id)
                )
                == 0
            )

    def _assert_kept_family(self, kept_user: UserOut, kept_baby: int) -> None:
        with self.db_session() as db:
            assert db.get(User, kept_user.id) is not None
            assert db.get(Baby, kept_baby) is not None
            assert db.get(Family, kept_user.family_id) is not None
        self.login(email=self.default_email)
        babies = self.http.get("/api/v1/babies").parse_list(BabyOut)
        assert [baby.id for baby in babies] == [kept_baby]

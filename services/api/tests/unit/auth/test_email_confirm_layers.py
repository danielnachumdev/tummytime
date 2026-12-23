"""Email confirmation and family-delete OTP — Api layer."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from tests.unit.auth.base import AuthTestCase
from tummytime.db.models import OtpChallenge, User
from tummytime.schemas import ErrorBody, RegistrationOpenOut, UserOut
from tummytime.services.otp.otp_codes import OtpCodes
from tummytime.services.otp.otp_provider import OtpProvider


class _RecordingOtp(OtpProvider):
    def __init__(self) -> None:
        self.sent: list[tuple[str, str, str]] = []

    def send(
        self,
        *,
        to: str,
        code: str,
        locale: str = "en",
        purpose: str = "email_confirm",
    ) -> None:
        self.sent.append((to, code, purpose))

    def last_code(self, purpose: str = "email_confirm") -> str:
        matches = [code for _to, code, sent_purpose in self.sent if sent_purpose == purpose]
        assert matches
        return matches[-1]


class _FailingOtp(OtpProvider):
    def send(
        self,
        *,
        to: str,
        code: str,
        locale: str = "en",
        purpose: str = "email_confirm",
    ) -> None:
        raise RuntimeError("mail down")


class EmailConfirmCase(AuthTestCase):
    def _enable_otp(self, monkeypatch, provider: OtpProvider) -> None:
        monkeypatch.setattr(
            "tummytime.services.otp.otp_challenges.OtpProviderFactory.build",
            lambda *args, **kwargs: provider,
        )

    def _register_body(self, email: str = "parent@example.com") -> dict[str, str | bool]:
        return {
            "email": email,
            "password": self.default_password,
            "display_name": self.default_display_name,
            "family_name": self.default_family_name,
            "accept_terms": True,
        }


class TestEmailConfirmNoProvider(EmailConfirmCase):
    def test_register_without_email_stays_completed(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        user = self.http.post("/api/v1/auth/register", json=self._register_body()).parse(UserOut)
        assert user.registration_status == "completed"
        self.http.get("/api/v1/babies")
        me = self.http.get("/api/v1/auth/me").parse(UserOut)
        assert me.registration_status == "completed"


class TestEmailConfirmApi(EmailConfirmCase):
    def test_register_and_invite_stay_pending_until_confirm(self, tmp_path, monkeypatch) -> None:
        provider = _RecordingOtp()
        self._enable_otp(monkeypatch, provider)
        self.boot_client(tmp_path, monkeypatch)
        created = self.http.post("/api/v1/auth/register", json=self._register_body()).parse(UserOut)
        assert created.registration_status == "pending"
        self.http.get("/api/v1/babies", expect_status=403)
        self.http.get("/api/v1/auth/me").parse(UserOut)
        self._assert_hashed(created.id, provider.last_code())
        confirmed = self.http.post(
            "/api/v1/auth/email/confirm",
            json={"code": provider.last_code()},
        ).parse(UserOut)
        assert confirmed.registration_status == "completed"
        self.http.get("/api/v1/babies")
        invite = self.create_invite(email="partner@example.com")
        self.logout()
        accepted = self.http.post(
            "/api/v1/auth/accept-invite",
            json={
                "token": invite.token,
                "email": "partner@example.com",
                "password": self.default_password,
                "display_name": "Parent Two",
                "accept_terms": True,
            },
        ).parse(UserOut)
        assert accepted.registration_status == "pending"
        self.http.get("/api/v1/babies", expect_status=403)
        self.http.post(
            "/api/v1/auth/email/confirm",
            json={"code": provider.last_code()},
        )
        self.http.get("/api/v1/babies")

    def test_wrong_and_expired_codes_fail_and_resend_works(self, tmp_path, monkeypatch) -> None:
        provider = _RecordingOtp()
        self._enable_otp(monkeypatch, provider)
        self.boot_client(tmp_path, monkeypatch)
        self.http.post("/api/v1/auth/register", json=self._register_body())
        wrong = self.http.post(
            "/api/v1/auth/email/confirm",
            json={"code": "000000"},
            expect_status=400,
        ).parse(ErrorBody)
        assert "not valid" in str(wrong.detail)
        self._expire_open_codes()
        expired = self.http.post(
            "/api/v1/auth/email/confirm",
            json={"code": provider.last_code()},
            expect_status=400,
        ).parse(ErrorBody)
        assert "expired" in str(expired.detail)
        self.http.post("/api/v1/auth/email/resend", expect_status=429)
        self._age_open_codes()
        resent = self.http.post("/api/v1/auth/email/resend").json()
        assert resent["status"] == "sent"
        self.http.post(
            "/api/v1/auth/email/confirm",
            json={"code": provider.last_code()},
        )
        self.http.get("/api/v1/babies")

    def test_pending_login_returns_pending_status(self, tmp_path, monkeypatch) -> None:
        provider = _RecordingOtp()
        self._enable_otp(monkeypatch, provider)
        self.boot_client(tmp_path, monkeypatch)
        self.http.post("/api/v1/auth/register", json=self._register_body())
        self.logout()
        logged = self.http.post(
            "/api/v1/auth/login",
            json={
                "strategy": "password",
                "credentials": {
                    "email": self.default_email,
                    "password": self.default_password,
                },
            },
        ).parse(UserOut)
        assert logged.registration_status == "pending"
        self.http.get("/api/v1/babies", expect_status=403)
        self.http.post(
            "/api/v1/auth/email/confirm",
            json={"code": provider.last_code()},
        )
        self.http.get("/api/v1/babies")

    def test_send_failure_rolls_back_register_and_invite(self, tmp_path, monkeypatch) -> None:
        self._enable_otp(monkeypatch, _FailingOtp())
        self.boot_client(tmp_path, monkeypatch)
        failed = self.http.post(
            "/api/v1/auth/register",
            json=self._register_body(),
            expect_status=503,
        ).parse(ErrorBody)
        assert "could not be sent" in str(failed.detail)
        assert (
            self.http.get("/api/v1/auth/registration-open").parse(RegistrationOpenOut).open is True
        )
        with self.db_session() as db:
            assert db.scalar(select(User).where(User.email == self.default_email)) is None
        monkeypatch.setattr(
            "tummytime.services.otp.otp_challenges.OtpProviderFactory.build",
            lambda *args, **kwargs: None,
        )
        self.http.post("/api/v1/auth/register", json=self._register_body())
        invite = self.create_invite(email="partner@example.com")
        self.logout()
        self._enable_otp(monkeypatch, _FailingOtp())
        invite_failed = self.http.post(
            "/api/v1/auth/accept-invite",
            json={
                "token": invite.token,
                "email": "partner@example.com",
                "password": self.default_password,
                "display_name": "Parent Two",
                "accept_terms": True,
            },
            expect_status=503,
        ).parse(ErrorBody)
        assert "could not be sent" in str(invite_failed.detail)
        preview = self.http.get(f"/api/v1/auth/invites/{invite.token}")
        assert preview.status == 200
        with self.db_session() as db:
            assert db.scalar(select(User).where(User.email == "partner@example.com")) is None

    def _assert_hashed(self, user_id: int, code: str) -> None:
        with self.db_session() as db:
            row = db.scalar(select(OtpChallenge).where(OtpChallenge.user_id == user_id))
            assert row is not None
            assert row.code_hash != code
            assert row.code_hash == OtpCodes.digest(code)
            assert row.purpose == "email_confirm"

    def _expire_open_codes(self) -> None:
        with self.db_session() as db:
            for row in db.scalars(select(OtpChallenge)):
                row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
            db.commit()

    def _age_open_codes(self) -> None:
        with self.db_session() as db:
            for row in db.scalars(select(OtpChallenge)):
                row.created_at = datetime.now(UTC) - timedelta(seconds=31)
            db.commit()


class TestFamilyDeleteOtpApi(EmailConfirmCase):
    def test_delete_without_provider_keeps_name_only(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        issued = self.http.post(
            "/api/v1/family/delete-code",
            json={"confirm_name": self.default_family_name},
        ).json()
        assert issued["required"] is False
        self.http.request(
            "DELETE",
            "/api/v1/family",
            json={"confirm_name": self.default_family_name},
            expect_status=204,
        )

    def test_delete_with_provider_requires_the_emailed_code(self, tmp_path, monkeypatch) -> None:
        provider = _RecordingOtp()
        self._enable_otp(monkeypatch, provider)
        self.boot_client(tmp_path, monkeypatch)
        self.http.post("/api/v1/auth/register", json=self._register_body())
        self.http.post(
            "/api/v1/auth/email/confirm",
            json={"code": provider.last_code()},
        )
        issued = self.http.post(
            "/api/v1/family/delete-code",
            json={"confirm_name": self.default_family_name},
        ).json()
        assert issued["required"] is True
        missing = self.http.request(
            "DELETE",
            "/api/v1/family",
            json={"confirm_name": self.default_family_name},
            expect_status=400,
        ).parse(ErrorBody)
        assert "code" in str(missing.detail).lower()
        wrong = self.http.request(
            "DELETE",
            "/api/v1/family",
            json={"confirm_name": self.default_family_name, "code": "000000"},
            expect_status=400,
        ).parse(ErrorBody)
        assert "not valid" in str(wrong.detail)
        register_code = provider.sent[0][1]
        stolen = self.http.request(
            "DELETE",
            "/api/v1/family",
            json={"confirm_name": self.default_family_name, "code": register_code},
            expect_status=400,
        ).parse(ErrorBody)
        assert "not valid" in str(stolen.detail)
        self.http.request(
            "DELETE",
            "/api/v1/family",
            json={
                "confirm_name": self.default_family_name,
                "code": provider.last_code("family_delete"),
            },
            expect_status=204,
        )

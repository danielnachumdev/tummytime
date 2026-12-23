"""Validation errors must not echo submitted secrets back to the client."""

from unittest.mock import patch

from tests.unit.auth.base import AuthTestCase
from tummytime.api.validation_error import INVALID_REQUEST_DETAIL
from tummytime.middleware.access_log_path import AccessLogPath
from tummytime.schemas import ErrorBody

_PASSWORD = "dummy-secret-password"
_SHORT_PASSWORD = "shortpw"
_SHORT_TOKEN = "tok"
_OTP_CODE = "6543210"


def _assert_secret_absent(body: str, secret: str) -> None:
    assert secret not in body


class TestValidationSecretLeakApi(AuthTestCase):
    def test_legacy_login_body_does_not_echo_password(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        resp = self.http.post(
            "/api/v1/auth/login",
            json={"email": "parent@example.com", "password": _PASSWORD},
            expect_status=422,
        )
        _assert_secret_absent(resp.body, _PASSWORD)
        assert resp.parse(ErrorBody).detail == INVALID_REQUEST_DETAIL

    def test_register_validation_does_not_echo_password(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        resp = self.http.post(
            "/api/v1/auth/register",
            json={
                "email": "parent@example.com",
                "password": _SHORT_PASSWORD,
                "display_name": "Parent One",
                "family_name": "Example Family",
                "accept_terms": True,
            },
            expect_status=422,
        )
        _assert_secret_absent(resp.body, _SHORT_PASSWORD)
        assert resp.parse(ErrorBody).detail == INVALID_REQUEST_DETAIL

    def test_invite_accept_validation_does_not_echo_password_or_token(
        self, tmp_path, monkeypatch
    ) -> None:
        self.boot_client(tmp_path, monkeypatch)
        resp = self.http.post(
            "/api/v1/auth/accept-invite",
            json={
                "token": _SHORT_TOKEN,
                "email": "parent@example.com",
                "password": _SHORT_PASSWORD,
                "display_name": "Parent One",
                "accept_terms": True,
            },
            expect_status=422,
        )
        _assert_secret_absent(resp.body, _SHORT_PASSWORD)
        _assert_secret_absent(resp.body, _SHORT_TOKEN)
        assert resp.parse(ErrorBody).detail == INVALID_REQUEST_DETAIL

    def test_email_confirm_validation_does_not_echo_code(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent()
        resp = self.http.post(
            "/api/v1/auth/email/confirm",
            json={"code": _OTP_CODE},
            expect_status=422,
        )
        _assert_secret_absent(resp.body, _OTP_CODE)
        assert resp.parse(ErrorBody).detail == INVALID_REQUEST_DETAIL

    def test_string_http_exception_detail_is_unchanged(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent()
        self.logout()
        bad = self.http.post(
            "/api/v1/auth/login",
            json={
                "strategy": "password",
                "credentials": {"email": self.default_email, "password": "wrong-password"},
            },
            expect_status=401,
        )
        assert bad.json() == {"detail": "Invalid credentials"}

    def test_invalid_json_login_does_not_echo_password(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        raw = '{"email":"parent@example.com","password":"' + _PASSWORD + '"'
        posted = self.http.raw.post(
            "/api/v1/auth/login",
            content=raw,
            headers={"Content-Type": "application/json"},
        )
        assert posted.status_code == 422
        _assert_secret_absent(posted.text, _PASSWORD)
        assert posted.json()["detail"] == INVALID_REQUEST_DETAIL


class TestAccessLogPath:
    def test_redacts_invite_and_share_tokens(self) -> None:
        path = AccessLogPath()
        token = "invite-token-dummy-value"
        assert path.redact(f"/api/v1/auth/invites/{token}") == "/api/v1/auth/invites/[redacted]"
        assert path.redact(f"/api/v1/auth/waitlist/{token}") == "/api/v1/auth/waitlist/[redacted]"
        assert (
            path.redact(f"/api/v1/public/album-shares/{token}/media/1/content")
            == "/api/v1/public/album-shares/[redacted]/media/1/content"
        )
        assert path.redact("/api/v1/auth/login") == "/api/v1/auth/login"


class TestInviteAccessLogApi(AuthTestCase):
    def test_invite_preview_access_log_redacts_token(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            invite = self.create_invite()
            token = invite.token
            with patch("tummytime.middleware.request_logging_middleware.logger") as access_log:
                self.http.get(f"/api/v1/auth/invites/{token}")
            logged_path = access_log.log.call_args[0][3]
            assert token not in logged_path
            assert logged_path == "/api/v1/auth/invites/[redacted]"

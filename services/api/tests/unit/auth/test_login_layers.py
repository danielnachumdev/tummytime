"""Password login strategy — Db / Authn / Api layers."""

from sqlalchemy import inspect

from tests.unit.auth.base import AuthTestCase
from tummytime.db.models import AuthIdentity, User
from tummytime.schemas import ErrorBody, LoginStrategiesOut, UserOut


def _password_login(email: str, password: str) -> dict[str, object]:
    return {"strategy": "password", "credentials": {"email": email, "password": password}}


class TestLoginDb(AuthTestCase):
    def test_register_stores_password_identity_not_user_hash(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        created = self.register_parent(email="parent@example.com")
        with self.db_session() as db:
            columns = {column["name"] for column in inspect(db.get_bind()).get_columns("users")}
            assert "password_hash" not in columns
            user = self.assert_row_exists(User, email="parent@example.com")
            assert user.id == created.id
            identity = self.assert_row_exists(AuthIdentity, user_id=user.id, provider="password")
            self.assert_columns(
                identity,
                subject="parent@example.com",
                email="parent@example.com",
            )
            assert identity.secret_hash
            assert identity.secret_hash != "password1234"


class TestLoginAuthn(AuthTestCase):
    def test_login_strategies_are_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("GET", "/api/v1/auth/login-strategies")

    def test_login_is_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("POST", "/api/v1/auth/login", json={})


class TestLoginApi(AuthTestCase):
    def test_lists_password_as_the_only_strategy(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        body = self.http.get("/api/v1/auth/login-strategies").parse(LoginStrategiesOut)
        assert [item.id for item in body.strategies] == ["password"]

    def test_password_strategy_logs_in_registered_user(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent()
        self.logout()
        user = self.http.post(
            "/api/v1/auth/login",
            json=_password_login(self.default_email, self.default_password),
        ).parse(UserOut)
        assert user.email == self.default_email
        assert self.http.get("/api/v1/auth/me").parse(UserOut).id == user.id

    def test_wrong_password_and_unknown_email_are_rejected(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent()
        self.logout()
        bad = self.http.post(
            "/api/v1/auth/login",
            json=_password_login(self.default_email, "wrong-password"),
            expect_status=401,
        )
        assert bad.parse(ErrorBody).detail == "Invalid credentials"
        missing = self.http.post(
            "/api/v1/auth/login",
            json=_password_login("missing@example.com", self.default_password),
            expect_status=401,
        )
        assert missing.parse(ErrorBody).detail == "Invalid credentials"

    def test_unknown_strategy_and_legacy_body_are_rejected(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent()
        self.logout()
        unknown = self.http.post(
            "/api/v1/auth/login",
            json={
                "strategy": "google",
                "credentials": {"email": self.default_email, "password": self.default_password},
            },
            expect_status=400,
        )
        assert unknown.parse(ErrorBody).detail == "Unknown login strategy"
        self.http.post(
            "/api/v1/auth/login",
            json={"email": self.default_email, "password": self.default_password},
            expect_status=422,
        )

    def test_password_strategy_rejects_incomplete_credentials(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.http.post(
            "/api/v1/auth/login",
            json={"strategy": "password", "credentials": {"email": "not-an-email"}},
            expect_status=422,
        )
        self.http.post(
            "/api/v1/auth/login",
            json={
                "strategy": "password",
                "credentials": {"email": "parent@example.com", "password": ""},
            },
            expect_status=422,
        )
        self.http.post(
            "/api/v1/auth/register",
            json={
                "strategy": "google",
                "email": "parent@example.com",
                "password": "password1234",
                "display_name": "Parent One",
                "family_name": "Example Family",
                "accept_terms": True,
            },
            expect_status=400,
        )

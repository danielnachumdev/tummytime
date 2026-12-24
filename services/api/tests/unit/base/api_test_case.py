"""Composable API test base (raft-style unit base + shared HttpClient)."""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date
from pathlib import Path
from typing import Any, TypeVar

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.shared.http import HttpClient
from tests.unit.base.family_scene import FamilyScene
from tests.unit.base.invite_creator import InviteCreator
from tests.unit.base.media_uploader import MediaUploader
from tests.unit.base.migrated_sqlite_template import MigratedSqliteTemplate
from tests.unit.base.milestone_creator import MilestoneCreator
from tests.unit.base.other_family_seeder import OtherFamilySeeder
from tests.unit.base.session_login import SessionLogin
from tummytime.main import create_app
from tummytime.schemas import (
    AdminInviteCreatedOut,
    ApiTokenCreatedOut,
    BabyOut,
    CareEventOut,
    MilestoneMediaOut,
    MilestoneOut,
    UserOut,
)

from .authn_helpers import (
    anon_http,
    assert_bad_bearer_rejected,
    assert_public,
    assert_requires_auth,
)
from .authz_helpers import (
    as_bearer_role,
    assert_forbidden,
    assert_not_found,
    mint_named_token,
    token_role_id,
)
from .db_assertions import assert_columns, assert_row_absent, assert_row_count, assert_row_exists

T = TypeVar("T")


class ApiTestCase:
    """Pytest base: migrated SQLite boot, family session helpers, HttpClient.

    Prefer ``with self.family_session(...) as fam:`` for arrange, then
    ``self.create_baby()`` / ``self.http…`` with defaults. Override kwargs only
    when the test needs a non-default. For a second cookie jar use
    ``self.http_for(other_client)`` or ``with self.as_client(other):``.
    """

    default_password = "password1234"
    default_email = "parent@example.com"
    default_display_name = "Parent One"
    default_family_name = "Example Family"
    default_baby_name = "Demo Baby"
    default_partner_email = "partner@example.com"
    default_partner_name = "Parent Two"

    client: TestClient
    http: HttpClient

    _media_uploader = MediaUploader()
    _milestone_creator = MilestoneCreator(_media_uploader)
    _other_family = OtherFamilySeeder()

    def boot_client(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        token_pepper: str = "test-pepper",
        extra_env: dict[str, str] | None = None,
    ) -> TestClient:
        self._close_client()
        db_path = tmp_path / "test.db"
        self._configure_env(tmp_path, monkeypatch, token_pepper=token_pepper, extra_env=extra_env)
        self._dispose_engine()
        MigratedSqliteTemplate().materialize(db_path)
        self._rebind_database()
        return self._attach_client(TestClient(create_app()))

    def fresh_client(self) -> TestClient:
        """Another cookie jar against the already-bound DB (does not replace ``self.http``)."""
        return TestClient(create_app())

    def http_for(self, client: TestClient | HttpClient) -> HttpClient:
        if isinstance(client, HttpClient):
            return client
        return HttpClient(client)

    def _http(self, client: TestClient | HttpClient | None = None) -> HttpClient:
        if client is None:
            return self.http
        return self.http_for(client)

    def login(
        self,
        client: TestClient | HttpClient | None = None,
        *,
        email: str = "",
        password: str | None = None,
    ) -> None:
        target = client if client is not None else self.client
        SessionLogin().login(
            target,
            email=email or self.default_email,
            password=password or self.default_password,
        )

    def create_invite(
        self,
        client: TestClient | HttpClient | None = None,
        *,
        email: str | None = None,
        role: str = "parent",
        family_id: int | None = None,
    ) -> AdminInviteCreatedOut:
        return InviteCreator().create(
            self._http(client),
            email=email,
            role=role,
            family_id=family_id,
        )

    def boot_registered(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        email: str | None = None,
        password: str | None = None,
        display_name: str | None = None,
        family_name: str | None = None,
        token_pepper: str = "test-pepper",
        extra_env: dict[str, str] | None = None,
    ) -> tuple[TestClient, UserOut]:
        client = self.boot_client(
            tmp_path, monkeypatch, token_pepper=token_pepper, extra_env=extra_env
        )
        user = self.register_parent(
            email=email,
            password=password,
            display_name=display_name,
            family_name=family_name,
        )
        return client, user

    def boot_registered_with_baby(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        email: str | None = None,
        password: str | None = None,
        display_name: str | None = None,
        family_name: str | None = None,
        baby_name: str | None = None,
        birth_date: date | None = None,
        sex: str = "female",
        token_pepper: str = "test-pepper",
        extra_env: dict[str, str] | None = None,
    ) -> tuple[TestClient, UserOut, int]:
        client, user = self.boot_registered(
            tmp_path,
            monkeypatch,
            email=email,
            password=password,
            display_name=display_name,
            family_name=family_name,
            token_pepper=token_pepper,
            extra_env=extra_env,
        )
        baby_id = self.create_baby(name=baby_name, birth_date=birth_date, sex=sex)
        return client, user, baby_id

    @contextmanager
    def family_session(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        with_baby: bool = True,
        email: str | None = None,
        password: str | None = None,
        display_name: str | None = None,
        family_name: str | None = None,
        baby_name: str | None = None,
        birth_date: date | None = None,
        sex: str = "female",
        token_pepper: str = "test-pepper",
        extra_env: dict[str, str] | None = None,
    ) -> Iterator[FamilyScene]:
        """Boot a registered family for the block; logout on exit."""
        if with_baby:
            client, user, baby_id = self.boot_registered_with_baby(
                tmp_path,
                monkeypatch,
                email=email,
                password=password,
                display_name=display_name,
                family_name=family_name,
                baby_name=baby_name,
                birth_date=birth_date,
                sex=sex,
                token_pepper=token_pepper,
                extra_env=extra_env,
            )
        else:
            client, user = self.boot_registered(
                tmp_path,
                monkeypatch,
                email=email,
                password=password,
                display_name=display_name,
                family_name=family_name,
                token_pepper=token_pepper,
                extra_env=extra_env,
            )
            baby_id = None
        scene = FamilyScene(client=client, http=self.http, user=user, baby_id=baby_id)
        try:
            yield scene
        finally:
            self.logout()
            self._close_client()

    @contextmanager
    def as_client(self, client: TestClient) -> Iterator[HttpClient]:
        """Temporarily use another cookie jar as ``self.client`` / ``self.http``."""
        previous_client = self.client
        previous_http = self.http
        self._attach_client(client)
        try:
            yield self.http
        finally:
            self.client = previous_client
            self.http = previous_http

    @contextmanager
    def other_family(
        self,
        *,
        email: str = "b@example.com",
        password: str | None = None,
        display_name: str = "Parent B",
        family_name: str = "Family B",
        baby_name: str = "Baby B",
    ) -> Iterator[int]:
        """Switch to a second family+baby; restore prior cookies on exit."""
        previous = dict(self.client.cookies)
        baby_id = self.seed_other_family_with_baby(
            email=email,
            password=password,
            display_name=display_name,
            family_name=family_name,
            baby_name=baby_name,
        )
        try:
            yield baby_id
        finally:
            self.client.cookies.clear()
            for name, value in previous.items():
                self.client.cookies.set(name, value)

    def prepare_owner_and_partner(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        partner_email: str | None = None,
        partner_name: str | None = None,
        partner_password: str | None = None,
        with_baby: bool = True,
    ) -> tuple[TestClient, TestClient, UserOut, UserOut, int | None]:
        client, owner = self.boot_registered(tmp_path, monkeypatch)
        baby_id = self.create_baby() if with_baby else None
        invite = self.create_invite()
        partner_client, partner = self.accept_invite(
            token=invite.token,
            email=partner_email or self.default_partner_email,
            password=partner_password or self.default_password,
            display_name=partner_name or self.default_partner_name,
        )
        return client, partner_client, owner, partner, baby_id

    def register_parent(
        self,
        *,
        email: str | None = None,
        password: str | None = None,
        display_name: str | None = None,
        family_name: str | None = None,
        expect_status: int = 200,
        client: TestClient | HttpClient | None = None,
    ) -> UserOut:
        return (
            self._http(client)
            .post(
                "/api/v1/auth/register",
                json={
                    "email": email or self.default_email,
                    "password": password or self.default_password,
                    "display_name": display_name or self.default_display_name,
                    "family_name": family_name or self.default_family_name,
                    "accept_terms": True,
                },
                expect_status=expect_status,
            )
            .parse(UserOut)
        )

    def create_baby(
        self,
        *,
        name: str | None = None,
        birth_date: date | None = None,
        sex: str = "female",
        client: TestClient | HttpClient | None = None,
    ) -> int:
        return (
            self._http(client)
            .post(
                "/api/v1/babies",
                json={
                    "name": name or self.default_baby_name,
                    "birth_date": (birth_date or date.today()).isoformat(),
                    "sex": sex,
                },
            )
            .parse(BabyOut)
            .id
        )

    def register_parent_with_baby(
        self,
        *,
        email: str | None = None,
        password: str | None = None,
        display_name: str | None = None,
        family_name: str | None = None,
        baby_name: str | None = None,
        birth_date: date | None = None,
        sex: str = "female",
        client: TestClient | HttpClient | None = None,
    ) -> tuple[UserOut, int]:
        user = self.register_parent(
            email=email,
            password=password,
            display_name=display_name,
            family_name=family_name,
            client=client,
        )
        baby_id = self.create_baby(name=baby_name, birth_date=birth_date, sex=sex, client=client)
        return user, baby_id

    def mint_api_token(
        self,
        *,
        name: str = "agent",
        role_id: int | None = None,
        client: TestClient | HttpClient | None = None,
    ) -> str:
        return (
            self._http(client)
            .post(
                "/api/v1/tokens",
                json={"name": name, "role_id": role_id},
                expect_status=201,
            )
            .parse(ApiTokenCreatedOut)
            .token
        )

    def bearer_http(self, token: str) -> HttpClient:
        """Fresh cookie-less client with a fixed Bearer Authorization header."""
        http = self.http_for(self.fresh_client())
        headers = {"Authorization": f"Bearer {token}"}

        class _BearerHttp(HttpClient):
            def request(self, method, path, **kwargs):
                merged = dict(headers)
                merged.update(kwargs.pop("headers", None) or {})
                return HttpClient.request(self, method, path, headers=merged, **kwargs)

        return _BearerHttp(http.raw)

    def create_milestone(
        self,
        baby_id: int,
        *,
        title: str = "First smile",
        achieved_at: str | date | None = None,
        notes: str | None = None,
        expect_status: int | None = 200,
        client: TestClient | HttpClient | None = None,
    ) -> MilestoneOut:
        return self._milestone_creator.create(
            self._http(client),
            baby_id,
            title=title,
            achieved_at=achieved_at,
            notes=notes,
            expect_status=expect_status,
        )

    def create_milestone_with_media(
        self,
        baby_id: int,
        *,
        title: str = "First smile",
        achieved_at: str | date | None = None,
        filename: str = "smile.png",
        content: bytes | None = None,
        content_type: str = "image/png",
        client: TestClient | HttpClient | None = None,
    ) -> tuple[int, int]:
        return self._milestone_creator.create_with_media(
            self._http(client),
            baby_id,
            title=title,
            achieved_at=achieved_at,
            filename=filename,
            content=content,
            content_type=content_type,
        )

    def upload_milestone_media(
        self,
        baby_id: int,
        milestone_id: int,
        *,
        filename: str = "shot.png",
        content: bytes | None = None,
        content_type: str = "image/png",
        expect_status: int | None = 200,
        client: TestClient | HttpClient | None = None,
    ) -> MilestoneMediaOut:
        return self._media_uploader.upload_milestone_media(
            self._http(client),
            baby_id,
            milestone_id,
            filename=filename,
            content=content,
            content_type=content_type,
            expect_status=expect_status,
        )

    def upload_baby_avatar(
        self,
        baby_id: int,
        *,
        filename: str = "avatar.png",
        content: bytes | None = None,
        content_type: str = "image/png",
        method: str = "PUT",
        expect_status: int | None = 200,
        client: TestClient | HttpClient | None = None,
    ) -> BabyOut:
        return self._media_uploader.upload_baby_avatar(
            self._http(client),
            baby_id,
            filename=filename,
            content=content,
            content_type=content_type,
            method=method,
            expect_status=expect_status,
        )

    def seed_other_family_with_baby(
        self,
        *,
        email: str = "b@example.com",
        password: str | None = None,
        display_name: str = "Parent B",
        family_name: str = "Family B",
        baby_name: str = "Baby B",
        client: TestClient | None = None,
    ) -> int:
        target = client or self.client
        return self._other_family.seed_and_login(
            target,
            email=email,
            password=password or self.default_password,
            display_name=display_name,
            family_name=family_name,
            baby_name=baby_name,
            create_baby=self.create_baby,
        )

    def log_care_event(
        self,
        baby_id: int,
        kind: str,
        *,
        expect_status: int | None = 200,
        client: TestClient | HttpClient | None = None,
        **fields: Any,
    ) -> CareEventOut:
        payload = {"kind": kind, **fields}
        if kind == "feed_bottle" and "amount" not in payload:
            payload["amount"] = 60
        return (
            self._http(client)
            .post(
                f"/api/v1/babies/{baby_id}/events",
                json=payload,
                expect_status=expect_status,
            )
            .parse(CareEventOut)
        )

    def accept_invite(
        self,
        *,
        token: str,
        email: str = "",
        password: str | None = None,
        display_name: str | None = None,
    ) -> tuple[TestClient, UserOut]:
        client = self.fresh_client()
        user = (
            self.http_for(client)
            .post(
                "/api/v1/auth/accept-invite",
                json={
                    "token": token,
                    "email": email or self.default_partner_email,
                    "password": password or self.default_password,
                    "display_name": display_name or self.default_partner_name,
                    "accept_terms": True,
                },
            )
            .parse(UserOut)
        )
        return client, user

    def logout(self, client: TestClient | None = None) -> None:
        target = client or self.client
        self.http_for(target).post("/api/v1/auth/logout")
        target.cookies.clear()

    def open_db(self) -> Session:
        from tummytime.db.session import database

        return database.SessionLocal()

    @contextmanager
    def db_session(self) -> Iterator[Session]:
        """Open a SQLAlchemy session and close it when the block exits."""
        db = self.open_db()
        try:
            yield db
        finally:
            db.close()

    def assert_row_count(self, model: type[T], expected: int, **filters: Any) -> None:
        with self.db_session() as db:
            assert_row_count(db, model, expected, **filters)

    def assert_row_exists(self, model: type[T], **filters: Any) -> T:
        with self.db_session() as db:
            row = assert_row_exists(db, model, **filters)
            db.expunge(row)
            return row

    def assert_row_absent(self, model: type[T], **filters: Any) -> None:
        with self.db_session() as db:
            assert_row_absent(db, model, **filters)

    def assert_columns(self, row: Any, **expected: Any) -> None:
        assert_columns(row, **expected)

    def anon_http(self) -> HttpClient:
        return anon_http(self)

    def assert_requires_auth(self, method: str, path: str, **request_kwargs: Any) -> None:
        assert_requires_auth(self, method, path, **request_kwargs)

    def assert_public(self, method: str, path: str, **request_kwargs: Any) -> None:
        assert_public(self, method, path, **request_kwargs)

    def assert_bad_bearer_rejected(self, method: str, path: str, **request_kwargs: Any) -> None:
        assert_bad_bearer_rejected(self, method, path, **request_kwargs)

    def assert_forbidden(
        self, http: HttpClient, method: str, path: str, **request_kwargs: Any
    ) -> None:
        assert_forbidden(http, method, path, **request_kwargs)

    def assert_not_found(
        self, http: HttpClient, method: str, path: str, **request_kwargs: Any
    ) -> None:
        assert_not_found(http, method, path, **request_kwargs)

    def as_bearer_role(self, role_name: str | None, *, token_name: str = "agent") -> HttpClient:
        return as_bearer_role(self, role_name, token_name=token_name)

    def mint_named_token(
        self, *, name: str = "agent", role_name: str | None = None
    ) -> ApiTokenCreatedOut:
        return mint_named_token(self, name=name, role_name=role_name)

    def token_role_id(self, name: str) -> int:
        return token_role_id(self, name)

    def _attach_client(self, client: TestClient) -> TestClient:
        self.client = client
        self.http = HttpClient(client)
        return client

    def _close_client(self) -> None:
        client = getattr(self, "client", None)
        if client is None:
            return
        close = getattr(client, "close", None)
        if callable(close):
            close()
        self.client = None  # type: ignore[assignment]
        self.http = None  # type: ignore[assignment]

    def _configure_env(
        self,
        tmp_path: Path,
        monkeypatch: Any,
        *,
        token_pepper: str,
        extra_env: dict[str, str] | None,
    ) -> None:
        monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test.db'}")
        monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
        monkeypatch.setenv("TOKEN_PEPPER", token_pepper)
        # A local services/api/.env may hold a live key; tests must never send real mail.
        monkeypatch.setenv("RESEND_API_KEY", "")
        for key, value in (extra_env or {}).items():
            monkeypatch.setenv(key, value)

    def _dispose_engine(self) -> None:
        from tummytime.db.session import database

        database.engine.dispose()

    def _rebind_database(self) -> None:
        from tummytime.config import get_settings
        from tummytime.db.session import database

        get_settings.cache_clear()
        database.rebind()

"""API tokens — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import date

from tests.unit.auth.base import AuthTestCase
from tummytime.auth.security import api_token_hasher
from tummytime.db.models import ApiToken
from tummytime.schemas import ApiTokenOut, BabyOut, ErrorBody, RoleOut, UserOut


class TestTokenDb(AuthTestCase):
    def test_mint_and_revoke_persist(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            minted = self.mint_named_token(name="layer-agent")
            row = self.assert_row_exists(ApiToken, id=minted.id)
            self.assert_columns(row, name="layer-agent")
            assert row.revoked_at is None
            self.http.post(f"/api/v1/tokens/{minted.id}/revoke")
            revoked = self.assert_row_exists(ApiToken, id=minted.id)
            assert revoked.revoked_at is not None
            self.bearer_http(minted.token).get("/api/v1/babies", expect_status=401)


class TestTokenAuthn(AuthTestCase):
    def test_list_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/tokens")

    def test_create_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("POST", "/api/v1/tokens", json={"name": "x"})


class TestTokenAuthz(AuthTestCase):
    def test_cross_family_bearer_isolation(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="tok-a@example.com",
            display_name="Token Parent A",
            family_name="Token Family A",
            baby_name="Token Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            minted = self.mint_named_token(name="agent-a")
            baby_b = self.seed_other_family_with_baby()
            self.logout()
            bearer = self.bearer_http(minted.token)
            self.assert_not_found(bearer, "GET", f"/api/v1/babies/{baby_b}")
            bearer.get(f"/api/v1/babies/{baby_a}")

    def test_agent_readonly_cannot_manage_tokens(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(bearer, "GET", "/api/v1/tokens")
            self.assert_forbidden(bearer, "POST", "/api/v1/tokens", json={"name": "x"})

    def test_agent_care_cannot_write_growth(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_care")
            bearer.post(f"/api/v1/babies/{baby_id}/events", json={"kind": "poop"})
            self.assert_forbidden(
                bearer,
                "POST",
                f"/api/v1/babies/{baby_id}/measurements",
                json={"weight_kg": 4.0},
            )


class TestTokenApi(AuthTestCase):
    def test_token_mint_list_revoke_and_bearer_auth(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            role_names = {
                row.name for row in self.http.get("/api/v1/tokens/roles").parse_list(RoleOut)
            }
            assert "agent_worker" in role_names
            assert "agent_care" in role_names
            assert "parent" in role_names
            body = self.mint_named_token(name="Care Agent", role_name="agent_worker")
            raw = body.token
            assert raw.startswith("tt_")
            assert body.name == "Care Agent"
            assert body.role_name == "agent_worker"
            assert body.revoked_at is None
            token_id = body.id
            row = self.assert_row_exists(ApiToken, id=token_id)
            assert row.token_hash == api_token_hasher.hash(raw)
            rows = self.http.get("/api/v1/tokens").parse_list(ApiTokenOut)
            assert len(rows) == 1
            assert not hasattr(rows[0], "token") or "token" not in rows[0].model_dump()
            assert rows[0].id == token_id
            self._assert_bearer_can_log_care(raw)
            revoked = self.http.post(f"/api/v1/tokens/{token_id}/revoke").parse(ApiTokenOut)
            assert revoked.revoked_at is not None
            self._assert_revoked_token_dead(raw)

    def test_token_rejects_unassignable_role(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            bogus = self.http.post(
                "/api/v1/tokens", json={"name": "x", "role_id": 999999}, expect_status=400
            )
            assert "Unknown role_id" in str(bogus.parse(ErrorBody).detail)
            plain = self.mint_named_token(name="full")
            assert plain.role_id is None
            raw = plain.token
            assert len(self.bearer_http(raw).get("/api/v1/tokens").parse_list(ApiTokenOut)) >= 1

    def test_revoke_unknown_token_is_404(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            self.http.post("/api/v1/tokens/999/revoke", expect_status=404)

    def _assert_bearer_can_log_care(self, raw: str) -> None:
        bearer = self.bearer_http(raw)
        assert bearer.get("/api/v1/auth/me").parse(UserOut).email == "parent@example.com"
        bearer.get("/api/v1/tokens", expect_status=403)
        baby_id = (
            bearer.post(
                "/api/v1/babies", json={"name": "Demo", "birth_date": date.today().isoformat()}
            )
            .parse(BabyOut)
            .id
        )
        bearer.post(f"/api/v1/babies/{baby_id}/events", json={"kind": "pee"})
        bearer.get("/api/v1/reminders", expect_status=403)

    def _assert_revoked_token_dead(self, raw: str) -> None:
        bare = self.bearer_http(raw)
        assert bare.get("/api/v1/auth/me").json() is None
        bare.get("/api/v1/babies", expect_status=401)
        self.http.post(
            "/api/v1/auth/login",
            json={
                "strategy": "password",
                "credentials": {
                    "email": "parent@example.com",
                    "password": self.default_password,
                },
            },
        )
        assert self.http.get("/api/v1/tokens").parse_list(ApiTokenOut) == []
        with_revoked = self.http.get("/api/v1/tokens?include_revoked=true").parse_list(ApiTokenOut)
        assert len(with_revoked) == 1
        assert with_revoked[0].revoked_at is not None

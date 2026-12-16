from datetime import date

from fastapi.testclient import TestClient

from tests.unit.base import ApiTestCase
from tummytime.models import ApiToken
from tummytime.security import api_token_hasher


class TestApiTokens(ApiTestCase):
    def test_token_mint_list_revoke_and_bearer_auth(self, tmp_path, monkeypatch) -> None:
        _client, _user = self.boot_registered(tmp_path, monkeypatch)
        role_names = {row["name"] for row in self.http.get("/api/tokens/roles").json()}
        assert "agent_worker" in role_names
        assert "agent_care" in role_names
        assert "parent" in role_names
        agent_role_id = next(
            r["id"]
            for r in self.http.get("/api/tokens/roles").json()
            if r["name"] == "agent_worker"
        )
        body = self.http.post(
            "/api/tokens", json={"name": "Care Agent", "role_id": agent_role_id}, expect_status=201
        ).json()
        raw = body["token"]
        assert raw.startswith("tt_")
        assert body["name"] == "Care Agent"
        assert body["role_id"] == agent_role_id
        assert body["role_name"] == "agent_worker"
        assert body["revoked_at"] is None
        token_id = body["id"]
        self._assert_token_hashed(token_id, raw)
        rows = self.http.get("/api/tokens").json()
        assert len(rows) == 1
        assert "token" not in rows[0]
        assert rows[0]["id"] == token_id
        self._assert_bearer_can_log_care(self.client, raw)
        revoked = self.http.post(f"/api/tokens/{token_id}/revoke")
        assert revoked.json()["revoked_at"] is not None
        self._assert_revoked_token_dead(self.client, raw)

    def test_token_rejects_unassignable_role_and_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        self.http_for(self.fresh_client()).get("/api/tokens", expect_status=401)
        bogus = self.http.post(
            "/api/tokens", json={"name": "x", "role_id": 999999}, expect_status=400
        )
        assert "Unknown role_id" in bogus.json()["detail"]
        plain = self.http.post("/api/tokens", json={"name": "full"}, expect_status=201)
        assert plain.json()["role_id"] is None
        raw = plain.json()["token"]
        assert (
            len(self.http.get("/api/tokens", headers={"Authorization": f"Bearer {raw}"}).json())
            >= 1
        )

    def test_revoke_unknown_token_is_404(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        self.http.post("/api/tokens/999/revoke", expect_status=404)

    def _assert_token_hashed(self, token_id: int, raw: str) -> None:
        from tummytime.db import database

        session = database.session()
        try:
            stored = session.get(ApiToken, token_id)
            assert stored is not None
            assert stored.token_hash == api_token_hasher.hash(raw)
            assert stored.token_hash != raw
        finally:
            session.close()

    def _assert_bearer_can_log_care(self, client: TestClient, raw: str) -> None:
        http = self.http_for(client)
        headers = {"Authorization": f"Bearer {raw}"}
        assert http.get("/api/auth/me", headers=headers).json()["email"] == "parent@example.com"
        http.get("/api/tokens", headers=headers, expect_status=403)
        baby_id = http.post(
            "/api/babies",
            headers=headers,
            json={"name": "Demo", "birth_date": date.today().isoformat()},
        ).json()["id"]
        http.post(
            f"/api/babies/{baby_id}/events",
            headers=headers,
            json={"kind": "pee"},
        )
        http.get("/api/reminders", headers=headers, expect_status=403)

    def _assert_revoked_token_dead(self, client: TestClient, raw: str) -> None:
        bare = self.http_for(TestClient(client.app))
        headers = {"Authorization": f"Bearer {raw}"}
        assert bare.get("/api/auth/me", headers=headers).json() is None
        bare.get("/api/babies", headers=headers, expect_status=401)
        self.http.post(
            "/api/auth/login",
            json={"email": "parent@example.com", "password": self.default_password},
        )
        assert self.http.get("/api/tokens").json() == []
        with_revoked = self.http.get("/api/tokens?include_revoked=true")
        assert len(with_revoked.json()) == 1
        assert with_revoked.json()[0]["revoked_at"] is not None

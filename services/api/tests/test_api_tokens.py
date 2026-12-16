from datetime import date

from fastapi.testclient import TestClient

from tests.helpers import ApiTestCase
from tummytime.models import ApiToken
from tummytime.security import api_token_hasher


class TestApiTokens(ApiTestCase):
    def test_token_mint_list_revoke_and_bearer_auth(self, tmp_path, monkeypatch) -> None:
        client, _user = self.boot_registered(tmp_path, monkeypatch)
        roles = client.get("/api/tokens/roles")
        assert roles.status_code == 200
        role_names = {row["name"] for row in roles.json()}
        assert "agent_worker" in role_names
        assert "agent_care" in role_names
        assert "parent" in role_names
        agent_role_id = next(r["id"] for r in roles.json() if r["name"] == "agent_worker")
        created = client.post("/api/tokens", json={"name": "Care Agent", "role_id": agent_role_id})
        assert created.status_code == 201, created.text
        body = created.json()
        raw = body["token"]
        assert raw.startswith("tt_")
        assert body["name"] == "Care Agent"
        assert body["role_id"] == agent_role_id
        assert body["role_name"] == "agent_worker"
        assert body["revoked_at"] is None
        token_id = body["id"]
        self._assert_token_hashed(token_id, raw)
        listed = client.get("/api/tokens")
        assert listed.status_code == 200
        rows = listed.json()
        assert len(rows) == 1
        assert "token" not in rows[0]
        assert rows[0]["id"] == token_id
        self._assert_bearer_can_log_care(client, raw)
        revoked = client.post(f"/api/tokens/{token_id}/revoke")
        assert revoked.status_code == 200
        assert revoked.json()["revoked_at"] is not None
        self._assert_revoked_token_dead(client, raw)

    def test_token_rejects_unassignable_role_and_requires_auth(self, tmp_path, monkeypatch) -> None:
        client, _user = self.boot_registered(tmp_path, monkeypatch)
        unauth = self.fresh_client()
        assert unauth.get("/api/tokens").status_code == 401
        bogus = client.post("/api/tokens", json={"name": "x", "role_id": 999999})
        assert bogus.status_code == 400
        assert "Unknown role_id" in bogus.json()["detail"]
        plain = client.post("/api/tokens", json={"name": "full"})
        assert plain.status_code == 201
        assert plain.json()["role_id"] is None
        raw = plain.json()["token"]
        listed = client.get("/api/tokens", headers={"Authorization": f"Bearer {raw}"})
        assert listed.status_code == 200
        assert len(listed.json()) >= 1

    def test_revoke_unknown_token_is_404(self, tmp_path, monkeypatch) -> None:
        client, _user = self.boot_registered(tmp_path, monkeypatch)
        missing = client.post("/api/tokens/999/revoke")
        assert missing.status_code == 404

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
        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {raw}"})
        assert me.status_code == 200
        assert me.json()["email"] == "parent@example.com"
        forbidden = client.get("/api/tokens", headers={"Authorization": f"Bearer {raw}"})
        assert forbidden.status_code == 403
        baby = client.post(
            "/api/babies",
            headers={"Authorization": f"Bearer {raw}"},
            json={"name": "Demo", "birth_date": date.today().isoformat()},
        )
        assert baby.status_code == 200, baby.text
        baby_id = baby.json()["id"]
        event = client.post(
            f"/api/babies/{baby_id}/events",
            headers={"Authorization": f"Bearer {raw}"},
            json={"kind": "pee"},
        )
        assert event.status_code == 200, event.text
        reminders = client.get("/api/reminders", headers={"Authorization": f"Bearer {raw}"})
        assert reminders.status_code == 403

    def _assert_revoked_token_dead(self, client: TestClient, raw: str) -> None:
        bare = TestClient(client.app)
        dead_me = bare.get("/api/auth/me", headers={"Authorization": f"Bearer {raw}"})
        assert dead_me.status_code == 200
        assert dead_me.json() is None
        dead = bare.get("/api/babies", headers={"Authorization": f"Bearer {raw}"})
        assert dead.status_code == 401
        login = client.post(
            "/api/auth/login",
            json={"email": "parent@example.com", "password": self.default_password},
        )
        assert login.status_code == 200
        active = client.get("/api/tokens")
        assert active.json() == []
        with_revoked = client.get("/api/tokens?include_revoked=true")
        assert len(with_revoked.json()) == 1
        assert with_revoked.json()[0]["revoked_at"] is not None

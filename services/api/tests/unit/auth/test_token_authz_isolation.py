from datetime import date

from tests.unit.base import AdditionalFamilySeeder, ApiTestCase, SessionLogin


class TestTokenAuthzIsolation(ApiTestCase):
    def test_cross_family_bearer_isolation(self, tmp_path, monkeypatch) -> None:
        """Family A's token cannot read Family B's babies; token mgmt is per-user."""
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent(
            client=self.client,
            email="a@example.com",
            password="password1234",
            display_name="Parent A",
            family_name="Family A",
        )
        baby_a_id = self.http.post(
            "/api/babies", json={"name": "Baby A", "birth_date": date.today().isoformat()}
        ).json()["id"]
        mint = self.http.post("/api/tokens", json={"name": "agent-a"}, expect_status=201)
        raw_a = mint.json()["token"]
        token_a_id = mint.json()["id"]
        self.client.post("/api/auth/logout")
        self.client.cookies.clear()
        AdditionalFamilySeeder().seed(
            email="b@example.com",
            password="password1234",
            display_name="Parent B",
            family_name="Family B",
        )
        SessionLogin().login(self.client, email="b@example.com", password="password1234")
        baby_b_id = self.http.post(
            "/api/babies", json={"name": "Baby B", "birth_date": date.today().isoformat()}
        ).json()["id"]
        self.client.cookies.clear()
        bearer = {"Authorization": f"Bearer {raw_a}"}
        self.http.get(f"/api/babies/{baby_b_id}", headers=bearer, expect_status=404)
        self.http.get(f"/api/babies/{baby_a_id}", headers=bearer)
        self.http.post(
            "/api/auth/login", json={"email": "b@example.com", "password": "password1234"}
        )
        assert self.http.get("/api/tokens").json() == []
        self.http.post(f"/api/tokens/{token_a_id}/revoke", expect_status=404)

    def test_agent_care_cannot_write_growth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent(
            client=self.client,
            email="parent@example.com",
            password="password1234",
            display_name="Parent",
            family_name="Example",
        )
        roles = self.http.get("/api/tokens/roles").json()
        care_id = next(r["id"] for r in roles if r["name"] == "agent_care")
        raw = self.http.post(
            "/api/tokens", json={"name": "care-only", "role_id": care_id}, expect_status=201
        ).json()["token"]
        baby_id = self.http.post(
            "/api/babies", json={"name": "Demo", "birth_date": date.today().isoformat()}
        ).json()["id"]
        bearer = {"Authorization": f"Bearer {raw}"}
        self.http.post(
            f"/api/babies/{baby_id}/events",
            headers=bearer,
            json={"kind": "poop"},
        )
        self.http.post(
            f"/api/babies/{baby_id}/measurements",
            headers=bearer,
            json={"weight_kg": 4.0},
            expect_status=403,
        )

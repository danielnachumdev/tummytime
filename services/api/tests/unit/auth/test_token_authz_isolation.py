from tests.unit.auth.base import AuthTestCase


class TestTokenAuthzIsolation(AuthTestCase):
    def test_cross_family_bearer_isolation(self, tmp_path, monkeypatch) -> None:
        """Family A's token cannot read Family B's babies; token mgmt is per-user."""
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="a@example.com",
            display_name="Parent A",
            family_name="Family A",
            baby_name="Baby A",
        ) as fam:
            baby_a_id = fam.baby_id
            assert baby_a_id is not None
            mint = self.mint_named_token(name="agent-a")
            raw_a = mint["token"]
            token_a_id = mint["id"]
            baby_b_id = self.seed_other_family_with_baby()
            self.logout()
            bearer = self.bearer_http(raw_a)
            bearer.get(f"/api/babies/{baby_b_id}", expect_status=404)
            bearer.get(f"/api/babies/{baby_a_id}")
            self.http.post(
                "/api/auth/login",
                json={"email": "b@example.com", "password": self.default_password},
            )
            assert self.http.get("/api/tokens").json() == []
            self.http.post(f"/api/tokens/{token_a_id}/revoke", expect_status=404)

    def test_agent_care_cannot_write_growth(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            raw = self.mint_named_token(name="care-only", role_name="agent_care")["token"]
            bearer = self.bearer_http(raw)
            bearer.post(f"/api/babies/{baby_id}/events", json={"kind": "poop"})
            bearer.post(
                f"/api/babies/{baby_id}/measurements", json={"weight_kg": 4.0}, expect_status=403
            )

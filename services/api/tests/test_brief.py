"""Baby today-brief endpoint tests (fictional demo data only)."""

from tests.helpers import ApiTestCase


class TestBrief(ApiTestCase):
    def test_brief_includes_recent_events_and_reminders(self, tmp_path, monkeypatch) -> None:
        client, _user, baby_id = self.boot_registered_with_baby(tmp_path, monkeypatch)
        for kind in ("feed_left", "pee", "sleep"):
            body: dict = {"kind": kind}
            if kind == "sleep":
                body["duration_seconds"] = 1800
            res = client.post(f"/api/babies/{baby_id}/events", json=body)
            assert res.status_code == 200, res.text
        brief = client.get(f"/api/babies/{baby_id}/brief")
        assert brief.status_code == 200, brief.text
        data = brief.json()
        assert data["baby_id"] == baby_id
        assert data["baby_name"] == "Demo Baby"
        assert data["age_days"] >= 0
        assert data["as_of"]
        assert data["hours_since"]["feed_left"] is not None
        assert data["hours_since"]["pee"] is not None
        assert len(data["recent_events"]) == 3
        assert data["recent_events"][0]["reporter_display_name"]
        assert data["reminders"] is not None
        kinds = {r["kind"] for r in data["reminders"]}
        assert "feed_gap" in kinds

    def test_brief_agent_care_omits_reminders(self, tmp_path, monkeypatch) -> None:
        client, _user, baby_id = self.boot_registered_with_baby(tmp_path, monkeypatch)
        client.post(f"/api/babies/{baby_id}/events", json={"kind": "poop"})
        roles = client.get("/api/tokens/roles")
        care_role_id = next(r["id"] for r in roles.json() if r["name"] == "agent_care")
        raw = self.mint_api_token(client, name="Care Bot", role_id=care_role_id)
        client.post("/api/auth/logout")
        brief = client.get(
            f"/api/babies/{baby_id}/brief", headers={"Authorization": f"Bearer {raw}"}
        )
        assert brief.status_code == 200, brief.text
        data = brief.json()
        assert data["reminders"] is None
        assert len(data["recent_events"]) >= 1

    def test_brief_requires_auth(self, tmp_path, monkeypatch) -> None:
        client, _user, baby_id = self.boot_registered_with_baby(tmp_path, monkeypatch)
        client.post("/api/auth/logout")
        res = client.get(f"/api/babies/{baby_id}/brief")
        assert res.status_code in (401, 403)

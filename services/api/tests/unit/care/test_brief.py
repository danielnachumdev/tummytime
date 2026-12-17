"""Baby today-brief endpoint tests (fictional demo data only)."""

from tests.unit.care.base import CareTestCase
from tummytime.schemas import BabyBriefOut, RoleOut


class TestBrief(CareTestCase):
    def test_brief_includes_recent_events_and_reminders(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            for kind in ("feed_left", "pee", "sleep"):
                fields = {"duration_seconds": 1800} if kind == "sleep" else {}
                self.log_care_event(baby_id, kind, **fields)
            data = self.http.get(f"/api/babies/{baby_id}/brief").parse(BabyBriefOut)
            assert data.baby_id == baby_id
            assert data.baby_name == "Demo Baby"
            assert data.age_days >= 0
            assert data.as_of
            assert data.hours_since["feed_left"] is not None
            assert data.hours_since["pee"] is not None
            assert len(data.recent_events) == 3
            assert data.recent_events[0].reporter_display_name
            assert data.reminders is not None
            kinds = {r.kind for r in data.reminders}
            assert "feed_gap" in kinds

    def test_brief_agent_care_omits_reminders(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.log_care_event(baby_id, "poop")
            roles = self.http.get("/api/tokens/roles").parse_list(RoleOut)
            care_role_id = next(r.id for r in roles if r.name == "agent_care")
            raw = self.mint_api_token(name="Care Bot", role_id=care_role_id)
            self.logout()
            data = self.bearer_http(raw).get(f"/api/babies/{baby_id}/brief").parse(BabyBriefOut)
            assert data.reminders is None
            assert len(data.recent_events) >= 1

    def test_brief_requires_auth(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.logout()
            res = self.http.get(f"/api/babies/{baby_id}/brief", expect_status=None)
            assert res.status in (401, 403)

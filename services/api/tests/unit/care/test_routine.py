"""Daily routine / סדר יום checklist API tests (fictional demo data only)."""

from datetime import date, timedelta

from tests.unit.base import ApiTestCase


class TestRoutine(ApiTestCase):
    def test_routine_today_filters_by_age(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent(self.client)
        newborn = self.http.post(
            "/api/babies",
            json={"name": "Demo Newborn", "birth_date": date.today().isoformat(), "sex": "female"},
        ).json()
        newborn_id = newborn["id"]
        toddler = self.http.post(
            "/api/babies",
            json={
                "name": "Demo Toddler",
                "birth_date": (date.today() - timedelta(days=600)).isoformat(),
                "sex": "male",
            },
        ).json()
        toddler_id = toddler["id"]
        nb_data = self.http.get(f"/api/babies/{newborn_id}/routine/today?locale=en").json()
        assert nb_data["baby_id"] == newborn_id
        assert nb_data["age_days"] == 0
        assert nb_data["age_band"] == "0_3"
        assert nb_data["local_date"] == date.today().isoformat()
        assert 5 <= nb_data["total_count"] <= 12
        nb_keys = {item["key"] for item in nb_data["items"]}
        assert "tummy_time_supervised" in nb_keys
        assert "share_books" in nb_keys
        assert "ball_kick_roll" not in nb_keys
        assert all(item["checked"] is False for item in nb_data["items"])
        assert any(item["media"] for item in nb_data["items"])
        td_data = self.http.get(f"/api/babies/{toddler_id}/routine/today?locale=he").json()
        assert td_data["age_band"] == "18_24"
        assert 5 <= td_data["total_count"] <= 12
        td_keys = {item["key"] for item in td_data["items"]}
        assert "active_play_outdoors" in td_keys
        assert "special_playtime" in td_keys
        he_title = next(i["title"] for i in td_data["items"] if i["key"] == "share_books")
        en = self.http.get(f"/api/babies/{toddler_id}/routine/today?locale=en").json()
        en_title = next(i["title"] for i in en["items"] if i["key"] == "share_books")
        assert he_title != en_title

    def test_routine_check_persists_for_family_day(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent(self.client)
        baby_id = self.http.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        ).json()["id"]
        today = self.http.get(f"/api/babies/{baby_id}/routine/today").json()
        key = today["items"][0]["key"]
        checked = self.http.post(
            f"/api/babies/{baby_id}/routine/today/{key}/check", json={"checked": True}
        ).json()
        assert checked["key"] == key
        assert checked["checked"] is True
        again = self.http.get(f"/api/babies/{baby_id}/routine/today").json()
        item = next(i for i in again["items"] if i["key"] == key)
        assert item["checked"] is True
        assert again["checked_count"] >= 1
        unchecked = self.http.post(
            f"/api/babies/{baby_id}/routine/today/{key}/check", json={"checked": False}
        ).json()
        assert unchecked["checked"] is False
        final = self.http.get(f"/api/babies/{baby_id}/routine/today").json()
        item = next(i for i in final["items"] if i["key"] == key)
        assert item["checked"] is False

    def test_routine_check_rejects_out_of_band_item(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent(self.client)
        baby_id = self.http.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        ).json()["id"]
        self.http.post(
            f"/api/babies/{baby_id}/routine/today/ball_kick_roll/check",
            json={"checked": True},
            expect_status=404,
        )

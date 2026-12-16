from tests.unit.base import AdditionalFamilySeeder, ApiTestCase, SessionLogin


class TestMeasurementUpdateDelete(ApiTestCase):
    def test_update_and_delete_measurement(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(client, email="parent@example.com", family_name="Example Family")
        baby_id = self.create_baby(client)
        mid = self.http.post(
            f"/api/babies/{baby_id}/measurements",
            json={
                "weight_kg": 4.0,
                "height_cm": 52.0,
                "recorded_at": "2026-03-01T10:00:00Z",
                "notes": "checkup",
            },
        ).json()["id"]
        body = self.http.patch(
            f"/api/babies/{baby_id}/measurements/{mid}",
            json={
                "weight_kg": 4.2,
                "height_cm": 53.0,
                "recorded_at": "2026-03-02T11:15:00Z",
                "notes": "follow-up",
            },
        ).json()
        assert body["weight_kg"] == 4.2
        assert body["height_cm"] == 53.0
        assert body["notes"] == "follow-up"
        assert body["recorded_at"].startswith("2026-03-02T11:15:00")
        assert body["weight_percentile"] is not None
        rows = self.http.get(f"/api/babies/{baby_id}/measurements").json()
        assert len(rows) == 1
        assert rows[0]["weight_kg"] == 4.2
        deleted = self.http.delete(f"/api/babies/{baby_id}/measurements/{mid}").json()
        assert deleted == {"status": "ok"}
        after = self.http.get(f"/api/babies/{baby_id}/measurements").json()
        assert after == []
        self.http.delete(f"/api/babies/{baby_id}/measurements/{mid}", expect_status=404)

    def test_create_measurement_date_only_stores_noon_utc(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(client, email="parent@example.com", family_name="Example Family")
        baby_id = self.create_baby(client)
        created = self.http.post(
            f"/api/babies/{baby_id}/measurements",
            json={"weight_kg": 4.0, "recorded_at": "2026-03-15"},
        ).json()
        assert created["recorded_at"].startswith("2026-03-15T12:00:00")

    def test_update_measurement_date_only_and_explicit_time(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(client, email="parent@example.com", family_name="Example Family")
        baby_id = self.create_baby(client)
        mid = self.http.post(
            f"/api/babies/{baby_id}/measurements",
            json={"weight_kg": 4.0, "recorded_at": "2026-03-01T10:00:00Z"},
        ).json()["id"]
        date_only = self.http.patch(
            f"/api/babies/{baby_id}/measurements/{mid}", json={"recorded_at": "2026-04-02"}
        ).json()
        assert date_only["recorded_at"].startswith("2026-04-02T12:00:00")
        with_time = self.http.patch(
            f"/api/babies/{baby_id}/measurements/{mid}",
            json={"recorded_at": "2026-04-02T18:45:00Z"},
        ).json()
        assert with_time["recorded_at"].startswith("2026-04-02T18:45:00")

    def test_update_measurement_rejects_empty_weight_and_height(
        self, tmp_path, monkeypatch
    ) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(client, email="parent@example.com", family_name="Example Family")
        baby_id = self.create_baby(client)
        mid = self.http.post(f"/api/babies/{baby_id}/measurements", json={"weight_kg": 3.8}).json()[
            "id"
        ]
        bad = self.http.patch(
            f"/api/babies/{baby_id}/measurements/{mid}",
            json={"weight_kg": None, "height_cm": None},
            expect_status=400,
        )
        assert "weight_kg" in bad.json()["detail"]

    def test_measurement_update_delete_cross_family_isolation(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(
            client, email="a@example.com", family_name="Family A", display_name="Parent A"
        )
        baby_a = self.create_baby(client, name="Baby A")
        mid = self.http.post(
            f"/api/babies/{baby_a}/measurements", json={"weight_kg": 3.5, "height_cm": 50.0}
        ).json()["id"]
        self.http.post("/api/auth/logout")
        client.cookies.clear()
        AdditionalFamilySeeder().seed(
            email="b@example.com",
            password="password1234",
            display_name="Parent B",
            family_name="Family B",
        )
        SessionLogin().login(client, email="b@example.com", password="password1234")
        baby_b = self.create_baby(client, name="Baby B")
        self.http.patch(
            f"/api/babies/{baby_b}/measurements/{mid}", json={"weight_kg": 9.9}, expect_status=404
        )
        self.http.patch(
            f"/api/babies/{baby_a}/measurements/{mid}", json={"weight_kg": 9.9}, expect_status=404
        )
        self.http.delete(f"/api/babies/{baby_a}/measurements/{mid}", expect_status=404)
        self.http.post("/api/auth/logout")
        client.cookies.clear()
        SessionLogin().login(client, email="a@example.com", password="password1234")
        listed = self.http.get(f"/api/babies/{baby_a}/measurements").json()
        assert len(listed) == 1
        assert listed[0]["weight_kg"] == 3.5

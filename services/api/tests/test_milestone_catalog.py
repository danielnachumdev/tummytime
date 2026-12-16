from tests.helpers import ApiTestCase
from tummytime.tips_seed import MILESTONE_CATALOG

LEGACY_KEYS = {"smiles", "holds_head", "rolls", "sits_supported", "babbles"}


class TestMilestoneCatalog(ApiTestCase):
    def test_milestone_catalog_keeps_legacy_keys(self) -> None:
        keys = {row["key"] for row in MILESTONE_CATALOG}
        assert LEGACY_KEYS <= keys

    def test_milestone_catalog_is_long_horizon(self) -> None:
        assert len(MILESTONE_CATALOG) >= 40
        assert max(row["typical_days_to"] for row in MILESTONE_CATALOG) >= 900
        categories = {row["category"] for row in MILESTONE_CATALOG}
        assert {"motor", "language", "food", "social"} <= categories

    def test_milestone_catalog_keys_unique_and_windows_valid(self) -> None:
        keys = [row["key"] for row in MILESTONE_CATALOG]
        assert len(keys) == len(set(keys))
        for row in MILESTONE_CATALOG:
            assert row["typical_days_from"] <= row["typical_days_to"]
            assert row["typical_days_from"] >= 0
            assert row["category"] in {"motor", "language", "food", "social"}

    def test_milestone_catalog_endpoint(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        res = client.get("/api/milestone-catalog")
        assert res.status_code == 200
        body = res.json()
        assert len(body) == len(MILESTONE_CATALOG)
        assert all("category" in item for item in body)

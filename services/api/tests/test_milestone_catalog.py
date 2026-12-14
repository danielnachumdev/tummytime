from fastapi.testclient import TestClient

from tummytime.main import create_app
from tummytime.tips_seed import MILESTONE_CATALOG

LEGACY_KEYS = {"smiles", "holds_head", "rolls", "sits_supported", "babbles"}


def test_milestone_catalog_keeps_legacy_keys() -> None:
    keys = {row["key"] for row in MILESTONE_CATALOG}
    assert LEGACY_KEYS <= keys


def test_milestone_catalog_is_long_horizon() -> None:
    assert len(MILESTONE_CATALOG) >= 40
    assert max(row["typical_days_to"] for row in MILESTONE_CATALOG) >= 900
    categories = {row["category"] for row in MILESTONE_CATALOG}
    assert {"motor", "language", "food", "social"} <= categories


def test_milestone_catalog_keys_unique_and_windows_valid() -> None:
    keys = [row["key"] for row in MILESTONE_CATALOG]
    assert len(keys) == len(set(keys))
    for row in MILESTONE_CATALOG:
        assert row["typical_days_from"] <= row["typical_days_to"]
        assert row["typical_days_from"] >= 0
        assert row["category"] in {"motor", "language", "food", "social"}


def test_milestone_catalog_endpoint() -> None:
    client = TestClient(create_app())
    res = client.get("/api/milestone-catalog")
    assert res.status_code == 200
    body = res.json()
    assert len(body) == len(MILESTONE_CATALOG)
    assert all("category" in item for item in body)

"""Milestone / memory catalogs — Authn / Api layers."""

from __future__ import annotations

from tests.unit.babies.base import BabiesTestCase
from tummytime.schemas import CatalogMilestoneOut
from tummytime.seed.tips.memory_catalog import MEMORY_CATALOG
from tummytime.seed.tips.milestone_catalog import MILESTONE_CATALOG

MEMORY_CATEGORIES = {"arrival", "people", "outings", "everyday", "celebrations", "firsts_home"}
LEGACY_KEYS = {"smiles", "holds_head", "rolls", "sits_supported", "babbles"}


class TestCatalogAuthn(BabiesTestCase):
    def test_catalog_endpoints_are_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("GET", "/api/v1/milestone-catalog")
        self.assert_public("GET", "/api/v1/memory-catalog")


class TestCatalogApi(BabiesTestCase):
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
        self.boot_client(tmp_path, monkeypatch)
        body = self.http.get("/api/v1/milestone-catalog").json()
        assert len(body) == len(MILESTONE_CATALOG)
        assert all("category" in item for item in body)

    def test_memory_catalog_keys_unique_and_windows_valid(self) -> None:
        keys = [row["key"] for row in MEMORY_CATALOG]
        assert len(keys) == len(set(keys))
        assert len(MEMORY_CATALOG) >= 35
        for row in MEMORY_CATALOG:
            assert row["typical_days_from"] <= row["typical_days_to"]
            assert row["typical_days_from"] >= 0
            assert row["category"] in MEMORY_CATEGORIES

    def test_memory_keys_do_not_overlap_milestone_keys(self) -> None:
        memory_keys = {row["key"] for row in MEMORY_CATALOG}
        milestone_keys = {row["key"] for row in MILESTONE_CATALOG}
        assert memory_keys.isdisjoint(milestone_keys)

    def test_memory_catalog_endpoint(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        body = self.http.get("/api/v1/memory-catalog").parse_list(CatalogMilestoneOut)
        assert len(body) == len(MEMORY_CATALOG)
        assert all(item.category for item in body)

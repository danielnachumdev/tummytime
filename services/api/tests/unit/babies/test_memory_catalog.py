from datetime import date

from tests.unit.babies.base import BabiesTestCase
from tummytime.schemas import CatalogMilestoneOut, MilestoneCreate, MilestoneOut
from tummytime.tips_seed import MEMORY_CATALOG, MILESTONE_CATALOG

MEMORY_CATEGORIES = {"arrival", "people", "outings", "everyday", "celebrations", "firsts_home"}


class TestMemoryCatalog(BabiesTestCase):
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
        body = self.http.get("/api/memory-catalog").parse_list(CatalogMilestoneOut)
        assert len(body) == len(MEMORY_CATALOG)
        assert all(item.category for item in body)


class TestMilestoneKind(BabiesTestCase):
    def test_create_memory_from_catalog(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            row = self.http.post(
                f"/api/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="My first photo",
                    catalog_key="first_photo",
                    achieved_at=date(2026, 1, 2),
                ),
            ).parse(MilestoneOut)
            assert row.kind == "memory"
            assert row.catalog_key == "first_photo"
            assert row.title == "My first photo"

    def test_create_custom_memory_with_kind(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            row = self.http.post(
                f"/api/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="Meeting aunt Maya",
                    kind="memory",
                    achieved_at=date(2026, 1, 5),
                    notes="demo note",
                ),
            ).parse(MilestoneOut)
            assert row.kind == "memory"
            assert row.catalog_key is None
            assert row.title == "Meeting aunt Maya"

    def test_list_filter_by_kind(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(
                f"/api/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="Social smile",
                    catalog_key="smiles",
                    achieved_at=date(2026, 1, 10),
                ),
            )
            self.http.post(
                f"/api/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="Kiss from mom",
                    catalog_key="kiss_from_mom",
                    achieved_at=date(2026, 1, 3),
                ),
            )
            all_rows = self.http.get(f"/api/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            memories = self.http.get(
                f"/api/babies/{baby_id}/milestones", params={"kind": "memory"}
            ).parse_list(MilestoneOut)
            developmental = self.http.get(
                f"/api/babies/{baby_id}/milestones", params={"kind": "developmental"}
            ).parse_list(MilestoneOut)
            assert len(all_rows) >= 2
            assert all(r.kind == "memory" for r in memories)
            assert all(r.kind == "developmental" for r in developmental)
            assert {r.catalog_key for r in memories} == {"kiss_from_mom"}
            assert {r.catalog_key for r in developmental} == {"smiles"}

    def test_kind_catalog_mismatch_rejected(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(
                f"/api/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="My first photo",
                    catalog_key="first_photo",
                    kind="developmental",
                ),
                expect_status=400,
            )

    def test_default_kind_is_developmental(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            row = self.create_milestone(baby_id, title="Custom first", achieved_at="2026-01-01")
            assert row.kind == "developmental"

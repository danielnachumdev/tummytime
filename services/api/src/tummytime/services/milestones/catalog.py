from ...schemas import CatalogMilestoneOut, MilestoneKind
from ...seed.tips.memory_catalog import MEMORY_CATALOG
from ...seed.tips.milestone_catalog import MILESTONE_CATALOG


class MilestoneCatalog:
    @staticmethod
    def milestone_catalog() -> list[CatalogMilestoneOut]:
        return [CatalogMilestoneOut(**row) for row in MILESTONE_CATALOG]

    @staticmethod
    def memory_catalog() -> list[CatalogMilestoneOut]:
        return [CatalogMilestoneOut(**row) for row in MEMORY_CATALOG]

    @staticmethod
    def resolve_row(catalog_key: str | None) -> tuple[dict | None, MilestoneKind | None]:
        if not catalog_key:
            return None, None
        for row in MEMORY_CATALOG:
            if row["key"] == catalog_key:
                return row, "memory"
        for row in MILESTONE_CATALOG:
            if row["key"] == catalog_key:
                return row, "developmental"
        return None, None

    @classmethod
    def resolve_kind(
        cls, body_kind: MilestoneKind | None, catalog_key: str | None
    ) -> MilestoneKind:
        if body_kind is not None:
            return body_kind
        _row, catalog_kind = cls.resolve_row(catalog_key)
        if catalog_kind is not None:
            return catalog_kind
        return "developmental"

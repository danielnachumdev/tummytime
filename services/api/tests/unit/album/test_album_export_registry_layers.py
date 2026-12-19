"""Album export strategy registry — Api layer."""

import pytest

from tummytime.integrations.album_export.album_export import (
    AlbumExportRegistry,
    AlbumExportRequest,
    AlbumExportStrategy,
    FileAlbumExport,
    OnlineAlbumExport,
)
from tummytime.integrations.album_export.catalog import AlbumExportCatalog


class _StubStrategy(AlbumExportStrategy):
    def __init__(self, type_id: str) -> None:
        self._type_id = type_id

    @property
    def type_id(self) -> str:
        return self._type_id

    def export(self, request: AlbumExportRequest) -> FileAlbumExport:
        raise NotImplementedError


class TestAlbumExportRegistryApi:
    def test_default_catalog_registers_epb_and_lupa_mcp(self) -> None:
        registry = AlbumExportCatalog.default()
        assert registry.type_ids() == ["epb", "lupa_mcp"]
        catalog = registry.catalog()
        assert {row["type_id"] for row in catalog} == {"epb", "lupa_mcp"}
        epb = next(row for row in catalog if row["type_id"] == "epb")
        mcp = next(row for row in catalog if row["type_id"] == "lupa_mcp")
        assert epb["kind"] == "file"
        assert epb["requires_lupa_oauth"] is False
        assert mcp["kind"] == "online"
        assert mcp["requires_lupa_oauth"] is True

    def test_get_unknown_raises(self) -> None:
        registry = AlbumExportRegistry()
        registry.register(_StubStrategy("epb"))
        with pytest.raises(KeyError, match="unknown album export type"):
            registry.get("missing")

    def test_duplicate_register_raises(self) -> None:
        registry = AlbumExportRegistry()
        registry.register(_StubStrategy("epb"))
        with pytest.raises(ValueError, match="duplicate"):
            registry.register(_StubStrategy("epb"))

    def test_outcome_types(self) -> None:
        assert FileAlbumExport.__name__ == "FileAlbumExport"
        assert OnlineAlbumExport.__name__ == "OnlineAlbumExport"
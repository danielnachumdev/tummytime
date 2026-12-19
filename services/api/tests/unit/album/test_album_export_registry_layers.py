"""Album export strategy registry — Api layer."""

import pytest

from tests.unit.album.base import AlbumTestCase
from tummytime.schemas import AlbumExportOptionOut
from tummytime.services.album_export.album_export import (
    AlbumExportRegistry,
    AlbumExportRequest,
    AlbumExportStrategy,
    FileAlbumExport,
    OnlineAlbumExport,
)
from tummytime.services.album_export.catalog import AlbumExportCatalog


class _StubStrategy(AlbumExportStrategy):
    def __init__(self, type_id: str) -> None:
        self._type_id = type_id

    @property
    def type_id(self) -> str:
        return self._type_id

    def export(self, request: AlbumExportRequest) -> FileAlbumExport:
        raise NotImplementedError


class TestAlbumExportRegistryApi:
    def test_default_catalog_registers_share_epb_and_lupa_mcp(self) -> None:
        registry = AlbumExportCatalog.default()
        assert registry.type_ids() == ["share", "epb", "lupa_mcp"]
        catalog = registry.catalog()
        assert [row["type_id"] for row in catalog] == ["share", "epb", "lupa_mcp"]
        share = next(row for row in catalog if row["type_id"] == "share")
        epb = next(row for row in catalog if row["type_id"] == "epb")
        mcp = next(row for row in catalog if row["type_id"] == "lupa_mcp")
        assert share["kind"] == "share"
        assert share["requires_pages"] is False
        assert share["requires_lupa_oauth"] is False
        assert epb["kind"] == "file"
        assert epb["requires_lupa_oauth"] is False
        assert epb["requires_pages"] is True
        assert mcp["kind"] == "online"
        assert mcp["requires_lupa_oauth"] is True
        assert mcp["requires_pages"] is True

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


class TestAlbumExportOptionsAuthn(AlbumTestCase):
    def test_export_options_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/album/export-options")


class TestAlbumExportOptionsApi(AlbumTestCase):
    def test_export_options_reports_share_epb_and_lupa_mcp(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            rows = self.http.get(f"/api/v1/babies/{baby_id}/album/export-options").parse_list(
                AlbumExportOptionOut
            )
            assert [row.type_id for row in rows] == ["share", "epb", "lupa_mcp"]
            assert rows[0].kind == "share"
            assert rows[1].requires_pages is True
            assert rows[2].requires_lupa_oauth is True

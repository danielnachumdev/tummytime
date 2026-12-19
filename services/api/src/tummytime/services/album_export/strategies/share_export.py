"""Share-link album delivery option (managed on album share routes)."""

from ..album_export import AlbumCatalogStrategy

TYPE_ID = "share"


class ShareAlbumExportStrategy(AlbumCatalogStrategy):
    """Catalog entry for share links. Share CRUD stays on album share routes."""

    @property
    def type_id(self) -> str:
        return TYPE_ID

    def catalog_entry(self) -> dict:
        return {
            "type_id": TYPE_ID,
            "label": "Share",
            "kind": "share",
            "requires_lupa_oauth": False,
            "requires_pages": False,
        }

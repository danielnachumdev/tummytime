"""Default album-export registry wiring."""

from .album_export import AlbumExportRegistry
from .strategies.epb_export import EpbExportStrategy
from .strategies.lupa_mcp_export import LupaMcpExportStrategy
from .strategies.share_export import ShareAlbumExportStrategy


class AlbumExportCatalog:
    """Default registry — add a strategy module + register here."""

    @staticmethod
    def default() -> AlbumExportRegistry:
        registry = AlbumExportRegistry()
        registry.register(ShareAlbumExportStrategy())
        registry.register(EpbExportStrategy())
        registry.register(LupaMcpExportStrategy())
        return registry

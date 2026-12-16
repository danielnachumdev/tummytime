"""Default album-export registry wiring."""

from tummytime.album_export.album_export import AlbumExportRegistry
from tummytime.album_export.strategies.epb_export import EpbExportStrategy
from tummytime.album_export.strategies.lupa_mcp_export import LupaMcpExportStrategy


class AlbumExportCatalog:
    """Default registry — add a strategy module + register here."""

    @staticmethod
    def default() -> AlbumExportRegistry:
        registry = AlbumExportRegistry()
        registry.register(EpbExportStrategy())
        registry.register(LupaMcpExportStrategy())
        return registry

"""Lupa MCP online album export strategy."""

from ....integrations.lupa.mcp import LupaMcpService
from ..album_export import (
    AlbumExportRequest,
    AlbumExportStrategy,
    OnlineAlbumExport,
)

TYPE_ID = "lupa_mcp"


class LupaMcpExportStrategy(AlbumExportStrategy):
    """Create a Lupa online album via official MCP (OAuth + start/upload/finish)."""

    @property
    def type_id(self) -> str:
        return TYPE_ID

    def catalog_entry(self) -> dict:
        return {
            "type_id": TYPE_ID,
            "label": "Lupa online",
            "kind": "online",
            "requires_lupa_oauth": True,
            "requires_pages": True,
        }

    def export(self, request: AlbumExportRequest) -> OnlineAlbumExport:
        payload = LupaMcpService(request.db).export_album_online(
            request.user_id,
            baby_id=request.baby_id,
            baby_name=request.baby_name,
        )
        return OnlineAlbumExport(payload=payload)

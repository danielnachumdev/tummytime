"""Create a Lupa online album, upload milestone photos, and finish the book."""

from pathlib import Path
from typing import Any

from ....config import get_settings
from ....gateways.lupa_mcp import LupaMcpError, LupaMcpGateway
from ....gateways.milestones import MilestoneGateway
from .format_picker import LupaFormatPicker
from .photo_upload import LocalImage, LupaPhotoUploader
from .tool_payload import LupaToolPayload

DEFAULT_PHOTOS_MIN = 24


class LupaAlbumExporter:
    """Online album workflow over MCP tools and the ticket upload API."""

    def __init__(self, milestones: MilestoneGateway) -> None:
        self._milestones = milestones
        self._payload = LupaToolPayload()
        self._formats = LupaFormatPicker(self._payload)
        self._uploader = LupaPhotoUploader()

    def export(
        self,
        client: LupaMcpGateway,
        *,
        baby_id: int,
        baby_name: str,
        format_hint: str = "classic",
    ) -> dict[str, Any]:
        images = self._require_images(baby_id)
        name = self._album_name(baby_name)
        started = self._start_album(client)
        album, ticket = self._album_ticket(started)
        self._require_photo_count(images, started)
        ticket, stats = self._upload(client, album, ticket, images, name)
        self._wait_for_upload(client, album)
        finish_result = self._finish_album(
            client,
            album=album,
            name=name,
            format_hint=format_hint,
            photo_count=stats.uploaded,
            started=started if isinstance(started, dict) else {},
        )
        return self._result(client, album, name, images, stats, started, finish_result)

    def milestone_images(self, baby_id: int) -> list[LocalImage]:
        root = Path(get_settings().media_local_root)
        images: list[LocalImage] = []
        for milestone in self._milestones.list_achieved_chronological(baby_id):
            images.extend(self._images_for_milestone(milestone, root))
        return images

    def _require_images(self, baby_id: int) -> list[LocalImage]:
        images = self.milestone_images(baby_id)
        if not images:
            raise LupaMcpError("No milestone photos to upload — add images first")
        if len(images) < DEFAULT_PHOTOS_MIN:
            raise LupaMcpError(f"This export path requires at least {DEFAULT_PHOTOS_MIN} images")
        return images

    def _require_photo_count(self, images: list[LocalImage], started: Any) -> None:
        photos_min = DEFAULT_PHOTOS_MIN
        rules = started.get("book_rules") if isinstance(started, dict) else None
        if isinstance(rules, dict) and isinstance(rules.get("photos_min"), int):
            photos_min = rules["photos_min"]
        if len(images) < photos_min:
            raise LupaMcpError(f"This export path requires at least {photos_min} images")

    def _start_album(self, client: LupaMcpGateway) -> Any:
        return self._payload.unwrap(client.call_tool("start_album", {}))

    def _album_ticket(self, started: Any) -> tuple[str, str]:
        album = self._payload.dig_str(started, ("album", "album_id", "id"))
        ticket = self._payload.dig_str(started, ("upload_ticket", "ticket"))
        if not album or not ticket:
            raise LupaMcpError("Lupa start_album did not return album/upload_ticket")
        return album, ticket

    def _upload(
        self,
        client: LupaMcpGateway,
        album: str,
        ticket: str,
        images: list[LocalImage],
        name: str,
    ) -> tuple[str, Any]:
        def refresh_ticket() -> str:
            refreshed = self._payload.unwrap(client.call_tool("get_upload_link", {"album": album}))
            new_ticket = self._payload.dig_str(refreshed, ("upload_ticket", "ticket"))
            if not new_ticket:
                raise LupaMcpError("get_upload_link did not return a ticket")
            return new_ticket

        _, stats = self._uploader.upload(
            album=album,
            upload_ticket=ticket,
            images=images,
            folder_name=name,
            refresh_ticket=refresh_ticket,
        )
        if stats.uploaded < 1:
            detail = f": {stats.errors[0]}" if stats.errors else ""
            raise LupaMcpError("Could not upload any photos to Lupa" + detail)
        return ticket, stats

    def _wait_for_upload(self, client: LupaMcpGateway, album: str) -> None:
        try:
            client.call_tool("wait_for_upload", {"album": album})
        except LupaMcpError:
            pass

    def _finish_album(
        self,
        client: LupaMcpGateway,
        *,
        album: str,
        name: str,
        format_hint: str,
        photo_count: int,
        started: dict[str, Any],
    ) -> dict[str, Any]:
        finish_args = self._finish_args(client, album, name, format_hint, photo_count, started)
        finished = self._payload.unwrap(client.call_tool("finish_album", finish_args))
        status = self._optional_tool(client, "get_album_status", album)
        album_row = self._optional_tool(client, "get_album", album)
        return {
            "finish": finished,
            "status": status,
            "album": album_row,
            "album_status": album_row.get("status") if isinstance(album_row, dict) else None,
            "finish_args_used": {
                key: value for key, value in finish_args.items() if key != "album"
            },
        }

    def _finish_args(
        self,
        client: LupaMcpGateway,
        album: str,
        name: str,
        format_hint: str,
        photo_count: int,
        started: dict[str, Any],
    ) -> dict[str, Any]:
        formats = self._payload.unwrap(client.call_tool("list_formats", {"album": album}))
        picked = self._formats.pick_format(
            formats, format_hint=format_hint, photo_count=photo_count
        )
        if "direction" not in picked:
            picked["direction"] = "RTL"
        finish_args: dict[str, Any] = {"album": album, "name": name}
        self._copy_picked(finish_args, picked)
        theme = self._formats.pick_theme(self._themes(client, album, picked))
        if theme:
            finish_args.update(theme)
        self._apply_fixed(finish_args, started)
        return finish_args

    def _themes(self, client: LupaMcpGateway, album: str, picked: dict[str, Any]) -> Any:
        if not picked.get("cover_id") or not picked.get("direction"):
            return None
        theme_args: dict[str, Any] = {
            "album": album,
            "cover_id": picked["cover_id"],
            "direction": picked["direction"],
        }
        if picked.get("density") is not None:
            theme_args["density"] = picked["density"]
        try:
            return self._payload.unwrap(client.call_tool("list_themes", theme_args))
        except LupaMcpError:
            return None

    def _optional_tool(self, client: LupaMcpGateway, name: str, album: str) -> Any:
        try:
            return self._payload.unwrap(client.call_tool(name, {"album": album}))
        except LupaMcpError:
            return None

    def _result(
        self,
        client: LupaMcpGateway,
        album: str,
        name: str,
        images: list[LocalImage],
        stats: Any,
        started: Any,
        finish_result: dict[str, Any],
    ) -> dict[str, Any]:
        open_url = self._open_url(client, album, started)
        album_status = finish_result.get("album_status") or finish_result.get("status")
        closed = self._payload.album_is_closed(album_status, finish_result.get("album"))
        return self._payload_dict(
            album, name, images, stats, open_url, album_status, closed, finish_result
        )

    def _open_url(self, client: LupaMcpGateway, album: str, started: Any) -> str | None:
        open_url = self._album_open_url(client, album)
        if open_url or not isinstance(started, dict):
            return open_url
        return self._payload.dig_str(started, ("upload_url", "link", "url"))

    def _payload_dict(
        self,
        album: str,
        name: str,
        images: list[LocalImage],
        stats: Any,
        open_url: str | None,
        album_status: Any,
        closed: bool,
        finish_result: dict[str, Any],
    ) -> dict[str, Any]:
        return {
            "ok": True,
            "album_id": album,
            "baby_name": name,
            "uploaded": stats.uploaded,
            "unique_photos": len(images),
            "skipped": stats.skipped,
            "upload_errors": stats.errors or [],
            "open_url": open_url,
            "album_status": album_status,
            "closed": closed,
            "finish": finish_result.get("finish"),
            "status": finish_result.get("status"),
            "finish_args_used": finish_result.get("finish_args_used"),
            "hint": self._hint(closed),
        }

    def _album_open_url(self, client: LupaMcpGateway, album: str) -> str | None:
        data = self._optional_tool(client, "get_album", album)
        return self._payload.dig_str(data, ("link", "url", "upload_url", "open_url"))

    def _images_for_milestone(self, milestone: Any, root: Path) -> list[LocalImage]:
        images: list[LocalImage] = []
        media_rows = sorted(milestone.media, key=lambda row: (row.sort_index, row.id))
        for media in media_rows:
            image = self._local_image(media, root)
            if image is not None:
                images.append(image)
        return images

    @staticmethod
    def _local_image(media: Any, root: Path) -> LocalImage | None:
        if not media.include_in_album or not media.content_type.startswith("image/"):
            return None
        path = root / media.storage_key
        if not path.is_file():
            return None
        filename = media.original_filename or f"milestone-{media.id}.jpg"
        return LocalImage(path=path, content_type=media.content_type, filename=filename)

    @staticmethod
    def _album_name(baby_name: str) -> str:
        name = (baby_name or "Album").strip()[:28] or "Album"
        return name if len(name) >= 2 else "Album"

    @staticmethod
    def _copy_picked(finish_args: dict[str, Any], picked: dict[str, Any]) -> None:
        for key in ("cover_id", "direction", "density"):
            if key in picked and picked[key] is not None:
                finish_args[key] = picked[key]

    @staticmethod
    def _apply_fixed(finish_args: dict[str, Any], started: dict[str, Any]) -> None:
        rules = started.get("book_rules")
        fixed = rules.get("fixed") if isinstance(rules, dict) else None
        if not isinstance(fixed, dict):
            return
        for key in ("cover_id", "direction", "density", "theme"):
            if key in fixed and fixed[key] is not None and key not in finish_args:
                finish_args[key] = fixed[key]

    @staticmethod
    def _hint(closed: bool) -> str:
        if closed:
            return "Online album is ready — open it in Lupa to review and order."
        return (
            "Photos were uploaded. Open the album in Lupa to finish layout "
            "and order (finish may still be processing)."
        )

"""Upload milestone images to Lupa using the ticket from album start."""

import logging
import mimetypes
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import httpx

from ....gateways.lupa_upload import LupaUploadGateway

logger = logging.getLogger(__name__)


@dataclass
class LocalImage:
    path: Path
    content_type: str
    filename: str


@dataclass
class UploadStats:
    uploaded: int = 0
    skipped: int = 0
    errors: list[str] | None = None


class LupaPhotoUploader:
    """POST each image, refresh an expired ticket, and name the folder once."""

    def upload(
        self,
        *,
        album: str,
        upload_ticket: str,
        images: list[LocalImage],
        folder_name: str | None = None,
        refresh_ticket: Callable[[], str] | None = None,
    ) -> tuple[str, UploadStats]:
        stats = UploadStats(errors=[])
        ticket = upload_ticket
        named = False
        with httpx.Client(timeout=httpx.Timeout(60.0, read=120.0)) as client:
            gateway = LupaUploadGateway(client)
            for index, image in enumerate(images):
                ticket, named = self._upload_next(
                    gateway, album, ticket, image, index, folder_name, named, refresh_ticket, stats
                )
        return ticket, stats

    def _upload_next(
        self,
        gateway: LupaUploadGateway,
        album: str,
        ticket: str,
        image: LocalImage,
        index: int,
        folder_name: str | None,
        named: bool,
        refresh_ticket: Callable[[], str] | None,
        stats: UploadStats,
    ) -> tuple[str, bool]:
        if not image.path.is_file():
            self._skip(stats, f"missing file: {image.filename}")
            return ticket, named
        ok, ticket = self._upload_one(gateway, album, ticket, image, refresh_ticket)
        if not ok:
            self._skip(stats, f"upload failed: {image.filename}")
            return ticket, named
        stats.uploaded += 1
        if folder_name and not named and index == 0:
            self._set_folder_name(gateway, album, ticket, folder_name[:80])
            return ticket, True
        return ticket, named

    def _upload_one(
        self,
        gateway: LupaUploadGateway,
        album: str,
        ticket: str,
        image: LocalImage,
        refresh_ticket: Callable[[], str] | None,
    ) -> tuple[bool, str]:
        for _attempt in range(3):
            response = gateway.post(
                f"/{album}/files",
                headers={"X-Upload-Ticket": ticket},
                files={"file": self._file_tuple(image)},
                data={"shouldCompress": "true", "shouldResize": "true"},
            )
            ticket, done, ok = self._interpret_upload(response, ticket, image, refresh_ticket)
            if done:
                return ok, ticket
        return False, ticket

    def _interpret_upload(
        self,
        response: httpx.Response,
        ticket: str,
        image: LocalImage,
        refresh_ticket: Callable[[], str] | None,
    ) -> tuple[str, bool, bool]:
        if response.status_code == 401 and refresh_ticket is not None:
            return refresh_ticket(), False, False
        if response.status_code == 503:
            return ticket, False, False
        if response.status_code >= 400:
            logger.warning(
                "Lupa upload HTTP %s for %s: %s",
                response.status_code,
                image.filename,
                response.text[:300],
            )
            return ticket, True, False
        return ticket, True, True

    def _set_folder_name(
        self, gateway: LupaUploadGateway, album: str, ticket: str, folder: str
    ) -> None:
        try:
            gateway.post(
                f"/{album}/folder-name",
                headers={"X-Upload-Ticket": ticket, "Content-Type": "application/json"},
                json={"folder": folder},
            )
        except httpx.HTTPError:
            logger.debug("folder-name set failed", exc_info=True)

    @staticmethod
    def _file_tuple(image: LocalImage) -> tuple[str, bytes, str]:
        content_type = image.content_type or mimetypes.guess_type(image.filename)[0] or "image/jpeg"
        return image.filename, image.path.read_bytes(), content_type

    @staticmethod
    def _skip(stats: UploadStats, message: str) -> None:
        stats.skipped += 1
        assert stats.errors is not None
        stats.errors.append(message)

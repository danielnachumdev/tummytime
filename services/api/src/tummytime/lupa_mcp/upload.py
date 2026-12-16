"""Upload milestone images to Lupa using the ticket from ``start_album`` / ``get_upload_link``."""

from __future__ import annotations

import logging
import mimetypes
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

logger = logging.getLogger(__name__)

UPLOAD_BASE = "https://mcp.lupa.co.il/upload"


@dataclass
class LocalImage:
    path: Path
    content_type: str
    filename: str


@dataclass
class UploadStats:
    uploaded: int = 0
    skipped: int = 0
    padded: int = 0
    errors: list[str] | None = None


def upload_images(
    *,
    album: str,
    upload_ticket: str,
    images: list[LocalImage],
    folder_name: str | None = None,
    photos_min: int | None = None,
    refresh_ticket: Any | None = None,
) -> tuple[str, UploadStats]:
    """POST each image to Lupa's documented upload API.

    ``refresh_ticket`` is an optional callable ``() -> str`` invoked after HTTP 401
    (expired ticket) to obtain a fresh ``upload_ticket``.
    """
    stats = UploadStats(errors=[])
    ticket = upload_ticket
    named = False

    to_send = list(images)
    if photos_min and len(to_send) < photos_min and to_send:
        # Lupa REGULAR/MINI require ≥24 photos; cycle existing files so finish can run.
        while len(to_send) < photos_min:
            to_send.append(to_send[len(to_send) % len(images)])
            stats.padded += 1

    with httpx.Client(timeout=httpx.Timeout(60.0, read=120.0)) as client:
        for index, image in enumerate(to_send):
            if not image.path.is_file():
                stats.skipped += 1
                stats.errors.append(f"missing file: {image.filename}")
                continue
            ok, ticket = _upload_one(
                client,
                album=album,
                ticket=ticket,
                image=image,
                refresh_ticket=refresh_ticket,
            )
            if not ok:
                stats.skipped += 1
                stats.errors.append(f"upload failed: {image.filename}")
                continue
            stats.uploaded += 1
            if folder_name and not named and index == 0:
                _set_folder_name(
                    client,
                    album=album,
                    ticket=ticket,
                    folder=folder_name[:80],
                )
                named = True

    return ticket, stats


def _upload_one(
    client: httpx.Client,
    *,
    album: str,
    ticket: str,
    image: LocalImage,
    refresh_ticket: Any | None,
) -> tuple[bool, str]:
    url = f"{UPLOAD_BASE}/{album}/files"
    ctype = image.content_type or mimetypes.guess_type(image.filename)[0] or "image/jpeg"
    data = image.path.read_bytes()
    # Under 15 MB: send original with default compress/resize flags (Lupa docs).
    files = {"file": (image.filename, data, ctype)}
    form = {"shouldCompress": "true", "shouldResize": "true"}

    for attempt in range(3):
        res = client.post(
            url,
            headers={"X-Upload-Ticket": ticket},
            files=files,
            data=form,
        )
        if res.status_code == 401 and refresh_ticket is not None:
            ticket = refresh_ticket()
            continue
        if res.status_code == 503:
            continue
        if res.status_code >= 400:
            logger.warning(
                "Lupa upload HTTP %s for %s: %s",
                res.status_code,
                image.filename,
                res.text[:300],
            )
            return False, ticket
        return True, ticket
    return False, ticket


def _set_folder_name(
    client: httpx.Client,
    *,
    album: str,
    ticket: str,
    folder: str,
) -> None:
    url = f"{UPLOAD_BASE}/{album}/folder-name"
    try:
        client.post(
            url,
            headers={"X-Upload-Ticket": ticket, "Content-Type": "application/json"},
            json={"folder": folder},
        )
    except httpx.HTTPError:
        logger.debug("folder-name set failed", exc_info=True)

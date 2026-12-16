"""Upload milestone images to Lupa using the ticket from ``start_album`` / ``get_upload_link``."""

from __future__ import annotations

import io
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
    data: bytes | None = None  # when set, upload these bytes instead of reading path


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

    When ``photos_min`` is set and we have fewer unique files, synthesize distinct
    JPEG variants (Lupa dedupes identical bytes).
    """
    stats = UploadStats(errors=[])
    ticket = upload_ticket
    named = False

    to_send = _expand_to_min(images, photos_min=photos_min, stats=stats)

    with httpx.Client(timeout=httpx.Timeout(60.0, read=120.0)) as client:
        for index, image in enumerate(to_send):
            if image.data is None and not image.path.is_file():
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


def _expand_to_min(
    images: list[LocalImage],
    *,
    photos_min: int | None,
    stats: UploadStats,
) -> list[LocalImage]:
    to_send = list(images)
    if not photos_min or len(to_send) >= photos_min or not to_send:
        return to_send
    pad_i = 0
    while len(to_send) < photos_min:
        src = images[pad_i % len(images)]
        pad_i += 1
        variant = _unique_jpeg_variant(src, variant=pad_i)
        if variant is None:
            # Fall back to original (may be deduped by Lupa).
            to_send.append(src)
        else:
            to_send.append(variant)
        stats.padded += 1
    return to_send


def _unique_jpeg_variant(src: LocalImage, *, variant: int) -> LocalImage | None:
    """Create a visually near-identical but byte-unique JPEG so Lupa won't dedupe."""
    try:
        from PIL import Image, ImageDraw, ImageOps
    except ImportError:
        return None
    try:
        raw = src.data if src.data is not None else src.path.read_bytes()
        with Image.open(io.BytesIO(raw)) as im:
            im = ImageOps.exif_transpose(im)
            rgb = im.convert("RGB")
            draw = ImageDraw.Draw(rgb)
            # Tiny corner mark — unique per pad index, negligible visually.
            mark = variant % 256
            draw.point((2 + (variant % 5), 2 + ((variant // 5) % 5)), fill=(mark, 40, 40))
            buf = io.BytesIO()
            rgb.save(buf, format="JPEG", quality=88)
            data = buf.getvalue()
    except OSError:
        return None
    stem = Path(src.filename).stem or "photo"
    return LocalImage(
        path=src.path,
        content_type="image/jpeg",
        filename=f"{stem}-pad{variant}.jpg",
        data=data,
    )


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
    data = image.data if image.data is not None else image.path.read_bytes()
    files = {"file": (image.filename, data, ctype)}
    form = {"shouldCompress": "true", "shouldResize": "true"}

    for _attempt in range(3):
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

"""Parse capture timestamps and display size from image bytes (EXIF / light XMP)."""

from __future__ import annotations

import re
from datetime import UTC, datetime
from io import BytesIO

from PIL import Image, UnidentifiedImageError
from PIL.ExifTags import IFD, Base

# EXIF orientations that rotate 90°/270° (swap display width/height).
_ORIENT_SWAP_AXES = frozenset({5, 6, 7, 8})

_EXIF_DT = re.compile(
    r"^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})"
)
_XMP_DTO = re.compile(
    r"(?:DateTimeOriginal|CreateDate)>([^<]+)<|"
    r"(?:photoshop:DateCreated|xmp:CreateDate)=\"([^\"]+)\"",
    re.IGNORECASE,
)


def _parse_exif_datetime(raw: str | None) -> datetime | None:
    if not raw or not isinstance(raw, str):
        return None
    m = _EXIF_DT.match(raw.strip())
    if not m:
        return None
    y, mo, d, h, mi, s = (int(p) for p in m.groups())
    try:
        return datetime(y, mo, d, h, mi, s, tzinfo=UTC)
    except ValueError:
        return None


def _parse_xmp_datetime(raw: str) -> datetime | None:
    text = raw.strip()
    # ISO-ish: 2024-06-15T14:30:00[+/-offset or Z]
    if "T" in text or "-" in text[:10]:
        cleaned = text.replace("Z", "+00:00")
        try:
            dt = datetime.fromisoformat(cleaned)
        except ValueError:
            return _parse_exif_datetime(text.replace("-", ":").replace("T", " "))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        return dt.astimezone(UTC)
    return _parse_exif_datetime(text)


def parse_image_taken_at(data: bytes) -> datetime | None:
    """Return timezone-aware capture time from EXIF DateTimeOriginal or XMP, else None."""
    try:
        with Image.open(BytesIO(data)) as im:
            exif = im.getexif()
            if exif:
                nested = exif.get_ifd(IFD.Exif)
                raw = nested.get(Base.DateTimeOriginal) if nested else None
                parsed = _parse_exif_datetime(raw if isinstance(raw, str) else None)
                if parsed is not None:
                    return parsed
            xmp = im.info.get("xmp")
            if isinstance(xmp, bytes):
                xmp = xmp.decode("utf-8", errors="ignore")
            if isinstance(xmp, str):
                m = _XMP_DTO.search(xmp)
                if m:
                    return _parse_xmp_datetime(m.group(1) or m.group(2))
    except (OSError, UnidentifiedImageError, ValueError, TypeError):
        return None
    return None


def parse_image_size(data: bytes) -> tuple[int, int] | None:
    """Return display (width, height) after applying EXIF orientation, else None.

    Uses header size + Orientation tag (no pixel decode) so truncated/minimal
    images still report dimensions.
    """
    try:
        with Image.open(BytesIO(data)) as im:
            width, height = im.size
            if width <= 0 or height <= 0:
                return None
            try:
                orientation = im.getexif().get(Base.Orientation)
            except (OSError, ValueError, TypeError, KeyError):
                orientation = None
            if orientation in _ORIENT_SWAP_AXES:
                width, height = height, width
            return (int(width), int(height))
    except (OSError, UnidentifiedImageError, ValueError, TypeError):
        return None

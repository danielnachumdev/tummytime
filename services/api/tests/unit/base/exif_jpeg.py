"""Build a tiny JPEG with EXIF DateTimeOriginal for upload tests."""

from __future__ import annotations

from io import BytesIO

from PIL import Image
from PIL.ExifTags import IFD, Base


def jpeg_with_datetime_original(when: str = "2024:06:15 14:30:00") -> bytes:
    """Return JPEG bytes whose EXIF DateTimeOriginal is ``when`` (EXIF format)."""
    im = Image.new("RGB", (8, 8), color=(220, 80, 60))
    exif = Image.Exif()
    exif[Base.DateTime] = when
    exif.get_ifd(IFD.Exif)[Base.DateTimeOriginal] = when
    buf = BytesIO()
    im.save(buf, format="JPEG", exif=exif, quality=85)
    return buf.getvalue()


def jpeg_without_exif() -> bytes:
    im = Image.new("RGB", (8, 8), color=(40, 120, 200))
    buf = BytesIO()
    im.save(buf, format="JPEG", quality=85)
    return buf.getvalue()

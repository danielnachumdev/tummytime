"""Generate and persist JPEG preview thumbnails for milestone images."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

# Long edge for album / grid previews — small enough for fast list loads.
THUMB_LONG_EDGE = 640
THUMB_JPEG_QUALITY = 82
THUMB_SUFFIX = ".thumb.jpg"


def thumb_storage_key_for(storage_key: str) -> str:
    """Convention: sibling key next to the original blob."""
    return f"{storage_key}{THUMB_SUFFIX}"


def generate_thumb_jpeg(
    data: bytes,
    *,
    long_edge: int = THUMB_LONG_EDGE,
    quality: int = THUMB_JPEG_QUALITY,
) -> bytes | None:
    """Return JPEG preview bytes, or None if the payload is not a usable image."""
    try:
        with Image.open(BytesIO(data)) as opened:
            im = ImageOps.exif_transpose(opened)
            im.load()
            if im.mode != "RGB":
                im = im.convert("RGB")
            w, h = im.size
            if w < 1 or h < 1:
                return None
            scale = long_edge / max(w, h)
            if scale < 1:
                im = im.resize(
                    (max(1, int(w * scale)), max(1, int(h * scale))),
                    Image.Resampling.LANCZOS,
                )
            out = BytesIO()
            im.save(out, format="JPEG", quality=quality, optimize=True)
            return out.getvalue()
    except (OSError, UnidentifiedImageError, ValueError, TypeError):
        return None


def write_thumb_beside(original_path: Path, data: bytes) -> Path | None:
    """Write a thumb next to ``original_path``; return the thumb path or None."""
    jpeg = generate_thumb_jpeg(data)
    if jpeg is None:
        return None
    thumb_path = Path(str(original_path) + THUMB_SUFFIX)
    thumb_path.parent.mkdir(parents=True, exist_ok=True)
    thumb_path.write_bytes(jpeg)
    return thumb_path


def ensure_thumb_file(media_root: Path, storage_key: str, thumb_key: str | None) -> str | None:
    """Return a usable thumb storage key, generating from the original if needed.

    Missing or corrupt thumbs are regenerated from the original when possible.
    Non-image or unreadable originals return None.
    """
    root = media_root
    candidate_key = thumb_key or thumb_storage_key_for(storage_key)
    thumb_path = root / candidate_key
    if thumb_path.is_file() and thumb_path.stat().st_size > 0:
        return candidate_key
    original = root / storage_key
    if not original.is_file():
        return None
    written = write_thumb_beside(original, original.read_bytes())
    if written is None:
        return None
    return candidate_key

"""Build Lupa `{hash}.image` / `.cac` / `.flt` blobs for backup-shaped `.epb` packs."""

from __future__ import annotations

import hashlib
import io
import os
import struct
from dataclasses import dataclass
from pathlib import Path

from PIL import Image

_TEMPLATES = Path(__file__).resolve().parent / "templates"
_BASE_FLT = (_TEMPLATES / "base.flt").read_bytes()


@dataclass(frozen=True)
class PackedMedia:
    stem: str
    image: bytes
    cac: bytes
    flt: bytes
    cache: str
    cachehash: str


def new_stem() -> str:
    return hashlib.md5(os.urandom(16)).hexdigest()


def image_to_png_bytes(im: Image.Image) -> bytes:
    buf = io.BytesIO()
    im.convert("RGB").save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _rgb_to_bmp32(im: Image.Image) -> bytes:
    """Bottom-up BGRA BMP (Lupa CACH FULL/FILT payload shape)."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    flipped = rgba.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    r, g, b, a = flipped.split()
    # Channel swap via merge is ~30× faster than a Python byte loop.
    raw = Image.merge("RGBA", (b, g, r, a)).tobytes()
    dib = 40
    offset = 14 + dib
    file_size = offset + len(raw)
    header = struct.pack("<2sIHHI", b"BM", file_size, 0, 0, offset)
    header += struct.pack("<IiiHHIIiiII", dib, w, h, 1, 32, 0, len(raw), 0, 0, 0, 0)
    return header + raw


def build_cac(im: Image.Image, *, cache_id: str | None = None) -> tuple[bytes, str]:
    """Build a CACH container with FULL + FILT BMP payloads (lab 3.0.30 shape)."""
    bmp = _rgb_to_bmp32(im)
    if cache_id is None:
        cache_id = hashlib.md5(bmp).hexdigest()
    if len(cache_id) != 32:
        raise ValueError("cache_id must be 32 hex chars")
    info_payload = struct.pack("<I", 32) + cache_id.encode("ascii")
    chunk = b"\xff\x00" + bmp
    body = b"INFO" + struct.pack("<I", len(info_payload)) + info_payload
    body += b"FULL" + struct.pack("<I", len(chunk)) + chunk
    body += b"FILT" + struct.pack("<I", len(chunk)) + chunk
    total = 10 + len(body)
    return b"CACH" + struct.pack("<IH", total, 1) + body, cache_id


def build_flt() -> tuple[bytes, str]:
    """Return filter blob + MD5 (INI `cachehash`)."""
    flt = _BASE_FLT
    return flt, hashlib.md5(flt).hexdigest()


def pack_media(im: Image.Image, *, long_edge: int = 1200) -> PackedMedia:
    """Produce stem + `.image`/`.cac`/`.flt` members for one placed photo."""
    w, h = im.size
    scale = long_edge / max(w, h)
    if scale < 1:
        im = im.resize(
            (max(1, int(w * scale)), max(1, int(h * scale))),
            Image.Resampling.LANCZOS,
        )
    stem = new_stem()
    image = image_to_png_bytes(im)
    cac, cache_id = build_cac(im)
    flt, cachehash = build_flt()
    return PackedMedia(
        stem=stem,
        image=image,
        cac=cac,
        flt=flt,
        cache=cache_id,
        cachehash=cachehash,
    )

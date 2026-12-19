"""Build Lupa `{hash}.image` / `.cac` / `.flt` blobs for backup-shaped `.epb` packs."""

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


class LupaMediaPacker:
    """Produce stem + `.image`/`.cac`/`.flt` members for one placed photo."""

    def pack(self, im: Image.Image, *, long_edge: int = 1200) -> PackedMedia:
        scaled = self._scale(im, long_edge)
        cac, cache_id = self.build_cac(scaled)
        flt, cachehash = self.build_flt()
        return PackedMedia(
            stem=self.new_stem(),
            image=self.image_to_png_bytes(scaled),
            cac=cac,
            flt=flt,
            cache=cache_id,
            cachehash=cachehash,
        )

    def new_stem(self) -> str:
        return hashlib.md5(os.urandom(16)).hexdigest()

    def image_to_png_bytes(self, im: Image.Image) -> bytes:
        buf = io.BytesIO()
        im.convert("RGB").save(buf, format="PNG", optimize=True)
        return buf.getvalue()

    def build_cac(self, im: Image.Image, *, cache_id: str | None = None) -> tuple[bytes, str]:
        """Build a CACH container with FULL + FILT BMP payloads (lab 3.0.30 shape)."""
        bmp = self._rgb_to_bmp32(im)
        cache_id = cache_id or hashlib.md5(bmp).hexdigest()
        if len(cache_id) != 32:
            raise ValueError("cache_id must be 32 hex chars")
        return self._cach_container(bmp, cache_id), cache_id

    def build_flt(self) -> tuple[bytes, str]:
        """Return filter blob + MD5 (INI `cachehash`)."""
        return _BASE_FLT, hashlib.md5(_BASE_FLT).hexdigest()

    def _scale(self, im: Image.Image, long_edge: int) -> Image.Image:
        width, height = im.size
        scale = long_edge / max(width, height)
        if scale >= 1:
            return im
        size = (max(1, int(width * scale)), max(1, int(height * scale)))
        return im.resize(size, Image.Resampling.LANCZOS)

    def _rgb_to_bmp32(self, im: Image.Image) -> bytes:
        """Bottom-up BGRA BMP (Lupa CACH FULL/FILT payload shape)."""
        rgba = im.convert("RGBA")
        width, height = rgba.size
        flipped = rgba.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        red, green, blue, alpha = flipped.split()
        raw = Image.merge("RGBA", (blue, green, red, alpha)).tobytes()
        return self._bmp_header(width, height, len(raw)) + raw

    @staticmethod
    def _bmp_header(width: int, height: int, raw_len: int) -> bytes:
        dib = 40
        offset = 14 + dib
        header = struct.pack("<2sIHHI", b"BM", offset + raw_len, 0, 0, offset)
        header += struct.pack("<IiiHHIIiiII", dib, width, height, 1, 32, 0, raw_len, 0, 0, 0, 0)
        return header

    @staticmethod
    def _cach_container(bmp: bytes, cache_id: str) -> bytes:
        info_payload = struct.pack("<I", 32) + cache_id.encode("ascii")
        chunk = b"\xff\x00" + bmp
        body = b"INFO" + struct.pack("<I", len(info_payload)) + info_payload
        body += b"FULL" + struct.pack("<I", len(chunk)) + chunk
        body += b"FILT" + struct.pack("<I", len(chunk)) + chunk
        return b"CACH" + struct.pack("<IH", 10 + len(body), 1) + body

"""Media EXIF parsing and JPEG thumbs — Api layer (pure helpers, no HTTP)."""

from __future__ import annotations

from datetime import UTC, datetime
from io import BytesIO

from PIL import Image
from PIL.ExifTags import Base

from tests.shared.media import PNG_1X1
from tests.unit.base.exif_jpeg import jpeg_with_datetime_original, jpeg_without_exif
from tummytime.utils.media_exif import parse_image_size, parse_image_taken_at
from tummytime.utils.media_thumbs import (
    THUMB_LONG_EDGE,
    generate_thumb_jpeg,
    thumb_storage_key_for,
    write_thumb_beside,
)


def _rgb_jpeg(width: int, height: int, *, color: tuple[int, int, int] = (40, 120, 200)) -> bytes:
    im = Image.new("RGB", (width, height), color)
    buf = BytesIO()
    im.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


class TestMediaExifApi:
    def test_parse_datetime_original_from_jpeg(self) -> None:
        data = jpeg_with_datetime_original("2024:06:15 14:30:00")
        taken = parse_image_taken_at(data)
        assert taken == datetime(2024, 6, 15, 14, 30, 0, tzinfo=UTC)

    def test_parse_returns_none_without_exif(self) -> None:
        assert parse_image_taken_at(jpeg_without_exif()) is None

    def test_parse_returns_none_for_png(self) -> None:
        assert parse_image_taken_at(PNG_1X1) is None

    def test_parse_returns_none_for_garbage(self) -> None:
        assert parse_image_taken_at(b"not-an-image") is None

    def test_parse_image_size_png(self) -> None:
        assert parse_image_size(PNG_1X1) == (1, 1)

    def test_parse_image_size_jpeg(self) -> None:
        assert parse_image_size(jpeg_without_exif()) == (8, 8)

    def test_parse_image_size_respects_exif_orientation(self) -> None:
        """Orientation 6 (rotate 90 CW) swaps display width/height."""
        im = Image.new("RGB", (20, 10), color=(10, 20, 30))
        exif = Image.Exif()
        exif[Base.Orientation] = 6
        buf = BytesIO()
        im.save(buf, format="JPEG", exif=exif, quality=85)
        assert parse_image_size(buf.getvalue()) == (10, 20)

    def test_parse_image_size_garbage(self) -> None:
        assert parse_image_size(b"not-an-image") is None


class TestMediaThumbApi:
    def test_thumb_storage_key_convention(self) -> None:
        assert thumb_storage_key_for("fam/milestones/abc") == "fam/milestones/abc.thumb.jpg"

    def test_generate_thumb_downscales_long_edge(self) -> None:
        original = _rgb_jpeg(2000, 1200)
        thumb = generate_thumb_jpeg(original)
        assert thumb is not None
        with Image.open(BytesIO(thumb)) as im:
            assert im.format == "JPEG"
            assert max(im.size) == THUMB_LONG_EDGE
            assert im.size[0] > im.size[1]

    def test_generate_thumb_leaves_small_images(self) -> None:
        original = _rgb_jpeg(80, 60)
        thumb = generate_thumb_jpeg(original)
        assert thumb is not None
        with Image.open(BytesIO(thumb)) as im:
            assert im.size == (80, 60)

    def test_generate_thumb_rejects_non_image(self) -> None:
        assert generate_thumb_jpeg(b"not-an-image") is None

    def test_write_thumb_beside(self, tmp_path) -> None:
        original = tmp_path / "shot"
        original.write_bytes(_rgb_jpeg(900, 900))
        written = write_thumb_beside(original, original.read_bytes())
        assert written is not None
        assert written.name.endswith(".thumb.jpg")
        assert written.is_file()
        with Image.open(written) as im:
            assert max(im.size) == THUMB_LONG_EDGE

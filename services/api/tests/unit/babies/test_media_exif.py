from datetime import UTC, datetime
from io import BytesIO

from PIL import Image
from PIL.ExifTags import Base

from tests.shared.media import PNG_1X1
from tests.unit.base.exif_jpeg import jpeg_with_datetime_original, jpeg_without_exif
from tummytime.media_exif import parse_image_size, parse_image_taken_at


def test_parse_datetime_original_from_jpeg() -> None:
    data = jpeg_with_datetime_original("2024:06:15 14:30:00")
    taken = parse_image_taken_at(data)
    assert taken == datetime(2024, 6, 15, 14, 30, 0, tzinfo=UTC)


def test_parse_returns_none_without_exif() -> None:
    assert parse_image_taken_at(jpeg_without_exif()) is None


def test_parse_returns_none_for_png() -> None:
    assert parse_image_taken_at(PNG_1X1) is None


def test_parse_returns_none_for_garbage() -> None:
    assert parse_image_taken_at(b"not-an-image") is None


def test_parse_image_size_png() -> None:
    assert parse_image_size(PNG_1X1) == (1, 1)


def test_parse_image_size_jpeg() -> None:
    assert parse_image_size(jpeg_without_exif()) == (8, 8)


def test_parse_image_size_respects_exif_orientation() -> None:
    """Orientation 6 (rotate 90 CW) swaps display width/height."""
    im = Image.new("RGB", (20, 10), color=(10, 20, 30))
    exif = Image.Exif()
    exif[Base.Orientation] = 6
    buf = BytesIO()
    im.save(buf, format="JPEG", exif=exif, quality=85)
    assert parse_image_size(buf.getvalue()) == (10, 20)


def test_parse_image_size_garbage() -> None:
    assert parse_image_size(b"not-an-image") is None

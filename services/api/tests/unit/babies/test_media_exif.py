from datetime import UTC, datetime

from tests.shared.media import PNG_1X1
from tests.unit.base.exif_jpeg import jpeg_with_datetime_original, jpeg_without_exif
from tummytime.media_exif import parse_image_taken_at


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

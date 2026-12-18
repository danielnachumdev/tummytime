"""Unit tests for JPEG preview generation."""

from io import BytesIO

from PIL import Image

from tummytime.media_thumbs import (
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


class TestMediaThumbs:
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

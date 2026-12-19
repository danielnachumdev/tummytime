"""Lupa page raster helpers and ZipCrypto member decrypt errors."""

from datetime import date, datetime
from io import BytesIO
from pathlib import Path

import pytest
from PIL import Image

from tests.shared.media import PNG_1X1
from tests.unit.album.base import AlbumTestCase
from tummytime.integrations.lupa.epb.page_renderer import COVER_SLOT, PAGE_SLOT, LupaPageRenderer
from tummytime.integrations.lupa.epb.zip_crypto.epb_archive import LupaEpbArchive
from tummytime.integrations.lupa.epb.zip_crypto.member_cipher import ZipMemberCipher
from tummytime.integrations.lupa.epb.zip_crypto.passwords import DEFAULT_PASSWORD


def _png_bytes(size: tuple[int, int] = (8, 12)) -> bytes:
    image = Image.new("RGB", size, (10, 20, 30))
    buf = BytesIO()
    image.save(buf, format="PNG")
    return buf.getvalue()


class TestLupaPageApi(AlbumTestCase):
    def test_cover_and_milestone_layouts(self, tmp_path: Path) -> None:
        renderer = LupaPageRenderer()
        cover = renderer.render_cover(baby_name="Demo Baby", milestone_count=2)
        assert cover.size == COVER_SLOT
        avatar = tmp_path / "avatar.png"
        avatar.write_bytes(_png_bytes((20, 10)))
        dated = renderer.render_cover(
            baby_name="Demo Baby",
            avatar_path=avatar,
            milestone_count=2,
            first_date=date(2026, 1, 1),
            last_date=date(2026, 2, 1),
        )
        assert dated.size == COVER_SLOT
        from_bytes = renderer.render_cover(
            baby_name="",
            avatar_bytes=_png_bytes(),
            first_date=date(2026, 1, 1),
        )
        assert from_bytes.size == COVER_SLOT
        empty = renderer.render_milestone_page(title="", achieved_at=None)
        assert empty.size == PAGE_SLOT
        one = renderer.render_milestone_page(
            title="Smile",
            achieved_at=datetime(2026, 3, 1, 8, 0),
            photo_bytes=[_png_bytes((30, 10))],
        )
        two = renderer.render_milestone_page(
            title="Roll",
            achieved_at=date(2026, 3, 2),
            photo_bytes=[_png_bytes((10, 30)), _png_bytes((12, 12))],
        )
        grid = renderer.render_milestone_page(
            title="Grid",
            achieved_at=date(2026, 3, 3),
            photo_paths=[self._write_png(tmp_path, f"p{i}.png") for i in range(4)],
            photo_bytes=[b"not-an-image"],
            tone=3,
        )
        assert one.size == two.size == grid.size == PAGE_SLOT
        missing = renderer.render_milestone_page(
            title="Missing",
            achieved_at=None,
            photo_paths=[tmp_path / "nope.png"],
        )
        assert missing.size == PAGE_SLOT

    def _write_png(self, tmp_path: Path, name: str) -> Path:
        path = tmp_path / name
        path.write_bytes(PNG_1X1)
        return path


class TestLupaCipherApi(AlbumTestCase):
    def test_member_round_trip_and_decrypt_errors(self) -> None:
        cipher = ZipMemberCipher()
        encrypted, crc, size = cipher.encrypt(b"demo-bytes", DEFAULT_PASSWORD)
        plain = cipher.decrypt(
            encrypted,
            DEFAULT_PASSWORD,
            crc=crc,
            compress_type=8,
            general_purpose_flag=0,
            dos_time=0,
        )
        assert plain == b"demo-bytes"
        assert size == 10
        stored, crc0, _ = cipher.encrypt(b"store-me", DEFAULT_PASSWORD, compress_level=0)
        with pytest.raises(ValueError, match="crc"):
            cipher.decrypt(
                stored,
                DEFAULT_PASSWORD,
                crc=crc0,
                compress_type=0,
                general_purpose_flag=0,
                dos_time=0,
            )
        with pytest.raises(ValueError, match="too short"):
            cipher.decrypt(
                b"xx",
                DEFAULT_PASSWORD,
                crc=0,
                compress_type=8,
                general_purpose_flag=0,
                dos_time=0,
            )
        with pytest.raises(ValueError, match="password check"):
            cipher.decrypt(
                encrypted,
                DEFAULT_PASSWORD,
                crc=crc ^ 0xFF000000,
                compress_type=8,
                general_purpose_flag=0,
                dos_time=0,
            )
        with pytest.raises(ValueError, match="password check"):
            cipher.decrypt(
                encrypted,
                DEFAULT_PASSWORD,
                crc=crc,
                compress_type=8,
                general_purpose_flag=0x8,
                dos_time=0x1200,
            )
        with pytest.raises(ValueError, match="unsupported"):
            cipher.decrypt(
                encrypted,
                DEFAULT_PASSWORD,
                crc=crc,
                compress_type=99,
                general_purpose_flag=0,
                dos_time=0,
            )

    def test_archive_extract_and_missing_eocd(self, tmp_path: Path) -> None:
        archive = LupaEpbArchive()
        packed = tmp_path / "demo.epb"
        archive.create([("hello.txt", b"hello-demo")], packed)
        out = tmp_path / "out"
        names = archive.extract(packed, out)
        assert "hello.txt" in names
        assert (out / "hello.txt").read_bytes() == b"hello-demo"
        comment = archive.build_backup_comment(comment="demo")
        assert comment
        (tmp_path / "missing-eocd.bin").write_bytes(b"not-a-zip")
        with pytest.raises(ValueError, match="EOCD"):
            archive.read_comment(tmp_path / "missing-eocd.bin")

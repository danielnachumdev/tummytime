"""Write, verify, and inspect Lupa-compatible ZipCrypto `.epb` archives.

Verified: inflate+CRC on empty-backup and lab samples; generated `.epb` opens in
Lupa 3.0.30 when the EOCD comment is present (Restore still fails — deferred).
"""

import base64
import struct
import zlib
from collections.abc import Iterable
from datetime import UTC, datetime
from pathlib import Path
from zipfile import ZipFile

from .comment_cipher import LupaCommentCipher
from .member_cipher import ZipMemberCipher
from .passwords import DEFAULT_PASSWORD


class LupaEpbArchive:
    """ZipMaster-compatible traditional encryption for Classic Plus backups."""

    def __init__(self) -> None:
        self._members = ZipMemberCipher()
        self._comments = LupaCommentCipher()

    def create(
        self,
        members: Iterable[tuple[str, bytes]],
        out_path: Path | str,
        password: bytes = DEFAULT_PASSWORD,
        *,
        compress_level: int = 6,
        zip_comment: bytes | None = None,
    ) -> None:
        """Write a ZipCrypto-encrypted `.epb` with data-descriptor-free headers."""
        local_parts, central_parts = self._pack_members(members, password, compress_level)
        body = b"".join(local_parts)
        central_dir = b"".join(central_parts)
        comment = zip_comment or b""
        end = self._eocd(len(local_parts), len(central_dir), len(body), comment)
        Path(out_path).write_bytes(body + central_dir + end + comment)

    def verify(self, epb_path: Path | str, password: bytes = DEFAULT_PASSWORD) -> None:
        """Full ZipCrypto decrypt + inflate + CRC for every member."""
        with ZipFile(epb_path, "r") as archive:
            for info in archive.infolist():
                data = archive.read(info.filename, pwd=password)
                self._assert_crc(info.filename, data, info.CRC)

    def extract(
        self,
        epb_path: Path | str,
        out_dir: Path | str,
        password: bytes = DEFAULT_PASSWORD,
    ) -> list[str]:
        """Extract all members with CRC verification. Returns member names."""
        destination = Path(out_dir)
        destination.mkdir(parents=True, exist_ok=True)
        names: list[str] = []
        with ZipFile(epb_path, "r") as archive:
            for info in archive.infolist():
                data = archive.read(info.filename, pwd=password)
                self._assert_crc(info.filename, data, info.CRC)
                self._write_member(destination, info.filename, data)
                names.append(info.filename)
        return names

    def build_backup_comment(
        self,
        *,
        licenseid: str = "AC",
        productstr: str = "easyphotobook",
        formatstr: str = "",
        pages: int = 40,
        changed: str | None = None,
        comment: str = "",
        version: int = 5,
    ) -> bytes:
        """Build a Lupa backup-style encrypted EOCD comment (version=5)."""
        ini = self._backup_ini(
            licenseid=licenseid,
            productstr=productstr,
            formatstr=formatstr,
            pages=pages,
            changed=changed or self._delphi_changed(),
            comment=comment,
            version=version,
        )
        return self._comments.encrypt(base64.b64encode(ini))

    def read_comment(self, epb_path: Path | str) -> bytes:
        data = Path(epb_path).read_bytes()
        offset = data.rfind(b"PK\x05\x06")
        if offset < 0:
            raise ValueError("EOCD not found")
        length = struct.unpack_from("<H", data, offset + 20)[0]
        return data[offset + 22 : offset + 22 + length]

    def decode_comment_ini(self, epb_path: Path | str) -> bytes:
        """Decrypt + Base64-decode the EOCD comment to plaintext INI bytes."""
        return base64.b64decode(self._comments.decrypt(self.read_comment(epb_path)))

    def _pack_members(
        self,
        members: Iterable[tuple[str, bytes]],
        password: bytes,
        compress_level: int,
    ) -> tuple[list[bytes], list[bytes]]:
        local_parts: list[bytes] = []
        central_parts: list[bytes] = []
        offset = 0
        for name, plain in members:
            local, central = self._member_records(name, plain, password, compress_level, offset)
            local_parts.append(local)
            central_parts.append(central)
            offset += len(local)
        return local_parts, central_parts

    def _member_records(
        self,
        name: str,
        plain: bytes,
        password: bytes,
        compress_level: int,
        offset: int,
    ) -> tuple[bytes, bytes]:
        name_b = name.encode("cp437", errors="replace")
        encrypted, crc, usize = self._members.encrypt(
            plain, password, compress_level=compress_level
        )
        local = self._local_header(name_b, encrypted, crc, usize) + name_b + encrypted
        central = self._central_header(name, name_b, encrypted, crc, usize, offset) + name_b
        return local, central

    @staticmethod
    def _local_header(name_b: bytes, encrypted: bytes, crc: int, usize: int) -> bytes:
        return struct.pack(
            "<IHHHHHIIIHH",
            0x04034B50,
            20,
            0x0003,
            8,
            0,
            0,
            crc,
            len(encrypted),
            usize,
            len(name_b),
            0,
        )

    @staticmethod
    def _central_header(
        name: str,
        name_b: bytes,
        encrypted: bytes,
        crc: int,
        usize: int,
        offset: int,
    ) -> bytes:
        return struct.pack(
            "<IHHHHHHIIIHHHHHII",
            0x02014B50,
            20,
            20,
            0x0003,
            8,
            0,
            0,
            crc,
            len(encrypted),
            usize,
            len(name_b),
            0,
            0,
            0,
            1 if name.lower().endswith(".dat") else 0,
            0x20,
            offset,
        )

    @staticmethod
    def _eocd(count: int, central_len: int, body_len: int, comment: bytes) -> bytes:
        return struct.pack(
            "<IHHHHIIH",
            0x06054B50,
            0,
            0,
            count,
            count,
            central_len,
            body_len,
            len(comment),
        )

    @staticmethod
    def _assert_crc(filename: str, data: bytes, crc: int) -> None:
        if (zlib.crc32(data) & 0xFFFFFFFF) != (crc & 0xFFFFFFFF):
            raise ValueError(f"crc mismatch: {filename}")

    @staticmethod
    def _write_member(destination: Path, filename: str, data: bytes) -> None:
        target = destination / filename
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    @staticmethod
    def _delphi_changed() -> str:
        epoch = datetime(1899, 12, 30, tzinfo=UTC)
        stamp = f"{(datetime.now(UTC) - epoch).total_seconds() / 86400:.10f}"
        return stamp.rstrip("0").rstrip(".")

    @staticmethod
    def _backup_ini(
        *,
        licenseid: str,
        productstr: str,
        formatstr: str,
        pages: int,
        changed: str,
        comment: str,
        version: int,
    ) -> bytes:
        text = (
            f"[common]\r\n"
            f"version={version}\r\n"
            f"licenseid={licenseid}\r\n"
            f"productstr={productstr}\r\n"
            f"formatstr={formatstr}\r\n"
            f"pages={pages}\r\n"
            f"changed={changed}\r\n"
            f"comment={comment}\r\n"
        )
        return text.encode("cp1255", errors="replace")

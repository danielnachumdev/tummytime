#!/usr/bin/env python3
"""ZipCrypto + EOCD comment helpers for Lupa-compatible `.epb` export.

Member encryption password is embedded in lupa.exe as ZipMaster filespec suffixes:
  *.*<PASSWORD
  {home}\\*.bmp<PASSWORD
and as a bare AnsiString used for extract/Password property.

EOCD Zip comment (required for File→Open): a-p nibble encoding + stream cipher
password COMMENT_PASSWORD, then Base64 of a small license/compatibility INI.
Use create(..., zip_comment=...) or CLI --backup-comment / --zip-comment-from.

Verified: inflate+CRC on empty-backup and lab samples; generated .epb Opens in
Lupa 3.0.30 when comment is present (Restore still fails — deferred).
"""
from __future__ import annotations

import os
import struct
import zlib
from collections.abc import Iterable
from datetime import UTC
from pathlib import Path
from zipfile import ZipFile

# cp1252 / Latin-1 bytes as stored in lupa.exe (len 0x16)
DEFAULT_PASSWORD = b"lk233\xf60,.lop2es3334k\xfc\xdf"

# ZIP EOCD comment cipher (a-p nibble encoding + password stream). Password in lupa.exe.
COMMENT_PASSWORD = b"kl198ee3ewe"

# CRC-32 table (PKZIP / ZipCrypto keystream update — not zlib.crc32 chaining)
_CRC_TABLE: list[int] | None = None


def _crc_table() -> list[int]:
    global _CRC_TABLE
    if _CRC_TABLE is None:
        table: list[int] = []
        for i in range(256):
            c = i
            for _ in range(8):
                c = (0xEDB88320 ^ (c >> 1)) if (c & 1) else (c >> 1)
            table.append(c)
        _CRC_TABLE = table
    return _CRC_TABLE


def _crc32_update(crc: int, b: int) -> int:
    return _crc_table()[(crc ^ b) & 0xFF] ^ (crc >> 8)


class ZipCrypto:
    """PKWARE traditional encryption (ZipCrypto)."""

    def __init__(self, password: bytes):
        self.keys = [0x12345678, 0x23456789, 0x34567890]
        for b in password:
            self._update_keys(b)

    def _update_keys(self, b: int) -> None:
        self.keys[0] = _crc32_update(self.keys[0], b)
        self.keys[1] = (self.keys[1] + (self.keys[0] & 0xFF)) & 0xFFFFFFFF
        self.keys[1] = (self.keys[1] * 134775813 + 1) & 0xFFFFFFFF
        self.keys[2] = _crc32_update(self.keys[2], (self.keys[1] >> 24) & 0xFF)

    def _decrypt_byte(self) -> int:
        temp = (self.keys[2] | 2) & 0xFFFF
        return ((temp * (temp ^ 1)) >> 8) & 0xFF

    def decrypt(self, data: bytes) -> bytes:
        out = bytearray(len(data))
        for i, c in enumerate(data):
            p = c ^ self._decrypt_byte()
            self._update_keys(p)
            out[i] = p
        return bytes(out)

    def encrypt(self, data: bytes) -> bytes:
        out = bytearray(len(data))
        for i, p in enumerate(data):
            out[i] = p ^ self._decrypt_byte()
            self._update_keys(p)
        return bytes(out)


def decrypt_member(
    encrypted: bytes,
    password: bytes,
    *,
    crc: int,
    compress_type: int,
    general_purpose_flag: int,
    dos_time: int,
) -> bytes:
    """Decrypt one local-file payload (csize bytes after name/extra) → plaintext."""
    zc = ZipCrypto(password)
    dec = zc.decrypt(encrypted)
    if len(dec) < 12:
        raise ValueError("encrypted payload too short")
    hdr, body = dec[:12], dec[12:]
    if general_purpose_flag & 0x8:
        expect = (dos_time >> 8) & 0xFF
    else:
        expect = (crc >> 24) & 0xFF
    if hdr[11] != expect:
        raise ValueError(
            f"password check failed (hdr[11]=0x{hdr[11]:02x} expect=0x{expect:02x})"
        )
    if compress_type == 8:
        plain = zlib.decompress(body, -15)
    elif compress_type == 0:
        plain = body
    else:
        raise ValueError(f"unsupported method {compress_type}")
    if (zlib.crc32(plain) & 0xFFFFFFFF) != (crc & 0xFFFFFFFF):
        raise ValueError("crc mismatch after decrypt")
    return plain


def encrypt_member(plaintext: bytes, password: bytes, *, compress_level: int = 6) -> tuple[bytes, int, int]:
    """Compress + ZipCrypto-encrypt one member.

    Returns (encrypted_payload, crc, uncompressed_size).
    Local header must set general_purpose_bit_flag |= 1 and method=8.
    """
    crc = zlib.crc32(plaintext) & 0xFFFFFFFF
    co = zlib.compressobj(compress_level, zlib.DEFLATED, -15)
    compressed = co.compress(plaintext) + co.flush()
    # 12-byte encryption header; last byte = high byte of CRC (no data-descriptor)
    hdr = bytearray(os.urandom(11))
    hdr.append((crc >> 24) & 0xFF)
    zc = ZipCrypto(password)
    enc = zc.encrypt(bytes(hdr) + compressed)
    return enc, crc, len(plaintext)


def extract_epb(
    epb_path: Path | str,
    out_dir: Path | str,
    password: bytes = DEFAULT_PASSWORD,
) -> list[str]:
    """Extract all members with CRC verification. Returns member names."""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    names: list[str] = []
    with ZipFile(epb_path, "r") as zf:
        for info in zf.infolist():
            data = zf.read(info.filename, pwd=password)
            if (zlib.crc32(data) & 0xFFFFFFFF) != (info.CRC & 0xFFFFFFFF):
                raise ValueError(f"crc mismatch: {info.filename}")
            dest = out / info.filename
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
            names.append(info.filename)
    return names


def verify_epb(epb_path: Path | str, password: bytes = DEFAULT_PASSWORD) -> None:
    """Full ZipCrypto decrypt + inflate + CRC for every member (stdlib zipfile)."""
    with ZipFile(epb_path, "r") as zf:
        for info in zf.infolist():
            data = zf.read(info.filename, pwd=password)
            if (zlib.crc32(data) & 0xFFFFFFFF) != (info.CRC & 0xFFFFFFFF):
                raise ValueError(f"crc mismatch: {info.filename}")


def _comment_cd040(st: dict) -> None:
    idx = st["b35e"]
    b348 = (st["b354"] + idx) & 0xFFFFFFFF
    if b348 != 0:
        b348 = (b348 * 0x4E35) & 0xFFFFFFFF
    b352 = (st["arr"][idx] * 0x15A) & 0xFFFFFFFF
    b34c = (b348 + b352) & 0xFFFFFFFF
    b34e = (st["b350"] + b34c) & 0xFFFFFFFF
    b348 = (st["arr"][idx] * 0x4E35 + 1) & 0xFFFFFFFF
    st["b350"] = b352 & 0xFFFF
    st["b354"] = b34e & 0xFFFF
    st["arr"][idx] = b348 & 0xFFFF
    st["b356"] = (b348 ^ b34e) & 0xFFFF
    st["b35e"] = idx + 1


def _comment_cd160(st: dict, pw: bytearray) -> None:
    def pair(i: int) -> int:
        return ((pw[i] << 8) | pw[i + 1]) & 0xFFFF

    st["arr"][0] = pair(0)
    st["b35e"] = 0
    _comment_cd040(st)
    st["b358"] = st["b356"]
    st["arr"][1] = pair(2) ^ st["arr"][0]
    _comment_cd040(st)
    st["b358"] ^= st["b356"]
    st["arr"][2] = pair(4) ^ st["arr"][1]
    _comment_cd040(st)
    st["b358"] ^= st["b356"]
    st["arr"][3] = pair(6) ^ st["arr"][2]
    _comment_cd040(st)
    st["b358"] ^= st["b356"]
    st["arr"][4] = pair(8) ^ st["arr"][3]
    _comment_cd040(st)
    st["b358"] ^= st["b356"]
    st["arr"][5] = pair(10) ^ st["arr"][4]
    _comment_cd040(st)
    st["b358"] ^= st["b356"]
    st["arr"][6] = pair(12) ^ st["arr"][5]
    _comment_cd040(st)
    st["b358"] ^= st["b356"]
    st["arr"][7] = pair(14) ^ st["arr"][6]
    _comment_cd040(st)
    st["b358"] ^= st["b356"]
    st["b35e"] = 0


def decrypt_zip_comment(
    ap_comment: bytes, password: bytes = COMMENT_PASSWORD
) -> bytes:
    """Decrypt EOCD Zip comment (a-p text) → Base64 payload bytes."""
    if len(password) == 0 or len(password) > 16:
        raise ValueError("comment password length must be 1..16")
    if len(ap_comment) % 2:
        raise ValueError("a-p comment length must be even")
    pw = bytearray(0x20)
    pw[: len(password)] = password
    st = {"b350": 0, "b354": 0, "b35e": 0, "b356": 0, "b358": 0, "arr": [0] * 8}
    out = bytearray()
    for i in range(0, len(ap_comment), 2):
        _comment_cd160(st, pw)
        nib = (ap_comment[i + 1] + (ap_comment[i] - 0x61) * 16 + 0x9F) & 0xFF
        b = nib ^ ((st["b358"] >> 8) & 0xFF) ^ (st["b358"] & 0xFF)
        for j in range(16):
            pw[j] ^= b
        out.append(b)
    return bytes(out)


def encrypt_zip_comment(
    b64_payload: bytes, password: bytes = COMMENT_PASSWORD
) -> bytes:
    """Encrypt Base64 payload → a-p EOCD Zip comment (inverse of decrypt_zip_comment)."""
    if len(password) == 0 or len(password) > 16:
        raise ValueError("comment password length must be 1..16")
    pw = bytearray(0x20)
    pw[: len(password)] = password
    st = {"b350": 0, "b354": 0, "b35e": 0, "b356": 0, "b358": 0, "arr": [0] * 8}
    out = bytearray()
    for b in b64_payload:
        _comment_cd160(st, pw)
        nib = b ^ ((st["b358"] >> 8) & 0xFF) ^ (st["b358"] & 0xFF)
        out.append(97 + ((nib >> 4) & 15))
        out.append(97 + (nib & 15))
        for j in range(16):
            pw[j] ^= b
    return bytes(out)


def read_epb_zip_comment(epb_path: Path | str) -> bytes:
    data = Path(epb_path).read_bytes()
    i = data.rfind(b"PK\x05\x06")
    if i < 0:
        raise ValueError("EOCD not found")
    cl = struct.unpack_from("<H", data, i + 20)[0]
    return data[i + 22 : i + 22 + cl]


def decode_epb_comment_ini(epb_path: Path | str) -> bytes:
    """Decrypt + Base64-decode the EOCD comment to plaintext INI bytes."""
    import base64

    b64 = decrypt_zip_comment(read_epb_zip_comment(epb_path))
    return base64.b64decode(b64)


def build_backup_zip_comment(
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
    import base64
    from datetime import datetime

    if changed is None:
        # Delphi TDateTime-ish: days since 1899-12-30 UTC
        epoch = datetime(1899, 12, 30, tzinfo=UTC)
        changed = f"{(datetime.now(UTC) - epoch).total_seconds() / 86400:.10f}".rstrip(
            "0"
        ).rstrip(".")
    ini = (
        f"[common]\r\n"
        f"version={version}\r\n"
        f"licenseid={licenseid}\r\n"
        f"productstr={productstr}\r\n"
        f"formatstr={formatstr}\r\n"
        f"pages={pages}\r\n"
        f"changed={changed}\r\n"
        f"comment={comment}\r\n"
    ).encode("cp1255", errors="replace")
    return encrypt_zip_comment(base64.b64encode(ini))


def create_epb(
    members: Iterable[tuple[str, bytes]],
    out_path: Path | str,
    password: bytes = DEFAULT_PASSWORD,
    *,
    compress_level: int = 6,
    zip_comment: bytes | None = None,
) -> None:
    """Write a ZipCrypto-encrypted `.epb` (ZipMaster-compatible traditional encryption).

    Each item is (arcname, plaintext_bytes). Uses data-descriptor-free local headers
    (flag bit0 set, bit3 clear) like empty-backup.epb.

    ``zip_comment`` must be the encrypted a-p EOCD comment Lupa checks on open/restore
    (licenseid / version). Omit only for crypto self-tests — GUI will reject empty comments.
    """
    out_path = Path(out_path)
    # Build manually so encryption flags match Lupa (zipfile cannot write ZipCrypto).
    local_parts: list[bytes] = []
    central_parts: list[bytes] = []
    offset = 0
    count = 0
    for name, plain in members:
        name_b = name.encode("cp437", errors="replace")
        enc, crc, usize = encrypt_member(plain, password, compress_level=compress_level)
        # ver 20, flag encrypt|?, method deflate, time/date 0
        gp = 0x0003  # match empty-backup.epb
        meth = 8
        mtime = 0
        mdate = 0
        # ext attr: FILE_ATTRIBUTE_ARCHIVE (0x20) like Lupa samples; ascii flag for .dat
        eattr = 0x20
        iattr = 1 if name.lower().endswith(".dat") else 0
        local = struct.pack(
            "<IHHHHHIIIHH",
            0x04034B50,
            20,
            gp,
            meth,
            mtime,
            mdate,
            crc,
            len(enc),
            usize,
            len(name_b),
            0,
        )
        local += name_b + enc
        central = struct.pack(
            "<IHHHHHHIIIHHHHHII",
            0x02014B50,
            20,  # made by
            20,  # needed
            gp,
            meth,
            mtime,
            mdate,
            crc,
            len(enc),
            usize,
            len(name_b),
            0,  # extra
            0,  # comment
            0,  # disk start
            iattr,
            eattr,
            offset,
        )
        central += name_b
        local_parts.append(local)
        central_parts.append(central)
        offset += len(local)
        count += 1

    body = b"".join(local_parts)
    central_dir = b"".join(central_parts)
    comment = zip_comment or b""
    end = struct.pack(
        "<IHHHHIIH",
        0x06054B50,
        0,
        0,
        count,
        count,
        len(central_dir),
        len(body),
        len(comment),
    )
    out_path.write_bytes(body + central_dir + end + comment)

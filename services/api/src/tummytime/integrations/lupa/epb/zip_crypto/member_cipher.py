"""Compress and ZipCrypto-encrypt one `.epb` zip member."""

import os
import zlib

from .zip_crypto import ZipCrypto


class ZipMemberCipher:
    """Encrypt or decrypt one local-file payload."""

    def encrypt(
        self, plaintext: bytes, password: bytes, *, compress_level: int = 6
    ) -> tuple[bytes, int, int]:
        """Return (encrypted_payload, crc, uncompressed_size)."""
        crc = zlib.crc32(plaintext) & 0xFFFFFFFF
        compressed = self._deflate(plaintext, compress_level)
        header = self._encryption_header(crc)
        encrypted = ZipCrypto(password).encrypt(header + compressed)
        return encrypted, crc, len(plaintext)

    def decrypt(
        self,
        encrypted: bytes,
        password: bytes,
        *,
        crc: int,
        compress_type: int,
        general_purpose_flag: int,
        dos_time: int,
    ) -> bytes:
        plain_payload = ZipCrypto(password).decrypt(encrypted)
        header, body = self._split_header(plain_payload)
        self._check_password(header, crc, general_purpose_flag, dos_time)
        plain = self._inflate(body, compress_type)
        self._check_crc(plain, crc)
        return plain

    @staticmethod
    def _deflate(plaintext: bytes, compress_level: int) -> bytes:
        compressor = zlib.compressobj(compress_level, zlib.DEFLATED, -15)
        return compressor.compress(plaintext) + compressor.flush()

    @staticmethod
    def _encryption_header(crc: int) -> bytes:
        header = bytearray(os.urandom(11))
        header.append((crc >> 24) & 0xFF)
        return bytes(header)

    @staticmethod
    def _split_header(decrypted: bytes) -> tuple[bytes, bytes]:
        if len(decrypted) < 12:
            raise ValueError("encrypted payload too short")
        return decrypted[:12], decrypted[12:]

    @staticmethod
    def _check_password(header: bytes, crc: int, general_purpose_flag: int, dos_time: int) -> None:
        if general_purpose_flag & 0x8:
            expect = (dos_time >> 8) & 0xFF
        else:
            expect = (crc >> 24) & 0xFF
        if header[11] != expect:
            raise ValueError(
                f"password check failed (hdr[11]=0x{header[11]:02x} expect=0x{expect:02x})"
            )

    @staticmethod
    def _inflate(body: bytes, compress_type: int) -> bytes:
        if compress_type == 8:
            return zlib.decompress(body, -15)
        if compress_type == 0:
            return body
        raise ValueError(f"unsupported method {compress_type}")

    @staticmethod
    def _check_crc(plain: bytes, crc: int) -> None:
        if (zlib.crc32(plain) & 0xFFFFFFFF) != (crc & 0xFFFFFFFF):
            raise ValueError("crc mismatch after decrypt")

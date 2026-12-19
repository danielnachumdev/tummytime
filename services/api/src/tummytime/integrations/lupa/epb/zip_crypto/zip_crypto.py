"""PKWARE traditional encryption (ZipCrypto)."""


class ZipCrypto:
    """PKWARE traditional encryption (ZipCrypto)."""

    _CRC_TABLE: list[int] | None = None

    def __init__(self, password: bytes) -> None:
        self.keys = [0x12345678, 0x23456789, 0x34567890]
        for b in password:
            self._update_keys(b)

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

    def _update_keys(self, b: int) -> None:
        self.keys[0] = self._crc32_update(self.keys[0], b)
        self.keys[1] = (self.keys[1] + (self.keys[0] & 0xFF)) & 0xFFFFFFFF
        self.keys[1] = (self.keys[1] * 134775813 + 1) & 0xFFFFFFFF
        self.keys[2] = self._crc32_update(self.keys[2], (self.keys[1] >> 24) & 0xFF)

    def _decrypt_byte(self) -> int:
        temp = (self.keys[2] | 2) & 0xFFFF
        return ((temp * (temp ^ 1)) >> 8) & 0xFF

    @classmethod
    def _crc32_update(cls, crc: int, b: int) -> int:
        return cls._crc_table()[(crc ^ b) & 0xFF] ^ (crc >> 8)

    @classmethod
    def _crc_table(cls) -> list[int]:
        if cls._CRC_TABLE is None:
            cls._CRC_TABLE = cls._build_crc_table()
        return cls._CRC_TABLE

    @staticmethod
    def _build_crc_table() -> list[int]:
        table: list[int] = []
        for i in range(256):
            c = i
            for _ in range(8):
                c = (0xEDB88320 ^ (c >> 1)) if (c & 1) else (c >> 1)
            table.append(c)
        return table

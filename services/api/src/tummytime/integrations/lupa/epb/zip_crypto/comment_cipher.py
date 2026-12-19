"""Lupa EOCD Zip comment cipher (a-p nibble encoding + password stream)."""

from .passwords import COMMENT_PASSWORD


class LupaCommentCipher:
    """Encrypt or decrypt the EOCD comment Lupa checks on File → Open."""

    def decrypt(self, ap_comment: bytes, password: bytes = COMMENT_PASSWORD) -> bytes:
        """Decrypt EOCD Zip comment (a-p text) → Base64 payload bytes."""
        self._require_password(password)
        if len(ap_comment) % 2:
            raise ValueError("a-p comment length must be even")
        pw = self._password_block(password)
        state = self._fresh_state()
        out = bytearray()
        for i in range(0, len(ap_comment), 2):
            self._comment_cd160(state, pw)
            nibble = (ap_comment[i + 1] + (ap_comment[i] - 0x61) * 16 + 0x9F) & 0xFF
            plain = nibble ^ ((state["b358"] >> 8) & 0xFF) ^ (state["b358"] & 0xFF)
            self._xor_password(pw, plain)
            out.append(plain)
        return bytes(out)

    def encrypt(self, b64_payload: bytes, password: bytes = COMMENT_PASSWORD) -> bytes:
        """Encrypt Base64 payload → a-p EOCD Zip comment."""
        self._require_password(password)
        pw = self._password_block(password)
        state = self._fresh_state()
        out = bytearray()
        for plain in b64_payload:
            self._comment_cd160(state, pw)
            nibble = plain ^ ((state["b358"] >> 8) & 0xFF) ^ (state["b358"] & 0xFF)
            out.append(97 + ((nibble >> 4) & 15))
            out.append(97 + (nibble & 15))
            self._xor_password(pw, plain)
        return bytes(out)

    @staticmethod
    def _require_password(password: bytes) -> None:
        if len(password) == 0 or len(password) > 16:
            raise ValueError("comment password length must be 1..16")

    @staticmethod
    def _password_block(password: bytes) -> bytearray:
        block = bytearray(0x20)
        block[: len(password)] = password
        return block

    @staticmethod
    def _fresh_state() -> dict:
        return {"b350": 0, "b354": 0, "b35e": 0, "b356": 0, "b358": 0, "arr": [0] * 8}

    @staticmethod
    def _xor_password(pw: bytearray, plain: int) -> None:
        for j in range(16):
            pw[j] ^= plain

    def _comment_cd160(self, state: dict, pw: bytearray) -> None:
        state["arr"][0] = self._pair(pw, 0)
        state["b35e"] = 0
        self._comment_cd040(state)
        state["b358"] = state["b356"]
        for index, offset in enumerate(range(2, 16, 2), start=1):
            state["arr"][index] = self._pair(pw, offset) ^ state["arr"][index - 1]
            self._comment_cd040(state)
            state["b358"] ^= state["b356"]
        state["b35e"] = 0

    def _comment_cd040(self, state: dict) -> None:
        idx = state["b35e"]
        mixed = self._mix_index(state, idx)
        state["b350"] = ((state["arr"][idx] * 0x15A) & 0xFFFFFFFF) & 0xFFFF
        state["b354"] = mixed["b34e"] & 0xFFFF
        state["arr"][idx] = mixed["b348"] & 0xFFFF
        state["b356"] = (mixed["b348"] ^ mixed["b34e"]) & 0xFFFF
        state["b35e"] = idx + 1

    @staticmethod
    def _mix_index(state: dict, idx: int) -> dict[str, int]:
        b348 = (state["b354"] + idx) & 0xFFFFFFFF
        if b348 != 0:
            b348 = (b348 * 0x4E35) & 0xFFFFFFFF
        b352 = (state["arr"][idx] * 0x15A) & 0xFFFFFFFF
        b34c = (b348 + b352) & 0xFFFFFFFF
        b34e = (state["b350"] + b34c) & 0xFFFFFFFF
        b348 = (state["arr"][idx] * 0x4E35 + 1) & 0xFFFFFFFF
        return {"b348": b348, "b34e": b34e}

    @staticmethod
    def _pair(pw: bytearray, index: int) -> int:
        return ((pw[index] << 8) | pw[index + 1]) & 0xFFFF

"""Encrypt Lupa OAuth tokens at rest (derived from TOKEN_PEPPER)."""

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from ....config import get_settings


class LupaTokenCipher:
    """Seal and open stored Lupa access/refresh tokens."""

    def seal(self, plaintext: str) -> str:
        return self._fernet().encrypt(plaintext.encode("utf-8")).decode("ascii")

    def open(self, token: str) -> str | None:
        try:
            return self._fernet().decrypt(token.encode("ascii")).decode("utf-8")
        except (InvalidToken, ValueError):
            return None

    def _fernet(self) -> Fernet:
        pepper = get_settings().token_pepper.encode("utf-8")
        digest = hashlib.sha256(b"tummytime-lupa-oauth:" + pepper).digest()
        return Fernet(base64.urlsafe_b64encode(digest))

"""Encrypt Lupa OAuth tokens at rest (derived from TOKEN_PEPPER)."""

from __future__ import annotations

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from tummytime.config import get_settings


def _fernet() -> Fernet:
    pepper = get_settings().token_pepper.encode("utf-8")
    digest = hashlib.sha256(b"tummytime-lupa-oauth:" + pepper).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def seal(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode("utf-8")).decode("ascii")


def open_sealed(token: str) -> str | None:
    try:
        return _fernet().decrypt(token.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError):
        return None

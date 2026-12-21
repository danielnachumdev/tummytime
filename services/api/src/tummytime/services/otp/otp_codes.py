"""Generate and hash one-time email codes."""

import hashlib
import hmac
import secrets

from ...config import get_settings


class OtpCodes:
    """Six-digit codes, hashed at rest with the app token pepper."""

    LENGTH = 6
    TTL_MINUTES = 10

    @staticmethod
    def generate() -> str:
        upper = 10**OtpCodes.LENGTH
        return f"{secrets.randbelow(upper):0{OtpCodes.LENGTH}d}"

    @staticmethod
    def digest(code: str) -> str:
        pepper = get_settings().token_pepper
        payload = f"{pepper}:otp:{code.strip()}".encode()
        return hashlib.sha256(payload).hexdigest()

    @staticmethod
    def matches(code: str, digest: str) -> bool:
        return hmac.compare_digest(OtpCodes.digest(code), digest)

"""Redact bearer-like path tokens before they reach access logs."""

import re

_TOKEN_PATH = re.compile(
    r"(/(?:auth/invites|auth/waitlist|public/album-shares|public/celebration-shares)/)[^/?#]+"
)


class AccessLogPath:
    """Replace invite, waitlist, and share tokens in a request path with a placeholder."""

    def redact(self, path: str) -> str:
        return _TOKEN_PATH.sub(r"\1[redacted]", path)

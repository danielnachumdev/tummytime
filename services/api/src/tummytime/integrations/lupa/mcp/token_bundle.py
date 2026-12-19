"""OAuth token payload returned by Lupa's token endpoint."""

from dataclasses import dataclass
from datetime import datetime
from typing import Any


@dataclass
class TokenBundle:
    access_token: str
    refresh_token: str | None
    expires_at: datetime | None
    token_type: str = "Bearer"
    raw: dict[str, Any] | None = None

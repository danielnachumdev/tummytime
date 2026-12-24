"""Per-user time zone stored in ``users.preferences_json``."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException

from ..db.models import User

AUTO = "auto"
MANUAL = "manual"
UTC_NAME = "UTC"


def validate_iana(name: str) -> str:
    """Return a canonical IANA zone name, or raise 422."""
    cleaned = name.strip()
    if not cleaned:
        raise HTTPException(status_code=422, detail="Unknown time zone")
    try:
        ZoneInfo(cleaned)
    except (ZoneInfoNotFoundError, ValueError, KeyError) as exc:
        raise HTTPException(status_code=422, detail="Unknown time zone") from exc
    return cleaned


def _prefs(user: User) -> dict:
    try:
        data = json.loads(user.preferences_json or "{}")
    except json.JSONDecodeError:
        return {}
    return data if isinstance(data, dict) else {}


def _stored_zone(raw: object) -> str | None:
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        return validate_iana(raw)
    except HTTPException:
        return None


def timezone_mode(user: User) -> str:
    mode = _prefs(user).get("timezone_mode")
    return MANUAL if mode == MANUAL else AUTO


def timezone_override(user: User) -> str | None:
    return _stored_zone(_prefs(user).get("timezone"))


def detected_timezone(user: User) -> str | None:
    return _stored_zone(_prefs(user).get("detected_timezone"))


def iana_for_user(user: User | None) -> str | None:
    """Manual override, else the last detected zone, else unknown."""
    if user is None:
        return None
    if timezone_mode(user) == MANUAL:
        override = timezone_override(user)
        if override:
            return override
    return detected_timezone(user)


def effective_timezone_name(user: User | None) -> str:
    """IANA name used when no request offset is available."""
    return iana_for_user(user) or UTC_NAME


def local_date_for_user(user: User | None, now: datetime | None = None) -> date:
    instant = now or datetime.now(UTC)
    if instant.tzinfo is None:
        instant = instant.replace(tzinfo=UTC)
    zone = iana_for_user(user)
    if zone:
        return instant.astimezone(ZoneInfo(zone)).date()
    return instant.astimezone(UTC).date()


def local_hour_for_user(user: User | None, now: datetime) -> int:
    instant = now if now.tzinfo is not None else now.replace(tzinfo=UTC)
    zone = iana_for_user(user)
    if zone:
        return instant.astimezone(ZoneInfo(zone)).hour
    return instant.astimezone(UTC).hour

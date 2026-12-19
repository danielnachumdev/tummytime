import json
from datetime import UTC, datetime, timedelta

from ...db.models import User

NUDGE_COOLDOWN = timedelta(hours=12)


class CareNudgePrefs:
    """Read and write care-nudge flags stored in ``users.preferences_json``."""

    @staticmethod
    def public(user: User) -> dict[str, bool]:
        raw = CareNudgePrefs.raw(user)
        master = CareNudgePrefs.flag(raw, "nudges_enabled", False)
        return {
            "nudges_enabled": master,
            "nudges_push": CareNudgePrefs.flag(raw, "nudges_push", True),
            "nudges_in_app": CareNudgePrefs.flag(raw, "nudges_in_app", True),
            "nudge_feed_gap": CareNudgePrefs.flag(raw, "nudge_feed_gap", True),
            "nudge_diaper_gap": CareNudgePrefs.flag(raw, "nudge_diaper_gap", True),
            "nudge_measurement_gap": CareNudgePrefs.flag(raw, "nudge_measurement_gap", True),
        }

    @staticmethod
    def raw(user: User) -> dict:
        try:
            data = json.loads(user.preferences_json or "{}")
            return data if isinstance(data, dict) else {}
        except json.JSONDecodeError:
            return {}

    @staticmethod
    def flag(prefs: dict, key: str, default: bool) -> bool:
        value = prefs.get(key)
        if value is None:
            return default
        return bool(value)

    @staticmethod
    def last_map(raw: dict) -> dict:
        last_map = raw.get("nudge_last")
        if not isinstance(last_map, dict):
            return {}
        return last_map

    @staticmethod
    def cooling_down(prev: object, now: datetime) -> bool:
        if not isinstance(prev, str):
            return False
        try:
            prev_dt = CareNudgePrefs.aware(datetime.fromisoformat(prev))
        except ValueError:
            return False
        return now - prev_dt < NUDGE_COOLDOWN

    @staticmethod
    def aware(ts: datetime) -> datetime:
        if ts.tzinfo is None:
            return ts.replace(tzinfo=UTC)
        return ts.astimezone(UTC)

    @staticmethod
    def stamp(now: datetime) -> str:
        return now.isoformat().replace("+00:00", "Z")

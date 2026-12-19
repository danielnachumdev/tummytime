import json

from tummytime.models import User


class UserLocale:
    """Resolve the SPA language stored in ``users.preferences_json``."""

    DEFAULT = "he"
    SUPPORTED = frozenset({"en", "he"})

    @classmethod
    def for_user(cls, user: User | None) -> str:
        if user is None:
            return cls.DEFAULT
        return cls.from_preferences_json(user.preferences_json)

    @classmethod
    def from_preferences_json(cls, raw: str | None) -> str:
        try:
            data = json.loads(raw or "{}")
        except json.JSONDecodeError:
            return cls.DEFAULT
        if not isinstance(data, dict):
            return cls.DEFAULT
        return cls.normalize(data.get("locale"))

    @classmethod
    def normalize(cls, value: object) -> str:
        if not isinstance(value, str):
            return cls.DEFAULT
        code = value.strip().lower().split("-", 1)[0]
        if code in cls.SUPPORTED:
            return code
        return cls.DEFAULT

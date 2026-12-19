import json

from ..db.models import User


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

    @classmethod
    def for_catalog(cls, locale: str | None) -> str:
        """Locale for bilingual catalog rows requested by the SPA."""
        if isinstance(locale, str) and locale.strip().lower().startswith("he"):
            return "he"
        return "en"

    @classmethod
    def pick(cls, locale: str | None, *, en: str, he: str) -> str:
        return he if cls.for_catalog(locale) == "he" else en

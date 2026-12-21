from datetime import UTC, date, datetime

from .archive_error import FamilyArchiveError


class ArchiveCodec:
    """Serialize and parse archive JSON scalars."""

    @staticmethod
    def dump_dt(value: datetime | None) -> str | None:
        if value is None:
            return None
        return ArchiveCodec._aware(value).isoformat().replace("+00:00", "Z")

    @staticmethod
    def dump_date(value: date | None) -> str | None:
        if value is None:
            return None
        return value.isoformat()

    @staticmethod
    def load_dt(value: object, *, field: str) -> datetime:
        if not isinstance(value, str) or not value.strip():
            raise FamilyArchiveError(f"Archive field {field} must be a datetime")
        text = value.strip()
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        try:
            return ArchiveCodec._aware(datetime.fromisoformat(text))
        except ValueError as exc:
            raise FamilyArchiveError(f"Archive field {field} is not a valid datetime") from exc

    @staticmethod
    def load_optional_dt(value: object, *, field: str) -> datetime | None:
        if value is None or value == "":
            return None
        return ArchiveCodec.load_dt(value, field=field)

    @staticmethod
    def load_date(value: object, *, field: str) -> date:
        if not isinstance(value, str) or not value.strip():
            raise FamilyArchiveError(f"Archive field {field} must be a date")
        try:
            return date.fromisoformat(value.strip())
        except ValueError as exc:
            raise FamilyArchiveError(f"Archive field {field} is not a valid date") from exc

    @staticmethod
    def load_optional_date(value: object, *, field: str) -> date | None:
        if value is None or value == "":
            return None
        return ArchiveCodec.load_date(value, field=field)

    @staticmethod
    def load_int(value: object, *, field: str) -> int:
        if isinstance(value, bool) or not isinstance(value, int):
            raise FamilyArchiveError(f"Archive field {field} must be an integer")
        return value

    @staticmethod
    def load_optional_int(value: object, *, field: str) -> int | None:
        if value is None:
            return None
        return ArchiveCodec.load_int(value, field=field)

    @staticmethod
    def load_str(value: object, *, field: str) -> str:
        if not isinstance(value, str):
            raise FamilyArchiveError(f"Archive field {field} must be a string")
        return value

    @staticmethod
    def load_optional_str(value: object, *, field: str) -> str | None:
        if value is None:
            return None
        return ArchiveCodec.load_str(value, field=field)

    @staticmethod
    def load_bool(value: object, *, field: str) -> bool:
        if not isinstance(value, bool):
            raise FamilyArchiveError(f"Archive field {field} must be a boolean")
        return value

    @staticmethod
    def load_optional_float(value: object, *, field: str) -> float | None:
        if value is None:
            return None
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise FamilyArchiveError(f"Archive field {field} must be a number")
        return float(value)

    @staticmethod
    def row(value: object, *, label: str) -> dict:
        if not isinstance(value, dict):
            raise FamilyArchiveError(f"Archive {label} rows must be objects")
        return value

    @staticmethod
    def _aware(value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)

import csv
import io
from datetime import UTC, date, datetime

from .migration_error import FamilyMigrationError


class MigrationCsvCodec:
    """Read and write migration spreadsheet files."""

    @staticmethod
    def dump(columns: tuple[str, ...], rows: list[dict[str, str]]) -> str:
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=columns, lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow({col: row.get(col, "") for col in columns})
        return buf.getvalue()

    @staticmethod
    def load(
        raw: bytes,
        *,
        filename: str,
        required: tuple[str, ...],
        columns: tuple[str, ...] | None = None,
    ) -> list[dict[str, str]]:
        reader, field_map = MigrationCsvCodec._reader(raw, filename=filename, required=required)
        keep = columns if columns is not None else tuple(field_map)
        return [MigrationCsvCodec._row(row, field_map, keep) for row in reader]

    @staticmethod
    def cell(row: dict[str, str], key: str) -> str:
        return (row.get(key) or "").strip()

    @staticmethod
    def parse_date(raw: str, *, field: str) -> date:
        try:
            return date.fromisoformat(raw)
        except ValueError as exc:
            raise FamilyMigrationError(f"{field} must be YYYY-MM-DD") from exc

    @staticmethod
    def parse_optional_date(raw: str, *, field: str) -> date | None:
        if not raw:
            return None
        return MigrationCsvCodec.parse_date(raw, field=field)

    @staticmethod
    def parse_dt(raw: str, *, field: str) -> datetime:
        if len(raw) == 10:
            day = MigrationCsvCodec.parse_date(raw, field=field)
            return datetime(day.year, day.month, day.day, tzinfo=UTC)
        text = raw[:-1] + "+00:00" if raw.endswith("Z") else raw
        try:
            value = datetime.fromisoformat(text)
        except ValueError as exc:
            raise FamilyMigrationError(f"{field} must be an ISO-8601 datetime") from exc
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)

    @staticmethod
    def parse_optional_float(raw: str, *, field: str) -> float | None:
        if not raw:
            return None
        try:
            return float(raw)
        except ValueError as exc:
            raise FamilyMigrationError(f"{field} must be a number") from exc

    @staticmethod
    def parse_optional_int(raw: str, *, field: str) -> int | None:
        if not raw:
            return None
        try:
            return int(raw)
        except ValueError as exc:
            raise FamilyMigrationError(f"{field} must be a whole number") from exc

    @staticmethod
    def _reader(
        raw: bytes, *, filename: str, required: tuple[str, ...]
    ) -> tuple[csv.DictReader, dict[str, str]]:
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise FamilyMigrationError(f"{filename} must be UTF-8") from exc
        reader = csv.DictReader(io.StringIO(text))
        if reader.fieldnames is None:
            raise FamilyMigrationError(f"{filename} has no header row")
        field_map = {name.strip().lower(): name for name in reader.fieldnames if name}
        missing = [col for col in required if col not in field_map]
        if missing:
            raise FamilyMigrationError(f"{filename} is missing columns: {', '.join(missing)}")
        return reader, field_map

    @staticmethod
    def _row(
        row: dict[str, str | None], field_map: dict[str, str], columns: tuple[str, ...]
    ) -> dict[str, str]:
        values = {}
        for col in columns:
            source = field_map.get(col)
            raw = "" if source is None else row.get(source)
            values[col] = "" if raw is None else str(raw)
        return values

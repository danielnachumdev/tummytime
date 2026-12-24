import csv
import io
from datetime import datetime

from fastapi import HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ...db.models import CareEvent
from ...gateways.care import CareGateway
from ...schemas import CareEventImportResult
from .details import CareEventDetails
from .kinds import CareEventKinds
from .presenter import CarePresenter
from .sleep_wake import end_sleep_after_import


class CareCsvService:
    def __init__(self, db: Session) -> None:
        self._gateway = CareGateway(db)
        self._details = CareEventDetails()

    def export_csv(
        self,
        baby_id: int,
        *,
        from_: datetime | None,
        to: datetime | None,
    ) -> Response:
        events = self._gateway.list_events(
            baby_id,
            ascending=True,
            from_=self._bound(from_),
            to=self._bound(to),
        )
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=CareEventKinds.CSV_COLUMNS, lineterminator="\n")
        writer.writeheader()
        for event in events:
            writer.writerow(self._row(event))
        filename = f"tummytime-care-events-baby-{baby_id}.csv"
        return Response(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    def import_csv(self, *, baby_id: int, reporter_id: int, raw: bytes) -> CareEventImportResult:
        reader, field_map = self._reader(raw)
        created = 0
        skipped = 0
        errors: list[str] = []
        for row_num, row in enumerate(reader, start=2):
            outcome = self._import_row(baby_id, reporter_id, row_num, row, field_map)
            if outcome == "created":
                created += 1
            elif outcome == "skipped":
                skipped += 1
            elif outcome:
                errors.append(outcome)
        self._gateway.flush()
        end_sleep_after_import(self._gateway, baby_id)
        self._gateway.commit()
        return CareEventImportResult(created=created, skipped=skipped, errors=errors)

    def _import_row(
        self,
        baby_id: int,
        reporter_id: int,
        row_num: int,
        row: dict[str, str | None],
        field_map: dict[str, str],
    ) -> str | None:
        kind = self._cell(row, field_map, "kind").strip().lower()
        recorded_raw = self._cell(row, field_map, "recorded_at").strip()
        if self._blank_row(row, field_map, kind, recorded_raw):
            return None
        if kind not in CareEventKinds.ALL:
            return f"Row {row_num}: invalid kind {kind!r}"
        try:
            recorded_at = self._parse_recorded_at(recorded_raw)
        except ValueError:
            return f"Row {row_num}: invalid recorded_at {recorded_raw!r}"
        try:
            duration_seconds = self._parse_optional_int(
                self._cell(row, field_map, "duration_seconds")
            )
            event_id = self._parse_optional_int(self._cell(row, field_map, "id"))
            details = self._row_details(kind, row, field_map)
        except ValueError:
            return f"Row {row_num}: invalid id, duration_seconds, or amount"
        except HTTPException as exc:
            return f"Row {row_num}: {exc.detail}"
        return self._upsert(
            baby_id,
            reporter_id,
            row_num,
            event_id,
            kind,
            recorded_at,
            duration_seconds,
            self._cell(row, field_map, "notes").strip() or None,
            details,
        )

    def _upsert(
        self,
        baby_id: int,
        reporter_id: int,
        row_num: int,
        event_id: int | None,
        kind: str,
        recorded_at: datetime,
        duration_seconds: int | None,
        notes: str | None,
        details: dict[str, float | str | None] | None,
    ) -> str:
        existing = self._existing(baby_id, event_id, row_num)
        if isinstance(existing, str):
            return existing
        if existing is not None:
            existing.kind = kind
            existing.recorded_at = recorded_at
            existing.duration_seconds = duration_seconds
            existing.notes = notes
            existing.reporter_user_id = reporter_id
            if details is not None:
                self._apply_details(existing, details)
            return "skipped"
        event = CareEvent(
            baby_id=baby_id,
            kind=kind,
            recorded_at=recorded_at,
            duration_seconds=duration_seconds,
            notes=notes,
            reporter_user_id=reporter_id,
        )
        if details is not None:
            self._apply_details(event, details)
        self._gateway.add(event)
        return "created"

    def _row_details(
        self,
        kind: str,
        row: dict[str, str | None],
        field_map: dict[str, str],
    ) -> dict[str, float | str | None] | None:
        detail_cols = ("amount", "amount_unit", "label", "detail", "milk_kind", "start_side")
        if not any(col in field_map for col in detail_cols):
            if kind == "temperature":
                raise HTTPException(status_code=400, detail="Temperature needs an amount")
            if kind == "feed_bottle":
                raise HTTPException(status_code=400, detail="Bottle needs an amount")
            return None
        amount_raw = self._cell(row, field_map, "amount").strip()
        amount = float(amount_raw) if amount_raw else None
        return self._details.normalize(
            kind,
            amount=amount,
            amount_unit=self._cell(row, field_map, "amount_unit").strip() or None,
            label=self._cell(row, field_map, "label").strip() or None,
            detail=self._cell(row, field_map, "detail").strip() or None,
            milk_kind=self._cell(row, field_map, "milk_kind").strip() or None,
            start_side=self._cell(row, field_map, "start_side").strip() or None,
        )

    @staticmethod
    def _apply_details(event: CareEvent, details: dict[str, float | str | None]) -> None:
        event.amount = details["amount"] if isinstance(details["amount"], float) else None
        event.amount_unit = _optional_str(details["amount_unit"])
        event.label = _optional_str(details["label"])
        event.detail = _optional_str(details["detail"])
        event.milk_kind = _optional_str(details["milk_kind"])
        event.start_side = _optional_str(details["start_side"])

    def _existing(self, baby_id: int, event_id: int | None, row_num: int) -> CareEvent | str | None:
        if event_id is None:
            return None
        existing = self._gateway.get(event_id)
        if existing is not None and existing.baby_id != baby_id:
            return f"Row {row_num}: id {event_id} belongs to another baby"
        return existing

    def _reader(self, raw: bytes) -> tuple[csv.DictReader, dict[str, str]]:
        if not raw:
            raise HTTPException(status_code=400, detail="Empty CSV file")
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise HTTPException(status_code=400, detail="CSV must be UTF-8") from exc
        reader = csv.DictReader(io.StringIO(text))
        if reader.fieldnames is None:
            raise HTTPException(status_code=400, detail="CSV has no header row")
        field_map = {name.strip().lower(): name for name in reader.fieldnames if name}
        missing = [col for col in ("recorded_at", "kind") if col not in field_map]
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"Missing required CSV columns: {', '.join(missing)}",
            )
        return reader, field_map

    @staticmethod
    def _row(event: CareEvent) -> dict[str, str | int]:
        return {
            "id": event.id,
            "recorded_at": CarePresenter.aware(event.recorded_at)
            .isoformat()
            .replace("+00:00", "Z"),
            "kind": event.kind,
            "duration_seconds": ("" if event.duration_seconds is None else event.duration_seconds),
            "notes": event.notes or "",
            "amount": "" if event.amount is None else event.amount,
            "amount_unit": event.amount_unit or "",
            "label": event.label or "",
            "detail": event.detail or "",
            "milk_kind": event.milk_kind or "",
            "start_side": event.start_side or "",
        }

    @staticmethod
    def _bound(value: datetime | None) -> datetime | None:
        if value is None:
            return None
        return CarePresenter.aware(value)

    @staticmethod
    def _cell(row: dict[str, str | None], field_map: dict[str, str], col: str) -> str:
        key = field_map.get(col)
        if key is None:
            return ""
        value = row.get(key)
        return "" if value is None else str(value)

    @staticmethod
    def _blank_row(
        row: dict[str, str | None],
        field_map: dict[str, str],
        kind: str,
        recorded_raw: str,
    ) -> bool:
        return (
            not kind
            and not recorded_raw
            and not CareCsvService._cell(row, field_map, "id").strip()
            and not CareCsvService._cell(row, field_map, "notes").strip()
        )

    @staticmethod
    def _parse_recorded_at(raw: str) -> datetime:
        text = raw.strip()
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        parsed = datetime.fromisoformat(text)
        return CarePresenter.aware(parsed)

    @staticmethod
    def _parse_optional_int(raw: str | None) -> int | None:
        if raw is None:
            return None
        text = raw.strip()
        if not text:
            return None
        return int(text)


def _optional_str(value: float | str | None) -> str | None:
    return value if isinstance(value, str) else None

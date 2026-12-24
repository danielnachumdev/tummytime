from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import CareEvent, Measurement, Milestone, PumpSession
from ...gateways.care import CareGateway
from ...gateways.growth import GrowthGateway
from ...gateways.milestones import MilestoneGateway
from ...gateways.pump import PumpGateway
from ...services.care.details import CareEventDetails
from ...services.care.kinds import CareEventKinds
from ...services.pump import PumpService
from .csv_codec import MigrationCsvCodec
from .migration_error import FamilyMigrationError


class FamilyMigrationRecordImport:
    """Insert care events, measurements, and milestones from migration CSVs."""

    def __init__(self, db: Session) -> None:
        self._care = CareGateway(db)
        self._growth = GrowthGateway(db)
        self._milestones = MilestoneGateway(db)
        self._pumps = PumpGateway(db)
        self._csv = MigrationCsvCodec()
        self._details = CareEventDetails()

    def care(self, rows: list[dict[str, str]], keys: dict[str, int], reporter_id: int) -> int:
        created = 0
        for index, row in enumerate(rows, start=2):
            if self._blank(row, "kind", "recorded_at"):
                continue
            self._care.add(self._care_event(row, keys, reporter_id, index))
            created += 1
        return created

    def measurements(
        self, rows: list[dict[str, str]], keys: dict[str, int], reporter_id: int
    ) -> int:
        created = 0
        for index, row in enumerate(rows, start=2):
            if self._blank(row, "recorded_at", "weight_kg", "height_cm", "head_cm"):
                continue
            self._growth.add(self._measurement(row, keys, reporter_id, index))
            created += 1
        return created

    def milestones(self, rows: list[dict[str, str]], keys: dict[str, int], reporter_id: int) -> int:
        created = 0
        for index, row in enumerate(rows, start=2):
            if self._blank(row, "title"):
                continue
            self._milestones.add(self._milestone(row, keys, reporter_id, index))
            created += 1
        return created

    def _care_event(
        self, row: dict[str, str], keys: dict[str, int], reporter_id: int, index: int
    ) -> CareEvent:
        kind = self._csv.cell(row, "kind").lower()
        if kind not in CareEventKinds.ALL:
            raise FamilyMigrationError(f"care_events.csv row {index} has invalid kind {kind!r}")
        recorded = self._csv.cell(row, "recorded_at")
        if not recorded:
            raise FamilyMigrationError(f"care_events.csv row {index} is missing recorded_at")
        duration = self._csv.parse_optional_int(
            self._csv.cell(row, "duration_seconds"), field="duration_seconds"
        )
        details = self._care_details(kind, row, index)
        return CareEvent(
            baby_id=self._baby_id(row, keys, "care_events.csv", index),
            kind=kind,
            recorded_at=self._csv.parse_dt(recorded, field="recorded_at"),
            duration_seconds=duration,
            notes=self._csv.cell(row, "notes") or None,
            reporter_user_id=reporter_id,
            **details,
        )

    def _care_details(
        self, kind: str, row: dict[str, str], index: int
    ) -> dict[str, float | str | None]:
        try:
            return self._details.normalize(
                kind,
                amount=self._csv.parse_optional_float(
                    self._csv.cell(row, "amount"), field="amount"
                ),
                amount_unit=self._csv.cell(row, "amount_unit") or None,
                label=self._csv.cell(row, "label") or None,
                detail=self._csv.cell(row, "detail") or None,
                milk_kind=self._csv.cell(row, "milk_kind") or None,
                start_side=self._csv.cell(row, "start_side") or None,
                require_bottle_amount=False,
            )
        except HTTPException as exc:
            raise FamilyMigrationError(f"care_events.csv row {index}: {exc.detail}") from exc

    def _measurement(
        self, row: dict[str, str], keys: dict[str, int], reporter_id: int, index: int
    ) -> Measurement:
        recorded = self._csv.cell(row, "recorded_at")
        if not recorded:
            raise FamilyMigrationError(f"measurements.csv row {index} is missing recorded_at")
        weight = self._csv.parse_optional_float(self._csv.cell(row, "weight_kg"), field="weight_kg")
        height = self._csv.parse_optional_float(self._csv.cell(row, "height_cm"), field="height_cm")
        head = self._csv.parse_optional_float(self._csv.cell(row, "head_cm"), field="head_cm")
        if weight is None and height is None and head is None:
            raise FamilyMigrationError(
                f"measurements.csv row {index} needs weight_kg, height_cm, or head_cm"
            )
        return Measurement(
            baby_id=self._baby_id(row, keys, "measurements.csv", index),
            recorded_at=self._csv.parse_dt(recorded, field="recorded_at"),
            weight_kg=weight,
            height_cm=height,
            head_cm=head,
            notes=self._csv.cell(row, "notes") or None,
            created_by_user_id=reporter_id,
        )

    def _milestone(
        self, row: dict[str, str], keys: dict[str, int], reporter_id: int, index: int
    ) -> Milestone:
        title = self._csv.cell(row, "title")
        if len(title) > 200:
            raise FamilyMigrationError(f"milestones.csv row {index} title is too long")
        kind = self._csv.cell(row, "kind").lower() or "developmental"
        if kind not in {"developmental", "memory"}:
            raise FamilyMigrationError(f"milestones.csv row {index} has invalid kind {kind!r}")
        return Milestone(
            baby_id=self._baby_id(row, keys, "milestones.csv", index),
            kind=kind,
            title=title,
            achieved_at=self._csv.parse_optional_date(
                self._csv.cell(row, "achieved_at"), field="achieved_at"
            ),
            notes=self._csv.cell(row, "notes") or None,
            created_by_user_id=reporter_id,
        )

    def pumps(self, rows: list[dict[str, str]], family_id: int, reporter_id: int) -> int:
        created = 0
        for index, row in enumerate(rows, start=2):
            if self._blank(row, "recorded_at"):
                continue
            self._pumps.add(self._pump(row, family_id, reporter_id, index))
            created += 1
        return created

    def _pump(
        self, row: dict[str, str], family_id: int, reporter_id: int, index: int
    ) -> PumpSession:
        recorded = self._csv.cell(row, "recorded_at")
        if not recorded:
            raise FamilyMigrationError(f"pump_sessions.csv row {index} is missing recorded_at")
        side = self._csv.cell(row, "start_side").lower() or None
        left_seconds = self._csv.parse_optional_int(
            self._csv.cell(row, "left_duration_seconds"), field="left_duration_seconds"
        )
        right_seconds = self._csv.parse_optional_int(
            self._csv.cell(row, "right_duration_seconds"), field="right_duration_seconds"
        )
        left_ml = self._csv.parse_optional_float(
            self._csv.cell(row, "left_amount_ml"), field="left_amount_ml"
        )
        right_ml = self._csv.parse_optional_float(
            self._csv.cell(row, "right_amount_ml"), field="right_amount_ml"
        )
        notes = self._csv.cell(row, "notes") or None
        try:
            PumpService.validate_values(
                left_seconds, right_seconds, left_ml, right_ml, side, notes
            )
        except HTTPException as exc:
            raise FamilyMigrationError(f"pump_sessions.csv row {index}: {exc.detail}") from exc
        return PumpSession(
            family_id=family_id,
            recorded_at=self._csv.parse_dt(recorded, field="recorded_at"),
            start_side=side,
            left_duration_seconds=left_seconds,
            right_duration_seconds=right_seconds,
            left_amount_ml=left_ml,
            right_amount_ml=right_ml,
            notes=notes,
            reporter_user_id=reporter_id,
        )

    def _baby_id(self, row: dict[str, str], keys: dict[str, int], filename: str, index: int) -> int:
        baby_key = self._csv.cell(row, "baby_key")
        if baby_key not in keys:
            raise FamilyMigrationError(f"{filename} row {index} has unknown baby_key {baby_key!r}")
        return keys[baby_key]

    def _blank(self, row: dict[str, str], *fields: str) -> bool:
        return not any(self._csv.cell(row, field) for field in fields)

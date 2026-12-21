from sqlalchemy.orm import Session

from ...db.models import CareEvent, Measurement, Milestone
from ...gateways.care import CareGateway
from ...gateways.growth import GrowthGateway
from ...gateways.milestones import MilestoneGateway
from ...services.care.kinds import CareEventKinds
from .csv_codec import MigrationCsvCodec
from .migration_error import FamilyMigrationError


class FamilyMigrationRecordImport:
    """Insert care events, measurements, and milestones from migration CSVs."""

    def __init__(self, db: Session) -> None:
        self._care = CareGateway(db)
        self._growth = GrowthGateway(db)
        self._milestones = MilestoneGateway(db)
        self._csv = MigrationCsvCodec()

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
            if self._blank(row, "recorded_at", "weight_kg", "height_cm"):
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
        return CareEvent(
            baby_id=self._baby_id(row, keys, "care_events.csv", index),
            kind=kind,
            recorded_at=self._csv.parse_dt(recorded, field="recorded_at"),
            duration_seconds=self._csv.parse_optional_int(
                self._csv.cell(row, "duration_seconds"), field="duration_seconds"
            ),
            notes=self._csv.cell(row, "notes") or None,
            reporter_user_id=reporter_id,
        )

    def _measurement(
        self, row: dict[str, str], keys: dict[str, int], reporter_id: int, index: int
    ) -> Measurement:
        recorded = self._csv.cell(row, "recorded_at")
        if not recorded:
            raise FamilyMigrationError(f"measurements.csv row {index} is missing recorded_at")
        weight = self._csv.parse_optional_float(self._csv.cell(row, "weight_kg"), field="weight_kg")
        height = self._csv.parse_optional_float(self._csv.cell(row, "height_cm"), field="height_cm")
        if weight is None and height is None:
            raise FamilyMigrationError(f"measurements.csv row {index} needs weight_kg or height_cm")
        return Measurement(
            baby_id=self._baby_id(row, keys, "measurements.csv", index),
            recorded_at=self._csv.parse_dt(recorded, field="recorded_at"),
            weight_kg=weight,
            height_cm=height,
            notes=self._csv.cell(row, "notes") or None,
            created_by_user_id=reporter_id,
        )

    def _milestone(
        self, row: dict[str, str], keys: dict[str, int], reporter_id: int, index: int
    ) -> Milestone:
        title = self._csv.cell(row, "title")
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

    def _baby_id(self, row: dict[str, str], keys: dict[str, int], filename: str, index: int) -> int:
        baby_key = self._csv.cell(row, "baby_key")
        if baby_key not in keys:
            raise FamilyMigrationError(f"{filename} row {index} has unknown baby_key {baby_key!r}")
        return keys[baby_key]

    def _blank(self, row: dict[str, str], *fields: str) -> bool:
        return not any(self._csv.cell(row, field) for field in fields)

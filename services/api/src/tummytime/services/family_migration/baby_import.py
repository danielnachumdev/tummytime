from sqlalchemy.orm import Session

from ...db.models import Baby
from ...gateways.babies import BabyGateway
from .csv_codec import MigrationCsvCodec
from .migration_error import FamilyMigrationError

_SEXES = frozenset({"female", "male", "other"})


class FamilyMigrationBabyImport:
    """Create or reuse babies from babies.csv and map baby_key values."""

    def __init__(self, db: Session) -> None:
        self._babies = BabyGateway(db)
        self._csv = MigrationCsvCodec()

    def apply(self, family_id: int, rows: list[dict[str, str]]) -> tuple[dict[str, int], int]:
        existing = {baby.name.lower(): baby for baby in self._babies.list_for_family(family_id)}
        keys: dict[str, int] = {}
        created = 0
        for index, row in enumerate(rows, start=2):
            baby_key = self._csv.cell(row, "baby_key")
            if not baby_key and not self._csv.cell(row, "name"):
                continue
            created += self._one(family_id, row, baby_key, index, existing, keys)
        return keys, created

    def _one(
        self,
        family_id: int,
        row: dict[str, str],
        baby_key: str,
        index: int,
        existing: dict[str, Baby],
        keys: dict[str, int],
    ) -> int:
        if not baby_key:
            raise FamilyMigrationError(f"babies.csv row {index} is missing baby_key")
        if baby_key in keys:
            raise FamilyMigrationError(f"babies.csv has duplicate baby_key {baby_key}")
        name = self._csv.cell(row, "name")
        if not name:
            raise FamilyMigrationError(f"babies.csv row {index} is missing name")
        found = existing.get(name.lower())
        if found is not None:
            keys[baby_key] = found.id
            return 0
        baby = self._create(family_id, row, name)
        existing[name.lower()] = baby
        keys[baby_key] = baby.id
        return 1

    def _create(self, family_id: int, row: dict[str, str], name: str) -> Baby:
        birth = self._csv.cell(row, "birth_date")
        if not birth:
            raise FamilyMigrationError(f"Baby {name} is missing birth_date")
        baby = Baby(
            family_id=family_id,
            name=name,
            name_en=self._csv.cell(row, "name_en") or None,
            name_he=self._csv.cell(row, "name_he") or None,
            birth_date=self._csv.parse_date(birth, field="birth_date"),
            sex=self._sex(row),
            birth_weight_kg=self._csv.parse_optional_float(
                self._csv.cell(row, "birth_weight_kg"), field="birth_weight_kg"
            ),
            birth_height_cm=self._csv.parse_optional_float(
                self._csv.cell(row, "birth_height_cm"), field="birth_height_cm"
            ),
            notes=self._csv.cell(row, "notes") or None,
        )
        return self._babies.add(baby)

    def _sex(self, row: dict[str, str]) -> str | None:
        sex = self._csv.cell(row, "sex").lower()
        if not sex:
            return None
        if sex not in _SEXES:
            raise FamilyMigrationError("sex must be female, male, other, or blank")
        return sex

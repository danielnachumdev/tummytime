from sqlalchemy.orm import Session

from ...db.models import Baby, Measurement
from ...gateways.babies import BabyGateway
from ...utils.baby_names import BabyNames
from ..babies import birth_measurement_recorded_at
from .csv_codec import MigrationCsvCodec
from .migration_error import FamilyMigrationError

_SEXES = frozenset({"female", "male", "other"})
_NAME_MAX = 200


class FamilyMigrationBabyImport:
    """Create or reuse babies from babies.csv and map baby_key values."""

    def __init__(self, db: Session) -> None:
        self._babies = BabyGateway(db)
        self._csv = MigrationCsvCodec()

    def apply(
        self, family_id: int, rows: list[dict[str, str]], importer_id: int
    ) -> tuple[dict[str, int], int]:
        existing = {baby.name.lower(): baby for baby in self._babies.list_for_family(family_id)}
        keys: dict[str, int] = {}
        created = 0
        for index, row in enumerate(rows, start=2):
            baby_key = self._csv.cell(row, "baby_key")
            if not baby_key and not self._csv.cell(row, "name"):
                continue
            created += self._one(family_id, row, baby_key, index, existing, keys, importer_id)
        return keys, created

    def _one(
        self,
        family_id: int,
        row: dict[str, str],
        baby_key: str,
        index: int,
        existing: dict[str, Baby],
        keys: dict[str, int],
        importer_id: int,
    ) -> int:
        if not baby_key:
            raise FamilyMigrationError(f"babies.csv row {index} is missing baby_key")
        if baby_key in keys:
            raise FamilyMigrationError(f"babies.csv has duplicate baby_key {baby_key}")
        name = self._resolved_name(row, index)
        found = existing.get(name.lower())
        if found is not None:
            keys[baby_key] = found.id
            return 0
        baby = self._create(family_id, row, name, importer_id)
        existing[name.lower()] = baby
        keys[baby_key] = baby.id
        return 1

    def _resolved_name(self, row: dict[str, str], index: int) -> str:
        name = self._csv.cell(row, "name")
        name_en = self._csv.cell(row, "name_en") or None
        name_he = self._csv.cell(row, "name_he") or None
        resolved = BabyNames.canonical(name_en, name_he, name)
        if resolved is None:
            raise FamilyMigrationError(f"babies.csv row {index} is missing name")
        for value in (resolved, name_en, name_he):
            if value is not None and len(value) > _NAME_MAX:
                raise FamilyMigrationError(f"babies.csv row {index} name is too long")
        return resolved

    def _create(self, family_id: int, row: dict[str, str], name: str, importer_id: int) -> Baby:
        birth = self._csv.cell(row, "birth_date")
        if not birth:
            raise FamilyMigrationError(f"Baby {name} is missing birth_date")
        weight = self._positive(row, "birth_weight_kg", name)
        height = self._positive(row, "birth_height_cm", name)
        head = self._positive(row, "birth_head_cm", name)
        baby = Baby(
            family_id=family_id,
            birth_date=self._csv.parse_date(birth, field="birth_date"),
            sex=self._sex(row),
            birth_weight_kg=weight,
            birth_height_cm=height,
            birth_head_cm=head,
            notes=self._csv.cell(row, "notes") or None,
            active=True,
        )
        BabyNames.apply_create(
            baby,
            name=self._csv.cell(row, "name") or name,
            name_en=self._csv.cell(row, "name_en") or None,
            name_he=self._csv.cell(row, "name_he") or None,
        )
        self._babies.add(baby)
        self._seed_birth_measurement(baby, importer_id)
        return baby

    def _seed_birth_measurement(self, baby: Baby, importer_id: int) -> None:
        if (
            baby.birth_weight_kg is None
            and baby.birth_height_cm is None
            and baby.birth_head_cm is None
        ):
            return
        self._babies.add(
            Measurement(
                baby_id=baby.id,
                recorded_at=birth_measurement_recorded_at(baby.birth_date),
                weight_kg=baby.birth_weight_kg,
                height_cm=baby.birth_height_cm,
                head_cm=baby.birth_head_cm,
                notes=None,
                created_by_user_id=importer_id,
            )
        )

    def _positive(self, row: dict[str, str], field: str, name: str) -> float | None:
        value = self._csv.parse_optional_float(self._csv.cell(row, field), field=field)
        if value is not None and value <= 0:
            raise FamilyMigrationError(f"Baby {name} {field} must be greater than 0")
        return value

    def _sex(self, row: dict[str, str]) -> str | None:
        sex = self._csv.cell(row, "sex").lower()
        if not sex:
            return None
        if sex not in _SEXES:
            raise FamilyMigrationError("sex must be female, male, other, or blank")
        return sex

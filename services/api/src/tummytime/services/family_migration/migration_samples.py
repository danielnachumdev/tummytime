from .migration_format import (
    BABY_COLUMNS,
    CARE_COLUMNS,
    MEASUREMENT_COLUMNS,
    MILESTONE_COLUMNS,
    PUMP_COLUMNS,
)


class FamilyMigrationSamples:
    """Fictional sample rows that show the expected spreadsheet values."""

    README = """Tummytime migration template

Use these spreadsheets to bring records over from another baby tracker.
Replace the sample rows with your own data, keep the header row, then zip
the files and import that zip in Settings. The CSV files can sit at the
top of the zip or in one folder.

babies.csv
  baby_key: a short id you choose, used by the other files
  name: required
  birth_date: YYYY-MM-DD
  sex: female, male, other, or blank
  name_en, name_he, birth_weight_kg, birth_height_cm, birth_head_cm, notes: optional

care_events.csv
  baby_key: must match a row in babies.csv
  recorded_at: ISO-8601 UTC, for example 2026-03-01T08:00:00Z
  kind: pee, poop, diaper_dry, feed_left, feed_right, feed_bottle, solids,
    sleep, wakeup, tummytime, bath, temperature, medication, vaccine
  duration_seconds, notes: optional
  amount, amount_unit, label, detail, milk_kind, start_side: optional

measurements.csv
  baby_key, recorded_at
  weight_kg, height_cm, and/or head_cm
  notes: optional

milestones.csv
  baby_key, title
  achieved_at: YYYY-MM-DD or blank
  kind: developmental, memory, or blank
  notes: optional

pump_sessions.csv
  recorded_at: ISO-8601 UTC
  start_side: left, right, or blank
  left_duration_seconds, right_duration_seconds: optional
  left_amount_ml, right_amount_ml: optional
  notes: optional

Photos and audio are not part of this template. Add those in the app after import.
"""

    BABIES = (
        BABY_COLUMNS,
        [
            {
                "baby_key": "demo-1",
                "name": "Demo Baby",
                "name_en": "Demo Baby",
                "name_he": "",
                "birth_date": "2026-01-15",
                "sex": "other",
                "birth_weight_kg": "3.4",
                "birth_height_cm": "50",
                "birth_head_cm": "34.5",
                "notes": "Sample row — replace with your baby",
            }
        ],
    )
    CARE = (
        CARE_COLUMNS,
        [
            {
                "baby_key": "demo-1",
                "recorded_at": "2026-03-01T08:00:00Z",
                "kind": "feed_bottle",
                "duration_seconds": "300",
                "notes": "Sample bottle",
                "amount": "120",
                "amount_unit": "ml",
                "milk_kind": "formula",
            }
        ],
    )
    MEASUREMENTS = (
        MEASUREMENT_COLUMNS,
        [
            {
                "baby_key": "demo-1",
                "recorded_at": "2026-03-01T09:00:00Z",
                "weight_kg": "4.2",
                "height_cm": "52",
                "head_cm": "38",
                "notes": "",
            }
        ],
    )
    MILESTONES = (
        MILESTONE_COLUMNS,
        [
            {
                "baby_key": "demo-1",
                "title": "First smile",
                "achieved_at": "2026-03-10",
                "kind": "developmental",
                "notes": "",
            }
        ],
    )
    PUMP = (
        PUMP_COLUMNS,
        [
            {
                "recorded_at": "2026-03-01T10:00:00Z",
                "start_side": "left",
                "left_duration_seconds": "600",
                "right_duration_seconds": "480",
                "left_amount_ml": "80",
                "right_amount_ml": "60",
                "notes": "Sample pump",
            }
        ],
    )

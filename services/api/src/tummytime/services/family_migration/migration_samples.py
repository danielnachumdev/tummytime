from .migration_format import (
    BABY_COLUMNS,
    CARE_COLUMNS,
    MEASUREMENT_COLUMNS,
    MILESTONE_COLUMNS,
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
  name_en, name_he, birth_weight_kg, birth_height_cm, notes: optional

care_events.csv
  baby_key: must match a row in babies.csv
  recorded_at: ISO-8601 UTC, for example 2026-03-01T08:00:00Z
  kind: pee, poop, feed_left, feed_right, feed_bottle, sleep, wakeup, tummytime
  duration_seconds, notes: optional

measurements.csv
  baby_key, recorded_at
  weight_kg and/or height_cm
  notes: optional

milestones.csv
  baby_key, title
  achieved_at: YYYY-MM-DD or blank
  kind: developmental, memory, or blank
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

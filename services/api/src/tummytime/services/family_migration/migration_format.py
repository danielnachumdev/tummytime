README_NAME = "README.txt"
BABIES_CSV = "babies.csv"
CARE_CSV = "care_events.csv"
MEASUREMENTS_CSV = "measurements.csv"
MILESTONES_CSV = "milestones.csv"

BABY_COLUMNS = (
    "baby_key",
    "name",
    "name_en",
    "name_he",
    "birth_date",
    "sex",
    "birth_weight_kg",
    "birth_height_cm",
    "notes",
)
CARE_COLUMNS = ("baby_key", "recorded_at", "kind", "duration_seconds", "notes")
MEASUREMENT_COLUMNS = ("baby_key", "recorded_at", "weight_kg", "height_cm", "notes")
MILESTONE_COLUMNS = ("baby_key", "title", "achieved_at", "kind", "notes")

TEMPLATE_FILES = (README_NAME, BABIES_CSV, CARE_CSV, MEASUREMENTS_CSV, MILESTONES_CSV)

__all__ = [
    "BABIES_CSV",
    "BABY_COLUMNS",
    "CARE_COLUMNS",
    "CARE_CSV",
    "MEASUREMENTS_CSV",
    "MEASUREMENT_COLUMNS",
    "MILESTONES_CSV",
    "MILESTONE_COLUMNS",
    "README_NAME",
    "TEMPLATE_FILES",
]

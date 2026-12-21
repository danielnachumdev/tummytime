FORMAT_NAME = "tummytime-family-archive"
FORMAT_VERSION = 1
MANIFEST_NAME = "manifest.json"
DATA_NAME = "data.json"
MEDIA_PREFIX = "media/"

DATA_LISTS = (
    "members",
    "babies",
    "care_events",
    "measurements",
    "tummytime_timers",
    "milestones",
    "milestone_media",
    "routine_day_checks",
    "baby_celebrations",
    "reminder_rules",
    "tracks",
)

__all__ = [
    "DATA_LISTS",
    "DATA_NAME",
    "FORMAT_NAME",
    "FORMAT_VERSION",
    "MANIFEST_NAME",
    "MEDIA_PREFIX",
]

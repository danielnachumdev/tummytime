class CareEventKinds:
    """Stable care-event kind catalog."""

    ORDER = (
        "poop",
        "pee",
        "feed_left",
        "feed_right",
        "feed_bottle",
        "sleep",
        "wakeup",
        "tummytime",
    )
    ALL = frozenset(ORDER)
    CSV_COLUMNS = ("id", "recorded_at", "kind", "duration_seconds", "notes")

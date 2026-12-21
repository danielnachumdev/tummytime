class CareEventKinds:
    """Stable care-event kind catalog."""

    ORDER = (
        "poop",
        "pee",
        "diaper_dry",
        "feed_left",
        "feed_right",
        "feed_bottle",
        "solids",
        "sleep",
        "wakeup",
        "tummytime",
        "bath",
        "temperature",
        "medication",
        "vaccine",
    )
    ALL = frozenset(ORDER)
    CSV_COLUMNS = (
        "id",
        "recorded_at",
        "kind",
        "duration_seconds",
        "notes",
        "amount",
        "amount_unit",
        "label",
        "detail",
        "milk_kind",
        "start_side",
    )

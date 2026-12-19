from ...db.models import ReminderRule


class ReminderDefaults:
    """Family starter reminder rules."""

    @staticmethod
    def rules(family_id: int) -> list[ReminderRule]:
        return [
            ReminderRule(
                family_id=family_id,
                kind="feed_gap",
                enabled=True,
                threshold_hours=3.0,
                quiet_hours_start=22,
                quiet_hours_end=6,
            ),
            ReminderRule(
                family_id=family_id,
                kind="diaper_gap",
                enabled=True,
                threshold_hours=4.0,
                quiet_hours_start=22,
                quiet_hours_end=6,
            ),
            ReminderRule(
                family_id=family_id,
                kind="daily_tip",
                enabled=True,
                quiet_hours_start=22,
                quiet_hours_end=8,
            ),
            ReminderRule(
                family_id=family_id,
                kind="measurement_cadence",
                enabled=True,
                cadence_days=7,
            ),
        ]

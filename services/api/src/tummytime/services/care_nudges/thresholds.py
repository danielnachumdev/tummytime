from ...gateways.reminders import ReminderGateway

DEFAULT_FEED_HOURS = 3.0
DEFAULT_DIAPER_HOURS = 4.0
DEFAULT_MEASUREMENT_DAYS = 14


class CareNudgeThresholds:
    """Family reminder rules that override default gap thresholds."""

    def __init__(self, reminders: ReminderGateway) -> None:
        self._reminders = reminders

    def for_family(self, family_id: int) -> dict[str, float]:
        feed_h = DEFAULT_FEED_HOURS
        diaper_h = DEFAULT_DIAPER_HOURS
        measure_d = float(DEFAULT_MEASUREMENT_DAYS)
        for rule in self._reminders.list_rules(family_id):
            if rule.kind == "feed_gap" and rule.threshold_hours is not None:
                feed_h = float(rule.threshold_hours)
            elif rule.kind == "diaper_gap" and rule.threshold_hours is not None:
                diaper_h = float(rule.threshold_hours)
            elif rule.kind == "measurement_cadence" and rule.cadence_days is not None:
                measure_d = float(rule.cadence_days)
        return {
            "feed_gap": feed_h,
            "diaper_gap": diaper_h,
            "measurement_gap": measure_d,
        }

    def quiet_hours(self, family_id: int) -> tuple[int | None, int | None]:
        rule = self._reminders.rule_for_kind(family_id, "feed_gap")
        if rule is None:
            return 22, 7
        return rule.quiet_hours_start, rule.quiet_hours_end

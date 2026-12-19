from datetime import datetime

from ....i18n.notification_copy import NotificationCopy
from ..nudge import ActiveNudge
from ..prefs import CareNudgePrefs
from .base import CareNudgeStrategy


class MeasurementGapNudge(CareNudgeStrategy):
    kind = "measurement_gap"
    pref_key = "nudge_measurement_gap"

    def collect(
        self,
        baby_id: int,
        baby_name: str,
        threshold: float,
        now: datetime,
        locale: str,
    ) -> ActiveNudge | None:
        last = self._care.last_measurement_at(baby_id)
        if last is None:
            return None
        days = (now - CareNudgePrefs.aware(last)).total_seconds() / 86400.0
        if days < threshold:
            return None
        title, body = NotificationCopy.measurement_nudge(
            baby_name=baby_name, days=int(days), locale=locale
        )
        return ActiveNudge(
            key=f"measurement_gap:{baby_id}",
            kind=self.kind,
            baby_id=baby_id,
            baby_name=baby_name,
            title=title,
            body=body,
            url=f"/babies/{baby_id}",
        )

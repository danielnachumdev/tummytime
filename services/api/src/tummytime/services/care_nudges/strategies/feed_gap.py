from datetime import datetime

from ....i18n.notification_copy import NotificationCopy
from ..nudge import ActiveNudge
from ..prefs import CareNudgePrefs
from .base import CareNudgeStrategy

FEED_KINDS = ("feed_left", "feed_right", "feed_bottle")


class FeedGapNudge(CareNudgeStrategy):
    kind = "feed_gap"
    pref_key = "nudge_feed_gap"

    def collect(
        self,
        baby_id: int,
        baby_name: str,
        threshold: float,
        now: datetime,
        locale: str,
    ) -> ActiveNudge | None:
        last = self._care.last_event_at(baby_id, FEED_KINDS)
        if last is None:
            return None
        hours = (now - CareNudgePrefs.aware(last)).total_seconds() / 3600.0
        if hours < threshold:
            return None
        title, body = NotificationCopy.feed_nudge(baby_name=baby_name, hours=hours, locale=locale)
        return ActiveNudge(
            key=f"feed_gap:{baby_id}",
            kind=self.kind,
            baby_id=baby_id,
            baby_name=baby_name,
            title=title,
            body=body,
            url=f"/babies/{baby_id}/log",
        )

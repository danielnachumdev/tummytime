from sqlalchemy.orm import Session

from ...db.models import (
    BabyCelebration,
    CareEvent,
    FeedTimer,
    Measurement,
    RoutineDayCheck,
    SleepTimer,
    TummytimeTimer,
)
from .archive_codec import ArchiveCodec
from .id_map import ArchiveIdMap
from .payload import FamilyArchivePayload
from .user_remap import ArchiveUserRemap


class FamilyArchiveCareRestore:
    """Insert archived care, growth, timers, routine checks, and celebrations."""

    def __init__(self, db: Session) -> None:
        self._db = db

    def insert(
        self, payload: FamilyArchivePayload, ids: ArchiveIdMap, users: ArchiveUserRemap
    ) -> None:
        for row in payload.rows("care_events"):
            self._db.add(self._care_event(row, ids, users))
        for row in payload.rows("measurements"):
            self._db.add(self._measurement(row, ids, users))
        for row in payload.rows("tummytime_timers"):
            self._db.add(self._timer(row, ids, users))
        for row in payload.optional_rows("sleep_timers"):
            self._db.add(self._sleep_timer(row, ids, users))
        for row in payload.optional_rows("feed_timers"):
            self._db.add(self._feed_timer(row, ids, users))
        for row in payload.rows("routine_day_checks"):
            self._db.add(self._routine_check(row, ids))
        for row in payload.rows("baby_celebrations"):
            self._db.add(self._celebration(row, ids))

    def _care_event(self, row: dict, ids: ArchiveIdMap, users: ArchiveUserRemap) -> CareEvent:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="care_events.id")
        reporter = ArchiveCodec.load_int(row.get("reporter_user_id"), field="reporter_user_id")
        return CareEvent(
            id=ids.assign("care_events", CareEvent, archive_id),
            baby_id=self._baby_id(row, ids),
            kind=ArchiveCodec.load_str(row.get("kind"), field="care_events.kind"),
            recorded_at=ArchiveCodec.load_dt(row.get("recorded_at"), field="recorded_at"),
            duration_seconds=ArchiveCodec.load_optional_int(
                row.get("duration_seconds"), field="duration_seconds"
            ),
            notes=ArchiveCodec.load_optional_str(row.get("notes"), field="care_events.notes"),
            amount=ArchiveCodec.load_optional_float(row.get("amount"), field="amount"),
            amount_unit=ArchiveCodec.load_optional_str(row.get("amount_unit"), field="amount_unit"),
            label=ArchiveCodec.load_optional_str(row.get("label"), field="care_events.label"),
            detail=ArchiveCodec.load_optional_str(row.get("detail"), field="care_events.detail"),
            milk_kind=ArchiveCodec.load_optional_str(row.get("milk_kind"), field="milk_kind"),
            start_side=ArchiveCodec.load_optional_str(row.get("start_side"), field="start_side"),
            reporter_user_id=users.resolve(reporter),
        )

    def _measurement(self, row: dict, ids: ArchiveIdMap, users: ArchiveUserRemap) -> Measurement:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="measurements.id")
        creator = ArchiveCodec.load_int(row.get("created_by_user_id"), field="created_by_user_id")
        return Measurement(
            id=ids.assign("measurements", Measurement, archive_id),
            baby_id=self._baby_id(row, ids),
            recorded_at=ArchiveCodec.load_dt(row.get("recorded_at"), field="recorded_at"),
            weight_kg=ArchiveCodec.load_optional_float(row.get("weight_kg"), field="weight_kg"),
            height_cm=ArchiveCodec.load_optional_float(row.get("height_cm"), field="height_cm"),
            head_cm=ArchiveCodec.load_optional_float(row.get("head_cm"), field="head_cm"),
            notes=ArchiveCodec.load_optional_str(row.get("notes"), field="measurements.notes"),
            created_by_user_id=users.resolve(creator),
        )

    def _timer(self, row: dict, ids: ArchiveIdMap, users: ArchiveUserRemap) -> TummytimeTimer:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="tummytime_timers.id")
        starter = ArchiveCodec.load_int(row.get("started_by_user_id"), field="started_by_user_id")
        return TummytimeTimer(
            id=ids.assign("tummytime_timers", TummytimeTimer, archive_id),
            baby_id=self._baby_id(row, ids),
            started_at=ArchiveCodec.load_dt(row.get("started_at"), field="started_at"),
            started_by_user_id=users.resolve(starter),
            notes=ArchiveCodec.load_optional_str(row.get("notes"), field="tummytime_timers.notes"),
        )

    def _sleep_timer(self, row: dict, ids: ArchiveIdMap, users: ArchiveUserRemap) -> SleepTimer:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="sleep_timers.id")
        starter = ArchiveCodec.load_int(row.get("started_by_user_id"), field="started_by_user_id")
        sleep_event_id = ArchiveCodec.load_optional_int(
            row.get("sleep_event_id"), field="sleep_timers.sleep_event_id"
        )
        return SleepTimer(
            id=ids.assign("sleep_timers", SleepTimer, archive_id),
            baby_id=self._baby_id(row, ids),
            started_at=ArchiveCodec.load_dt(row.get("started_at"), field="started_at"),
            started_by_user_id=users.resolve(starter),
            sleep_event_id=(
                ids.lookup("care_events", sleep_event_id) if sleep_event_id is not None else None
            ),
        )

    def _feed_timer(self, row: dict, ids: ArchiveIdMap, users: ArchiveUserRemap) -> FeedTimer:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="feed_timers.id")
        starter = ArchiveCodec.load_int(row.get("started_by_user_id"), field="started_by_user_id")
        feed_event_id = ArchiveCodec.load_optional_int(
            row.get("feed_event_id"), field="feed_timers.feed_event_id"
        )
        return FeedTimer(
            id=ids.assign("feed_timers", FeedTimer, archive_id),
            baby_id=self._baby_id(row, ids),
            kind=ArchiveCodec.load_str(row.get("kind"), field="feed_timers.kind"),
            started_at=ArchiveCodec.load_dt(row.get("started_at"), field="started_at"),
            started_by_user_id=users.resolve(starter),
            feed_event_id=(
                ids.lookup("care_events", feed_event_id) if feed_event_id is not None else None
            ),
        )

    def _routine_check(self, row: dict, ids: ArchiveIdMap) -> RoutineDayCheck:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="routine_day_checks.id")
        return RoutineDayCheck(
            id=ids.assign("routine_day_checks", RoutineDayCheck, archive_id),
            baby_id=self._baby_id(row, ids),
            local_date=ArchiveCodec.load_date(row.get("local_date"), field="local_date"),
            item_key=ArchiveCodec.load_str(row.get("item_key"), field="item_key"),
            checked=ArchiveCodec.load_bool(row.get("checked", True), field="checked"),
        )

    def _celebration(self, row: dict, ids: ArchiveIdMap) -> BabyCelebration:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="baby_celebrations.id")
        return BabyCelebration(
            id=ids.assign("baby_celebrations", BabyCelebration, archive_id),
            baby_id=self._baby_id(row, ids),
            key=ArchiveCodec.load_str(row.get("key"), field="baby_celebrations.key"),
            reached_on=ArchiveCodec.load_date(row.get("reached_on"), field="reached_on"),
            notified_at=ArchiveCodec.load_optional_dt(row.get("notified_at"), field="notified_at"),
            pushed_at=ArchiveCodec.load_optional_dt(row.get("pushed_at"), field="pushed_at"),
        )

    @staticmethod
    def _baby_id(row: dict, ids: ArchiveIdMap) -> int:
        return ids.lookup("babies", ArchiveCodec.load_int(row.get("baby_id"), field="baby_id"))

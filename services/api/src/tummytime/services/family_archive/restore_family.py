from sqlalchemy.orm import Session

from ...db.models import PumpSession, ReminderRule, Track
from .archive_codec import ArchiveCodec
from .archive_error import FamilyArchiveError
from .id_map import ArchiveIdMap
from .payload import FamilyArchivePayload
from .restore_media import FamilyArchiveMediaRestore
from .user_remap import ArchiveUserRemap


class FamilyArchiveFamilyRestore:
    """Insert archived reminder rules and music tracks."""

    def __init__(self, db: Session) -> None:
        self._db = db

    def insert(
        self,
        payload: FamilyArchivePayload,
        ids: ArchiveIdMap,
        users: ArchiveUserRemap,
        media: FamilyArchiveMediaRestore,
        family_id: int,
    ) -> None:
        for row in payload.rows("reminder_rules"):
            self._db.add(self._reminder(row, ids, family_id))
        for row in payload.rows("tracks"):
            self._db.add(self._track(row, ids, users, media, family_id))
        for row in payload.optional_rows("pump_sessions"):
            self._db.add(self._pump(row, ids, users, family_id))

    def _pump(
        self, row: dict, ids: ArchiveIdMap, users: ArchiveUserRemap, family_id: int
    ) -> PumpSession:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="pump_sessions.id")
        reporter = ArchiveCodec.load_int(row.get("reporter_user_id"), field="reporter_user_id")
        return PumpSession(
            id=ids.assign("pump_sessions", PumpSession, archive_id),
            family_id=family_id,
            recorded_at=ArchiveCodec.load_dt(row.get("recorded_at"), field="recorded_at"),
            start_side=ArchiveCodec.load_optional_str(row.get("start_side"), field="start_side"),
            left_duration_seconds=ArchiveCodec.load_optional_int(
                row.get("left_duration_seconds"), field="left_duration_seconds"
            ),
            right_duration_seconds=ArchiveCodec.load_optional_int(
                row.get("right_duration_seconds"), field="right_duration_seconds"
            ),
            left_amount_ml=ArchiveCodec.load_optional_float(
                row.get("left_amount_ml"), field="left_amount_ml"
            ),
            right_amount_ml=ArchiveCodec.load_optional_float(
                row.get("right_amount_ml"), field="right_amount_ml"
            ),
            notes=ArchiveCodec.load_optional_str(row.get("notes"), field="pump_sessions.notes"),
            reporter_user_id=users.resolve(reporter),
        )

    def _reminder(self, row: dict, ids: ArchiveIdMap, family_id: int) -> ReminderRule:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="reminder_rules.id")
        baby_archive = ArchiveCodec.load_optional_int(row.get("baby_id"), field="baby_id")
        return ReminderRule(
            id=ids.assign("reminder_rules", ReminderRule, archive_id),
            family_id=family_id,
            baby_id=ids.optional("babies", baby_archive),
            kind=ArchiveCodec.load_str(row.get("kind"), field="reminder_rules.kind"),
            enabled=self._enabled(row),
            threshold_hours=ArchiveCodec.load_optional_float(
                row.get("threshold_hours"), field="threshold_hours"
            ),
            cadence_days=ArchiveCodec.load_optional_int(
                row.get("cadence_days"), field="cadence_days"
            ),
            quiet_hours_start=ArchiveCodec.load_optional_int(
                row.get("quiet_hours_start"), field="quiet_hours_start"
            ),
            quiet_hours_end=ArchiveCodec.load_optional_int(
                row.get("quiet_hours_end"), field="quiet_hours_end"
            ),
            custom_title=ArchiveCodec.load_optional_str(
                row.get("custom_title"), field="custom_title"
            ),
            custom_body=ArchiveCodec.load_optional_str(row.get("custom_body"), field="custom_body"),
            fire_at=ArchiveCodec.load_optional_dt(row.get("fire_at"), field="fire_at"),
            last_fired_at=ArchiveCodec.load_optional_dt(
                row.get("last_fired_at"), field="last_fired_at"
            ),
        )

    def _track(
        self,
        row: dict,
        ids: ArchiveIdMap,
        users: ArchiveUserRemap,
        media: FamilyArchiveMediaRestore,
        family_id: int,
    ) -> Track:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="tracks.id")
        creator = ArchiveCodec.load_int(row.get("created_by_user_id"), field="created_by_user_id")
        source = ArchiveCodec.load_str(row.get("source"), field="tracks.source")
        storage_key = media.track(row) if source == "upload" else None
        if source == "upload" and storage_key is None:
            raise FamilyArchiveError("Uploaded track is missing its audio file")
        return Track(
            id=ids.assign("tracks", Track, archive_id),
            family_id=family_id,
            title=ArchiveCodec.load_str(row.get("title"), field="tracks.title"),
            source=source,
            external_url=ArchiveCodec.load_optional_str(
                row.get("external_url"), field="external_url"
            ),
            storage_key=storage_key,
            content_type=ArchiveCodec.load_optional_str(
                row.get("content_type"), field="content_type"
            ),
            created_by_user_id=users.resolve(creator),
        )

    @staticmethod
    def _enabled(row: dict) -> bool:
        if "enabled" not in row:
            return True
        return ArchiveCodec.load_bool(row.get("enabled"), field="enabled")

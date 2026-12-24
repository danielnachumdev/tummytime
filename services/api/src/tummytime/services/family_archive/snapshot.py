from pathlib import Path

from ...db.models import Family
from ...gateways.family_archive import FamilyArchiveGateway
from ..family_preferences import read_onboarding_complete, read_quick_actions
from .archive_codec import ArchiveCodec
from .media_paths import FamilyArchiveMedia


class FamilyArchiveSnapshot:
    """Build the data.json payload and media file map for one family."""

    def __init__(self, gateway: FamilyArchiveGateway, media: FamilyArchiveMedia) -> None:
        self._gateway = gateway
        self._media = media

    def build(self, family: Family) -> tuple[dict, dict[str, Path]]:
        babies = self._gateway.babies(family.id)
        baby_ids = [baby.id for baby in babies]
        milestones = self._gateway.milestones(baby_ids)
        media_rows = self._gateway.milestone_media([row.id for row in milestones])
        files: dict[str, Path] = {}
        payload = {
            "family": {
                "id": family.id,
                "name": family.name,
                "preferences": {
                    "quick_actions": read_quick_actions(family),
                    "onboarding_complete": read_onboarding_complete(family),
                },
            },
            "members": self._members(family.id),
            "babies": self._babies(babies, files),
            "care_events": self._care_events(baby_ids),
            "measurements": self._measurements(baby_ids),
            "pump_sessions": self._pump_sessions(family.id),
            "tummytime_timers": self._timers(baby_ids),
            "sleep_timers": self._sleep_timers(baby_ids),
            "feed_timers": self._feed_timers(baby_ids),
            "milestones": self._milestones(milestones),
            "milestone_media": self._milestone_media(media_rows, files),
            "routine_day_checks": self._routine_checks(baby_ids),
            "baby_celebrations": self._celebrations(baby_ids),
            "reminder_rules": self._reminders(family.id),
            "tracks": self._tracks(family.id, files),
        }
        return payload, files

    def _members(self, family_id: int) -> list[dict]:
        return [
            {"id": user.id, "email": user.email, "display_name": user.display_name}
            for user in self._gateway.members(family_id)
        ]

    def _babies(self, babies: list, files: dict[str, Path]) -> list[dict]:
        rows: list[dict] = []
        for baby in babies:
            avatar_path, avatar_file = self._media.collect_baby_avatar(
                baby.id, baby.avatar_storage_key
            )
            if avatar_path and avatar_file:
                files[avatar_path] = avatar_file
            rows.append(self._baby_row(baby, avatar_path))
        return rows

    @staticmethod
    def _baby_row(baby: object, avatar_path: str | None) -> dict:
        return {
            "id": baby.id,
            "name": baby.name,
            "name_en": baby.name_en,
            "name_he": baby.name_he,
            "birth_date": ArchiveCodec.dump_date(baby.birth_date),
            "sex": baby.sex,
            "birth_weight_kg": baby.birth_weight_kg,
            "birth_height_cm": baby.birth_height_cm,
            "birth_head_cm": baby.birth_head_cm,
            "notes": baby.notes,
            "active": baby.active,
            "avatar_path": avatar_path,
            "avatar_content_type": baby.avatar_content_type,
            "created_at": ArchiveCodec.dump_dt(baby.created_at),
        }

    def _care_events(self, baby_ids: list[int]) -> list[dict]:
        return [
            {
                "id": event.id,
                "baby_id": event.baby_id,
                "kind": event.kind,
                "recorded_at": ArchiveCodec.dump_dt(event.recorded_at),
                "duration_seconds": event.duration_seconds,
                "notes": event.notes,
                "amount": event.amount,
                "amount_unit": event.amount_unit,
                "label": event.label,
                "detail": event.detail,
                "milk_kind": event.milk_kind,
                "start_side": event.start_side,
                "reporter_user_id": event.reporter_user_id,
                "created_at": ArchiveCodec.dump_dt(event.created_at),
            }
            for event in self._gateway.care_events(baby_ids)
        ]

    def _measurements(self, baby_ids: list[int]) -> list[dict]:
        return [
            {
                "id": row.id,
                "baby_id": row.baby_id,
                "recorded_at": ArchiveCodec.dump_dt(row.recorded_at),
                "weight_kg": row.weight_kg,
                "height_cm": row.height_cm,
                "head_cm": row.head_cm,
                "notes": row.notes,
                "created_by_user_id": row.created_by_user_id,
                "created_at": ArchiveCodec.dump_dt(row.created_at),
            }
            for row in self._gateway.measurements(baby_ids)
        ]

    def _pump_sessions(self, family_id: int) -> list[dict]:
        return [
            {
                "id": row.id,
                "recorded_at": ArchiveCodec.dump_dt(row.recorded_at),
                "start_side": row.start_side,
                "left_duration_seconds": row.left_duration_seconds,
                "right_duration_seconds": row.right_duration_seconds,
                "left_amount_ml": row.left_amount_ml,
                "right_amount_ml": row.right_amount_ml,
                "notes": row.notes,
                "reporter_user_id": row.reporter_user_id,
                "created_at": ArchiveCodec.dump_dt(row.created_at),
            }
            for row in self._gateway.pump_sessions(family_id)
        ]

    def _timers(self, baby_ids: list[int]) -> list[dict]:
        return [
            {
                "id": row.id,
                "baby_id": row.baby_id,
                "started_at": ArchiveCodec.dump_dt(row.started_at),
                "started_by_user_id": row.started_by_user_id,
                "notes": row.notes,
                "created_at": ArchiveCodec.dump_dt(row.created_at),
            }
            for row in self._gateway.timers(baby_ids)
        ]

    def _sleep_timers(self, baby_ids: list[int]) -> list[dict]:
        return [
            {
                "id": row.id,
                "baby_id": row.baby_id,
                "started_at": ArchiveCodec.dump_dt(row.started_at),
                "started_by_user_id": row.started_by_user_id,
                "sleep_event_id": row.sleep_event_id,
                "created_at": ArchiveCodec.dump_dt(row.created_at),
            }
            for row in self._gateway.sleep_timers(baby_ids)
        ]

    def _feed_timers(self, baby_ids: list[int]) -> list[dict]:
        return [
            {
                "id": row.id,
                "baby_id": row.baby_id,
                "kind": row.kind,
                "started_at": ArchiveCodec.dump_dt(row.started_at),
                "started_by_user_id": row.started_by_user_id,
                "feed_event_id": row.feed_event_id,
                "created_at": ArchiveCodec.dump_dt(row.created_at),
            }
            for row in self._gateway.feed_timers(baby_ids)
        ]

    def _milestones(self, milestones: list) -> list[dict]:
        return [
            {
                "id": row.id,
                "baby_id": row.baby_id,
                "kind": row.kind,
                "catalog_key": row.catalog_key,
                "title": row.title,
                "achieved_at": ArchiveCodec.dump_date(row.achieved_at),
                "notes": row.notes,
                "album_layout": row.album_layout,
                "created_by_user_id": row.created_by_user_id,
                "created_at": ArchiveCodec.dump_dt(row.created_at),
            }
            for row in milestones
        ]

    def _milestone_media(self, media_rows: list, files: dict[str, Path]) -> list[dict]:
        rows: list[dict] = []
        for media in media_rows:
            media_path, original, thumb_path, thumb_file = self._media.collect_milestone(
                media.id, media.storage_key, media.thumb_storage_key
            )
            if media_path and original:
                files[media_path] = original
            if thumb_path and thumb_file:
                files[thumb_path] = thumb_file
            rows.append(self._media_row(media, media_path, thumb_path))
        return rows

    @staticmethod
    def _media_row(media: object, media_path: str | None, thumb_path: str | None) -> dict:
        return {
            "id": media.id,
            "milestone_id": media.milestone_id,
            "media_path": media_path,
            "thumb_path": thumb_path,
            "content_type": media.content_type,
            "original_filename": media.original_filename,
            "taken_at": ArchiveCodec.dump_dt(media.taken_at),
            "width": media.width,
            "height": media.height,
            "sort_index": media.sort_index,
            "include_in_album": media.include_in_album,
            "created_by_user_id": media.created_by_user_id,
            "created_at": ArchiveCodec.dump_dt(media.created_at),
        }

    def _routine_checks(self, baby_ids: list[int]) -> list[dict]:
        return [
            {
                "id": row.id,
                "baby_id": row.baby_id,
                "local_date": ArchiveCodec.dump_date(row.local_date),
                "item_key": row.item_key,
                "checked": row.checked,
                "updated_at": ArchiveCodec.dump_dt(row.updated_at),
            }
            for row in self._gateway.routine_checks(baby_ids)
        ]

    def _celebrations(self, baby_ids: list[int]) -> list[dict]:
        return [
            {
                "id": row.id,
                "baby_id": row.baby_id,
                "key": row.key,
                "reached_on": ArchiveCodec.dump_date(row.reached_on),
                "notified_at": ArchiveCodec.dump_dt(row.notified_at),
                "pushed_at": ArchiveCodec.dump_dt(row.pushed_at),
                "created_at": ArchiveCodec.dump_dt(row.created_at),
            }
            for row in self._gateway.celebrations(baby_ids)
        ]

    def _reminders(self, family_id: int) -> list[dict]:
        return [
            {
                "id": row.id,
                "baby_id": row.baby_id,
                "kind": row.kind,
                "enabled": row.enabled,
                "threshold_hours": row.threshold_hours,
                "cadence_days": row.cadence_days,
                "quiet_hours_start": row.quiet_hours_start,
                "quiet_hours_end": row.quiet_hours_end,
                "custom_title": row.custom_title,
                "custom_body": row.custom_body,
                "fire_at": ArchiveCodec.dump_dt(row.fire_at),
                "last_fired_at": ArchiveCodec.dump_dt(row.last_fired_at),
                "created_at": ArchiveCodec.dump_dt(row.created_at),
            }
            for row in self._gateway.reminder_rules(family_id)
        ]

    def _tracks(self, family_id: int, files: dict[str, Path]) -> list[dict]:
        rows: list[dict] = []
        for track in self._gateway.tracks(family_id):
            media_path, media_file = self._media.collect_track(track.id, track.storage_key)
            if media_path and media_file:
                files[media_path] = media_file
            rows.append(self._track_row(track, media_path))
        return rows

    @staticmethod
    def _track_row(track: object, media_path: str | None) -> dict:
        return {
            "id": track.id,
            "title": track.title,
            "source": track.source,
            "external_url": track.external_url,
            "media_path": media_path,
            "content_type": track.content_type,
            "created_by_user_id": track.created_by_user_id,
            "created_at": ArchiveCodec.dump_dt(track.created_at),
        }

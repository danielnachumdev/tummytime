from __future__ import annotations

import csv
import io
from datetime import UTC, datetime

from fastapi import HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from tummytime.auth.rbac.permissions import Permission
from tummytime.babies.service import BabyService
from tummytime.care.gateway import CareGateway
from tummytime.deps import AuthContext, baby_age_days
from tummytime.models import Baby, CareEvent, TummytimeTimer, User
from tummytime.push import notify_care_event_activity
from tummytime.schemas import (
    BabyBriefOut,
    BabyBriefReminderOut,
    CareEventCreate,
    CareEventImportResult,
    CareEventOut,
    CareEventUpdate,
    CareStatsOut,
    TummytimeTimerOut,
    TummytimeTimerStart,
    TummytimeTimerStatusOut,
    WrappedGrowthOut,
    WrappedMilestoneOut,
    WrappedReporterOut,
    WrappedReportOut,
)
from tummytime.wrapped import (
    CareEventRow,
    MeasurementRow,
    MilestoneRow,
    build_wrapped_report,
)

CARE_EVENT_KIND_ORDER = (
    "poop",
    "pee",
    "feed_left",
    "feed_right",
    "feed_bottle",
    "sleep",
    "wakeup",
    "tummytime",
)
CARE_EVENT_KINDS = frozenset(CARE_EVENT_KIND_ORDER)
CSV_COLUMNS = ("id", "recorded_at", "kind", "duration_seconds", "notes")


class CareService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = CareGateway(db)

    def create_event(
        self, *, baby: Baby, body: CareEventCreate, reporter: User
    ) -> CareEventOut:
        recorded = body.recorded_at or datetime.now(UTC)
        event = CareEvent(
            baby_id=baby.id,
            kind=body.kind,
            recorded_at=recorded,
            duration_seconds=body.duration_seconds,
            notes=body.notes,
            reporter_user_id=reporter.id,
        )
        self._gateway.add_event(event)
        notify_care_event_activity(
            self._db, baby=baby, event=event, reporter=reporter, action="logged"
        )
        self._gateway.commit()
        self._gateway.refresh(event)
        return self._event_out(event)

    def update_event(
        self, *, baby: Baby, event_id: int, body: CareEventUpdate, reporter: User
    ) -> CareEventOut:
        event = self._gateway.get_event(event_id)
        if event is None or event.baby_id != baby.id:
            raise HTTPException(status_code=404, detail="Event not found")
        data = body.model_dump(exclude_unset=True)
        if "kind" in data and data["kind"] is not None:
            event.kind = data["kind"]
        if "recorded_at" in data and data["recorded_at"] is not None:
            event.recorded_at = data["recorded_at"]
        if "duration_seconds" in data:
            event.duration_seconds = data["duration_seconds"]
        if "notes" in data:
            event.notes = data["notes"]
        event.reporter_user_id = reporter.id
        notify_care_event_activity(
            self._db, baby=baby, event=event, reporter=reporter, action="updated"
        )
        self._gateway.commit()
        self._gateway.refresh(event)
        return self._event_out(event)

    def list_events(self, baby_id: int, *, limit: int = 100) -> list[CareEventOut]:
        limit = max(1, min(limit, 500))
        return [
            self._event_out(e)
            for e in self._gateway.list_events(baby_id, limit=limit)
        ]

    def export_csv(
        self,
        baby_id: int,
        *,
        from_: datetime | None,
        to: datetime | None,
    ) -> Response:
        start = end = None
        if from_ is not None:
            start = from_ if from_.tzinfo else from_.replace(tzinfo=UTC)
            start = start.astimezone(UTC)
        if to is not None:
            end = to if to.tzinfo else to.replace(tzinfo=UTC)
            end = end.astimezone(UTC)
        events = self._gateway.list_events(
            baby_id, ascending=True, from_=start, to=end
        )
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=CSV_COLUMNS, lineterminator="\n")
        writer.writeheader()
        for event in events:
            writer.writerow(
                {
                    "id": event.id,
                    "recorded_at": self._format_recorded_at(event.recorded_at),
                    "kind": event.kind,
                    "duration_seconds": (
                        "" if event.duration_seconds is None else event.duration_seconds
                    ),
                    "notes": event.notes or "",
                }
            )
        filename = f"tummytime-care-events-baby-{baby_id}.csv"
        return Response(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    def import_csv(
        self, *, baby_id: int, reporter_id: int, raw: bytes
    ) -> CareEventImportResult:
        if not raw:
            raise HTTPException(status_code=400, detail="Empty CSV file")
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise HTTPException(status_code=400, detail="CSV must be UTF-8") from exc
        reader = csv.DictReader(io.StringIO(text))
        if reader.fieldnames is None:
            raise HTTPException(status_code=400, detail="CSV has no header row")
        field_map = {name.strip().lower(): name for name in reader.fieldnames if name}
        missing = [col for col in ("recorded_at", "kind") if col not in field_map]
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"Missing required CSV columns: {', '.join(missing)}",
            )

        def cell(row: dict[str, str | None], col: str) -> str:
            key = field_map.get(col)
            if key is None:
                return ""
            value = row.get(key)
            return "" if value is None else str(value)

        created = 0
        skipped = 0
        errors: list[str] = []
        for row_num, row in enumerate(reader, start=2):
            kind = cell(row, "kind").strip().lower()
            recorded_raw = cell(row, "recorded_at").strip()
            if (
                not kind
                and not recorded_raw
                and not cell(row, "id").strip()
                and not cell(row, "notes").strip()
            ):
                continue
            if kind not in CARE_EVENT_KINDS:
                errors.append(f"Row {row_num}: invalid kind {kind!r}")
                continue
            try:
                recorded_at = self._parse_recorded_at(recorded_raw)
            except ValueError:
                errors.append(f"Row {row_num}: invalid recorded_at {recorded_raw!r}")
                continue
            try:
                duration_seconds = self._parse_optional_int(cell(row, "duration_seconds"))
                event_id = self._parse_optional_id(cell(row, "id"))
            except ValueError:
                errors.append(f"Row {row_num}: invalid id or duration_seconds")
                continue
            notes_raw = cell(row, "notes").strip()
            notes = notes_raw or None
            existing: CareEvent | None = None
            if event_id is not None:
                existing = self._gateway.get_event(event_id)
                if existing is not None and existing.baby_id != baby_id:
                    errors.append(f"Row {row_num}: id {event_id} belongs to another baby")
                    continue
            if existing is not None:
                existing.kind = kind
                existing.recorded_at = recorded_at
                existing.duration_seconds = duration_seconds
                existing.notes = notes
                existing.reporter_user_id = reporter_id
                skipped += 1
                continue
            self._db.add(
                CareEvent(
                    baby_id=baby_id,
                    kind=kind,
                    recorded_at=recorded_at,
                    duration_seconds=duration_seconds,
                    notes=notes,
                    reporter_user_id=reporter_id,
                )
            )
            created += 1
        self._gateway.commit()
        return CareEventImportResult(created=created, skipped=skipped, errors=errors)

    def delete_event(self, *, baby_id: int, event_id: int) -> None:
        event = self._gateway.get_event(event_id)
        if event is None or event.baby_id != baby_id:
            raise HTTPException(status_code=404, detail="Event not found")
        self._gateway.delete_event(event)
        self._gateway.commit()

    def timer_status(self, baby_id: int) -> TummytimeTimerStatusOut:
        timer = self._gateway.active_timer(baby_id)
        return TummytimeTimerStatusOut(
            timer=self._timer_out(timer) if timer else None
        )

    def start_timer(
        self, *, baby_id: int, user_id: int, body: TummytimeTimerStart
    ) -> TummytimeTimerOut:
        if self._gateway.active_timer(baby_id) is not None:
            raise HTTPException(status_code=409, detail="Tummy time timer already running")
        timer = TummytimeTimer(
            baby_id=baby_id,
            started_at=datetime.now(UTC),
            started_by_user_id=user_id,
            notes=body.notes,
        )
        return self._timer_out(self._gateway.add_timer(timer))

    def stop_timer(self, *, baby: Baby, reporter: User) -> CareEventOut:
        timer = self._gateway.active_timer(baby.id)
        if timer is None:
            raise HTTPException(status_code=404, detail="No tummy time timer running")
        started = timer.started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=UTC)
        now = datetime.now(UTC)
        duration_seconds = max(0, int((now - started).total_seconds()))
        event = CareEvent(
            baby_id=baby.id,
            kind="tummytime",
            recorded_at=now,
            duration_seconds=duration_seconds,
            notes=timer.notes,
            reporter_user_id=reporter.id,
        )
        self._gateway.add_event(event)
        self._gateway.delete_timer(timer)
        notify_care_event_activity(
            self._db, baby=baby, event=event, reporter=reporter, action="logged"
        )
        self._gateway.commit()
        self._gateway.refresh(event)
        return self._event_out(event)

    def stats(self, baby_id: int, window: str) -> CareStatsOut:
        now = datetime.now(UTC)
        if window == "7d":
            since = now.timestamp() - 7 * 86400
        elif window == "30d":
            since = now.timestamp() - 30 * 86400
        else:
            window = "today"
            start = now.replace(hour=0, minute=0, second=0, microsecond=0)
            since = start.timestamp()
        events = self._gateway.list_events(baby_id)
        counts = {k: 0 for k in CARE_EVENT_KIND_ORDER}
        last_by_kind: dict[str, datetime | None] = {k: None for k in CARE_EVENT_KIND_ORDER}
        for e in events:
            recorded = e.recorded_at
            if recorded.tzinfo is None:
                recorded = recorded.replace(tzinfo=UTC)
            if last_by_kind.get(e.kind) is None:
                last_by_kind[e.kind] = recorded
            if recorded.timestamp() >= since and e.kind in counts:
                counts[e.kind] += 1
        hours_since: dict[str, float | None] = {}
        for k, ts in last_by_kind.items():
            hours_since[k] = None if ts is None else round((now - ts).total_seconds() / 3600.0, 2)
        return CareStatsOut(
            window=window,
            counts=counts,
            last_by_kind=last_by_kind,
            hours_since=hours_since,
        )

    def brief(
        self, *, baby: Baby, ctx: AuthContext, recent_limit: int
    ) -> BabyBriefOut:
        now = datetime.now(UTC)
        events = self._gateway.list_events(baby.id)
        last_by_kind: dict[str, datetime | None] = {k: None for k in CARE_EVENT_KIND_ORDER}
        for e in events:
            recorded = e.recorded_at
            if recorded.tzinfo is None:
                recorded = recorded.replace(tzinfo=UTC)
            if e.kind in last_by_kind and last_by_kind[e.kind] is None:
                last_by_kind[e.kind] = recorded
        hours_since: dict[str, float | None] = {}
        for k, ts in last_by_kind.items():
            hours_since[k] = None if ts is None else round((now - ts).total_seconds() / 3600.0, 2)
        recent = [self._event_out(e) for e in events[:recent_limit]]
        reminders: list[BabyBriefReminderOut] | None = None
        if Permission.REMINDERS_MANAGE in ctx.permissions:
            rows = self._gateway.list_reminder_rules(ctx.family_id, baby.id)
            reminders = [
                BabyBriefReminderOut(
                    id=r.id,
                    kind=r.kind,
                    enabled=r.enabled,
                    baby_id=r.baby_id,
                    threshold_hours=r.threshold_hours,
                    cadence_days=r.cadence_days,
                    last_fired_at=r.last_fired_at,
                )
                for r in rows
            ]
        return BabyBriefOut(
            baby_id=baby.id,
            baby_name=baby.name,
            age_days=baby_age_days(baby.birth_date),
            as_of=now,
            last_by_kind=last_by_kind,
            hours_since=hours_since,
            recent_events=recent,
            reminders=reminders,
        )

    def wrapped(
        self,
        *,
        baby: Baby,
        year: int | None,
        tz_offset_minutes: int,
    ) -> WrappedReportOut:
        events = self._gateway.list_events(baby.id, ascending=True)
        event_rows = [
            CareEventRow(
                kind=e.kind,
                recorded_at=e.recorded_at,
                duration_seconds=e.duration_seconds,
                reporter_user_id=e.reporter_user_id,
                reporter_display_name=self._reporter_display_name(e.reporter_user_id),
            )
            for e in events
        ]
        milestone_rows: list[MilestoneRow] = []
        for m in self._gateway.list_milestones(baby.id):
            image_urls: list[str] = []
            for media in sorted(m.media, key=lambda row: (row.created_at, row.id)):
                if media.content_type.startswith("image/"):
                    image_urls.append(
                        f"/api/babies/{baby.id}/milestones/{m.id}/media/{media.id}/thumb"
                    )
            milestone_rows.append(
                MilestoneRow(
                    id=m.id,
                    title=m.title,
                    achieved_at=m.achieved_at,
                    media_urls=tuple(image_urls),
                )
            )
        measurement_rows = [
            MeasurementRow(
                recorded_at=row.recorded_at,
                weight_kg=row.weight_kg,
                height_cm=row.height_cm,
            )
            for row in self._gateway.list_measurements(baby.id)
        ]
        report = build_wrapped_report(
            event_rows,
            milestone_rows,
            measurement_rows,
            year=year,
            tz_offset_minutes=tz_offset_minutes,
        )
        growth_out: WrappedGrowthOut | None = None
        if report.growth is not None:
            g = report.growth
            growth_out = WrappedGrowthOut(
                start_weight_kg=g.start_weight_kg,
                end_weight_kg=g.end_weight_kg,
                start_height_cm=g.start_height_cm,
                end_height_cm=g.end_height_cm,
                start_at=g.start_at,
                end_at=g.end_at,
            )
        return WrappedReportOut(
            baby_id=baby.id,
            baby_name=baby.name,
            avatar_url=BabyService.avatar_url(baby),
            period_kind=report.period_kind,
            year=report.year,
            range_start=report.range_start,
            range_end=report.range_end,
            total_events=report.total_events,
            counts_by_kind=report.counts_by_kind,
            feeds_total=report.feeds_total,
            diapers_total=report.diapers_total,
            sleep_total=report.sleep_total,
            sleep_duration_seconds=report.sleep_duration_seconds,
            feed_left=report.feed_left,
            feed_right=report.feed_right,
            feed_bottle=report.feed_bottle,
            busiest_day=report.busiest_day,
            busiest_day_count=report.busiest_day_count,
            busiest_hour=report.busiest_hour,
            night_events=report.night_events,
            night_share=report.night_share,
            feed_streak_days=report.feed_streak_days,
            reporters=[
                WrappedReporterOut(
                    user_id=r.user_id,
                    display_name=r.display_name,
                    event_count=r.event_count,
                    share=r.share,
                )
                for r in report.reporters
            ],
            milestones=[
                WrappedMilestoneOut(
                    id=m.id,
                    title=m.title,
                    achieved_at=m.achieved_at,
                    image_url=m.image_url,
                )
                for m in report.milestones
            ],
            milestone_count=report.milestone_count,
            media_count=report.media_count,
            growth=growth_out,
            enough_data=report.enough_data,
        )

    def _event_out(self, event: CareEvent) -> CareEventOut:
        return CareEventOut(
            id=event.id,
            baby_id=event.baby_id,
            kind=event.kind,
            recorded_at=event.recorded_at,
            duration_seconds=event.duration_seconds,
            notes=event.notes,
            reporter_user_id=event.reporter_user_id,
            reporter_display_name=self._reporter_display_name(event.reporter_user_id),
        )

    def _timer_out(self, timer: TummytimeTimer) -> TummytimeTimerOut:
        return TummytimeTimerOut(
            baby_id=timer.baby_id,
            started_at=timer.started_at,
            started_by_user_id=timer.started_by_user_id,
            started_by_display_name=self._reporter_display_name(timer.started_by_user_id),
            notes=timer.notes,
        )

    def _reporter_display_name(self, user_id: int) -> str:
        user = self._gateway.get_user(user_id)
        return user.display_name if user is not None else ""

    @staticmethod
    def _format_recorded_at(value: datetime) -> str:
        if value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        else:
            value = value.astimezone(UTC)
        return value.isoformat().replace("+00:00", "Z")

    @staticmethod
    def _parse_recorded_at(raw: str) -> datetime:
        text = raw.strip()
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        parsed = datetime.fromisoformat(text)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=UTC)
        return parsed.astimezone(UTC)

    @staticmethod
    def _parse_optional_int(raw: str | None) -> int | None:
        if raw is None:
            return None
        text = raw.strip()
        if not text:
            return None
        return int(text)

    @staticmethod
    def _parse_optional_id(raw: str | None) -> int | None:
        return CareService._parse_optional_int(raw)

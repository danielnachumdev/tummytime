from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy.orm import Session

from ...db.models import Baby
from ...gateways.care import CareGateway
from ...schemas import (
    WrappedGrowthOut,
    WrappedMilestoneOut,
    WrappedPhotoOut,
    WrappedReporterOut,
    WrappedReportOut,
)
from ...utils.baby_names import BabyNames
from ...utils.wrapped.report import WrappedReport
from ...utils.wrapped.reporter import WrappedReporter
from ...utils.wrapped.rows import CareEventRow, MeasurementRow, MilestoneRow
from ..babies import BabyService
from .presenter import CarePresenter


class CareWrappedService:
    def __init__(self, db: Session) -> None:
        self._gateway = CareGateway(db)
        self._present = CarePresenter(self._gateway)

    def wrapped(
        self,
        *,
        baby: Baby,
        year: int | None,
        tz_offset_minutes: int,
        locale: str,
        timezone: str | None = None,
    ) -> WrappedReportOut:
        report = WrappedReporter().build(
            self._event_rows(baby.id),
            self._milestone_rows(baby.id),
            self._measurement_rows(baby.id),
            year=year,
            tz_offset_minutes=tz_offset_minutes,
            timezone=timezone,
        )
        return self._out(baby, report, locale=locale)

    def wrapped_range(
        self,
        *,
        baby: Baby,
        start_on: date,
        end_on: date,
        tz_offset_minutes: int,
        locale: str,
        timezone: str | None = None,
    ) -> WrappedReportOut:
        start = datetime.combine(start_on, time.min, tzinfo=UTC)
        end = datetime.combine(end_on + timedelta(days=1), time.min, tzinfo=UTC)
        report = WrappedReporter().build(
            self._event_rows(baby.id),
            self._milestone_rows(baby.id),
            self._measurement_rows(baby.id),
            tz_offset_minutes=tz_offset_minutes,
            range_start=start,
            range_end=end,
            timezone=timezone,
        )
        return self._out(baby, report, locale=locale)

    def _event_rows(self, baby_id: int) -> list[CareEventRow]:
        return [
            CareEventRow(
                kind=event.kind,
                recorded_at=event.recorded_at,
                duration_seconds=event.duration_seconds,
                reporter_user_id=event.reporter_user_id,
                reporter_display_name=self._present.reporter_display_name(event.reporter_user_id),
            )
            for event in self._gateway.list_events(baby_id, ascending=True)
        ]

    def _milestone_rows(self, baby_id: int) -> list[MilestoneRow]:
        rows: list[MilestoneRow] = []
        for milestone in self._gateway.list_milestones(baby_id):
            image_urls = [
                f"/api/v1/babies/{baby_id}/milestones/{milestone.id}/media/{media.id}/thumb"
                for media in sorted(milestone.media, key=lambda row: (row.sort_index, row.id))
                if media.content_type.startswith("image/")
            ]
            rows.append(
                MilestoneRow(
                    id=milestone.id,
                    title=milestone.title,
                    achieved_at=milestone.achieved_at,
                    media_urls=tuple(image_urls),
                )
            )
        return rows

    def _measurement_rows(self, baby_id: int) -> list[MeasurementRow]:
        return [
            MeasurementRow(
                recorded_at=row.recorded_at,
                weight_kg=row.weight_kg,
                height_cm=row.height_cm,
            )
            for row in self._gateway.list_measurements(baby_id)
        ]

    def _out(self, baby: Baby, report: WrappedReport, *, locale: str) -> WrappedReportOut:
        growth_out = None
        if report.growth is not None:
            growth = report.growth
            growth_out = WrappedGrowthOut(
                start_weight_kg=growth.start_weight_kg,
                end_weight_kg=growth.end_weight_kg,
                start_height_cm=growth.start_height_cm,
                end_height_cm=growth.end_height_cm,
                start_at=growth.start_at,
                end_at=growth.end_at,
            )
        return WrappedReportOut(
            baby_id=baby.id,
            baby_name=BabyNames.display(baby, locale),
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
                    user_id=row.user_id,
                    display_name=row.display_name,
                    event_count=row.event_count,
                    share=row.share,
                )
                for row in report.reporters
            ],
            milestones=[
                WrappedMilestoneOut(
                    id=row.id,
                    title=row.title,
                    achieved_at=row.achieved_at,
                    image_url=row.image_url,
                )
                for row in report.milestones
            ],
            photos=[
                WrappedPhotoOut(
                    milestone_id=row.milestone_id,
                    title=row.title,
                    achieved_at=row.achieved_at,
                    image_url=row.image_url,
                )
                for row in report.photos
            ],
            milestone_count=report.milestone_count,
            media_count=report.media_count,
            growth=growth_out,
            enough_data=report.enough_data,
        )

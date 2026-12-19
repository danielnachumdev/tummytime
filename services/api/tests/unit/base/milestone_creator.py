"""Declarative milestone create helpers for API tests."""

from datetime import date

from tests.shared.http import HttpClient
from tests.unit.base.media_uploader import MediaUploader
from tummytime.schemas import MilestoneCreate, MilestoneOut


class MilestoneCreator:
    """Create milestones (optionally with a first media attachment)."""

    def __init__(self, uploader: MediaUploader | None = None) -> None:
        self._uploader = uploader or MediaUploader()

    def create(
        self,
        http: HttpClient,
        baby_id: int,
        *,
        title: str = "First smile",
        achieved_at: str | date | None = None,
        notes: str | None = None,
        expect_status: int | None = 200,
    ) -> MilestoneOut:
        when: date | None
        if achieved_at is None:
            when = None
        elif isinstance(achieved_at, date):
            when = achieved_at
        else:
            when = date.fromisoformat(achieved_at)
        return http.post(
            f"/api/v1/babies/{baby_id}/milestones",
            json=MilestoneCreate(title=title, achieved_at=when, notes=notes),
            expect_status=expect_status,
        ).parse(MilestoneOut)

    def create_with_media(
        self,
        http: HttpClient,
        baby_id: int,
        *,
        title: str = "First smile",
        achieved_at: str | date | None = None,
        filename: str = "smile.png",
        content: bytes | None = None,
        content_type: str = "image/png",
    ) -> tuple[int, int]:
        when = achieved_at if achieved_at is not None else date.today()
        milestone = self.create(http, baby_id, title=title, achieved_at=when)
        media = self._uploader.upload_milestone_media(
            http,
            baby_id,
            milestone.id,
            filename=filename,
            content=content,
            content_type=content_type,
        )
        return milestone.id, media.id

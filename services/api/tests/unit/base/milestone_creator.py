"""Declarative milestone create helpers for API tests."""

from datetime import date
from typing import Any

from tests.shared.http import HttpClient
from tests.unit.base.media_uploader import MediaUploader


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
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"title": title}
        if achieved_at is not None:
            body["achieved_at"] = (
                achieved_at.isoformat() if isinstance(achieved_at, date) else achieved_at
            )
        if notes is not None:
            body["notes"] = notes
        res = http.post(
            f"/api/babies/{baby_id}/milestones",
            json=body,
            expect_status=expect_status,
        )
        return res.json() if res.body else {}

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
            milestone["id"],
            filename=filename,
            content=content,
            content_type=content_type,
        )
        return milestone["id"], media["id"]

"""Declarative media upload helpers for API tests."""

from io import BytesIO

from tests.shared.http import HttpClient
from tests.shared.media import PNG_1X1
from tummytime.schemas import BabyOut, MilestoneMediaOut


class MediaUploader:
    """Upload baby avatar / milestone media via the HTTP API."""

    def upload_milestone_media(
        self,
        http: HttpClient,
        baby_id: int,
        milestone_id: int,
        *,
        filename: str = "shot.png",
        content: bytes | None = None,
        content_type: str = "image/png",
        expect_status: int | None = 200,
    ) -> MilestoneMediaOut:
        body = content if content is not None else PNG_1X1
        return http.post(
            f"/api/v1/babies/{baby_id}/milestones/{milestone_id}/media",
            files={"file": (filename, BytesIO(body), content_type)},
            expect_status=expect_status,
        ).parse(MilestoneMediaOut)

    def upload_baby_avatar(
        self,
        http: HttpClient,
        baby_id: int,
        *,
        filename: str = "avatar.png",
        content: bytes | None = None,
        content_type: str = "image/png",
        method: str = "PUT",
        expect_status: int | None = 200,
    ) -> BabyOut:
        body = content if content is not None else PNG_1X1
        files = {"file": (filename, BytesIO(body), content_type)}
        if method.upper() == "POST":
            res = http.post(
                f"/api/v1/babies/{baby_id}/avatar",
                files=files,
                expect_status=expect_status,
            )
        else:
            res = http.put(
                f"/api/v1/babies/{baby_id}/avatar",
                files=files,
                expect_status=expect_status,
            )
        return res.parse(BabyOut)

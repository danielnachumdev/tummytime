"""Babies / growth-domain declarative test base."""

from tests.unit.base import ApiTestCase


class BabiesTestCase(ApiTestCase):
    """Arrange helpers for babies, milestones, measurements, and avatars."""

    def create_measurement(
        self,
        baby_id: int,
        *,
        weight_kg: float | None = None,
        height_cm: float | None = None,
        head_cm: float | None = None,
        recorded_at: str | None = None,
        expect_status: int | None = 200,
        **extra,
    ) -> dict:
        body: dict = {**extra}
        if weight_kg is not None:
            body["weight_kg"] = weight_kg
        if height_cm is not None:
            body["height_cm"] = height_cm
        if head_cm is not None:
            body["head_cm"] = head_cm
        if recorded_at is not None:
            body["recorded_at"] = recorded_at
        res = self.http.post(
            f"/api/babies/{baby_id}/measurements",
            json=body,
            expect_status=expect_status,
        )
        return res.json() if res.body else {}

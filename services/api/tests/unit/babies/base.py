"""Babies / growth-domain declarative test base."""

from tests.unit.base import ApiTestCase
from tummytime.schemas import MeasurementCreate, MeasurementOut


class BabiesTestCase(ApiTestCase):
    """Arrange helpers for babies, milestones, measurements, and avatars."""

    def create_measurement(
        self,
        baby_id: int,
        *,
        weight_kg: float | None = None,
        height_cm: float | None = None,
        recorded_at: str | None = None,
        notes: str | None = None,
        expect_status: int | None = 200,
    ) -> MeasurementOut:
        return self.http.post(
            f"/api/v1/babies/{baby_id}/measurements",
            json=MeasurementCreate(
                weight_kg=weight_kg,
                height_cm=height_cm,
                recorded_at=recorded_at,
                notes=notes,
            ),
            expect_status=expect_status,
        ).parse(MeasurementOut)

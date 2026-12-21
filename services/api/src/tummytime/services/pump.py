from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..db.models import PumpSession, User
from ..gateways.pump import PumpGateway
from ..schemas.pump import PumpSessionCreate, PumpSessionOut, PumpSessionUpdate

_SIDES = frozenset({"left", "right"})


class PumpService:
    def __init__(self, db: Session) -> None:
        self._gateway = PumpGateway(db)

    def list_sessions(self, family_id: int) -> list[PumpSessionOut]:
        return [self._out(row) for row in self._gateway.list_for_family(family_id)]

    def create_session(
        self, *, family_id: int, body: PumpSessionCreate, reporter: User
    ) -> PumpSessionOut:
        self.validate_values(
            body.left_duration_seconds,
            body.right_duration_seconds,
            body.left_amount_ml,
            body.right_amount_ml,
            body.start_side,
            body.notes,
        )
        row = PumpSession(
            family_id=family_id,
            recorded_at=body.recorded_at or datetime.now(UTC),
            start_side=body.start_side,
            left_duration_seconds=body.left_duration_seconds,
            right_duration_seconds=body.right_duration_seconds,
            left_amount_ml=body.left_amount_ml,
            right_amount_ml=body.right_amount_ml,
            notes=(body.notes or "").strip() or None,
            reporter_user_id=reporter.id,
        )
        return self._out(self._gateway.commit_refresh(self._gateway.add(row)))

    def update_session(
        self, *, family_id: int, session_id: int, body: PumpSessionUpdate, reporter: User
    ) -> PumpSessionOut:
        row = self._require(family_id, session_id)
        data = body.model_dump(exclude_unset=True)
        for field in (
            "recorded_at",
            "start_side",
            "left_duration_seconds",
            "right_duration_seconds",
            "left_amount_ml",
            "right_amount_ml",
            "notes",
        ):
            if field in data and (field != "recorded_at" or data[field] is not None):
                value = data[field]
                if field == "notes":
                    value = (value or "").strip() or None
                setattr(row, field, value)
        self.validate_values(
            row.left_duration_seconds,
            row.right_duration_seconds,
            row.left_amount_ml,
            row.right_amount_ml,
            row.start_side,
            row.notes,
        )
        row.reporter_user_id = reporter.id
        return self._out(self._gateway.commit_refresh(row))

    def delete_session(self, *, family_id: int, session_id: int) -> None:
        row = self._require(family_id, session_id)
        self._gateway.delete(row)
        self._gateway.commit()

    def _require(self, family_id: int, session_id: int) -> PumpSession:
        row = self._gateway.get(session_id)
        if row is None or row.family_id != family_id:
            raise HTTPException(status_code=404, detail="Pump session not found")
        return row

    @staticmethod
    def validate_values(
        left_seconds: int | None,
        right_seconds: int | None,
        left_amount_ml: float | None,
        right_amount_ml: float | None,
        start_side: str | None,
        notes: str | None,
    ) -> None:
        for value in (left_seconds, right_seconds):
            if value is not None and value < 0:
                raise HTTPException(status_code=400, detail="Duration cannot be negative")
        for value in (left_amount_ml, right_amount_ml):
            if value is not None and value < 0:
                raise HTTPException(status_code=400, detail="Amount cannot be negative")
        if start_side is not None and start_side not in _SIDES:
            raise HTTPException(status_code=400, detail="Invalid start_side")
        if not PumpService._has_content(
            left_seconds, right_seconds, left_amount_ml, right_amount_ml, notes
        ):
            raise HTTPException(
                status_code=400, detail="Provide a duration, amount, or notes"
            )

    @staticmethod
    def _has_content(
        left_seconds: int | None,
        right_seconds: int | None,
        left_amount_ml: float | None,
        right_amount_ml: float | None,
        notes: str | None,
    ) -> bool:
        if any(value is not None for value in (left_seconds, right_seconds)):
            return True
        if any(value is not None for value in (left_amount_ml, right_amount_ml)):
            return True
        return bool((notes or "").strip())

    def _out(self, row: PumpSession) -> PumpSessionOut:
        user = self._gateway.get_user(row.reporter_user_id)
        return PumpSessionOut(
            id=row.id,
            family_id=row.family_id,
            recorded_at=row.recorded_at,
            start_side=row.start_side,
            left_duration_seconds=row.left_duration_seconds,
            right_duration_seconds=row.right_duration_seconds,
            total_duration_seconds=_sum_ints(row.left_duration_seconds, row.right_duration_seconds),
            left_amount_ml=row.left_amount_ml,
            right_amount_ml=row.right_amount_ml,
            total_amount_ml=_sum_floats(row.left_amount_ml, row.right_amount_ml),
            notes=row.notes,
            reporter_user_id=row.reporter_user_id,
            reporter_display_name=user.display_name if user is not None else "",
        )


def _sum_ints(left: int | None, right: int | None) -> int | None:
    if left is None and right is None:
        return None
    return (left or 0) + (right or 0)


def _sum_floats(left: float | None, right: float | None) -> float | None:
    if left is None and right is None:
        return None
    return (left or 0) + (right or 0)

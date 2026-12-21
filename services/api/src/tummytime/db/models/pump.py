from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base


class PumpSession(Base):
    """A family pumping log. Not tied to one baby."""

    __tablename__ = "pump_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    family_id: Mapped[int] = mapped_column(ForeignKey("families.id"), nullable=False, index=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    start_side: Mapped[str | None] = mapped_column(String(8), nullable=True)
    left_duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    right_duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    left_amount_ml: Mapped[float | None] = mapped_column(Float, nullable=True)
    right_amount_ml: Mapped[float | None] = mapped_column(Float, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    reporter_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

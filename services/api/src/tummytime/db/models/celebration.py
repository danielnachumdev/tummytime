from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Date, DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base

if TYPE_CHECKING:
    from .baby import Baby


class BabyCelebration(Base):
    """One time-based celebration already considered for a baby."""

    __tablename__ = "baby_celebrations"
    __table_args__ = (UniqueConstraint("baby_id", "key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    baby_id: Mapped[int] = mapped_column(ForeignKey("babies.id"), nullable=False)
    key: Mapped[str] = mapped_column(String(32), nullable=False)
    reached_on: Mapped[date] = mapped_column(Date, nullable=False)
    notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pushed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    baby: Mapped["Baby"] = relationship()

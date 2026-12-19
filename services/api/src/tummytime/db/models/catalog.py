from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base


class Tip(Base):
    __tablename__ = "tips"

    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    days_from: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    days_to: Mapped[int] = mapped_column(Integer, nullable=False, default=365)
    title_en: Mapped[str] = mapped_column(String(200), nullable=False)
    body_en: Mapped[str] = mapped_column(Text, nullable=False)
    title_he: Mapped[str] = mapped_column(String(200), nullable=False)
    body_he: Mapped[str] = mapped_column(Text, nullable=False)


class RoutineItem(Base):
    """Catalog row for age-aligned daily routine / סדר יום activities."""

    __tablename__ = "routine_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    days_from: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    days_to: Mapped[int] = mapped_column(Integer, nullable=False, default=365)
    sort: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="care")
    title_en: Mapped[str] = mapped_column(String(200), nullable=False)
    body_en: Mapped[str] = mapped_column(Text, nullable=False)
    title_he: Mapped[str] = mapped_column(String(200), nullable=False)
    body_he: Mapped[str] = mapped_column(Text, nullable=False)
    media_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")


class RoutineDayCheck(Base):
    """Family-shared checked state for a routine item on a local calendar day."""

    __tablename__ = "routine_day_checks"
    __table_args__ = (UniqueConstraint("baby_id", "local_date", "item_key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    baby_id: Mapped[int] = mapped_column(ForeignKey("babies.id"), nullable=False)
    local_date: Mapped[date] = mapped_column(Date, nullable=False)
    item_key: Mapped[str] = mapped_column(String(64), nullable=False)
    checked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

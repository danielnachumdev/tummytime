"""Time-based celebration milestones derived from a baby's birth date."""

from __future__ import annotations

import calendar
import re
from dataclasses import dataclass
from datetime import date, timedelta

KEY_RE = re.compile(r"^(week1|month1|month3|month6|year(?:[1-9]|1[0-8]))$")
GRACE_DAYS = 3
BANNER_DAYS = 7
MAX_YEAR = 18


@dataclass(frozen=True)
class CelebrationMilestone:
    key: str
    reached_on: date


class CelebrationCalendar:
    """First week, month, quarter, half-year, and birthdays."""

    @staticmethod
    def add_months(birth: date, months: int) -> date:
        month_index = birth.month - 1 + months
        year = birth.year + month_index // 12
        month = month_index % 12 + 1
        day = min(birth.day, calendar.monthrange(year, month)[1])
        return date(year, month, day)

    @staticmethod
    def add_years(birth: date, years: int) -> date:
        try:
            return birth.replace(year=birth.year + years)
        except ValueError:
            return birth.replace(year=birth.year + years, day=28)

    @classmethod
    def milestones(cls, birth: date) -> list[CelebrationMilestone]:
        rows = [
            CelebrationMilestone("week1", birth + timedelta(days=7)),
            CelebrationMilestone("month1", cls.add_months(birth, 1)),
            CelebrationMilestone("month3", cls.add_months(birth, 3)),
            CelebrationMilestone("month6", cls.add_months(birth, 6)),
        ]
        for year in range(1, MAX_YEAR + 1):
            rows.append(CelebrationMilestone(f"year{year}", cls.add_years(birth, year)))
        return rows

    @classmethod
    def reached(cls, birth: date, on: date) -> list[CelebrationMilestone]:
        return [row for row in cls.milestones(birth) if row.reached_on <= on]

    @classmethod
    def get(cls, birth: date, key: str) -> CelebrationMilestone | None:
        if not KEY_RE.fullmatch(key):
            return None
        for row in cls.milestones(birth):
            if row.key == key:
                return row
        return None

    @staticmethod
    def within_grace(reached_on: date, on: date) -> bool:
        return 0 <= (on - reached_on).days <= GRACE_DAYS

    @staticmethod
    def within_banner(reached_on: date, on: date) -> bool:
        return 0 <= (on - reached_on).days <= BANNER_DAYS

"""Baby age in whole days from a birth date."""

from datetime import date


def baby_age_days(birth_date: date, on: date | None = None) -> int:
    today = on or date.today()
    return max(0, (today - birth_date).days)

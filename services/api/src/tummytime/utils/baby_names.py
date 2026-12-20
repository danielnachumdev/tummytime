"""Canonical and locale-specific baby display names."""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from ..db.models import Baby


class BabyNames:
    """Keep ``babies.name`` in sync with English/Hebrew names."""

    @staticmethod
    def clean(value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None

    @classmethod
    def canonical(cls, *candidates: str | None) -> str | None:
        for value in candidates:
            cleaned = cls.clean(value)
            if cleaned:
                return cleaned
        return None

    @classmethod
    def apply_create(
        cls,
        baby: Baby,
        *,
        name: str,
        name_en: str | None,
        name_he: str | None,
    ) -> None:
        baby.name_en = cls.clean(name_en) or cls.clean(name)
        baby.name_he = cls.clean(name_he)
        resolved = cls.canonical(baby.name_en, baby.name_he, name)
        if resolved is None:
            raise ValueError("Baby name is required")
        baby.name = resolved

    @classmethod
    def apply_update(
        cls,
        baby: Baby,
        *,
        name: str | None,
        name_en: str | None,
        name_he: str | None,
        name_en_set: bool,
        name_he_set: bool,
    ) -> None:
        previous = baby.name
        if name_en_set:
            baby.name_en = cls.clean(name_en)
        if name_he_set:
            baby.name_he = cls.clean(name_he)
        if name is not None:
            resolved = cls.canonical(name)
            if resolved is None:
                raise ValueError("Baby name is required")
            baby.name = resolved
            if baby.name_en in (None, previous):
                baby.name_en = baby.name
            return
        resolved = cls.canonical(baby.name_en, baby.name_he, previous)
        if resolved is None:
            raise ValueError("Baby name is required")
        baby.name = resolved

    @classmethod
    def display(cls, baby: Baby, locale: str | None) -> str:
        hebrew = bool(locale and locale.lower().startswith("he"))
        preferred = baby.name_he if hebrew else baby.name_en
        return cls.clean(preferred) or baby.name

from __future__ import annotations

import json
from datetime import UTC, date, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from tummytime.deps import baby_age_days
from tummytime.models import Baby, RoutineDayCheck, RoutineItem
from tummytime.routine.gateway import RoutineGateway
from tummytime.routine_seed import age_band_for, seed_routine_items
from tummytime.schemas import (
    RoutineCheckBody,
    RoutineItemOut,
    RoutineMediaOut,
    RoutineTodayOut,
)


class RoutineService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = RoutineGateway(db)

    def today(self, baby: Baby, *, locale: str) -> RoutineTodayOut:
        self._ensure_catalog()
        age = baby_age_days(baby.birth_date)
        local_date = date.today()
        use_he = locale.lower().startswith("he")
        catalog = self._gateway.items_for_age(age)
        checks = {
            row.item_key: row.checked
            for row in self._gateway.checks_for_day(baby.id, local_date)
        }
        items = [
            self._item_out(item, checked=bool(checks.get(item.key, False)), use_he=use_he)
            for item in catalog
        ]
        checked_count = sum(1 for item in items if item.checked)
        return RoutineTodayOut(
            baby_id=baby.id,
            baby_name=baby.name,
            age_days=age,
            age_band=age_band_for(age),
            local_date=local_date,
            checked_count=checked_count,
            total_count=len(items),
            items=items,
        )

    def check(
        self, baby: Baby, *, item_key: str, body: RoutineCheckBody, locale: str
    ) -> RoutineItemOut:
        self._ensure_catalog()
        age = baby_age_days(baby.birth_date)
        local_date = date.today()
        use_he = locale.lower().startswith("he")
        item = self._gateway.get_item_by_key(item_key)
        if item is None or not (item.days_from <= age <= item.days_to):
            raise HTTPException(status_code=404, detail="Routine item not found for this age")
        row = self._gateway.get_check(baby.id, local_date, item_key)
        now = datetime.now(UTC)
        if row is None:
            self._gateway.add_check(
                RoutineDayCheck(
                    baby_id=baby.id,
                    local_date=local_date,
                    item_key=item_key,
                    checked=body.checked,
                    updated_at=now,
                )
            )
        else:
            row.checked = body.checked
            row.updated_at = now
            self._gateway.commit()
        return self._item_out(item, checked=body.checked, use_he=use_he)

    def _ensure_catalog(self) -> None:
        if not self._gateway.has_any_item():
            seed_routine_items(self._db)

    @staticmethod
    def _parse_media(raw: str, *, use_he: bool) -> list[RoutineMediaOut]:
        try:
            data = json.loads(raw or "[]")
        except json.JSONDecodeError:
            return []
        out: list[RoutineMediaOut] = []
        if not isinstance(data, list):
            return out
        for entry in data:
            if not isinstance(entry, dict):
                continue
            media_type = entry.get("type")
            url = entry.get("url")
            if media_type not in {"image", "link", "video"} or not isinstance(url, str) or not url:
                continue
            label = entry.get("label_he" if use_he else "label_en") or entry.get("label_en") or url
            out.append(RoutineMediaOut(type=media_type, url=url, label=str(label)))
        return out

    def _item_out(self, item: RoutineItem, *, checked: bool, use_he: bool) -> RoutineItemOut:
        return RoutineItemOut(
            key=item.key,
            category=item.category,
            title=item.title_he if use_he else item.title_en,
            body=item.body_he if use_he else item.body_en,
            checked=checked,
            media=self._parse_media(item.media_json, use_he=use_he),
        )

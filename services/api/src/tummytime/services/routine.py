import json
from datetime import UTC, date, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..db.models import Baby, RoutineDayCheck, RoutineItem
from ..gateways.routine import RoutineGateway
from ..i18n.locale import UserLocale
from ..schemas import (
    RoutineCheckBody,
    RoutineItemOut,
    RoutineMediaOut,
    RoutineTodayOut,
)
from ..seed.routine.catalog import RoutineCatalog
from ..seed.routine.seeder import RoutineSeeder
from ..utils.baby_age import baby_age_days
from ..utils.baby_names import BabyNames


class RoutineService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = RoutineGateway(db)

    def today(self, baby: Baby, *, locale: str, on: date | None = None) -> RoutineTodayOut:
        self._ensure_catalog()
        local_date = on or date.today()
        age = baby_age_days(baby.birth_date, on=local_date)
        catalog = self._gateway.items_for_age(age)
        checks = {
            row.item_key: row.checked for row in self._gateway.checks_for_day(baby.id, local_date)
        }
        items = [
            self._item_out(item, checked=bool(checks.get(item.key, False)), locale=locale)
            for item in catalog
        ]
        checked_count = sum(1 for item in items if item.checked)
        return RoutineTodayOut(
            baby_id=baby.id,
            baby_name=BabyNames.display(baby, locale),
            age_days=age,
            age_band=RoutineCatalog.age_band_for(age),
            local_date=local_date,
            checked_count=checked_count,
            total_count=len(items),
            items=items,
        )

    def check(
        self,
        baby: Baby,
        *,
        item_key: str,
        body: RoutineCheckBody,
        locale: str,
        on: date | None = None,
    ) -> RoutineItemOut:
        self._ensure_catalog()
        local_date = on or date.today()
        age = baby_age_days(baby.birth_date, on=local_date)
        item = self._gateway.get_item_by_key(item_key)
        if item is None or not (item.days_from <= age <= item.days_to):
            raise HTTPException(status_code=404, detail="Routine item not found for this age")
        row = self._gateway.get_check(baby.id, local_date, item_key)
        now = datetime.now(UTC)
        if row is None:
            self._gateway.add(
                RoutineDayCheck(
                    baby_id=baby.id,
                    local_date=local_date,
                    item_key=item_key,
                    checked=body.checked,
                    updated_at=now,
                )
            )
            self._gateway.commit()
        else:
            row.checked = body.checked
            row.updated_at = now
            self._gateway.commit()
        return self._item_out(item, checked=body.checked, locale=locale)

    def _ensure_catalog(self) -> None:
        if not self._gateway.has_any_item():
            RoutineSeeder().seed(self._db)

    @staticmethod
    def _parse_media(raw: str, *, locale: str) -> list[RoutineMediaOut]:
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
            label_en = str(entry.get("label_en") or url)
            label_he = str(entry.get("label_he") or label_en)
            label = UserLocale.pick(locale, en=label_en, he=label_he)
            out.append(RoutineMediaOut(type=media_type, url=url, label=label))
        return out

    def _item_out(self, item: RoutineItem, *, checked: bool, locale: str) -> RoutineItemOut:
        return RoutineItemOut(
            key=item.key,
            category=item.category,
            title=UserLocale.pick(locale, en=item.title_en, he=item.title_he),
            body=UserLocale.pick(locale, en=item.body_en, he=item.body_he),
            checked=checked,
            media=self._parse_media(item.media_json, locale=locale),
        )

import json

from sqlalchemy.orm import Session

from ...db.models import RoutineItem
from .catalog import ROUTINE_ITEMS


class RoutineSeeder:
    """Insert or refresh daily-routine catalog rows."""

    def seed(self, db: Session) -> None:
        existing = {row.key: row for row in db.query(RoutineItem).all()}
        for item in ROUTINE_ITEMS:
            payload = self._payload(item)
            row = existing.get(item["key"])
            if row is None:
                db.add(RoutineItem(key=item["key"], **payload))
                continue
            for field, value in payload.items():
                setattr(row, field, value)
        db.commit()

    @staticmethod
    def _payload(item: dict) -> dict:
        return {
            "days_from": item["days_from"],
            "days_to": item["days_to"],
            "sort": item["sort"],
            "category": item["category"],
            "title_en": item["title_en"],
            "body_en": item["body_en"],
            "title_he": item["title_he"],
            "body_he": item["body_he"],
            "media_json": json.dumps(item.get("media") or [], ensure_ascii=False),
        }

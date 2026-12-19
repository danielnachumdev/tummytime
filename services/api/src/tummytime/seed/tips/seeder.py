from sqlalchemy.orm import Session

from ...db.models import Tip
from .tips_catalog import TIPS


class TipsSeeder:
    """Insert missing daily-tip catalog rows."""

    def seed(self, db: Session) -> None:
        existing = {tip.key for tip in db.query(Tip).all()}
        for tip in TIPS:
            if tip["key"] in existing:
                continue
            db.add(Tip(**tip))
        db.commit()

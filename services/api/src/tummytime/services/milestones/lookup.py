from pathlib import Path

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...config import get_settings
from ...db.models import Milestone
from ...gateways.milestones import MilestoneGateway


class MilestoneLookup:
    """Shared milestone fetch and media-root helpers."""

    def __init__(self, db: Session) -> None:
        self.gateway = MilestoneGateway(db)

    def require(self, baby_id: int, milestone_id: int) -> Milestone:
        milestone = self.gateway.get_with_media(baby_id, milestone_id)
        if milestone is None:
            raise HTTPException(status_code=404, detail="Milestone not found")
        return milestone

    @staticmethod
    def media_root() -> Path:
        root = Path(get_settings().media_local_root)
        root.mkdir(parents=True, exist_ok=True)
        return root

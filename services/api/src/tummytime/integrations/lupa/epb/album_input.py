"""Album page inputs for Classic Plus `.epb` packing."""

from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path


@dataclass(frozen=True)
class AlbumExportMilestone:
    title: str
    achieved_at: datetime | date | None
    photo_paths: list[Path]
    photo_bytes: list[bytes]


@dataclass(frozen=True)
class AlbumExportInput:
    baby_name: str
    milestones: list[AlbumExportMilestone]
    avatar_path: Path | None = None
    avatar_bytes: bytes | None = None

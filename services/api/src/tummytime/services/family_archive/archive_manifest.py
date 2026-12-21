import json
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Self

from .archive_error import FamilyArchiveError
from .archive_format import FORMAT_NAME, FORMAT_VERSION


@dataclass(frozen=True)
class FamilyArchiveManifest:
    format: str
    format_version: int
    created_at: str
    app_version: str
    family_name: str

    def to_json(self) -> str:
        return json.dumps(
            {
                "format": self.format,
                "format_version": self.format_version,
                "created_at": self.created_at,
                "app_version": self.app_version,
                "family_name": self.family_name,
            },
            indent=2,
            sort_keys=True,
        )

    @classmethod
    def build(cls, *, app_version: str, family_name: str) -> Self:
        return cls(
            format=FORMAT_NAME,
            format_version=FORMAT_VERSION,
            created_at=datetime.now(UTC).isoformat(),
            app_version=app_version,
            family_name=family_name,
        )

    @classmethod
    def from_dict(cls, data: object) -> Self:
        if not isinstance(data, dict):
            raise FamilyArchiveError("Family archive manifest must be a JSON object")
        fmt = data.get("format")
        version = data.get("format_version")
        created_at = data.get("created_at")
        app_version = data.get("app_version")
        family_name = data.get("family_name")
        if fmt != FORMAT_NAME:
            raise FamilyArchiveError("Not a tummytime family archive")
        if version != FORMAT_VERSION:
            raise FamilyArchiveError(f"Unsupported family archive format version: {version!r}")
        if not isinstance(created_at, str) or not created_at.strip():
            raise FamilyArchiveError("Family archive manifest is missing created_at")
        if not isinstance(app_version, str):
            raise FamilyArchiveError("Family archive manifest is missing app_version")
        if not isinstance(family_name, str):
            raise FamilyArchiveError("Family archive manifest is missing family_name")
        return cls(
            format=FORMAT_NAME,
            format_version=FORMAT_VERSION,
            created_at=created_at,
            app_version=app_version,
            family_name=family_name,
        )

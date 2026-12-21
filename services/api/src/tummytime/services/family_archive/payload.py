from .archive_codec import ArchiveCodec
from .archive_error import FamilyArchiveError
from .archive_format import DATA_LISTS


class FamilyArchivePayload:
    """Validate the restored data.json shape."""

    def __init__(self, data: dict) -> None:
        self.data = data
        self._require_lists()
        family = data.get("family")
        if not isinstance(family, dict):
            raise FamilyArchiveError("Family archive data.json is missing family")
        self.family_name = ArchiveCodec.load_str(family.get("name"), field="family.name")

    def rows(self, key: str) -> list[dict]:
        values = self.data.get(key)
        if not isinstance(values, list):
            raise FamilyArchiveError(f"Family archive is missing {key}")
        return [ArchiveCodec.row(item, label=key) for item in values]

    def optional_rows(self, key: str) -> list[dict]:
        if key not in self.data or self.data.get(key) is None:
            return []
        return self.rows(key)

    def _require_lists(self) -> None:
        for key in DATA_LISTS:
            if key not in self.data:
                raise FamilyArchiveError(f"Family archive is missing {key}")
            if not isinstance(self.data.get(key), list):
                raise FamilyArchiveError(f"Family archive {key} must be a list")

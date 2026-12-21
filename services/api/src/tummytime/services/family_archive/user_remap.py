from ...gateways.family_archive import FamilyArchiveGateway
from .archive_codec import ArchiveCodec


class ArchiveUserRemap:
    """Map archive reporter ids onto destination family members."""

    def __init__(
        self,
        gateway: FamilyArchiveGateway,
        *,
        family_id: int,
        importer_id: int,
        members: list[object],
    ) -> None:
        self._importer_id = importer_id
        self._dest_ids = gateway.member_ids(family_id)
        self._by_email = gateway.member_ids_by_email(family_id)
        self._archive_email = self._emails(members)

    def resolve(self, archive_user_id: int) -> int:
        if archive_user_id in self._dest_ids:
            return archive_user_id
        email = self._archive_email.get(archive_user_id)
        if email and email in self._by_email:
            return self._by_email[email]
        return self._importer_id

    @staticmethod
    def _emails(members: list[object]) -> dict[int, str]:
        mapped: dict[int, str] = {}
        for raw in members:
            row = ArchiveCodec.row(raw, label="members")
            user_id = ArchiveCodec.load_int(row.get("id"), field="members.id")
            email = ArchiveCodec.load_str(row.get("email"), field="members.email")
            mapped[user_id] = email.lower()
        return mapped

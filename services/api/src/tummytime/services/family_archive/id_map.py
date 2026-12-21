from ...gateways.family_archive import FamilyArchiveGateway
from .archive_error import FamilyArchiveError


class ArchiveIdMap:
    """Keep archive ids when free; allocate a new id when the destination uses it."""

    def __init__(self, gateway: FamilyArchiveGateway) -> None:
        self._gateway = gateway
        self._maps: dict[str, dict[int, int]] = {}
        self._reserved: dict[str, set[int]] = {}

    def assign(self, table: str, model: type, archive_id: int) -> int:
        table_map = self._maps.setdefault(table, {})
        if archive_id in table_map:
            return table_map[archive_id]
        chosen = (
            archive_id
            if self._available(table, model, archive_id)
            else self._next_free(table, model, archive_id)
        )
        table_map[archive_id] = chosen
        self._reserved.setdefault(table, set()).add(chosen)
        return chosen

    def lookup(self, table: str, archive_id: int) -> int:
        table_map = self._maps.get(table, {})
        if archive_id not in table_map:
            raise FamilyArchiveError(f"Archive {table} id {archive_id} is missing")
        return table_map[archive_id]

    def optional(self, table: str, archive_id: int | None) -> int | None:
        if archive_id is None:
            return None
        return self.lookup(table, archive_id)

    def _available(self, table: str, model: type, ident: int) -> bool:
        if ident in self._reserved.get(table, set()):
            return False
        return not self._gateway.id_taken(model, ident)

    def _next_free(self, table: str, model: type, start: int) -> int:
        candidate = max(start, 1)
        while not self._available(table, model, candidate):
            candidate += 1
        return candidate

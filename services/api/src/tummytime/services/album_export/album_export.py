"""Album delivery catalog ABC, export registry, and default wiring."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session


@dataclass(frozen=True)
class AlbumExportRequest:
    """Shared inputs for every runnable album-export strategy."""

    db: Session
    user_id: int
    baby_id: int
    baby_name: str
    media_root: Path
    avatar_storage_key: str | None = None


@dataclass(frozen=True)
class FileAlbumExport:
    """Local downloadable artifact (e.g. Classic Plus ``.epb``)."""

    path: Path
    filename: str
    media_type: str = "application/octet-stream"


@dataclass(frozen=True)
class OnlineAlbumExport:
    """Remote / online export payload returned as JSON."""

    payload: dict[str, Any]


AlbumExportOutcome = FileAlbumExport | OnlineAlbumExport


class AlbumCatalogStrategy(ABC):
    """One share/export option the backend reports to the SPA."""

    @property
    @abstractmethod
    def type_id(self) -> str:
        """Stable discriminator for registry lookup and SPA option menus."""

    def catalog_entry(self) -> dict[str, Any]:
        return {"type_id": self.type_id, "label": self.type_id}


class AlbumExportStrategy(AlbumCatalogStrategy):
    """Runnable file or online export. Catalog-only options skip this ABC."""

    @abstractmethod
    def export(self, request: AlbumExportRequest) -> AlbumExportOutcome:
        """Run this export path for the baby album."""


class AlbumExportRegistry:
    """Maps ``type_id`` → strategy. New formats register without editing callers."""

    def __init__(self) -> None:
        self._items: dict[str, AlbumCatalogStrategy] = {}

    def register(self, strategy: AlbumCatalogStrategy) -> None:
        type_id = strategy.type_id
        if type_id in self._items:
            raise ValueError(f"duplicate album export type '{type_id}'")
        self._items[type_id] = strategy

    def get(self, type_id: str) -> AlbumCatalogStrategy:
        try:
            return self._items[type_id]
        except KeyError as exc:
            known = ", ".join(self._items) or "(none)"
            raise KeyError(f"unknown album export type {type_id!r} (known: {known})") from exc

    def catalog(self) -> list[dict[str, Any]]:
        return [item.catalog_entry() for item in self._items.values()]

    def type_ids(self) -> list[str]:
        return list(self._items)

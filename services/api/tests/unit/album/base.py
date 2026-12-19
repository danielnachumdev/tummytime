"""Album / Lupa-domain declarative test base."""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any
from unittest.mock import patch

from tests.unit.base import ApiTestCase, FamilyScene
from tummytime.schemas import AlbumShareCreate, AlbumShareCreatedOut


class AlbumTestCase(ApiTestCase):
    """Arrange helpers for album shares and Lupa export/MCP."""

    @contextmanager
    def share_session(self, tmp_path, monkeypatch, **kwargs: Any) -> Iterator[FamilyScene]:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email=kwargs.pop("email", "share-parent@example.com"),
            baby_name=kwargs.pop("baby_name", "Demo Baby"),
            **kwargs,
        ) as scene:
            yield scene

    def create_share(
        self, baby_id: int, *, name: str = "Grandma", **json_extra: Any
    ) -> AlbumShareCreatedOut:
        body = AlbumShareCreate.model_validate({"name": name, **json_extra})
        return self.http.post(
            f"/api/v1/babies/{baby_id}/album/shares",
            json=body,
            expect_status=201,
        ).parse(AlbumShareCreatedOut)

    @contextmanager
    def mock_lupa_pack(self, return_value: bytes = b"PK\x03\x04demo") -> Iterator[Any]:
        with patch(
            "tummytime.integrations.album_export.strategies.epb_export.pack_album_epb",
            return_value=return_value,
        ) as mocked:
            yield mocked

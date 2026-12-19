"""Care-domain declarative test base."""

from collections.abc import Iterator
from contextlib import contextmanager
from io import BytesIO
from typing import Any

from tests.shared.http import HttpResponse
from tests.unit.base import ApiTestCase, FamilyScene
from tummytime.schemas import CareEventImportResult, UserOut


class CareTestCase(ApiTestCase):
    """Arrange helpers for care events, routines, nudges, and timers."""

    owner: UserOut
    partner: UserOut

    def teardown_method(self) -> None:
        for attr in (
            "baby_id",
            "partner_client",
            "owner",
            "partner",
            "owner_http",
            "partner_http",
        ):
            if hasattr(self, attr):
                setattr(self, attr, None)

    @contextmanager
    def family_with_partner(self, tmp_path, monkeypatch, **kwargs: Any) -> Iterator[FamilyScene]:
        """Owner + partner + baby; stash clients on self for the block."""
        client, partner_client, owner, partner, baby_id = self.prepare_owner_and_partner(
            tmp_path, monkeypatch, **kwargs
        )
        assert baby_id is not None
        self.client = client
        self.partner_client = partner_client
        self.owner = owner
        self.partner = partner
        self.baby_id = baby_id
        self.owner_http = self.http_for(client)
        self.partner_http = self.http_for(partner_client)
        scene = FamilyScene(client=client, http=self.http, user=owner, baby_id=baby_id)
        try:
            yield scene
        finally:
            self.logout(client)
            self.logout(partner_client)

    def import_events_csv(
        self,
        baby_id: int,
        csv_text: str,
        *,
        filename: str = "events.csv",
        expect_status: int | None = 200,
    ) -> CareEventImportResult:
        return self.http.post(
            f"/api/v1/babies/{baby_id}/events/import",
            files={"file": (filename, BytesIO(csv_text.encode("utf-8")), "text/csv")},
            expect_status=expect_status,
        ).parse(CareEventImportResult)

    def export_events_csv(self, baby_id: int, *, params: dict | None = None) -> HttpResponse:
        return self.http.get(
            f"/api/v1/babies/{baby_id}/events/export.csv",
            params=params,
        )

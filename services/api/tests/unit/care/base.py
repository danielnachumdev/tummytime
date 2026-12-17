"""Care-domain declarative test base."""

from io import BytesIO
from typing import Any

from fastapi.testclient import TestClient

from tests.unit.base import ApiTestCase


class CareTestCase(ApiTestCase):
    """Arrange helpers for care events, routines, nudges, and timers."""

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

    def given_family_with_partner(
        self, tmp_path, monkeypatch, **kwargs: Any
    ) -> tuple[TestClient, TestClient, dict, dict, int]:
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
        return client, partner_client, owner, partner, baby_id

    def import_events_csv(
        self,
        baby_id: int,
        csv_text: str,
        *,
        filename: str = "events.csv",
        expect_status: int | None = 200,
    ) -> dict:
        res = self.http.post(
            f"/api/babies/{baby_id}/events/import",
            files={"file": (filename, BytesIO(csv_text.encode("utf-8")), "text/csv")},
            expect_status=expect_status,
        )
        return res.json() if res.body else {}

    def export_events_csv(self, baby_id: int, *, params: dict | None = None) -> Any:
        return self.http.get(
            f"/api/babies/{baby_id}/events/export.csv",
            params=params,
        )

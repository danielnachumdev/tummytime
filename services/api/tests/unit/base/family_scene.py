"""Scene value yielded by family session context managers."""

from dataclasses import dataclass

from fastapi.testclient import TestClient

from tests.shared.http import HttpClient


@dataclass
class FamilyScene:
    """Booted family arrange for the duration of a ``with`` block."""

    client: TestClient
    http: HttpClient
    user: dict
    baby_id: int | None = None

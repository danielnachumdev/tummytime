"""Scene value yielded by family session context managers."""

from dataclasses import dataclass

from fastapi.testclient import TestClient

from tests.shared.http import HttpClient
from tummytime.schemas import UserOut


@dataclass
class FamilyScene:
    """Booted family arrange for the duration of a ``with`` block."""

    client: TestClient
    http: HttpClient
    user: UserOut
    baby_id: int | None = None

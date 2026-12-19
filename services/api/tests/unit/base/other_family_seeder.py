"""Declarative second-family arrange for cross-family isolation tests."""

from collections.abc import Callable

from fastapi.testclient import TestClient

from tests.unit.base.additional_family_seeder import AdditionalFamilySeeder
from tests.unit.base.session_login import SessionLogin


class OtherFamilySeeder:
    """Logout, seed another family via DB, login as that parent, create a baby."""

    def __init__(
        self,
        *,
        seeder: AdditionalFamilySeeder | None = None,
        login: SessionLogin | None = None,
    ) -> None:
        self._seeder = seeder or AdditionalFamilySeeder()
        self._login = login or SessionLogin()

    def seed_and_login(
        self,
        client: TestClient,
        *,
        email: str = "b@example.com",
        password: str,
        display_name: str = "Parent B",
        family_name: str = "Family B",
        baby_name: str = "Baby B",
        create_baby: Callable[..., int],
    ) -> int:
        """``create_baby`` is ``(*, name, client) -> baby_id`` from the test case."""
        client.post("/api/v1/auth/logout")
        client.cookies.clear()
        self._seeder.seed(
            email=email,
            password=password,
            display_name=display_name,
            family_name=family_name,
        )
        self._login.login(client, email=email, password=password)
        return create_baby(name=baby_name, client=client)

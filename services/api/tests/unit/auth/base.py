"""Auth / token-domain declarative test base."""

from tests.unit.base import ApiTestCase
from tummytime.schemas import ApiTokenCreatedOut, RoleOut


class AuthTestCase(ApiTestCase):
    """Arrange helpers for registration, invites, and API tokens."""

    def token_role_id(self, name: str) -> int:
        roles = self.http.get("/api/v1/tokens/roles").parse_list(RoleOut)
        return next(r.id for r in roles if r.name == name)

    def mint_named_token(
        self, *, name: str = "agent", role_name: str | None = None
    ) -> ApiTokenCreatedOut:
        payload: dict[str, str | int] = {"name": name}
        if role_name is not None:
            payload["role_id"] = self.token_role_id(role_name)
        return self.http.post("/api/v1/tokens", json=payload, expect_status=201).parse(
            ApiTokenCreatedOut
        )

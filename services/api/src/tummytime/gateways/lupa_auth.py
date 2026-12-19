"""Raw Lupa authorization-server HTTP (register, token, revoke)."""

import httpx

AUTHORIZE_URL = "https://api.lupa.co.il/oauth/authorize"
TOKEN_URL = "https://api.lupa.co.il/oauth/token"
REGISTER_URL = "https://api.lupa.co.il/oauth/register"
REVOKE_URL = "https://api.lupa.co.il/oauth/revoke"


class LupaAuthGateway:
    """Protocol-shaped posts against Lupa's OAuth endpoints."""

    def post(
        self, url: str, *, json: dict | None = None, data: dict | None = None
    ) -> httpx.Response:
        with httpx.Client(timeout=30.0) as client:
            return client.post(url, json=json, data=data)

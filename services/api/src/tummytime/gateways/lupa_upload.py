"""Raw Lupa ticket-upload HTTP."""

import httpx

UPLOAD_BASE = "https://mcp.lupa.co.il/upload"


class LupaUploadGateway:
    """Protocol-shaped posts against Lupa's documented upload API."""

    def __init__(self, client: httpx.Client) -> None:
        self._client = client

    def post(
        self,
        path: str,
        *,
        headers: dict[str, str],
        files: dict | None = None,
        data: dict | None = None,
        json: dict | None = None,
    ) -> httpx.Response:
        return self._client.post(
            f"{UPLOAD_BASE}{path}",
            headers=headers,
            files=files,
            data=data,
            json=json,
        )

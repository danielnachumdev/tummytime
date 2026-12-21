"""Raw Resend emails HTTP."""

import httpx

RESEND_EMAILS_URL = "https://api.resend.com/emails"


class ResendGateway:
    """Protocol-shaped posts against the Resend emails API."""

    def __init__(self, *, api_key: str, timeout_seconds: float = 15.0) -> None:
        self._api_key = api_key
        self._timeout = timeout_seconds

    def post(self, payload: dict[str, object]) -> httpx.Response:
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        with httpx.Client(timeout=self._timeout) as client:
            return client.post(RESEND_EMAILS_URL, headers=headers, json=payload)

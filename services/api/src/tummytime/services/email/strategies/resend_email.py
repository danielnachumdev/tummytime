"""Resend transactional email transport."""

import logging

from ....config import Settings, get_settings
from ....gateways.resend import ResendGateway
from ..email_message import EmailMessage
from ..email_provider import EmailProvider

logger = logging.getLogger(__name__)


class ResendEmailProvider(EmailProvider):
    """Send email through the Resend HTTP API."""

    def __init__(
        self,
        *,
        settings: Settings | None = None,
        gateway: ResendGateway | None = None,
    ) -> None:
        self._settings = settings if settings is not None else get_settings()
        self._gateway = gateway

    def send(self, message: EmailMessage) -> None:
        api_key = self._settings.resend_api_key.strip()
        from_addr = self._settings.email_from.strip()
        self._require_config(api_key, from_addr)
        try:
            self._deliver(message, api_key, from_addr)
        except Exception:
            logger.exception("Resend email delivery failed for %s", message.to_email)
            raise

    def _require_config(self, api_key: str, from_addr: str) -> None:
        if not api_key:
            raise RuntimeError("RESEND_API_KEY is required for ResendEmailProvider")
        if not from_addr:
            raise RuntimeError("EMAIL_FROM is required for ResendEmailProvider")

    def _deliver(self, message: EmailMessage, api_key: str, from_addr: str) -> None:
        gateway = self._gateway or ResendGateway(api_key=api_key)
        response = gateway.post(self._payload(message, from_addr))
        response.raise_for_status()
        logger.info(
            "Email sent via Resend to %s subject=%s",
            message.to_email,
            message.subject,
        )

    def _payload(self, message: EmailMessage, from_addr: str) -> dict[str, object]:
        return {
            "from": from_addr,
            "to": [message.to_email],
            "subject": message.subject,
            "text": message.text,
            "html": message.html,
        }

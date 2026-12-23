"""Best-effort delivery that reports an outcome instead of raising."""

import logging

from ...schemas.admin import EmailStatus
from .email_factory import EmailProviderFactory
from .email_message import EmailMessage
from .email_provider import EmailProvider

logger = logging.getLogger(__name__)


class TransactionalMailer:
    """Send one email if a provider is configured; never fail the caller's action."""

    def __init__(self, provider: EmailProvider | None = None) -> None:
        self._provider = provider

    def configured(self) -> bool:
        return self._resolve() is not None

    def deliver(self, message: EmailMessage) -> EmailStatus:
        provider = self._resolve()
        if provider is None:
            return "not_configured"
        try:
            provider.send(message)
        except Exception:
            logger.exception("Transactional email failed: %s", message.subject)
            return "failed"
        return "sent"

    def _resolve(self) -> EmailProvider | None:
        if self._provider is None:
            self._provider = EmailProviderFactory.build()
        return self._provider

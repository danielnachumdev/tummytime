"""Strategy contract for outbound email."""

from abc import ABC, abstractmethod

from .email_message import EmailMessage


class EmailProvider(ABC):
    """Send one rendered email through a concrete transport."""

    @abstractmethod
    def send(self, message: EmailMessage) -> None:
        """Deliver ``message`` or raise if the transport cannot send it."""

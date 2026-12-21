"""Strategy contract for delivering a one-time code."""

from abc import ABC, abstractmethod


class OtpProvider(ABC):
    """Send one code through a concrete delivery channel."""

    @abstractmethod
    def send(
        self,
        *,
        to: str,
        code: str,
        locale: str = "en",
        purpose: str = "email_confirm",
    ) -> None:
        """Deliver ``code`` to ``to`` or raise if the channel cannot send it."""

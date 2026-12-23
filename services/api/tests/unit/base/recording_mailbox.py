"""In-memory email provider so tests can read what would have been sent."""

from __future__ import annotations

from typing import Any

from tummytime.services.email.email_message import EmailMessage
from tummytime.services.email.email_provider import EmailProvider

_FACTORY = "tummytime.services.email.email_factory.EmailProviderFactory.build"


class RecordingMailbox(EmailProvider):
    """Collect sent messages; flip ``failing`` to simulate a provider outage."""

    def __init__(self) -> None:
        self.sent: list[EmailMessage] = []
        self.failing = False

    def send(self, message: EmailMessage) -> None:
        if self.failing:
            raise RuntimeError("mail down")
        self.sent.append(message)

    def install(self, monkeypatch: Any) -> RecordingMailbox:
        """Configure every email path (invites, rejection, OTP) to use this mailbox."""
        monkeypatch.setattr(_FACTORY, lambda *args, **kwargs: self)
        return self

    def to(self, address: str) -> list[EmailMessage]:
        return [message for message in self.sent if message.to_email == address]

    def last_to(self, address: str) -> EmailMessage:
        messages = self.to(address)
        assert messages, f"no email sent to {address}"
        return messages[-1]

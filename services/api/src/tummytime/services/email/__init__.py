"""General-purpose outbound email."""

from .email_factory import EmailProviderFactory
from .email_message import EmailMessage
from .email_provider import EmailProvider
from .strategies.resend_email import ResendEmailProvider

__all__ = [
    "EmailMessage",
    "EmailProvider",
    "EmailProviderFactory",
    "ResendEmailProvider",
]

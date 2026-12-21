"""Select the configured outbound email provider."""

from ...config import Settings, get_settings
from .email_provider import EmailProvider
from .strategies.resend_email import ResendEmailProvider


class EmailProviderFactory:
    """Build the configured provider, or ``None`` when email is disabled."""

    @staticmethod
    def build(settings: Settings | None = None) -> EmailProvider | None:
        resolved = settings if settings is not None else get_settings()
        if resolved.resend_api_key.strip():
            return ResendEmailProvider(settings=resolved)
        return None

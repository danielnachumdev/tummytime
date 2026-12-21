"""Select the configured one-time code provider."""

from ...config import Settings
from ..email.email_factory import EmailProviderFactory
from ..email.email_provider import EmailProvider
from .otp_provider import OtpProvider
from .strategies.email_otp import EmailOtpProvider


class OtpProviderFactory:
    """Build the email OTP strategy, or ``None`` when email is disabled."""

    @staticmethod
    def build(
        settings: Settings | None = None,
        email: EmailProvider | None = None,
    ) -> OtpProvider | None:
        provider = email if email is not None else EmailProviderFactory.build(settings)
        if provider is None:
            return None
        return EmailOtpProvider(provider)

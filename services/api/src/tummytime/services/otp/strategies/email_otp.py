"""OTP delivery through a configured email provider."""

from ...email.email_provider import EmailProvider
from ..otp_email_renderer import OtpEmailRenderer
from ..otp_provider import OtpProvider


class EmailOtpProvider(OtpProvider):
    """Send a branded one-time code with an ``EmailProvider``."""

    def __init__(
        self,
        email: EmailProvider,
        renderer: OtpEmailRenderer | None = None,
    ) -> None:
        self._email = email
        self._renderer = renderer or OtpEmailRenderer()

    def send(
        self,
        *,
        to: str,
        code: str,
        locale: str = "en",
        purpose: str = "email_confirm",
    ) -> None:
        recipient = to.strip()
        if not recipient:
            raise ValueError("OTP email needs a recipient")
        message = self._renderer.render(
            to_email=recipient,
            code=code,
            locale=locale,
            purpose=purpose,
        )
        self._email.send(message)

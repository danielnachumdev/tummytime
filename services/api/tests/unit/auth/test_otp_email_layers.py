"""OTP provider ABC, email strategy, and branded code rendering."""

import pytest

from tummytime.config import Settings
from tummytime.services.email.email_message import EmailMessage
from tummytime.services.email.email_provider import EmailProvider
from tummytime.services.otp.otp_codes import OtpCodes
from tummytime.services.otp.otp_email_renderer import OtpEmailRenderer
from tummytime.services.otp.otp_factory import OtpProviderFactory
from tummytime.services.otp.otp_provider import OtpProvider
from tummytime.services.otp.strategies.email_otp import EmailOtpProvider


class _RecordingEmailProvider(EmailProvider):
    def __init__(self) -> None:
        self.sent: list[EmailMessage] = []

    def send(self, message: EmailMessage) -> None:
        self.sent.append(message)


class _RecordingOtpProvider(OtpProvider):
    def __init__(self) -> None:
        self.sent: list[tuple[str, str, str]] = []

    def send(
        self,
        *,
        to: str,
        code: str,
        locale: str = "en",
        purpose: str = "email_confirm",
    ) -> None:
        self.sent.append((to, code, locale, purpose))


class TestOtpCodes:
    def test_generate_is_six_digits(self) -> None:
        code = OtpCodes.generate()
        assert len(code) == 6
        assert code.isdigit()

    def test_digest_matches_only_the_same_code(self) -> None:
        digest = OtpCodes.digest("123456")
        assert OtpCodes.matches("123456", digest)
        assert not OtpCodes.matches("654321", digest)


class TestOtpProviderContract:
    def test_abc_cannot_be_instantiated(self) -> None:
        with pytest.raises(TypeError):
            OtpProvider()  # type: ignore[abstract]

    def test_strategy_honors_send_contract(self) -> None:
        provider = _RecordingOtpProvider()
        provider.send(to="parent@example.com", code="482913", locale="en")
        assert provider.sent == [("parent@example.com", "482913", "en", "email_confirm")]


class TestOtpProviderFactory:
    def test_returns_none_when_email_is_disabled(self) -> None:
        settings = Settings(resend_api_key="", email_from="noreply@example.com")
        assert OtpProviderFactory.build(settings) is None

    def test_wraps_an_email_provider(self) -> None:
        built = OtpProviderFactory.build(email=_RecordingEmailProvider())
        assert isinstance(built, EmailOtpProvider)
        assert isinstance(built, OtpProvider)


class TestOtpEmailRenderer:
    def test_english_html_shows_the_code(self) -> None:
        message = OtpEmailRenderer().render(
            to_email="parent@example.com",
            code="482913",
            locale="en",
        )
        assert message.subject == "Your tummytime code"
        assert "482913" in message.text
        assert "482913" in message.html
        assert "confirm your email" in message.html
        assert 'dir="ltr"' in message.html
        assert "#2b6a58" in message.html

    def test_family_delete_purpose_changes_the_intro(self) -> None:
        message = OtpEmailRenderer().render(
            to_email="parent@example.com",
            code="482913",
            locale="en",
            purpose="family_delete",
        )
        assert "deleting your family's data" in message.text
        assert "confirm your email" not in message.text

    def test_hebrew_html_is_rtl(self) -> None:
        message = OtpEmailRenderer().render(
            to_email="parent@example.com",
            code="482913",
            locale="he",
        )
        assert message.subject == "הקוד שלכם ל-tummytime"
        assert "לאשר את כתובת האימייל" in message.html
        assert 'dir="rtl"' in message.html
        assert "482913" in message.html

    def test_english_html_uses_the_app_latin_fonts(self) -> None:
        html = OtpEmailRenderer().render(to_email="parent@example.com", code="123456").html
        assert '<html lang="en" dir="ltr">' in html
        assert "fonts.googleapis.com/css2?family=Assistant" in html
        assert ">Tummytime</td>" in html
        assert "font-family:'Fraunces','Rubik',Georgia,serif;font-size:22px;font-weight:700" in html
        assert "font-family:'Source Sans 3','Assistant',system-ui," in html
        assert "Georgia,serif;font-size:22px;text-align" not in html
        assert "monospace" not in html
        assert "123456</p>" in html

    def test_hebrew_html_uses_the_app_hebrew_fonts(self) -> None:
        renderer = OtpEmailRenderer()
        html = renderer.render(to_email="parent@example.com", code="123456", locale="he").html
        assert '<html lang="he" dir="rtl">' in html
        assert "font-family:'Rubik','Fraunces',system-ui," in html
        assert "font-family:'Assistant','Source Sans 3',system-ui," in html
        assert "'Arial Hebrew',Arial,sans-serif" in html
        assert "Fraunces','Rubik'" not in html
        assert 'dir="ltr" style="margin:0 0 18px;font-size:32px' in html
        assert "123456</p>" in html

    def test_rejects_a_short_code(self) -> None:
        with pytest.raises(ValueError, match="six digits"):
            OtpEmailRenderer().render(to_email="parent@example.com", code="12")


class TestEmailOtpProvider:
    def test_send_uses_the_email_provider(self) -> None:
        email = _RecordingEmailProvider()
        EmailOtpProvider(email).send(to="parent@example.com", code="482913", locale="en")
        assert len(email.sent) == 1
        assert email.sent[0].to_email == "parent@example.com"
        assert "482913" in email.sent[0].html

    def test_send_requires_a_recipient(self) -> None:
        with pytest.raises(ValueError, match="recipient"):
            EmailOtpProvider(_RecordingEmailProvider()).send(to="  ", code="482913")

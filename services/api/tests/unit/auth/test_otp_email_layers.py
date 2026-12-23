"""OTP provider ABC, email strategy, and branded code rendering."""

from html.parser import HTMLParser

import pytest

from tummytime.config import Settings
from tummytime.services.email.branded_layout import BrandedEmailLayout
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


class _BodyOutline(HTMLParser):
    """First element inside <body> and the text node of the visible code paragraph."""

    def __init__(self) -> None:
        super().__init__()
        self.first_body_child: tuple[str, str] | None = None
        self.code_nodes: list[str] = []
        self._in_body = False
        self._in_first = False
        self._first_text = ""
        self._in_code = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        style = dict(attrs).get("style") or ""
        if tag == "body":
            self._in_body = True
        elif self._in_body and self.first_body_child is None and not self._in_first:
            self._in_first = True
            self._first_tag, self._first_style = tag, style
        if tag == "p" and "font-size:32px" in style:
            self._in_code = True
        elif self._in_code:
            self.code_nodes.append(f"<{tag}>")

    def handle_endtag(self, tag: str) -> None:
        if self._in_first and tag == self._first_tag:
            self._in_first = False
            self.first_body_child = (self._first_style, self._first_text)
        if tag == "p":
            self._in_code = False

    def handle_data(self, data: str) -> None:
        if self._in_first:
            self._first_text += data
        if self._in_code:
            self.code_nodes.append(data)


def _outline(html: str) -> _BodyOutline:
    parser = _BodyOutline()
    parser.feed(html)
    return parser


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
        assert message.subject == "Verify your email for Tummytime"
        assert "482913" in message.text
        assert "482913" in message.html
        assert "verify your email address" in message.html
        assert ">Verify your email</h1>" in message.html
        assert 'dir="ltr"' in message.html
        assert "#2b6a58" in message.html

    def test_family_delete_purpose_changes_the_intro(self) -> None:
        message = OtpEmailRenderer().render(
            to_email="parent@example.com",
            code="482913",
            locale="en",
            purpose="family_delete",
        )
        assert message.subject == "Confirm deleting your family's data in Tummytime"
        assert "deleting your family&#x27;s data" in message.html
        assert "deleting your family's data" in message.text
        assert "Your verification code is 482913." in message.text
        assert "verify your email" not in message.text
        preheader_style, preheader = _outline(message.html).first_body_child or ("", "")
        assert "display:none" in preheader_style
        assert preheader == "Your verification code is 482913. This code expires in 10 minutes."

    def test_hebrew_html_is_rtl(self) -> None:
        message = OtpEmailRenderer().render(
            to_email="parent@example.com",
            code="482913",
            locale="he",
        )
        assert message.subject == "אימות כתובת האימייל שלכם ב-Tummytime"
        assert "לאמת את כתובת האימייל שלכם" in message.html
        assert 'dir="rtl"' in message.html
        assert "482913" in message.html

    def test_english_html_uses_the_app_latin_fonts(self) -> None:
        html = OtpEmailRenderer().render(to_email="parent@example.com", code="123456").html
        assert '<html lang="en" dir="ltr">' in html
        assert "fonts.googleapis.com/css2?family=Assistant" in html
        assert ">Tummytime</td>" in html
        assert (
            "font-family:'Fraunces','Rubik',system-ui,-apple-system,'Segoe UI',sans-serif;"
            "font-size:22px;font-weight:700"
        ) in html
        assert "font-family:'Source Sans 3','Assistant',system-ui," in html
        assert "Georgia" not in html
        assert "serif;" not in html.replace("sans-serif;", "")
        assert "monospace" not in html
        assert "123456</p>" in html

    def test_hebrew_html_uses_the_app_hebrew_fonts(self) -> None:
        renderer = OtpEmailRenderer()
        html = renderer.render(to_email="parent@example.com", code="123456", locale="he").html
        assert '<html lang="he" dir="rtl">' in html
        assert "font-family:'Rubik','Fraunces',system-ui," in html
        assert "font-family:'Assistant','Source Sans 3',system-ui," in html
        assert "'Arial Hebrew'" not in html
        assert "Fraunces','Rubik'" not in html
        assert 'dir="ltr" style="margin:0 0 18px;font-size:32px' in html
        assert "123456</p>" in html

    def test_preheader_is_the_first_hidden_body_element(self) -> None:
        html = OtpEmailRenderer().render(to_email="parent@example.com", code="123456").html
        style, text = _outline(html).first_body_child or ("", "")
        assert "display:none" in style
        assert "max-height:0" in style
        assert "opacity:0" in style
        assert text == "Your verification code is 123456. This code expires in 10 minutes."
        assert '<meta name="x-apple-disable-message-reformatting">' in html

    def test_hebrew_preheader_labels_the_code(self) -> None:
        html = (
            OtpEmailRenderer()
            .render(to_email="parent@example.com", code="123456", locale="he")
            .html
        )
        style, text = _outline(html).first_body_child or ("", "")
        assert "display:none" in style
        assert text == "קוד האימות שלכם הוא 123456. הקוד יפוג בעוד 10 דקות."

    @pytest.mark.parametrize(
        ("locale", "sentence"),
        [("en", "Your verification code is 123456."), ("he", "קוד האימות שלכם הוא 123456.")],
    )
    def test_plain_text_labels_the_code_near_the_top(self, locale: str, sentence: str) -> None:
        lines = (
            OtpEmailRenderer()
            .render(to_email="parent@example.com", code="123456", locale=locale)
            .text.splitlines()
        )
        assert lines[1] == sentence
        assert "123456" in lines

    @pytest.mark.parametrize("locale", ["en", "he"])
    @pytest.mark.parametrize("purpose", ["email_confirm", "family_delete"])
    def test_subject_never_carries_digits(self, locale: str, purpose: str) -> None:
        subject = (
            OtpEmailRenderer()
            .render(to_email="parent@example.com", code="123456", locale=locale, purpose=purpose)
            .subject
        )
        assert not any(char.isdigit() for char in subject)

    @pytest.mark.parametrize("locale", ["en", "he"])
    def test_visible_code_is_one_contiguous_text_node(self, locale: str) -> None:
        html = (
            OtpEmailRenderer()
            .render(to_email="parent@example.com", code="123456", locale=locale)
            .html
        )
        assert _outline(html).code_nodes == ["123456"]

    def test_layout_without_preheader_starts_with_the_card(self) -> None:
        html = BrandedEmailLayout("en").document("<p>hi</p>")
        assert "display:none" not in html
        assert '"><table role="presentation"' in html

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

"""Invite / rejection email rendering, copy, and best-effort mailer."""

from tests.unit.base.recording_mailbox import RecordingMailbox
from tummytime.i18n import BetaAccessCopy, InviteEmailCopy
from tummytime.services.email.invite_email_renderer import (
    InviteEmailContent,
    InviteEmailRenderer,
)
from tummytime.services.email.rejection_email_renderer import RejectionEmailRenderer
from tummytime.services.email.transactional_mailer import TransactionalMailer

_URL = "https://demo.example.com/invite/demo-token"


def _content(**overrides: object) -> InviteEmailContent:
    values: dict[str, object] = {
        "to_email": " sam@example.com ",
        "url": _URL,
        "family_name": "Demo Family",
        "days_left": 14,
        "locale": "en",
        "inviter_name": "Admin One",
    }
    values.update(overrides)
    return InviteEmailContent(**values)  # type: ignore[arg-type]


class TestInviteEmailRenderer:
    def test_english_invite_has_brand_fonts_button_and_plain_text(self) -> None:
        message = InviteEmailRenderer().render(_content())
        assert message.to_email == "sam@example.com"
        assert message.subject == "You're invited to join a family on Tummytime"
        assert '<html lang="en" dir="ltr">' in message.html
        assert "font-family:'Fraunces','Rubik',Georgia,serif" in message.html
        assert f'<a href="{_URL}"' in message.html
        assert ">Accept invite</a>" in message.html
        assert "Admin One invited you to join" in message.html
        assert '<strong style="color:#2b6a58;">Demo Family</strong>' in message.html
        assert "This link expires in 14 days." in message.text
        assert f"Accept invite: {_URL}" in message.text

    def test_hebrew_invite_is_rtl_with_hebrew_fonts(self) -> None:
        message = InviteEmailRenderer().render(_content(locale="he", days_left=1))
        assert '<html lang="he" dir="rtl">' in message.html
        assert "font-family:'Rubik','Fraunces'" in message.html
        assert "קיבלתם הזמנה מאת Admin One" in message.text
        assert "הקישור יפוג בעוד יום אחד." in message.text
        assert 'dir="ltr" style="margin:0 0 18px;font-size:13px' in message.html

    def test_invite_without_inviter_and_escapes_names(self) -> None:
        message = InviteEmailRenderer().render(
            _content(inviter_name=None, family_name="<Kim & Lee>", days_left=1)
        )
        assert "&lt;Kim &amp; Lee&gt;</strong> on Tummytime." in message.html
        assert "This link expires in 1 day." in message.text
        he = InviteEmailRenderer().render(_content(inviter_name=None, locale="he"))
        assert "קיבלתם הזמנה להצטרף אל Demo Family" in he.text
        assert "הקישור יפוג בעוד 14 ימים." in he.text


class TestRejectionEmailRenderer:
    def test_english_rejection_offers_the_waitlist(self) -> None:
        message = RejectionEmailRenderer().render(
            to_email="alex@example.com", name="Alex Parent", url=_URL, locale="en"
        )
        assert message.subject == "Thanks for your interest in Tummytime"
        assert "We&#x27;re not taking any more testers at this time." in message.html
        assert ">Notify me when spots open</a>" in message.html
        assert f"Notify me when spots open: {_URL}" in message.text
        assert "Hi Alex Parent," in message.text

    def test_hebrew_rejection_is_rtl(self) -> None:
        message = RejectionEmailRenderer().render(
            to_email="noa@example.com", name="נועה דוגמה", url=_URL, locale="he"
        )
        assert '<html lang="he" dir="rtl">' in message.html
        assert "כרגע איננו מקבלים בודקים נוספים." in message.text
        assert "היי נועה דוגמה," in message.text

    def test_family_request_rejection_greets_neutrally(self) -> None:
        message = RejectionEmailRenderer().render(
            to_email="demo@example.com", name=None, url=_URL, locale="en"
        )
        assert "Hi there," in message.text
        assert "Hi there," in message.html


class TestBetaAccessCopy:
    def test_default_family_name_per_locale(self) -> None:
        assert BetaAccessCopy.default_family_name("en", "Alex") == "Alex's family"
        assert BetaAccessCopy.default_family_name("he", "נועה") == "המשפחה של נועה"
        assert InviteEmailCopy.greeting("he", "נועה") == "היי נועה,"
        assert InviteEmailCopy.greeting("he", None) == "שלום,"
        assert InviteEmailCopy.greeting("en", "") == "Hi there,"


class TestTransactionalMailer:
    def test_reports_sent_failed_and_not_configured(self, monkeypatch) -> None:
        message = InviteEmailRenderer().render(_content())
        mailbox = RecordingMailbox()
        assert TransactionalMailer(mailbox).deliver(message) == "sent"
        mailbox.failing = True
        assert TransactionalMailer(mailbox).deliver(message) == "failed"
        monkeypatch.setattr(
            "tummytime.services.email.email_factory.EmailProviderFactory.build",
            lambda *args, **kwargs: None,
        )
        mailer = TransactionalMailer()
        assert mailer.configured() is False
        assert mailer.deliver(message) == "not_configured"

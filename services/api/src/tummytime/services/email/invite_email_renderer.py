"""Render the branded family invite / beta-approval email."""

from dataclasses import dataclass

from ...i18n.invite_email_copy import InviteEmailCopy
from .branded_layout import BrandedEmailLayout
from .email_message import EmailMessage


@dataclass(frozen=True)
class InviteEmailContent:
    """Everything an invite email says, independent of locale rendering."""

    to_email: str
    url: str
    family_name: str
    days_left: int
    locale: str
    inviter_name: str | None = None
    recipient_name: str | None = None
    approved: bool = False


class InviteEmailRenderer:
    """Turn invite content into a plain-text and HTML email."""

    def render(self, content: InviteEmailContent) -> EmailMessage:
        layout = BrandedEmailLayout(content.locale)
        lang = layout.lang
        return EmailMessage(
            to_email=content.to_email.strip(),
            subject=InviteEmailCopy.subject(lang, approved=content.approved),
            text=self._text(content, lang),
            html=self._html(content, layout),
        )

    @staticmethod
    def _intro(content: InviteEmailContent, lang: str) -> str:
        return InviteEmailCopy.intro(
            lang,
            family=content.family_name,
            inviter=content.inviter_name,
            approved=content.approved,
        )

    @staticmethod
    def _greets(content: InviteEmailContent) -> bool:
        return content.approved or bool(content.recipient_name)

    def _text(self, content: InviteEmailContent, lang: str) -> str:
        lines = ["Tummytime", ""]
        if self._greets(content):
            lines += [InviteEmailCopy.greeting(lang, content.recipient_name), ""]
        lines += [
            self._intro(content, lang),
            "",
            f"{InviteEmailCopy.button(lang, approved=content.approved)}: {content.url}",
            "",
            InviteEmailCopy.expiry(lang, content.days_left),
            InviteEmailCopy.ignore(lang),
        ]
        return "\n".join(lines)

    def _html(self, content: InviteEmailContent, layout: BrandedEmailLayout) -> str:
        lang = layout.lang
        greeting = (
            layout.paragraph(InviteEmailCopy.greeting(lang, content.recipient_name))
            if self._greets(content)
            else ""
        )
        body = (
            greeting
            + layout.paragraph(self._intro(content, lang), strong=content.family_name)
            + layout.button(InviteEmailCopy.button(lang, approved=content.approved), content.url)
            + layout.link_fallback(InviteEmailCopy.link_fallback(lang), content.url)
            + layout.muted(InviteEmailCopy.expiry(lang, content.days_left))
            + layout.muted(InviteEmailCopy.ignore(lang), last=True)
        )
        return layout.document(body)

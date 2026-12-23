"""Render the polite beta rejection email with a waitlist button."""

from ...i18n.beta_access_copy import BetaAccessCopy
from ...i18n.invite_email_copy import InviteEmailCopy
from .branded_layout import BrandedEmailLayout
from .email_message import EmailMessage


class RejectionEmailRenderer:
    """Thank the requester and offer a one-click waitlist link."""

    def render(self, *, to_email: str, name: str | None, url: str, locale: str) -> EmailMessage:
        layout = BrandedEmailLayout(locale)
        lang = layout.lang
        return EmailMessage(
            to_email=to_email.strip(),
            subject=BetaAccessCopy.rejection_subject(lang),
            text=self._text(name, url, lang),
            html=self._html(name, url, layout),
        )

    @staticmethod
    def _text(name: str | None, url: str, lang: str) -> str:
        return "\n".join(
            [
                "Tummytime",
                "",
                InviteEmailCopy.greeting(lang, name),
                "",
                BetaAccessCopy.rejection_body(lang),
                BetaAccessCopy.waitlist_offer(lang),
                "",
                f"{BetaAccessCopy.waitlist_button(lang)}: {url}",
                "",
                BetaAccessCopy.no_action(lang),
            ]
        )

    @staticmethod
    def _html(name: str | None, url: str, layout: BrandedEmailLayout) -> str:
        lang = layout.lang
        body = (
            layout.paragraph(InviteEmailCopy.greeting(lang, name))
            + layout.paragraph(BetaAccessCopy.rejection_body(lang))
            + layout.paragraph(BetaAccessCopy.waitlist_offer(lang))
            + layout.button(BetaAccessCopy.waitlist_button(lang), url)
            + layout.link_fallback(InviteEmailCopy.link_fallback(lang), url)
            + layout.muted(BetaAccessCopy.no_action(lang), last=True)
        )
        return layout.document(body)

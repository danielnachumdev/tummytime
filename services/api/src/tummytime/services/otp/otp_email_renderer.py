"""Render the branded one-time code email."""

from html import escape

from ...i18n.locale import UserLocale
from ...i18n.otp_email_copy import OtpEmailCopy
from ..email.branded_layout import BRAND, BrandedEmailLayout
from ..email.email_message import EmailMessage
from .otp_codes import OtpCodes


class OtpEmailRenderer:
    """Turn a code and locale into a plain-text and HTML email."""

    def render(
        self,
        *,
        to_email: str,
        code: str,
        locale: str = "en",
        purpose: str = "email_confirm",
    ) -> EmailMessage:
        clean = self._require_code(code)
        lang = UserLocale.normalize(locale)
        return EmailMessage(
            to_email=to_email.strip(),
            subject=OtpEmailCopy.subject(lang, purpose),
            text=self._text(clean, lang, purpose),
            html=self._html(clean, lang, purpose),
        )

    def _text(self, code: str, locale: str, purpose: str) -> str:
        minutes = OtpCodes.TTL_MINUTES
        return "\n".join(
            [
                OtpEmailCopy.heading(locale, purpose),
                OtpEmailCopy.code_sentence(locale, code),
                "",
                OtpEmailCopy.intro(locale, purpose),
                "",
                code,
                "",
                OtpEmailCopy.expiry(locale, minutes),
                OtpEmailCopy.ignore(locale),
            ]
        )

    def _html(self, code: str, locale: str, purpose: str) -> str:
        layout = BrandedEmailLayout(locale)
        lang = layout.lang
        body = (
            layout.heading(OtpEmailCopy.heading(lang, purpose))
            + layout.paragraph(OtpEmailCopy.intro(lang, purpose))
            + f'<p dir="ltr" style="margin:0 0 18px;font-size:32px;font-weight:700;'
            f"letter-spacing:0.28em;font-variant-numeric:tabular-nums;"
            f'font-family:{layout.body_fonts};color:{BRAND};">'
            f"{escape(code)}</p>"
            + layout.muted(OtpEmailCopy.expiry(lang, OtpCodes.TTL_MINUTES))
            + layout.muted(OtpEmailCopy.ignore(lang), last=True)
        )
        return layout.document(
            body, preheader=OtpEmailCopy.preheader(lang, code, OtpCodes.TTL_MINUTES)
        )

    @staticmethod
    def _require_code(code: str) -> str:
        clean = code.strip()
        if len(clean) != OtpCodes.LENGTH or not clean.isdigit():
            raise ValueError("OTP code must be six digits")
        return clean

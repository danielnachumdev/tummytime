"""Render the branded one-time code email."""

from html import escape

from ...i18n.locale import UserLocale
from ...i18n.otp_email_copy import OtpEmailCopy
from ..email.email_message import EmailMessage
from .otp_codes import OtpCodes

_BRAND = "#2b6a58"
_INK = "#15241e"
_MUTED = "#5c7067"
_BG = "#eaf1ec"
_CARD = "#fbfdfb"
_FONTS_URL = (
    "https://fonts.googleapis.com/css2?family=Assistant:wght@400;500;600;700"
    "&amp;family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700"
    "&amp;family=Rubik:wght@400;500;600;700"
    "&amp;family=Source+Sans+3:wght@400;500;600;700&amp;display=swap"
)
_SANS_FALLBACK = "system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif"
_HEBREW_FALLBACK = "system-ui,-apple-system,'Segoe UI',Roboto,'Arial Hebrew',Arial,sans-serif"
_DISPLAY_FONTS = {
    "en": "'Fraunces','Rubik',Georgia,serif",
    "he": f"'Rubik','Fraunces',{_HEBREW_FALLBACK}",
}
_BODY_FONTS = {
    "en": f"'Source Sans 3','Assistant',{_SANS_FALLBACK}",
    "he": f"'Assistant','Source Sans 3',{_HEBREW_FALLBACK}",
}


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
            subject=OtpEmailCopy.subject(lang),
            text=self._text(clean, lang, purpose),
            html=self._html(clean, lang, purpose),
        )

    def _text(self, code: str, locale: str, purpose: str) -> str:
        minutes = OtpCodes.TTL_MINUTES
        return "\n".join(
            [
                "tummytime",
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
        lang = UserLocale.normalize(locale)
        direction = "rtl" if lang == "he" else "ltr"
        align = "right" if lang == "he" else "left"
        return self._document(code, lang, direction, align, purpose)

    def _document(self, code: str, lang: str, direction: str, align: str, purpose: str) -> str:
        minutes = OtpCodes.TTL_MINUTES
        return (
            f'<!DOCTYPE html><html lang="{lang}" dir="{direction}"><head>'
            f'<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<link href="{_FONTS_URL}" rel="stylesheet"></head><body '
            f'style="margin:0;padding:24px;background:{_BG};font-family:{_BODY_FONTS[lang]};">'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
            f'<tr><td align="center">{self._card(code, lang, align, minutes, purpose)}'
            f"</td></tr></table></body></html>"
        )

    def _card(self, code: str, lang: str, align: str, minutes: int, purpose: str) -> str:
        return (
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
            f'style="max-width:480px;background:{_CARD};border-radius:16px;overflow:hidden;">'
            f'<tr><td style="background:{_BRAND};color:#ffffff;padding:18px 28px;'
            f"font-family:{_DISPLAY_FONTS[lang]};font-size:22px;font-weight:700;"
            f'letter-spacing:-0.02em;text-align:{align};">Tummytime</td></tr>'
            f'<tr><td style="padding:28px;color:{_INK};font-family:{_BODY_FONTS[lang]};'
            f'text-align:{align};">{self._body(code, lang, minutes, purpose)}</td></tr></table>'
        )

    def _body(self, code: str, lang: str, minutes: int, purpose: str) -> str:
        return (
            f'<p style="margin:0 0 18px;font-size:16px;line-height:1.5;">'
            f"{escape(OtpEmailCopy.intro(lang, purpose))}</p>"
            f'<p dir="ltr" style="margin:0 0 18px;font-size:32px;font-weight:700;'
            f"letter-spacing:0.28em;font-variant-numeric:tabular-nums;"
            f'font-family:{_BODY_FONTS[lang]};color:{_BRAND};">'
            f"{escape(code)}</p>"
            f'<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:{_MUTED};">'
            f"{escape(OtpEmailCopy.expiry(lang, minutes))}</p>"
            f'<p style="margin:0;font-size:14px;line-height:1.5;color:{_MUTED};">'
            f"{escape(OtpEmailCopy.ignore(lang))}</p>"
        )

    @staticmethod
    def _require_code(code: str) -> str:
        clean = code.strip()
        if len(clean) != OtpCodes.LENGTH or not clean.isdigit():
            raise ValueError("OTP code must be six digits")
        return clean

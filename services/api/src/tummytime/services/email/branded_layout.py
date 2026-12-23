"""Shared branded HTML shell for transactional emails."""

from html import escape

from ...i18n.locale import UserLocale

BRAND = "#2b6a58"
INK = "#15241e"
MUTED = "#5c7067"
_BG = "#eaf1ec"
_CARD = "#fbfdfb"
_FONTS_URL = (
    "https://fonts.googleapis.com/css2?family=Assistant:wght@400;500;600;700"
    "&amp;family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700"
    "&amp;family=Rubik:wght@400;500;600;700"
    "&amp;family=Source+Sans+3:wght@400;500;600;700&amp;display=swap"
)
# Web faces mirror --font-display / --font-body in services/web/src/styles (tokens.css,
# base.css he). Display falls back to the body sans, not the app's Georgia: Gmail strips web
# fonts, and a serif fallback there looks nothing like Fraunces.
_SANS_FALLBACK = "system-ui,-apple-system,'Segoe UI',sans-serif"
_DISPLAY_FONTS = {
    "en": f"'Fraunces','Rubik',{_SANS_FALLBACK}",
    "he": f"'Rubik','Fraunces',{_SANS_FALLBACK}",
}
_BODY_FONTS = {
    "en": f"'Source Sans 3','Assistant',{_SANS_FALLBACK}",
    "he": f"'Assistant','Source Sans 3',{_SANS_FALLBACK}",
}


class BrandedEmailLayout:
    """Brand header card, app fonts, and inline-styled blocks in one locale."""

    def __init__(self, locale: str) -> None:
        self.lang = UserLocale.normalize(locale)
        self.direction = "rtl" if self.lang == "he" else "ltr"
        self.align = "right" if self.lang == "he" else "left"

    @property
    def body_fonts(self) -> str:
        return _BODY_FONTS[self.lang]

    def document(self, body_html: str, *, preheader: str | None = None) -> str:
        return (
            f'<!DOCTYPE html><html lang="{self.lang}" dir="{self.direction}"><head>'
            f'<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<meta name="x-apple-disable-message-reformatting">'
            f'<link href="{_FONTS_URL}" rel="stylesheet"></head><body '
            f'style="margin:0;padding:24px;background:{_BG};font-family:{self.body_fonts};">'
            f"{self._preheader(preheader)}"
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
            f'<tr><td align="center">{self._card(body_html)}'
            f"</td></tr></table></body></html>"
        )

    def heading(self, text: str) -> str:
        return (
            f'<h1 style="margin:0 0 12px;font-family:{_DISPLAY_FONTS[self.lang]};'
            f'font-size:24px;line-height:1.3;font-weight:700;color:{INK};">{escape(text)}</h1>'
        )

    def paragraph(self, text: str, *, strong: str | None = None) -> str:
        content = escape(text)
        if strong:
            content = content.replace(
                escape(strong), f'<strong style="color:{BRAND};">{escape(strong)}</strong>', 1
            )
        return f'<p style="margin:0 0 18px;font-size:16px;line-height:1.5;">{content}</p>'

    def muted(self, text: str, *, last: bool = False) -> str:
        margin = "0" if last else "0 0 8px"
        return (
            f'<p style="margin:{margin};font-size:14px;line-height:1.5;color:{MUTED};">'
            f"{escape(text)}</p>"
        )

    def button(self, label: str, url: str) -> str:
        href = escape(url, quote=True)
        return (
            f'<table role="presentation" cellpadding="0" cellspacing="0" '
            f'style="margin:6px 0 22px;"><tr><td style="border-radius:999px;background:{BRAND};">'
            f'<a href="{href}" style="display:inline-block;padding:13px 26px;'
            f"font-family:{self.body_fonts};font-size:16px;font-weight:700;"
            f'color:#ffffff;text-decoration:none;border-radius:999px;">{escape(label)}</a>'
            f"</td></tr></table>"
        )

    def link_fallback(self, intro: str, url: str) -> str:
        href = escape(url, quote=True)
        return (
            f'<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:{MUTED};">'
            f"{escape(intro)}</p>"
            f'<p dir="ltr" style="margin:0 0 18px;font-size:13px;line-height:1.4;'
            f'word-break:break-all;"><a href="{href}" style="color:{BRAND};">{escape(url)}</a></p>'
        )

    @staticmethod
    def _preheader(text: str | None) -> str:
        if not text:
            return ""
        return (
            f'<div style="display:none;font-size:1px;color:{_BG};line-height:1px;'
            f'max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">'
            f"{escape(text)}</div>"
        )

    def _card(self, body_html: str) -> str:
        return (
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
            f'style="max-width:480px;background:{_CARD};border-radius:16px;overflow:hidden;">'
            f'<tr><td style="background:{BRAND};color:#ffffff;padding:18px 28px;'
            f"font-family:{_DISPLAY_FONTS[self.lang]};font-size:22px;font-weight:700;"
            f'letter-spacing:-0.02em;text-align:{self.align};">Tummytime</td></tr>'
            f'<tr><td style="padding:28px;color:{INK};font-family:{self.body_fonts};'
            f'text-align:{self.align};">{body_html}</td></tr></table>'
        )

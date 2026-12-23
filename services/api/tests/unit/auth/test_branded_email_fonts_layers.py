"""Branded email fonts match the SPA's font tokens per element and locale."""

import re
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

import pytest

from tummytime.services.otp.otp_email_renderer import OtpEmailRenderer

_WEB = Path(__file__).resolve().parents[4] / "web"


def _css_var(css: str, selector: str, name: str) -> str:
    block = re.search(re.escape(selector) + r"\s*\{(.*?)\}", css, re.DOTALL)
    assert block, selector
    value = re.search(rf"{re.escape(name)}:\s*([^;]+);", block.group(1))
    assert value, name
    return re.sub(r",\s*", ",", value.group(1).strip())


def _app_stacks() -> dict[str, dict[str, str]]:
    tokens = (_WEB / "src/styles/tokens.css").read_text()
    base = (_WEB / "src/styles/base.css").read_text()
    return {
        "en": {
            "display": _css_var(tokens, ":root", "--font-display"),
            "body": _css_var(tokens, ":root", "--font-body"),
        },
        "he": {
            "display": _css_var(base, "html[lang='he']", "--font-display"),
            "body": _css_var(base, "html[lang='he']", "--font-body"),
        },
    }


def _web_faces(stack: str) -> list[str]:
    return [face for face in stack.split(",") if face.startswith("'") and face != "'Segoe UI'"]


def _email_display(app: dict[str, str]) -> str:
    """App display faces first, then the body's sans fallback instead of any serif fallback."""
    body_fallback = app["body"].split(",")[len(_web_faces(app["body"])) :]
    return ",".join(_web_faces(app["display"]) + body_fallback)


class _FontOutline(HTMLParser):
    """font-family and font-weight of the brand bar, heading, body cell, code, and muted lines."""

    def __init__(self) -> None:
        super().__init__()
        self.fonts: dict[str, tuple[str, str]] = {}
        self.link = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr = dict(attrs)
        if tag == "link":
            self.link = unescape(attr.get("href") or "")
        style = attr.get("style") or ""
        family = re.search(r"font-family:([^;]+)", style)
        if not family:
            return
        weight = re.search(r"font-weight:(\d+)", style)
        role = self._role(tag, style)
        if role:
            self.fonts[role] = (family.group(1), weight.group(1) if weight else "400")

    @staticmethod
    def _role(tag: str, style: str) -> str | None:
        if tag == "body":
            return "body"
        if tag == "h1":
            return "heading"
        if tag == "p" and "font-size:32px" in style:
            return "code"
        if tag == "td" and "font-size:22px" in style:
            return "brand"
        if tag == "td" and "padding:28px" in style:
            return "card"
        return None


def _outline(locale: str) -> _FontOutline:
    parser = _FontOutline()
    parser.feed(
        OtpEmailRenderer().render(to_email="parent@example.com", code="123456", locale=locale).html
    )
    return parser


class TestBrandedEmailFonts:
    @pytest.mark.parametrize("locale", ["en", "he"])
    def test_each_element_uses_the_app_stack_for_its_role(self, locale: str) -> None:
        app = _app_stacks()[locale]
        fonts = _outline(locale).fonts
        display = _email_display(app)
        assert fonts["brand"] == (display, "700")
        assert fonts["heading"] == (display, "700")
        assert fonts["body"][0] == app["body"]
        assert fonts["card"][0] == app["body"]
        assert fonts["code"] == (app["body"], "700")

    @pytest.mark.parametrize("locale", ["en", "he"])
    def test_display_keeps_app_faces_first_and_falls_back_to_sans(self, locale: str) -> None:
        app = _app_stacks()[locale]
        stack = _outline(locale).fonts["heading"][0]
        faces = _web_faces(app["display"])
        assert stack.split(",")[: len(faces)] == faces
        assert stack.endswith(",sans-serif")
        assert "Georgia" not in stack
        assert ",serif" not in stack

    def test_head_link_is_the_spa_google_fonts_link(self) -> None:
        index = (_WEB / "index.html").read_text()
        spa_link = re.search(r'href="(https://fonts\.googleapis\.com/css2\?[^"]+)"', index)
        assert spa_link
        assert _outline("en").link == spa_link.group(1)
        assert _outline("he").link == spa_link.group(1)

    @pytest.mark.parametrize("locale", ["en", "he"])
    def test_head_link_loads_every_web_family_and_weight_used(self, locale: str) -> None:
        outline = _outline(locale)
        loaded = {
            family.replace("+", " "): set(re.findall(r"\b(\d{3})\b", spec))
            for family, spec in re.findall(r"family=([^:&]+):([^&]+)", outline.link)
        }
        for stack, weight in outline.fonts.values():
            for family in re.findall(r"'([^']+)'", stack):
                if family == "Segoe UI":
                    continue
                assert family in loaded, family
                assert weight in loaded[family], (family, weight)

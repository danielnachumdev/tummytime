"""EmailProvider ABC, factory selection, and mocked Resend delivery."""

import json
from dataclasses import FrozenInstanceError
from unittest.mock import patch

import httpx
import pytest

from tests.shared.httpx_mock import HttpxClientPatch
from tummytime.config import Settings, get_settings
from tummytime.services.email.email_factory import EmailProviderFactory
from tummytime.services.email.email_message import EmailMessage
from tummytime.services.email.email_provider import EmailProvider
from tummytime.services.email.strategies.resend_email import ResendEmailProvider

_RESEND_EMAILS_URL = "https://api.resend.com/emails"


class _RecordingEmailProvider(EmailProvider):
    def __init__(self) -> None:
        self.sent: list[EmailMessage] = []

    def send(self, message: EmailMessage) -> None:
        self.sent.append(message)


def _message() -> EmailMessage:
    return EmailMessage(
        to_email="parent@example.com",
        subject="Hello",
        text="plain body",
        html="<p>html body</p>",
    )


def _settings(**overrides: str) -> Settings:
    values = {"resend_api_key": "", "email_from": ""}
    values.update(overrides)
    return Settings(**values)


class TestEmailProviderContract:
    def test_email_message_is_frozen(self) -> None:
        message = _message()
        assert message.to_email == "parent@example.com"
        with pytest.raises(FrozenInstanceError):
            message.subject = "changed"  # type: ignore[misc]

    def test_abc_cannot_be_instantiated(self) -> None:
        with pytest.raises(TypeError):
            EmailProvider()  # type: ignore[abstract]

    def test_strategy_honors_send_contract(self) -> None:
        provider = _RecordingEmailProvider()
        message = _message()
        provider.send(message)
        assert provider.sent == [message]


class TestEmailProviderFactory:
    def test_returns_none_when_unconfigured(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("RESEND_API_KEY", raising=False)
        monkeypatch.delenv("EMAIL_FROM", raising=False)
        get_settings.cache_clear()
        try:
            assert EmailProviderFactory.build(_settings()) is None
            assert EmailProviderFactory.build() is None
        finally:
            get_settings.cache_clear()

    def test_returns_resend_when_api_key_set(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("RESEND_API_KEY", "re_test_key")
        monkeypatch.setenv("EMAIL_FROM", "noreply@example.com")
        get_settings.cache_clear()
        try:
            provider = EmailProviderFactory.build(
                _settings(resend_api_key="re_test_key", email_from="noreply@example.com")
            )
            assert isinstance(provider, ResendEmailProvider)
            assert isinstance(provider, EmailProvider)
            assert isinstance(EmailProviderFactory.build(), ResendEmailProvider)
        finally:
            get_settings.cache_clear()


class TestResendEmailProvider:
    def test_posts_payload_with_bearer_auth(self) -> None:
        captured: dict[str, object] = {}

        def handler(request: httpx.Request) -> httpx.Response:
            captured["url"] = str(request.url)
            captured["authorization"] = request.headers.get("authorization")
            captured["content_type"] = request.headers.get("content-type")
            captured["body"] = request.read()
            return httpx.Response(200, json={"id": "email_test"})

        settings = _settings(resend_api_key="re_test_key", email_from="noreply@example.com")
        with HttpxClientPatch("tummytime.gateways.resend", handler):
            ResendEmailProvider(settings=settings).send(_message())

        assert captured["url"] == _RESEND_EMAILS_URL
        assert captured["authorization"] == "Bearer re_test_key"
        assert captured["content_type"] == "application/json"
        assert json.loads(captured["body"]) == {
            "from": "noreply@example.com",
            "to": ["parent@example.com"],
            "subject": "Hello",
            "text": "plain body",
            "html": "<p>html body</p>",
        }

    def test_raises_on_http_error(self) -> None:
        def handler(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(401, json={"message": "invalid"})

        settings = _settings(resend_api_key="re_bad", email_from="noreply@example.com")
        with (
            HttpxClientPatch("tummytime.gateways.resend", handler),
            patch(
                "tummytime.services.email.strategies.resend_email.logger.exception"
            ) as mock_logger,
            pytest.raises(httpx.HTTPStatusError),
        ):
            ResendEmailProvider(settings=settings).send(_message())
        mock_logger.assert_called_once_with(
            "Resend email delivery failed for %s",
            "parent@example.com",
        )

    def test_raises_when_api_key_missing(self) -> None:
        provider = ResendEmailProvider(
            settings=_settings(email_from="noreply@example.com"),
        )
        with pytest.raises(RuntimeError, match="RESEND_API_KEY"):
            provider.send(_message())

    def test_raises_when_from_address_missing(self) -> None:
        provider = ResendEmailProvider(settings=_settings(resend_api_key="re_test_key"))
        with pytest.raises(RuntimeError, match="EMAIL_FROM"):
            provider.send(_message())

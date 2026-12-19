"""App lifespan, locale helpers, and leftover copy branches."""

from fastapi.testclient import TestClient

from tests.unit.base import ApiTestCase
from tummytime.db.models import Tip
from tummytime.i18n.locale import UserLocale
from tummytime.i18n.notification_copy import NotificationCopy
from tummytime.main import create_app
from tummytime.middleware.logging_config import configure_logging
from tummytime.middleware.trace import TraceContext
from tummytime.schemas import HealthOut


class TestLifespanDb(ApiTestCase):
    def test_lifespan_reseeds_catalogs(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch, extra_env={"REMINDER_TICK_SECONDS": "1"})
        with TestClient(create_app()) as client:
            body = client.get("/api/v1/health").json()
            assert HealthOut.model_validate(body).status == "ok"
        with self.db_session() as db:
            assert db.query(Tip).count() > 0


class TestLocaleApi(ApiTestCase):
    def test_locale_helpers_and_copy(self) -> None:
        assert UserLocale.for_user(None) == "he"
        assert UserLocale.from_preferences_json("{bad") == "he"
        assert UserLocale.from_preferences_json("[]") == "he"
        assert UserLocale.normalize(12) == "he"
        assert UserLocale.for_catalog("he-IL") == "he"
        assert UserLocale.for_catalog(None) == "en"
        assert UserLocale.pick("he", en="Hello", he="שלום") == "שלום"
        title, body = NotificationCopy.diaper_gap_reminder(
            baby_name="Demo Baby", hours=4.0, locale="en"
        )
        assert title and body
        m_title, _ = NotificationCopy.measurement_reminder(
            baby_name="Demo Baby", cadence_days=7, locale="en"
        )
        assert m_title
        c_title, c_body = NotificationCopy.custom_reminder(title=None, body=None, locale="en")
        assert c_title and c_body == ""
        d_title, _ = NotificationCopy.diaper_nudge(baby_name="Demo Baby", hours=5.0, locale="he")
        assert d_title
        meas_title, _ = NotificationCopy.measurement_nudge(
            baby_name="Demo Baby", days=14, locale="en"
        )
        assert meas_title
        assert NotificationCopy.care_kind_label("unknown_kind", "en") == "unknown_kind"
        he_title, he_body = NotificationCopy.daily_tip(
            title_en="EN",
            body_en="Body",
            title_he="עב",
            body_he="גוף",
            locale="he",
        )
        assert he_title == "עב" and he_body == "גוף"

    def test_configure_logging_force_and_trace_empty_header(self) -> None:
        configure_logging(level="INFO", force=True)
        configure_logging(level=20)
        with TraceContext() as tid:
            assert TraceContext.current() == tid

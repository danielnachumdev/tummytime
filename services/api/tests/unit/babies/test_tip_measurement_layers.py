"""Tips endpoints and measurement/EXIF/time helpers."""

from datetime import UTC, date, datetime

import pytest

from tests.shared.media import PNG_1X1
from tests.unit.babies.base import BabiesTestCase
from tummytime.schemas import TipOut
from tummytime.seed.routine.catalog import RoutineCatalog
from tummytime.utils.baby_age import baby_age_days
from tummytime.utils.measurement_time import coerce_measurement_recorded_at, noon_utc_on
from tummytime.utils.media_exif import (
    _parse_exif_datetime,
    _parse_xmp_datetime,
    parse_image_size,
    parse_image_taken_at,
)
from tummytime.utils.who_percentiles import percentile


class TestTipAuthn(BabiesTestCase):
    def test_tips_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/tips")
        self.assert_requires_auth("GET", "/api/v1/babies/1/tips/today")


class TestTipAuthz(BabiesTestCase):
    def test_other_family_tips_not_found(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            with self.other_family(email="tip-b@example.com"):
                self.assert_not_found(self.http, "GET", f"/api/v1/babies/{baby_a}/tips")
                self.assert_not_found(self.http, "GET", f"/api/v1/babies/{baby_a}/tips/today")


class TestTipApi(BabiesTestCase):
    def test_list_and_today_tips(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            tips = self.http.get(f"/api/v1/babies/{baby_id}/tips?locale=en").parse_list(TipOut)
            assert tips
            today = self.http.get(f"/api/v1/babies/{baby_id}/tips/today?locale=he")
            assert today.status == 200


class TestMeasurementHelperApi(BabiesTestCase):
    def test_recorded_at_coercion(self) -> None:
        day = date(2026, 4, 5)
        assert noon_utc_on(day) == datetime(2026, 4, 5, 12, 0, tzinfo=UTC)
        assert coerce_measurement_recorded_at(None) is None
        naive = datetime(2026, 4, 5, 8, 0)
        assert coerce_measurement_recorded_at(naive).tzinfo is UTC
        assert coerce_measurement_recorded_at(day) == noon_utc_on(day)
        assert coerce_measurement_recorded_at("2026-04-05") == noon_utc_on(day)
        assert coerce_measurement_recorded_at("  ") is None
        zulu = coerce_measurement_recorded_at("2026-04-05T08:00:00Z")
        assert zulu == datetime(2026, 4, 5, 8, 0, tzinfo=UTC)
        with pytest.raises(ValueError, match="date"):
            coerce_measurement_recorded_at("2026-13-40")
        with pytest.raises(ValueError, match="datetime"):
            coerce_measurement_recorded_at("not-a-stamp")
        with pytest.raises(ValueError, match="value"):
            coerce_measurement_recorded_at(12)

    def test_exif_size_and_invalid_bytes(self) -> None:
        assert parse_image_taken_at(b"nope") is None
        assert parse_image_size(b"nope") is None
        assert parse_image_taken_at(PNG_1X1) is None
        assert parse_image_size(PNG_1X1) == (1, 1)
        assert _parse_exif_datetime(None) is None
        assert _parse_exif_datetime("bad") is None
        assert _parse_exif_datetime("2026:13:40 99:99:99") is None
        parsed = _parse_exif_datetime("2026:04:05 08:09:10")
        assert parsed == datetime(2026, 4, 5, 8, 9, 10, tzinfo=UTC)
        assert _parse_xmp_datetime("2026-04-05T08:09:10Z") == datetime(
            2026, 4, 5, 8, 9, 10, tzinfo=UTC
        )
        assert _parse_xmp_datetime("2026:04:05 08:09:10") == parsed
        assert _parse_xmp_datetime("not-a-date") is None

    def test_age_percentiles_and_routine_band(self) -> None:
        assert baby_age_days(date.today()) == 0
        assert baby_age_days(date.today(), on=date.today()) == 0
        assert percentile(0, 10, "female", "weight") is None
        assert percentile(3.5, 0, "female", "weight") is not None
        assert percentile(50, 4000, "male", "height") is not None
        assert percentile(3.2, 40, "other", "weight") is not None
        assert RoutineCatalog.age_band_for(0)
        assert RoutineCatalog.age_band_for(10_000) == "24plus"

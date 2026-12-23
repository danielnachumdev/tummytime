"""Family-shared preferences stored in ``families.preferences_json``."""

import json

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..db.models import Family, User
from ..db.models.family import DEFAULT_FAMILY_PREFERENCES_JSON
from ..gateways.pump import PumpGateway
from ..schemas import CareEventKind, FamilyPreferencesOut, FamilyPreferencesPatch
from ..schemas.family import FeedLoggingMode

# Same order as the SPA care-kind catalog.
CARE_KIND_ORDER: tuple[CareEventKind, ...] = (
    "feed_left",
    "feed_right",
    "feed_bottle",
    "pee",
    "poop",
    "diaper_dry",
    "solids",
    "sleep",
    "wakeup",
    "tummytime",
    "bath",
    "temperature",
    "medication",
    "vaccine",
)
DEFAULT_QUICK_ACTIONS: tuple[CareEventKind, ...] = (
    "feed_left",
    "feed_right",
    "feed_bottle",
    "pee",
    "poop",
    "sleep",
    "wakeup",
    "tummytime",
)


def normalize_quick_actions(kinds: list[str]) -> list[CareEventKind]:
    """Drop unknown kinds and duplicates, then follow the care-kind catalog order."""
    wanted = {kind for kind in kinds if kind in CARE_KIND_ORDER}
    return [kind for kind in CARE_KIND_ORDER if kind in wanted]


def _preferences(family: Family) -> dict:
    raw = family.preferences_json or DEFAULT_FAMILY_PREFERENCES_JSON
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return {}
    return data if isinstance(data, dict) else {}


def read_quick_actions(family: Family) -> list[CareEventKind]:
    data = _preferences(family)
    raw = data.get("quick_actions")
    if not isinstance(raw, list):
        return list(DEFAULT_QUICK_ACTIONS)
    return normalize_quick_actions([str(item) for item in raw])


def read_onboarding_complete(family: Family) -> bool:
    """Missing or unreadable flags count as finished, so existing families skip setup."""
    return _preferences(family).get("onboarding_complete") is not False


def read_feed_logging(family: Family) -> FeedLoggingMode:
    """Missing or unknown values keep one-tap timestamp feeds."""
    value = _preferences(family).get("feed_logging")
    return "timer" if value == "timer" else "timestamp"


def read_pumping_enabled(family: Family, has_pump_sessions: bool) -> bool:
    """Without a saved choice, pumping stays on only for families that already log it."""
    value = _preferences(family).get("pumping_enabled")
    return value if isinstance(value, bool) else has_pump_sessions


class FamilyPreferencesService:
    def __init__(self, db: Session) -> None:
        self._db = db

    def get(self, family_id: int) -> FamilyPreferencesOut:
        return self._out(self._family(family_id))

    def patch(
        self, family_id: int, body: FamilyPreferencesPatch, *, user: User | None = None
    ) -> FamilyPreferencesOut:
        family = self._family(family_id)
        if body.quick_actions is not None:
            self.apply(family, list(body.quick_actions))
        # Setup can be finished, but a later settings save must not reopen it.
        if body.onboarding_complete is True:
            self.write_onboarding_complete(family, True)
            if user is not None:
                self.mark_welcome_seen(user)
        if body.feed_logging is not None:
            self.write_feed_logging(family, body.feed_logging)
        if body.pumping_enabled is not None:
            self.write_pumping_enabled(family, body.pumping_enabled)
        self._db.commit()
        self._db.refresh(family)
        return self._out(family)

    def apply(self, family: Family, kinds: list[str]) -> None:
        data = self._load(family)
        data["quick_actions"] = normalize_quick_actions(kinds)
        family.preferences_json = json.dumps(data, separators=(",", ":"))

    def write_feed_logging(self, family: Family, mode: FeedLoggingMode) -> None:
        data = self._load(family)
        data["feed_logging"] = mode
        family.preferences_json = json.dumps(data, separators=(",", ":"))

    def write_pumping_enabled(self, family: Family, enabled: bool) -> None:
        data = self._load(family)
        data["pumping_enabled"] = enabled
        family.preferences_json = json.dumps(data, separators=(",", ":"))

    def write_onboarding_complete(self, family: Family, complete: bool) -> None:
        data = self._load(family)
        if not isinstance(data.get("quick_actions"), list):
            data["quick_actions"] = read_quick_actions(family)
        data["onboarding_complete"] = complete
        family.preferences_json = json.dumps(data, separators=(",", ":"))

    @staticmethod
    def mark_welcome_seen(user: User) -> None:
        try:
            data = json.loads(user.preferences_json or "{}")
        except json.JSONDecodeError:
            data = {}
        prefs = data if isinstance(data, dict) else {}
        prefs["welcome_seen"] = True
        user.preferences_json = json.dumps(prefs)

    def quick_actions(self, family: Family) -> list[CareEventKind]:
        return read_quick_actions(family)

    def _out(self, family: Family) -> FamilyPreferencesOut:
        return FamilyPreferencesOut(
            quick_actions=self.quick_actions(family),
            onboarding_complete=read_onboarding_complete(family),
            feed_logging=read_feed_logging(family),
            pumping_enabled=read_pumping_enabled(
                family, PumpGateway(self._db).family_has_sessions(family.id)
            ),
        )

    def _family(self, family_id: int) -> Family:
        family = self._db.get(Family, family_id)
        if family is None:
            raise HTTPException(status_code=404, detail="Family not found")
        return family

    def _load(self, family: Family) -> dict:
        return dict(_preferences(family))

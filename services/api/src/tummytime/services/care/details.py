from fastapi import HTTPException

MILK_KINDS = frozenset({"formula", "expressed"})
START_SIDES = frozenset({"left", "right"})
AMOUNT_KINDS = frozenset({"feed_bottle", "solids", "medication", "temperature"})
LABEL_KINDS = frozenset({"solids", "medication", "vaccine"})
DETAIL_KINDS = frozenset({"medication", "vaccine"})
SIDE_KINDS = frozenset({"feed_left", "feed_right"})
DEFAULT_UNITS = {"feed_bottle": "ml", "temperature": "C"}


class CareEventDetails:
    """Normalize optional care-event fields for the kinds that use them."""

    def normalize(
        self,
        kind: str,
        *,
        amount: float | None,
        amount_unit: str | None,
        label: str | None,
        detail: str | None,
        milk_kind: str | None,
        start_side: str | None,
        require_bottle_amount: bool = True,
    ) -> dict[str, float | str | None]:
        cleaned_amount = self._amount(kind, amount, require_bottle_amount=require_bottle_amount)
        return {
            "amount": cleaned_amount,
            "amount_unit": self._unit(kind, cleaned_amount, amount_unit),
            "label": self._text(kind, label, LABEL_KINDS, 200, "label"),
            "detail": self._text(kind, detail, DETAIL_KINDS, 500, "detail"),
            "milk_kind": self._choice(kind, milk_kind, "feed_bottle", MILK_KINDS, "milk_kind"),
            "start_side": self._side(kind, start_side),
        }

    def _amount(
        self, kind: str, amount: float | None, *, require_bottle_amount: bool = True
    ) -> float | None:
        if amount is None:
            if kind == "temperature":
                raise HTTPException(status_code=400, detail="Temperature needs an amount")
            if kind == "feed_bottle" and require_bottle_amount:
                raise HTTPException(status_code=400, detail="Bottle needs an amount")
            return None
        if kind not in AMOUNT_KINDS:
            return None
        if amount <= 0:
            raise HTTPException(status_code=400, detail="Amount must be greater than 0")
        return amount

    def _unit(self, kind: str, amount: float | None, unit: str | None) -> str | None:
        if kind not in AMOUNT_KINDS or amount is None:
            return None
        text = (unit or "").strip()
        if not text:
            return DEFAULT_UNITS.get(kind)
        if len(text) > 16:
            raise HTTPException(status_code=400, detail="Amount unit is too long")
        return text

    def _text(
        self,
        kind: str,
        value: str | None,
        allowed: frozenset[str],
        limit: int,
        field: str,
    ) -> str | None:
        if kind not in allowed:
            return None
        text = (value or "").strip()
        if not text:
            if field == "label":
                raise HTTPException(status_code=400, detail=f"{kind} needs a label")
            return None
        if len(text) > limit:
            raise HTTPException(status_code=400, detail=f"{field} is too long")
        return text

    def _choice(
        self,
        kind: str,
        value: str | None,
        expected_kind: str,
        allowed: frozenset[str],
        field: str,
    ) -> str | None:
        if kind != expected_kind:
            return None
        text = (value or "").strip().lower()
        if not text:
            return None
        if text not in allowed:
            raise HTTPException(status_code=400, detail=f"Invalid {field}")
        return text

    def _side(self, kind: str, value: str | None) -> str | None:
        if kind not in SIDE_KINDS:
            return None
        text = (value or "").strip().lower()
        if not text:
            return None
        if text not in START_SIDES:
            raise HTTPException(status_code=400, detail="Invalid start_side")
        return text

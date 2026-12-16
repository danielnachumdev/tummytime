from __future__ import annotations

import base64
import json
import logging
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from py_vapid import Vapid
from pywebpush import WebPushException, webpush
from sqlalchemy.orm import Session

from tummytime.config import ROOT, get_settings
from tummytime.models import (
    Baby,
    CareEvent,
    FamilyMembership,
    Notification,
    PushSubscription,
    User,
)

logger = logging.getLogger(__name__)

_CARE_KIND_LABELS = {
    "poop": "Poop",
    "pee": "Pee",
    "feed_left": "Left feed",
    "feed_right": "Right feed",
    "feed_bottle": "Bottle feed",
    "sleep": "Sleep",
    "wakeup": "Wakeup",
    "tummytime": "Tummy time",
}


class VapidKeyStore:
    def __init__(self) -> None:
        self._cached: tuple[str, str] | None = None

    def public_key(self) -> str:
        return self._pair()[0]

    def private_key(self) -> str:
        return self._pair()[1]

    def subject(self) -> str:
        return get_settings().vapid_subject.strip() or "mailto:admin@example.com"

    def _pair(self) -> tuple[str, str]:
        if self._cached is not None:
            return self._cached
        settings = get_settings()
        public = settings.vapid_public_key.strip()
        private = settings.vapid_private_key.strip()
        if public and private:
            self._cached = (public, private)
            return self._cached
        if public or private:
            raise RuntimeError(
                "Both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be set together"
            )
        self._cached = self._load_or_create_local()
        return self._cached

    def _load_or_create_local(self) -> tuple[str, str]:
        path = self._default_path()
        if path.is_file():
            data = json.loads(path.read_text(encoding="utf-8"))
            public = str(data.get("public_key", "")).strip()
            private = str(data.get("private_key", "")).strip()
            if public and private:
                return public, private
        public, private = self._generate()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(
            json.dumps(
                {"public_key": public, "private_key": private},
                indent=2,
                sort_keys=True,
            )
            + "\n",
            encoding="utf-8",
        )
        logger.warning("Generated local VAPID keys at %s", path)
        return public, private

    @staticmethod
    def _default_path() -> Path:
        url = get_settings().database_url
        if url.startswith("sqlite:///"):
            db_path = Path(url.removeprefix("sqlite:///"))
            return db_path.parent / "vapid.json"
        return ROOT / "data" / "vapid.json"

    @staticmethod
    def _generate() -> tuple[str, str]:
        vapid = Vapid()
        vapid.generate_keys()
        private = vapid.private_key
        assert isinstance(private, ec.EllipticCurvePrivateKey)
        raw_private = private.private_numbers().private_value.to_bytes(32, "big")
        raw_public = private.public_key().public_bytes(
            serialization.Encoding.X962,
            serialization.PublicFormat.UncompressedPoint,
        )
        return (
            base64.urlsafe_b64encode(raw_public).rstrip(b"=").decode("ascii"),
            base64.urlsafe_b64encode(raw_private).rstrip(b"=").decode("ascii"),
        )


vapid_key_store = VapidKeyStore()


def notify_user(
    db: Session,
    *,
    user_id: int,
    kind: str,
    title: str,
    body: str,
    url: str = "/",
) -> Notification:
    note = Notification(
        user_id=user_id,
        kind=kind,
        title=title,
        body=body,
        url=url,
    )
    db.add(note)
    db.flush()
    _send_web_push(db, user_id=user_id, note=note)
    return note


def _activity_updates_enabled(user: User) -> bool:
    try:
        prefs = json.loads(user.preferences_json or "{}")
    except json.JSONDecodeError:
        return True
    if not isinstance(prefs, dict):
        return True
    value = prefs.get("activity_updates")
    if value is None:
        return True
    return bool(value)


def notify_care_event_activity(
    db: Session,
    *,
    baby: Baby,
    event: CareEvent,
    reporter: User,
    action: str = "logged",
) -> int:
    """Push co-parent activity updates; never notify the reporter. Returns recipient count."""
    kind_label = _CARE_KIND_LABELS.get(event.kind, event.kind)
    verb = "updated" if action == "updated" else "logged"
    title = f"{baby.name} · {kind_label}"
    body = f"{reporter.display_name} {verb} a {kind_label.lower()}."
    url = f"/babies/{baby.id}/log"

    members = (
        db.query(FamilyMembership, User)
        .join(User, User.id == FamilyMembership.user_id)
        .filter(FamilyMembership.family_id == baby.family_id)
        .all()
    )
    notified = 0
    for membership, user in members:
        if membership.user_id == reporter.id:
            continue
        if not _activity_updates_enabled(user):
            continue
        notify_user(
            db,
            user_id=user.id,
            kind="care_event_update",
            title=title,
            body=body,
            url=url,
        )
        notified += 1
    return notified


def _send_web_push(db: Session, *, user_id: int, note: Notification) -> None:
    subs = (
        db.query(PushSubscription).filter(PushSubscription.user_id == user_id).all()
    )
    if not subs:
        return
    payload = json.dumps(
        {
            "title": note.title,
            "body": note.body,
            "url": note.url,
            "kind": note.kind,
            "notification_id": note.id,
        }
    )
    vapid_claims = {"sub": vapid_key_store.subject()}
    for sub in list(subs):
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=payload,
                vapid_private_key=vapid_key_store.private_key(),
                vapid_claims=vapid_claims,
            )
        except WebPushException as exc:
            status = getattr(getattr(exc, "response", None), "status_code", None)
            if status in {404, 410}:
                db.delete(sub)
            else:
                logger.warning("Web push failed for sub %s: %s", sub.id, exc)

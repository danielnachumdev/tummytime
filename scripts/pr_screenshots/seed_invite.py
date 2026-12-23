#!/usr/bin/env python3
"""Mint an email-bound demo invite and record its token in the screenshot state.

Runs after seed_demo.py (stack flag ``invite``) so the ``invite`` shot can open
``/invite/{invite_token}`` signed out. Dummy example.com data only.
"""

from __future__ import annotations

import json

from seed_demo import API, OWNER_EMAIL, OWNER_PASSWORD, STATE_PATH, ApiClient

INVITE_EMAIL = "newparent@example.com"


def main() -> None:
    state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
    client = ApiClient(API)
    client.request(
        "POST",
        "/api/v1/auth/login",
        {
            "strategy": "password",
            "credentials": {"email": OWNER_EMAIL, "password": OWNER_PASSWORD},
        },
    )
    invite = client.request(
        "POST",
        "/api/v1/admin/invites",
        {"family_id": state["family_id"], "email": INVITE_EMAIL},
    )
    state["invite_token"] = invite["token"]
    state["invite_email"] = INVITE_EMAIL
    STATE_PATH.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    print(f"created bound invite for {INVITE_EMAIL}")


if __name__ == "__main__":
    main()

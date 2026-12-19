"""Raft-style Depends authz — family-scoped baby path deps + perm Depends."""

from __future__ import annotations

from tests.unit.auth.base import AuthTestCase
from tummytime.auth.rbac.permissions import (
    PERMISSION_DESCRIPTIONS,
    Permission,
    permission_codes,
)
from tummytime.seed.rbac_seeder import PERMISSIONS


class TestPermissionCatalogDb(AuthTestCase):
    def test_permission_strenum_is_seed_source_of_truth(self) -> None:
        assert set(Permission) == set(PERMISSION_DESCRIPTIONS)
        assert set(permission_codes()) == {code for code, _ in PERMISSIONS}
        assert Permission.BABIES_READ == "babies:read"
        assert Permission.APP_ADMIN == "app:admin"


class TestFamilyBabyAuthz(AuthTestCase):
    def test_path_baby_from_other_family_is_not_found(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="authz-a@example.com",
            display_name="Authz Parent A",
            family_name="Authz Family A",
            baby_name="Authz Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            with self.other_family(email="authz-b@example.com"):
                self.assert_not_found(self.http, "GET", f"/api/v1/babies/{baby_a}")
                self.assert_not_found(self.http, "GET", f"/api/v1/babies/{baby_a}/events")
                self.assert_not_found(
                    self.http, "GET", f"/api/v1/babies/{baby_a}/measurements"
                )

    def test_agent_readonly_blocked_on_write_depends(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(
                bearer,
                "POST",
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "poop"},
            )
            bearer.get(f"/api/v1/babies/{baby_id}", expect_status=200)

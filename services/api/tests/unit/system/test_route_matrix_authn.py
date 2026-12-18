"""Matrix Authn: every required route rejects anonymous; public/optional stay open."""

from __future__ import annotations

import pytest

from tests.unit.base import ApiTestCase
from tests.unit.base.route_matrix import (
    ROUTE_MATRIX,
    RouteSpec,
    probe_path,
    public_routes,
    required_routes,
)


def _authn_id(spec: RouteSpec) -> str:
    return f"{spec.method}:{spec.path}"


class TestRouteMatrixAuthn(ApiTestCase):
    @pytest.mark.parametrize("spec", required_routes(), ids=_authn_id)
    def test_required_route_rejects_anonymous(
        self, tmp_path, monkeypatch, spec: RouteSpec
    ) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth(spec.method, probe_path(spec.path))

    @pytest.mark.parametrize("spec", required_routes(), ids=_authn_id)
    def test_required_route_rejects_bad_bearer(
        self, tmp_path, monkeypatch, spec: RouteSpec
    ) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_bad_bearer_rejected(spec.method, probe_path(spec.path))

    @pytest.mark.parametrize("spec", public_routes(), ids=_authn_id)
    def test_public_or_optional_not_401(self, tmp_path, monkeypatch, spec: RouteSpec) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public(spec.method, probe_path(spec.path))

    def test_matrix_covers_unique_method_paths(self) -> None:
        keys = [(r.method, r.path) for r in ROUTE_MATRIX]
        assert len(keys) == len(set(keys))
        assert len(ROUTE_MATRIX) >= 100

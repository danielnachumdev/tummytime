"""Matrix Authn: every required route rejects anonymous; public/optional stay open."""

from collections.abc import Iterator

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


@pytest.fixture(scope="module")
def matrix_boot(tmp_path_factory: pytest.TempPathFactory) -> Iterator[ApiTestCase]:
    """One migrated anonymous client for the whole Authn matrix."""
    monkeypatch = pytest.MonkeyPatch()
    case = ApiTestCase()
    case.boot_client(tmp_path_factory.mktemp("matrix-authn"), monkeypatch)
    yield case
    case._close_client()
    monkeypatch.undo()


class TestRouteMatrixAuthn(ApiTestCase):
    @pytest.mark.parametrize("spec", required_routes(), ids=_authn_id)
    def test_required_route_rejects_anonymous(
        self, matrix_boot: ApiTestCase, spec: RouteSpec
    ) -> None:
        self.client = matrix_boot.client
        self.http = matrix_boot.http
        self.assert_requires_auth(spec.method, probe_path(spec.path))

    @pytest.mark.parametrize("spec", required_routes(), ids=_authn_id)
    def test_required_route_rejects_bad_bearer(
        self, matrix_boot: ApiTestCase, spec: RouteSpec
    ) -> None:
        self.client = matrix_boot.client
        self.http = matrix_boot.http
        self.assert_bad_bearer_rejected(spec.method, probe_path(spec.path))

    @pytest.mark.parametrize("spec", public_routes(), ids=_authn_id)
    def test_public_or_optional_not_401(self, matrix_boot: ApiTestCase, spec: RouteSpec) -> None:
        self.client = matrix_boot.client
        self.http = matrix_boot.http
        self.assert_public(spec.method, probe_path(spec.path))

    def test_matrix_covers_unique_method_paths(self) -> None:
        keys = [(r.method, r.path) for r in ROUTE_MATRIX]
        assert len(keys) == len(set(keys))
        assert len(ROUTE_MATRIX) >= 100

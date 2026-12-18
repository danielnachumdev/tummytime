# API tests

Raft-style layers for FastAPI coverage. Prefer short methods, declarative arrange via `ApiTestCase` / domain bases, and `HttpClient.expect_status`.

**Every HTTP surface lives in `Test{Resource}Db|Authn|Authz|Api` classes** (usually in `test_*_layers.py`). Do not add free-standing `TestFoo` monoliths.

## Layers (class naming)

| Class pattern | Responsibility |
| --- | --- |
| `Test{Resource}Db` | Mutations/reads that assert **ORM/SQL state** after the call |
| `Test{Resource}Authn` | No cookie / garbage Bearer → **401** (or `assert_public` for public/optional) |
| `Test{Resource}Authz` | Cross-family, missing perm, token role, admin gate → **403/404** |
| `Test{Resource}Api` | Behavioral edge cases that are neither pure DB nor security (validation, EXIF, mocks) |

Pytest node ids should show the layer (`…TestMilestoneDb::…`).

## Helpers

- **Db** — `assert_row_count` / `assert_row_exists` / `assert_row_absent` / `assert_columns` on `ApiTestCase` (backed by `db_assertions.py`). Prefer models over re-parsing HTTP as source of truth for “DB has Y”. Use `with self.db_session() as db:` when you need a longer query.
- **Authn** — `assert_requires_auth`, `assert_public`, `assert_bad_bearer_rejected`, `anon_http`.
- **Authz** — `assert_forbidden`, `assert_not_found`, `as_bearer_role`, `mint_named_token`, `other_family` / `as_other_family`.

Permission codes and token roles come from `tummytime.seed.rbac_seeder`.

## Route matrix

[`tests/unit/base/route_matrix.py`](unit/base/route_matrix.py) lists every API route: method, path, `authn` (`public` / `optional` / `required`), `perm`, `mutates_db`, `baby_scoped`.

When you add a FastAPI route:

1. Add a `RouteSpec` row (or regenerate via the OpenAPI + `require_perm` walk).
2. **Authn** — required → covered by matrix authn tests; public/optional → `assert_public`.
3. **Authz** — baby-scoped → other-family isolation; perm-gated writes → downscoped token denial; `app:admin` → non-admin 403 + Bearer never admin.
4. **Db** — mutating routes → at least one ORM assert for create/update/delete/revoke side effects.

## Domain bases

Keep arrange helpers on domain `base.py` (`BabiesTestCase`, `CareTestCase`, `AuthTestCase`, `AlbumTestCase`, `AdminTestCase`). Layer classes subclass those bases.

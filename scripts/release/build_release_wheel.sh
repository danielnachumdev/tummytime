#!/usr/bin/env bash
# Stamp semver into services/api packaging and build a wheel with uv.
#
# Usage: build_release_wheel.sh <vX.Y.Z> [out-dir]
#
# Required by danielnachumdev/actions semver-cd: stdout must include wheel=<path>
# so GitHub Releases can attach an artifact (container images are the real ship).
set -euo pipefail

TAG="${1:?usage: build_release_wheel.sh <vX.Y.Z> [out-dir]}"
OUT_DIR_INPUT="${2:-dist}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
API_DIR="${ROOT}/services/api"
VERSION="${TAG#v}"

if [[ "${OUT_DIR_INPUT}" = /* ]]; then
  OUT_DIR="${OUT_DIR_INPUT}"
else
  OUT_DIR="${ROOT}/${OUT_DIR_INPUT}"
fi

if [[ ! "${VERSION}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "build_release_wheel.sh: expected tag vX.Y.Z, got ${TAG}" >&2
  exit 1
fi

cd "${API_DIR}"

python3 - "${VERSION}" <<'PY'
import pathlib
import re
import sys

version = sys.argv[1]


def replace_once(path: pathlib.Path, pattern: str, replacement: str) -> None:
    text = path.read_text(encoding="utf-8")
    new, count = re.subn(pattern, replacement, text, count=1, flags=re.M)
    if count != 1:
        raise SystemExit(f"{path}: failed to update version ({count} matches for {pattern!r})")
    path.write_text(new, encoding="utf-8")


replace_once(pathlib.Path("pyproject.toml"), r'^version = "[^"]+"', f'version = "{version}"')
replace_once(
    pathlib.Path("src/tummytime/__init__.py"),
    r'^__version__ = "[^"]+"',
    f'__version__ = "{version}"',
)
print(f"stamped services/api → {version}", flush=True)
PY

# Optional web package.json stamp (best-effort).
WEB_PKG="${ROOT}/services/web/package.json"
if [[ -f "${WEB_PKG}" ]]; then
  python3 - "${WEB_PKG}" "${VERSION}" <<'PY'
import json
import pathlib
import sys

path = pathlib.Path(sys.argv[1])
version = sys.argv[2]
data = json.loads(path.read_text(encoding="utf-8"))
data["version"] = version
path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
print(f"stamped services/web/package.json → {version}", flush=True)
PY
fi

ROOT_PYPROJECT="${ROOT}/pyproject.toml"
if [[ -f "${ROOT_PYPROJECT}" ]]; then
  python3 - "${ROOT_PYPROJECT}" "${VERSION}" <<'PY'
import pathlib
import re
import sys

path = pathlib.Path(sys.argv[1])
version = sys.argv[2]
text = path.read_text(encoding="utf-8")
new, count = re.subn(r'^version = "[^"]+"', f'version = "{version}"', text, count=1, flags=re.M)
if count != 1:
    raise SystemExit(f"{path}: failed to update version ({count} matches)")
path.write_text(new, encoding="utf-8")
print(f"stamped root pyproject → {version}", flush=True)
PY
fi

mkdir -p "${OUT_DIR}"
rm -f "${OUT_DIR}"/tummytime-"${VERSION}"-*.whl

echo "Building wheel for tummytime==${VERSION}…"
uv build --wheel --out-dir "${OUT_DIR}"

WHEEL="$(ls -1 "${OUT_DIR}"/tummytime-"${VERSION}"-*.whl 2>/dev/null | head -1 || true)"
[[ -n "${WHEEL}" && -f "${WHEEL}" ]] || {
  echo "build_release_wheel.sh: no wheel for version ${VERSION} in ${OUT_DIR}" >&2
  ls -la "${OUT_DIR}" >&2 || true
  exit 1
}

printf 'wheel=%s\n' "${WHEEL}"

"""Cold-import tummytime.main must succeed (uvicorn entrypoint path)."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

_API_ROOT = Path(__file__).resolve().parents[3]


class TestAppImportDb:
    def test_create_app_imports_without_circular_rbac_seed(self) -> None:
        """Reproduce prod crash: importing main pulls seed → permissions → rbac package.

        ``auth.rbac.__init__`` must not eagerly import RbacService (which imports the
        seeder) while ``rbac_seeder`` is still loading Permission from permissions.
        """
        script = (
            "from tummytime.main import create_app\n"
            "app = create_app()\n"
            "assert app.title\n"
            "print('ok')\n"
        )
        proc = subprocess.run(
            [sys.executable, "-c", script],
            cwd=_API_ROOT,
            capture_output=True,
            text=True,
            env={
                **dict(**{k: v for k, v in __import__("os").environ.items()}),
                "PYTHONPATH": str(_API_ROOT / "src"),
            },
            check=False,
        )
        assert proc.returncode == 0, (
            "create_app cold import failed (circular import?):\n"
            f"stdout={proc.stdout}\nstderr={proc.stderr}"
        )
        assert "ok" in proc.stdout

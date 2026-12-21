#!/usr/bin/env python3
"""Start an isolated local API + Vite stack for PR screenshots.

Picks free ports, uses a throwaway SQLite DB, reuses node_modules when the
lockfile matches, seeds dummy data, and leaves the servers running until
`down`. Never points at prod.
"""

import argparse
import json
import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from port_picker import PortPicker
from web_modules import NodeModules

SCRIPT_DIR = Path(__file__).resolve().parent
DEMO_ROOT = Path("/tmp/tummytime-demo")


class DemoStack:
    def __init__(self, root: Path, name: str) -> None:
        self.root = root.resolve()
        self.name = name
        self.dir = DEMO_ROOT / name
        self.meta_path = self.dir / "stack.json"

    def up(self, api_port: int | None, web_port: int | None, pending: bool) -> dict:
        if self._healthy_existing():
            meta = self._read_meta()
            print(f"reusing demo stack {self.name}")
            self._print_exports(meta)
            return meta
        self.down()
        self._reset_data()
        self.dir.mkdir(parents=True, exist_ok=True)
        (self.dir / "media").mkdir(exist_ok=True)
        ports = PortPicker()
        api_port = api_port or ports.free(8100)
        web_port = web_port or ports.free(5200)
        NodeModules().ensure(self.root / "services" / "web")
        self._migrate(api_port, web_port)
        api_pid = self._start_api(api_port, web_port)
        web_pid = self._start_web(api_port, web_port)
        meta = {
            "name": self.name,
            "root": str(self.root),
            "api_port": api_port,
            "web_port": web_port,
            "api_url": f"http://127.0.0.1:{api_port}",
            "web_url": f"http://127.0.0.1:{web_port}",
            "state": str(self.dir / "state.json"),
            "db": str(self.dir / "tummytime.db"),
            "api_pid": api_pid,
            "web_pid": web_pid,
        }
        self.meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
        self._wait_ready(meta)
        self._seed(meta, pending)
        self._write_env(meta)
        self._print_exports(meta)
        return meta

    def _reset_data(self) -> None:
        db = self.dir / "tummytime.db"
        if db.exists():
            db.unlink()
        media = self.dir / "media"
        if media.exists():
            shutil.rmtree(media)

    def down(self) -> None:
        if not self.meta_path.exists():
            return
        meta = self._read_meta()
        for key in ("api_pid", "web_pid"):
            self._stop(meta.get(key))
        self.meta_path.unlink(missing_ok=True)
        print(f"stopped demo stack {self.name}")

    def env(self) -> None:
        self._print_exports(self._read_meta())

    def _healthy_existing(self) -> bool:
        if not self.meta_path.exists():
            return False
        meta = self._read_meta()
        if meta.get("root") != str(self.root):
            return False
        return self._url_ok(meta["api_url"] + "/api/v1/health") and self._url_ok(
            meta["web_url"] + "/"
        )

    def _migrate(self, api_port: int, web_port: int) -> None:
        env = self._api_env(api_port, web_port)
        subprocess.check_call(
            ["uv", "run", "alembic", "upgrade", "head"],
            cwd=self.root / "services" / "api",
            env=env,
        )

    def _start_api(self, api_port: int, web_port: int) -> int:
        log = open(self.dir / "api.log", "w", encoding="utf-8")
        proc = subprocess.Popen(
            ["uv", "run", "tummytime"],
            cwd=self.root / "services" / "api",
            env=self._api_env(api_port, web_port),
            stdout=log,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        return proc.pid

    def _start_web(self, api_port: int, web_port: int) -> int:
        env = os.environ.copy()
        env["VITE_API_PROXY"] = f"http://127.0.0.1:{api_port}"
        log = open(self.dir / "web.log", "w", encoding="utf-8")
        proc = subprocess.Popen(
            [
                "npm",
                "run",
                "dev",
                "--",
                "--host",
                "127.0.0.1",
                "--port",
                str(web_port),
                "--strictPort",
                "--bypass-lock",
            ],
            cwd=self.root / "services" / "web",
            env=env,
            stdout=log,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        return proc.pid

    def _api_env(self, api_port: int, web_port: int) -> dict[str, str]:
        env = os.environ.copy()
        origin = f"http://127.0.0.1:{web_port}"
        env.update(
            {
                "DATABASE_URL": f"sqlite:///{self.dir / 'tummytime.db'}",
                "MEDIA_LOCAL_ROOT": str(self.dir / "media"),
                "CORS_ORIGINS": f"{origin},http://localhost:{web_port}",
                "PUBLIC_BASE_URL": origin,
                "HOST": "127.0.0.1",
                "PORT": str(api_port),
                "RELOAD": "0",
                # A local .env Resend key would leave seeded accounts pending.
                "RESEND_API_KEY": "",
            }
        )
        return env

    def _wait_ready(self, meta: dict) -> None:
        deadline = time.time() + 60
        while time.time() < deadline:
            if self._url_ok(meta["api_url"] + "/api/v1/health") and self._url_ok(
                meta["web_url"] + "/"
            ):
                return
            time.sleep(0.4)
        self._fail_logs("demo stack did not become ready")

    def _seed(self, meta: dict, pending: bool) -> None:
        env = os.environ.copy()
        env["TUMMYTIME_API_URL"] = meta["api_url"]
        env["TUMMYTIME_DEMO_STATE"] = meta["state"]
        env["TUMMYTIME_DEMO_DB"] = meta["db"]
        subprocess.check_call(
            [sys.executable, str(SCRIPT_DIR / "seed_demo.py")],
            env=env,
        )
        if pending:
            self._mark_pending(meta["db"])

    def _mark_pending(self, db_path: str) -> None:
        import sqlite3

        con = sqlite3.connect(db_path)
        try:
            cols = {row[1] for row in con.execute("PRAGMA table_info(users)")}
            if "registration_status" not in cols:
                raise SystemExit("this API has no registration_status column")
            con.execute(
                "UPDATE users SET registration_status = 'pending' WHERE email = ?",
                ("parent@example.com",),
            )
            con.commit()
        finally:
            con.close()
        print("marked parent@example.com pending for confirm-email shots")

    def _write_env(self, meta: dict) -> None:
        lines = [
            f"export TUMMYTIME_WEB_URL={meta['web_url']}",
            f"export TUMMYTIME_API_URL={meta['api_url']}",
            f"export TUMMYTIME_DEMO_STATE={meta['state']}",
            f"export TUMMYTIME_DEMO_DB={meta['db']}",
        ]
        (self.dir / "env.sh").write_text("\n".join(lines) + "\n", encoding="utf-8")

    def _print_exports(self, meta: dict) -> None:
        print(f"TUMMYTIME_WEB_URL={meta['web_url']}")
        print(f"TUMMYTIME_API_URL={meta['api_url']}")
        print(f"TUMMYTIME_DEMO_STATE={meta['state']}")
        print(f"source {self.dir / 'env.sh'}")

    def _read_meta(self) -> dict:
        if not self.meta_path.exists():
            raise SystemExit(f"no demo stack named {self.name}; run demo.sh up first")
        return json.loads(self.meta_path.read_text(encoding="utf-8"))

    def _stop(self, pid: object) -> None:
        if not isinstance(pid, int):
            return
        try:
            os.killpg(pid, signal.SIGTERM)
        except ProcessLookupError:
            return
        for _ in range(20):
            try:
                os.killpg(pid, 0)
            except ProcessLookupError:
                return
            time.sleep(0.1)
        try:
            os.killpg(pid, signal.SIGKILL)
        except ProcessLookupError:
            return

    def _url_ok(self, url: str) -> bool:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                return 200 <= resp.status < 400
        except (urllib.error.URLError, TimeoutError):
            return False

    def _fail_logs(self, message: str) -> None:
        for name in ("api.log", "web.log"):
            path = self.dir / name
            if path.exists():
                print(f"--- {path} ---", file=sys.stderr)
                print(path.read_text(encoding="utf-8")[-2000:], file=sys.stderr)
        raise SystemExit(message)


def _default_name(root: Path) -> str:
    return root.resolve().name.replace("/", "-")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("up", "down", "env"))
    parser.add_argument("--root", default=".", help="checkout to serve")
    parser.add_argument("--name", default="", help="stack name under /tmp/tummytime-demo")
    parser.add_argument("--api-port", type=int, default=0)
    parser.add_argument("--web-port", type=int, default=0)
    parser.add_argument(
        "--pending",
        action="store_true",
        help="mark the demo owner pending after seed (confirm-email shots)",
    )
    args = parser.parse_args()
    root = Path(args.root)
    name = args.name or _default_name(root)
    stack = DemoStack(root, name)
    if args.action == "up":
        stack.up(args.api_port or None, args.web_port or None, args.pending)
    elif args.action == "down":
        stack.down()
    else:
        stack.env()


if __name__ == "__main__":
    main()

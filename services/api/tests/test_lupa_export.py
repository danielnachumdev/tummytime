"""Lupa `.epb` album export — Open-path ZipCrypto pack."""

from __future__ import annotations

from datetime import date
from pathlib import Path
from zipfile import ZipFile

from fastapi.testclient import TestClient

from tummytime.lupa.export import AlbumExportInput, AlbumExportMilestone, build_album_epb
from tummytime.lupa.zip_crypto import DEFAULT_PASSWORD, verify_epb
from tummytime.main import create_app


def _boot(tmp_path, monkeypatch) -> TestClient:
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings
    from tummytime.db import database

    get_settings.cache_clear()
    database.rebind()

    from alembic.config import Config

    from alembic import command

    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")
    return TestClient(create_app())


def test_build_album_epb_round_trip(tmp_path: Path) -> None:
    out = tmp_path / "demo-album.epb"
    build_album_epb(
        AlbumExportInput(
            baby_name="Demo Baby",
            milestones=[
                AlbumExportMilestone(
                    title="Social smile",
                    achieved_at=date(2026, 1, 10),
                    photo_paths=[],
                    photo_bytes=[],
                ),
                AlbumExportMilestone(
                    title="Rolls over",
                    achieved_at=date(2026, 2, 1),
                    photo_paths=[],
                    photo_bytes=[],
                ),
            ],
        ),
        out,
    )
    assert out.is_file()
    assert out.stat().st_size > 10_000
    verify_epb(out)

    with ZipFile(out, "r") as zf:
        names = set(zf.namelist())
        assert "project.dat" in names
        assert any(n.endswith(".image") for n in names)
        assert any(n.endswith(".cac") for n in names)
        project = zf.read("project.dat", pwd=DEFAULT_PASSWORD)
    assert b"productstr=tummytime\r\n" in project
    assert b"data={home}\\" in project
    # Every home-media stem referenced in INI must exist as .image/.cac/.flt
    # (dangling refs break Lupa File → Open).
    import re

    stems = re.findall(rb"data=\{home\}\\([0-9a-f]+)", project)
    assert stems
    for stem in stems:
        s = stem.decode("ascii")
        assert f"{s}.image" in names
        assert f"{s}.cac" in names
        assert f"{s}.flt" in names
    # Template lab stem must not linger after cover replace.
    assert b"896c8911c485ae463a58d77641792362" not in project


def test_export_album_epb_endpoint(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "lupa-parent@example.com",
            "password": "password1234",
            "display_name": "Lupa Parent",
            "family_name": "Lupa Family",
        },
    )
    assert reg.status_code == 200, reg.text

    baby = client.post(
        "/api/babies",
        json={
            "name": "Demo Baby",
            "birth_date": date.today().isoformat(),
            "sex": "other",
        },
    )
    assert baby.status_code == 200, baby.text
    baby_id = baby.json()["id"]

    created = client.post(
        f"/api/babies/{baby_id}/milestones",
        json={
            "title": "Social smile",
            "achieved_at": date.today().isoformat(),
            "notes": "demo:export",
        },
    )
    assert created.status_code == 200, created.text

    res = client.get(f"/api/babies/{baby_id}/album/export.epb")
    assert res.status_code == 200, res.text
    assert "epb" in (res.headers.get("content-disposition") or "").lower()
    out = tmp_path / "api-export.epb"
    out.write_bytes(res.content)
    verify_epb(out)

"""Lupa `.epb` album export — Open-path ZipCrypto pack."""

import re
from datetime import date
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

from tests.helpers import ApiTestCase
from tummytime.lupa.export import AlbumExportInput, AlbumExportMilestone, build_album_epb
from tummytime.lupa.zip_crypto import DEFAULT_PASSWORD, verify_epb


class TestLupaExport(ApiTestCase):
    def test_build_album_epb_round_trip(self, tmp_path: Path) -> None:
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
        assert out.stat().st_size > 10000
        verify_epb(out)
        with ZipFile(out, "r") as zf:
            names = set(zf.namelist())
            assert "project.dat" in names
            assert any(n.endswith(".image") for n in names)
            assert any(n.endswith(".cac") for n in names)
            project = zf.read("project.dat", pwd=DEFAULT_PASSWORD)
        assert b"productstr=tummytime\r\n" in project
        assert b"data={home}\\" in project
        stems = re.findall(b"data=\\{home\\}\\\\([0-9a-f]+)", project)
        assert stems
        for stem in stems:
            s = stem.decode("ascii")
            assert f"{s}.image" in names
            assert f"{s}.cac" in names
            assert f"{s}.flt" in names
        assert b"896c8911c485ae463a58d77641792362" not in project

    def test_export_album_epb_endpoint(self, tmp_path, monkeypatch) -> None:
        client, _user, baby_id = self.boot_registered_with_baby(
            tmp_path,
            monkeypatch,
            email="lupa-parent@example.com",
            display_name="Lupa Parent",
            family_name="Lupa Family",
            sex="other",
        )
        created = client.post(
            f"/api/babies/{baby_id}/milestones",
            json={
                "title": "Social smile",
                "achieved_at": date.today().isoformat(),
                "notes": "demo:export",
            },
        )
        assert created.status_code == 200, created.text

        def _fake_build(album: AlbumExportInput, out_path: Path | str) -> Path:
            path = Path(out_path)
            assert album.baby_name == "Demo Baby"
            assert len(album.milestones) == 1
            assert album.milestones[0].title == "Social smile"
            path.write_bytes(b"EPB-FAKE-PACK")
            return path

        with patch("tummytime.api.growth_routes.build_album_epb", side_effect=_fake_build):
            res = client.get(f"/api/babies/{baby_id}/album/export.epb")
        assert res.status_code == 200, res.text
        assert "epb" in (res.headers.get("content-disposition") or "").lower()
        assert res.content == b"EPB-FAKE-PACK"

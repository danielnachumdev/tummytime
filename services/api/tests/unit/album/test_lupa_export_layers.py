"""Lupa `.epb` album export — Authn / Authz / Api layers."""

from __future__ import annotations

import re
from datetime import date
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

from tests.unit.album.base import AlbumTestCase
from tummytime.integrations.lupa.epb.album_input import AlbumExportInput, AlbumExportMilestone
from tummytime.integrations.lupa.epb.epb_builder import LupaEpbBuilder
from tummytime.integrations.lupa.epb.zip_crypto.epb_archive import LupaEpbArchive
from tummytime.integrations.lupa.epb.zip_crypto.passwords import DEFAULT_PASSWORD


class TestLupaExportAuthn(AlbumTestCase):
    def test_export_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/album/export.epb")


class TestLupaExportAuthz(AlbumTestCase):
    def test_other_family_not_found(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="epb-a@example.com",
            family_name="Epb A",
            display_name="Epb Parent A",
            baby_name="Epb Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            with self.other_family(email="epb-b@example.com"):
                self.assert_not_found(self.http, "GET", f"/api/v1/babies/{baby_a}/album/export.epb")

    def test_agent_care_cannot_export(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_care")
            self.assert_forbidden(bearer, "GET", f"/api/v1/babies/{baby_id}/album/export.epb")


class TestLupaExportApi(AlbumTestCase):
    def test_build_album_epb_round_trip(self, tmp_path: Path) -> None:
        out = tmp_path / "demo-album.epb"
        LupaEpbBuilder().build(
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
        LupaEpbArchive().verify(out)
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
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="lupa-parent@example.com",
            display_name="Lupa Parent",
            family_name="Lupa Family",
            sex="other",
        ) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.create_milestone(
                baby_id, title="Social smile", achieved_at=date.today(), notes="demo:export"
            )

            def _fake_build(
                self: LupaEpbBuilder, album: AlbumExportInput, out_path: Path | str
            ) -> Path:
                path = Path(out_path)
                assert album.baby_name == "Demo Baby"
                assert len(album.milestones) == 1
                assert album.milestones[0].title == "Social smile"
                path.write_bytes(b"EPB-FAKE-PACK")
                return path

            with patch(
                "tummytime.integrations.lupa.epb.epb_builder.LupaEpbBuilder.build",
                autospec=True,
                side_effect=_fake_build,
            ):
                res = self.http.get(f"/api/v1/babies/{baby_id}/album/export.epb")
            assert "epb" in (res.headers.get("content-disposition") or "").lower()
            assert res.raw.content == b"EPB-FAKE-PACK"

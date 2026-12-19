"""Milestone create/update/delete — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import date
from pathlib import Path

from tests.unit.babies.base import BabiesTestCase
from tummytime.db.models import Milestone
from tummytime.schemas import ErrorBody, MilestoneCreate, MilestoneOut, StatusOkOut


class TestMilestoneDb(BabiesTestCase):
    def test_create_persists_title_and_baby(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_milestone(
                baby_id, title="First smile", achieved_at="2026-03-01", notes="at home"
            ).id
            row = self.assert_row_exists(Milestone, id=mid)
            self.assert_columns(row, title="First smile", baby_id=baby_id, notes="at home")
            self.assert_row_count(Milestone, 1, baby_id=baby_id)

    def test_update_persists_columns(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_milestone(baby_id, title="First smile", achieved_at="2026-03-01").id
            self.http.patch(
                f"/api/v1/babies/{baby_id}/milestones/{mid}",
                json={"title": "First big smile", "notes": "at grandma"},
            )
            row = self.assert_row_exists(Milestone, id=mid)
            self.assert_columns(row, title="First big smile", notes="at grandma")

    def test_delete_removes_row(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_milestone(baby_id, title="Rolls over", achieved_at="2026-04-01").id
            self.http.delete(f"/api/v1/babies/{baby_id}/milestones/{mid}")
            self.assert_row_absent(Milestone, id=mid)
            self.assert_row_count(Milestone, 0, baby_id=baby_id)


class TestMilestoneAuthn(BabiesTestCase):
    def test_list_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/milestones")

    def test_create_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth(
            "POST",
            "/api/v1/babies/1/milestones",
            json={"title": "x", "achieved_at": "2026-01-01"},
        )

    def test_update_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("PATCH", "/api/v1/babies/1/milestones/1", json={"title": "x"})

    def test_delete_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("DELETE", "/api/v1/babies/1/milestones/1")


class TestMilestoneAuthz(BabiesTestCase):
    def test_other_family_baby_not_found(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="a@example.com",
            family_name="Family A",
            display_name="Parent A",
            baby_name="Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            mid = self.create_milestone(baby_a, title="Sits up", achieved_at="2026-06-01").id
            with self.other_family() as baby_b:
                self.assert_not_found(
                    self.http,
                    "POST",
                    f"/api/v1/babies/{baby_a}/milestones",
                    json={"title": "Hijack", "achieved_at": "2026-06-02"},
                )
                self.assert_not_found(
                    self.http,
                    "PATCH",
                    f"/api/v1/babies/{baby_a}/milestones/{mid}",
                    json={"title": "Hijacked"},
                )
                self.assert_not_found(
                    self.http, "DELETE", f"/api/v1/babies/{baby_a}/milestones/{mid}"
                )
                self.assert_not_found(
                    self.http,
                    "PATCH",
                    f"/api/v1/babies/{baby_b}/milestones/{mid}",
                    json={"title": "Hijacked"},
                )
            self.assert_row_exists(Milestone, id=mid, title="Sits up")

    def test_agent_readonly_cannot_create(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(
                bearer,
                "POST",
                f"/api/v1/babies/{baby_id}/milestones",
                json={"title": "Nope", "achieved_at": "2026-01-01"},
            )
            self.assert_row_count(Milestone, 0, baby_id=baby_id)

    def test_agent_care_cannot_write_milestones(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_milestone(baby_id, title="Wave", achieved_at="2026-01-01").id
            bearer = self.as_bearer_role("agent_care")
            self.assert_forbidden(
                bearer,
                "PATCH",
                f"/api/v1/babies/{baby_id}/milestones/{mid}",
                json={"title": "Nope"},
            )
            self.assert_columns(self.assert_row_exists(Milestone, id=mid), title="Wave")

    def test_agent_worker_can_create(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_worker")
            body = bearer.post(
                f"/api/v1/babies/{baby_id}/milestones",
                json={"title": "Worker smile", "achieved_at": "2026-02-01"},
            ).json()
            self.assert_row_exists(Milestone, id=body["id"], title="Worker smile")


class TestMilestoneApi(BabiesTestCase):
    """Behavioral edge cases (validation, album layout, media file cleanup, kinds)."""

    def test_update_and_delete_milestone(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_milestone(
                baby_id, title="First smile", achieved_at="2026-03-01", notes="at home"
            ).id
            body = self.http.patch(
                f"/api/v1/babies/{baby_id}/milestones/{mid}",
                json={
                    "title": "First big smile",
                    "achieved_at": "2026-03-05",
                    "notes": "at grandma",
                },
            ).parse(MilestoneOut)
            assert body.title == "First big smile"
            assert body.achieved_at is not None
            assert body.achieved_at.isoformat() == "2026-03-05"
            assert body.notes == "at grandma"
            cleared = self.http.patch(
                f"/api/v1/babies/{baby_id}/milestones/{mid}", json={"notes": None}
            ).parse(MilestoneOut)
            assert cleared.notes is None
            assert cleared.title == "First big smile"
            listed = self.http.get(f"/api/v1/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            assert len(listed) == 1
            assert listed[0].title == "First big smile"
            deleted = self.http.delete(f"/api/v1/babies/{baby_id}/milestones/{mid}").parse(
                StatusOkOut
            )
            assert deleted.status == "ok"
            after = self.http.get(f"/api/v1/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            assert after == []
            self.http.delete(f"/api/v1/babies/{baby_id}/milestones/{mid}", expect_status=404)

    def test_update_milestone_rejects_blank_title(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_milestone(baby_id, title="Rolls over", achieved_at="2026-04-01").id
            bad = self.http.patch(
                f"/api/v1/babies/{baby_id}/milestones/{mid}",
                json={"title": "   "},
                expect_status=400,
            )
            assert "Title" in str(bad.parse(ErrorBody).detail)

    def test_update_milestone_album_layout(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_milestone(baby_id, title="Album page", achieved_at="2026-04-01").id
            listed = self.http.get(f"/api/v1/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            assert listed[0].album_layout is None
            set_layout = self.http.patch(
                f"/api/v1/babies/{baby_id}/milestones/{mid}",
                json={"album_layout": "pairV"},
            ).parse(MilestoneOut)
            assert set_layout.album_layout == "pairV"
            cleared = self.http.patch(
                f"/api/v1/babies/{baby_id}/milestones/{mid}",
                json={"album_layout": None},
            ).parse(MilestoneOut)
            assert cleared.album_layout is None
            bad = self.http.patch(
                f"/api/v1/babies/{baby_id}/milestones/{mid}",
                json={"album_layout": "not-a-layout"},
                expect_status=400,
            )
            assert "layout" in str(bad.parse(ErrorBody).detail).lower()

    def test_delete_milestone_removes_media_files(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            media_root = Path(tmp_path / "media")
            mid = self.create_milestone(baby_id, title="First steps", achieved_at="2026-05-01").id
            media = self.upload_milestone_media(baby_id, mid, filename="steps.png")
            content_url = media.content_url
            listed = self.http.get(f"/api/v1/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            assert len(listed[0].media) == 1
            files_before = list(media_root.rglob("*"))
            assert any(p.is_file() for p in files_before)
            self.http.delete(f"/api/v1/babies/{baby_id}/milestones/{mid}")
            after = self.http.get(f"/api/v1/babies/{baby_id}/milestones").parse_list(MilestoneOut)
            assert after == []
            self.http.get(content_url, expect_status=404)
            assert not any(p.is_file() for p in media_root.rglob("*"))

    def test_create_memory_from_catalog(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            row = self.http.post(
                f"/api/v1/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="My first photo",
                    catalog_key="first_photo",
                    achieved_at=date(2026, 1, 2),
                ),
            ).parse(MilestoneOut)
            assert row.kind == "memory"
            assert row.catalog_key == "first_photo"
            assert row.title == "My first photo"

    def test_create_custom_memory_with_kind(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            row = self.http.post(
                f"/api/v1/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="Meeting cousin Alex",
                    kind="memory",
                    achieved_at=date(2026, 1, 5),
                    notes="demo note",
                ),
            ).parse(MilestoneOut)
            assert row.kind == "memory"
            assert row.catalog_key is None
            assert row.title == "Meeting cousin Alex"

    def test_list_filter_by_kind(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(
                f"/api/v1/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="Social smile",
                    catalog_key="smiles",
                    achieved_at=date(2026, 1, 10),
                ),
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="Kiss from parent",
                    catalog_key="kiss_from_mom",
                    achieved_at=date(2026, 1, 3),
                ),
            )
            all_rows = self.http.get(f"/api/v1/babies/{baby_id}/milestones").parse_list(
                MilestoneOut
            )
            memories = self.http.get(
                f"/api/v1/babies/{baby_id}/milestones", params={"kind": "memory"}
            ).parse_list(MilestoneOut)
            developmental = self.http.get(
                f"/api/v1/babies/{baby_id}/milestones", params={"kind": "developmental"}
            ).parse_list(MilestoneOut)
            assert len(all_rows) >= 2
            assert all(r.kind == "memory" for r in memories)
            assert all(r.kind == "developmental" for r in developmental)
            assert {r.catalog_key for r in memories} == {"kiss_from_mom"}
            assert {r.catalog_key for r in developmental} == {"smiles"}

    def test_kind_catalog_mismatch_rejected(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(
                f"/api/v1/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    title="My first photo",
                    catalog_key="first_photo",
                    kind="developmental",
                ),
                expect_status=400,
            )

    def test_default_kind_is_developmental(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            row = self.create_milestone(baby_id, title="Custom first", achieved_at="2026-01-01")
            assert row.kind == "developmental"

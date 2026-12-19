"""Build a backup-shaped Classic Plus `.epb` from album page images."""

from datetime import UTC, date, datetime
from pathlib import Path

from PIL import Image

from .album_input import AlbumExportInput, AlbumExportMilestone
from .media_packer import LupaMediaPacker
from .page_renderer import LupaPageRenderer
from .project_ini import LupaProjectIni
from .zip_crypto.epb_archive import LupaEpbArchive

# Cover = page 0; interiors in the Classic Plus template start at 3.
_INTERIOR_PAGES = list(range(3, 43))


class LupaEpbBuilder:
    """Render album pages into a self-contained backup-shaped `.epb`."""

    def __init__(self) -> None:
        self._pages = LupaPageRenderer()
        self._media = LupaMediaPacker()
        self._project = LupaProjectIni()
        self._archive = LupaEpbArchive()

    def build(self, album: AlbumExportInput, out_path: Path | str) -> Path:
        out_path = Path(out_path)
        page_images = self._render_pages(album)
        page_ids = self._page_ids(len(page_images))
        project, media_members = self._pack_pages(page_images, page_ids)
        members = [("project.dat", project), *self._project.thumb_members(), *media_members]
        comment = self._archive.build_backup_comment(
            productstr="tummytime",
            pages=40,
            comment=f"tummytime album export {datetime.now(UTC).date().isoformat()}",
        )
        self._archive.create(members, out_path, zip_comment=comment)
        return out_path

    def _render_pages(self, album: AlbumExportInput) -> list[tuple[str, Image.Image]]:
        first, last = self._date_span(album.milestones)
        cover = self._pages.render_cover(
            baby_name=album.baby_name,
            avatar_path=album.avatar_path,
            avatar_bytes=album.avatar_bytes,
            milestone_count=len(album.milestones),
            first_date=first,
            last_date=last,
        )
        pages: list[tuple[str, Image.Image]] = [("cover", cover)]
        for index, milestone in enumerate(album.milestones):
            pages.append((f"milestone-{index + 1}", self._render_milestone(milestone, index)))
        return pages

    def _render_milestone(self, milestone: AlbumExportMilestone, tone: int) -> Image.Image:
        return self._pages.render_milestone_page(
            title=milestone.title,
            achieved_at=milestone.achieved_at,
            photo_paths=milestone.photo_paths,
            photo_bytes=milestone.photo_bytes,
            tone=tone,
        )

    def _pack_pages(
        self, page_images: list[tuple[str, Image.Image]], page_ids: list[int]
    ) -> tuple[bytes, list[tuple[str, bytes]]]:
        project = self._stamped_project()
        media_members: list[tuple[str, bytes]] = []
        for page_id, (label, image) in zip(page_ids, page_images, strict=True):
            packed = self._media.pack(image)
            media_members.extend(self._media_members(packed))
            project = self._project.patch_img_section(
                project,
                page_id=page_id,
                stem=packed.stem,
                cache=packed.cache,
                cachehash=packed.cachehash,
                source_name=f"{label}.png",
            )
        return project, media_members

    def _stamped_project(self) -> bytes:
        project = self._project.template()
        started = datetime.now().strftime("%d.%m.%Y %H:%M")
        project = self._project.set_common_field(project, "productstr", "tummytime")
        project = self._project.set_common_field(project, "createdwith", "lupa 3.0.30")
        return self._project.set_common_field(project, "projectstarted", started)

    @staticmethod
    def _media_members(packed) -> list[tuple[str, bytes]]:
        return [
            (f"{packed.stem}.image", packed.image),
            (f"{packed.stem}.cac", packed.cac),
            (f"{packed.stem}.flt", packed.flt),
        ]

    @staticmethod
    def _page_ids(page_count: int) -> list[int]:
        page_ids = [0] + _INTERIOR_PAGES[: max(0, page_count - 1)]
        if len(page_ids) < page_count:
            raise ValueError(
                f"album has {page_count} pages; Classic Plus template supports "
                f"{1 + len(_INTERIOR_PAGES)}"
            )
        return page_ids

    @staticmethod
    def _date_span(
        milestones: list[AlbumExportMilestone],
    ) -> tuple[date | None, date | None]:
        first = None
        last = None
        for milestone in milestones:
            day = LupaEpbBuilder._as_date(milestone.achieved_at)
            if day is None:
                continue
            first = day if first is None or day < first else first
            last = day if last is None or day > last else last
        return first, last

    @staticmethod
    def _as_date(value: datetime | date | None) -> date | None:
        if isinstance(value, datetime):
            return value.date()
        return value

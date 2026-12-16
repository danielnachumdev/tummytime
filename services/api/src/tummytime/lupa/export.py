"""Build a backup-shaped Classic Plus `.epb` from album page images."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import UTC, date, datetime
from pathlib import Path

from PIL import Image

from tummytime.lupa.media import pack_media
from tummytime.lupa.pages import render_cover, render_milestone_page
from tummytime.lupa.zip_crypto import build_backup_zip_comment, create_epb

_TEMPLATES = Path(__file__).resolve().parent / "templates"
_PROJECT_TEMPLATE = (_TEMPLATES / "project.dat").read_bytes()

# Cover = page 0; interiors in the Classic Plus template start at 3.
_INTERIOR_PAGES = list(range(3, 43))


@dataclass(frozen=True)
class AlbumExportMilestone:
    title: str
    achieved_at: datetime | date | None
    photo_paths: list[Path]
    photo_bytes: list[bytes]


@dataclass(frozen=True)
class AlbumExportInput:
    baby_name: str
    milestones: list[AlbumExportMilestone]
    avatar_path: Path | None = None
    avatar_bytes: bytes | None = None


def _set_common_field(project: bytes, key: str, value: str) -> bytes:
    pattern = re.compile(rf"(?m)^{re.escape(key)}=.*$".encode())
    replacement = f"{key}={value}".encode()
    if pattern.search(project):
        return pattern.sub(replacement, project, count=1)
    # Insert after [common] block start.
    marker = b"[common]\r\n"
    idx = project.find(marker)
    if idx < 0:
        return project + b"\r\n" + replacement + b"\r\n"
    at = idx + len(marker)
    return project[:at] + replacement + b"\r\n" + project[at:]


def _patch_img_section(
    project: bytes,
    *,
    page_id: int,
    stem: str,
    cache: str,
    cachehash: str,
    source_name: str,
) -> bytes:
    """Attach media refs to the first suitable img object on ``page_id``."""
    text = project.decode("utf-8", errors="surrogateescape")
    section_re = re.compile(
        rf"\[{page_id};img;([0-9a-f]+)\](.*?)(?=\r?\n\[|\Z)",
        re.DOTALL,
    )
    target = None
    for match in section_re.finditer(text):
        body = match.group(2)
        # Prefer an existing home-data slot (cover), else first empty image frame.
        if "data={home}\\" in body or "data={home}\\" in body:
            target = match
            break
        if "data=" not in body:
            target = match
            break
    if target is None:
        raise ValueError(f"no image slot on Lupa page {page_id}")

    old_stem = target.group(1)
    body = target.group(2)
    # Drop prior media keys so we can rewrite cleanly.
    body = re.sub(r"\r?\ndata=\{home\}\\[0-9a-f]+", "", body)
    body = re.sub(r"\r?\nsource=.*", "", body)
    body = re.sub(r"\r?\ncachehash=.*", "", body)
    body = re.sub(r"\r?\ncache=.*", "", body)
    body = body.rstrip("\r\n")
    body += (
        f"\r\ndata={{home}}\\{stem}"
        f"\r\nsource=tummytime\\{source_name}"
        f"\r\ncachehash={cachehash}"
        f"\r\ncache={cache}\r\n"
    )
    new_header = f"[{page_id};img;{stem}]"
    old_block = target.group(0)
    # Keep object id as stem so section name matches data path (lab does this).
    new_block = new_header + body
    if old_stem != stem:
        text = text.replace(old_block, new_block, 1)
    else:
        text = text.replace(old_block, new_block, 1)
    return text.encode("utf-8", errors="surrogateescape")


def _thumb_members() -> list[tuple[str, bytes]]:
    members: list[tuple[str, bytes]] = []
    for i in range(22):
        path = _TEMPLATES / f"{i}.bmp"
        members.append((f"{i}.bmp", path.read_bytes()))
    return members


def build_album_epb(album: AlbumExportInput, out_path: Path | str) -> Path:
    """Render album pages into a self-contained backup-shaped `.epb`."""
    out_path = Path(out_path)
    milestones = album.milestones
    first = None
    last = None
    for m in milestones:
        d = m.achieved_at.date() if isinstance(m.achieved_at, datetime) else m.achieved_at
        if d is None:
            continue
        first = d if first is None or d < first else first
        last = d if last is None or d > last else last

    cover_im = render_cover(
        baby_name=album.baby_name,
        avatar_path=album.avatar_path,
        avatar_bytes=album.avatar_bytes,
        milestone_count=len(milestones),
        first_date=first,
        last_date=last,
    )
    page_images: list[tuple[str, Image.Image]] = [("cover", cover_im)]
    for idx, m in enumerate(milestones):
        page_images.append(
            (
                f"milestone-{idx + 1}",
                render_milestone_page(
                    title=m.title,
                    achieved_at=m.achieved_at,
                    photo_paths=m.photo_paths,
                    photo_bytes=m.photo_bytes,
                    tone=idx,
                ),
            )
        )

    # Cover → page 0; each milestone → next interior page (template has ~40).
    page_ids = [0] + _INTERIOR_PAGES[: max(0, len(page_images) - 1)]
    if len(page_ids) < len(page_images):
        raise ValueError(
            f"album has {len(page_images)} pages; Classic Plus template supports "
            f"{1 + len(_INTERIOR_PAGES)}"
        )

    project = _PROJECT_TEMPLATE
    started = datetime.now().strftime("%d.%m.%Y %H:%M")
    project = _set_common_field(project, "productstr", "tummytime")
    project = _set_common_field(project, "createdwith", "lupa 3.0.30")
    project = _set_common_field(project, "projectstarted", started)

    media_members: list[tuple[str, bytes]] = []
    for page_id, (label, im) in zip(page_ids, page_images, strict=True):
        packed = pack_media(im)
        media_members.extend(
            [
                (f"{packed.stem}.image", packed.image),
                (f"{packed.stem}.cac", packed.cac),
                (f"{packed.stem}.flt", packed.flt),
            ]
        )
        project = _patch_img_section(
            project,
            page_id=page_id,
            stem=packed.stem,
            cache=packed.cache,
            cachehash=packed.cachehash,
            source_name=f"{label}.png",
        )

    members: list[tuple[str, bytes]] = [("project.dat", project), *_thumb_members(), *media_members]
    comment = build_backup_zip_comment(
        productstr="tummytime",
        pages=40,
        comment=f"tummytime album export {datetime.now(UTC).date().isoformat()}",
    )
    create_epb(members, out_path, zip_comment=comment)
    return out_path

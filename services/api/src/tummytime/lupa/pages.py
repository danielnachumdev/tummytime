"""Rasterize tummytime album pages for Classic Plus image slots."""

from __future__ import annotations

from datetime import date, datetime
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

# Cover frame in lab template: 170×220 project units → portrait ~4:5.
COVER_SLOT = (850, 1100)
# Interior frame: 193×235 ≈ same aspect.
PAGE_SLOT = (965, 1175)

_PALETTE = [
    (244, 162, 97),
    (42, 157, 143),
    (231, 111, 81),
    (38, 70, 83),
    (233, 196, 106),
    (69, 123, 157),
]


def _font(size: int) -> ImageFont.ImageFont:
    for name in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/TTF/DejaVuSans.ttf",
    ):
        if Path(name).is_file():
            return ImageFont.truetype(name, size=size)
    return ImageFont.load_default()


def _load(path: Path | None) -> Image.Image | None:
    if path is None or not path.is_file():
        return None
    try:
        with Image.open(path) as im:
            return im.convert("RGB")
    except OSError:
        return None


def _load_bytes(data: bytes | None) -> Image.Image | None:
    if not data:
        return None
    try:
        with Image.open(BytesIO(data)) as im:
            return im.convert("RGB")
    except OSError:
        return None


def _placeholder(size: tuple[int, int], label: str, tone: int = 0) -> Image.Image:
    w, h = size
    color = _PALETTE[tone % len(_PALETTE)]
    im = Image.new("RGB", size, color)
    draw = ImageDraw.Draw(im)
    font = _font(max(28, w // 14))
    bbox = draw.textbbox((0, 0), label, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((w - tw) / 2, (h - th) / 2), label, fill=(255, 255, 255), font=font)
    return im


def _fit(im: Image.Image, size: tuple[int, int]) -> Image.Image:
    tw, th = size
    sw, sh = im.size
    target = tw / th
    src = sw / sh
    if src > target:
        nw = round(sh * target)
        left = (sw - nw) // 2
        im = im.crop((left, 0, left + nw, sh))
    else:
        nh = round(sw / target)
        top = (sh - nh) // 2
        im = im.crop((0, top, sw, top + nh))
    return im.resize(size, Image.Resampling.LANCZOS)


def _banner(base: Image.Image, title: str, subtitle: str | None = None) -> Image.Image:
    im = base.copy()
    draw = ImageDraw.Draw(im, "RGBA")
    w, h = im.size
    band = int(h * 0.22)
    draw.rectangle((0, h - band, w, h), fill=(20, 20, 24, 180))
    title_font = _font(max(26, w // 16))
    sub_font = _font(max(18, w // 24))
    y = h - band + 16
    draw.text((24, y), title[:48], fill=(255, 255, 255, 255), font=title_font)
    if subtitle:
        draw.text((24, y + 40), subtitle[:60], fill=(230, 230, 235, 255), font=sub_font)
    return im.convert("RGB")


def render_cover(
    *,
    baby_name: str,
    avatar_path: Path | None = None,
    avatar_bytes: bytes | None = None,
    milestone_count: int = 0,
    first_date: date | None = None,
    last_date: date | None = None,
) -> Image.Image:
    avatar = _load(avatar_path) or _load_bytes(avatar_bytes)
    if avatar is None:
        base = _placeholder(COVER_SLOT, baby_name[:18] or "Album", tone=1)
    else:
        base = _fit(avatar, COVER_SLOT)
    range_txt = ""
    if first_date and last_date:
        range_txt = f"{first_date.isoformat()} – {last_date.isoformat()}"
    elif first_date:
        range_txt = first_date.isoformat()
    sub = f"{milestone_count} milestones" + (f" · {range_txt}" if range_txt else "")
    return _banner(base, baby_name, sub)


def render_milestone_page(
    *,
    title: str,
    achieved_at: datetime | date | None,
    photo_paths: list[Path] | None = None,
    photo_bytes: list[bytes] | None = None,
    tone: int = 0,
) -> Image.Image:
    images: list[Image.Image] = []
    for p in photo_paths or []:
        im = _load(p)
        if im is not None:
            images.append(im)
    for data in photo_bytes or []:
        im = _load_bytes(data)
        if im is not None:
            images.append(im)

    if not images:
        base = _placeholder(PAGE_SLOT, title[:24] or "Milestone", tone=tone)
    elif len(images) == 1:
        base = _fit(images[0], PAGE_SLOT)
    elif len(images) == 2:
        w, h = PAGE_SLOT
        base = Image.new("RGB", PAGE_SLOT, (245, 245, 248))
        half = w // 2
        base.paste(_fit(images[0], (half, h)), (0, 0))
        base.paste(_fit(images[1], (w - half, h)), (half, 0))
    else:
        w, h = PAGE_SLOT
        base = Image.new("RGB", PAGE_SLOT, (245, 245, 248))
        cells = images[:4]
        cols = 2
        rows = 2 if len(cells) > 2 else 1
        cw, ch = w // cols, h // rows
        for i, cell in enumerate(cells):
            x = (i % cols) * cw
            y = (i // cols) * ch
            base.paste(_fit(cell, (cw, ch)), (x, y))

    when = ""
    if isinstance(achieved_at, datetime):
        when = achieved_at.date().isoformat()
    elif isinstance(achieved_at, date):
        when = achieved_at.isoformat()
    return _banner(base, title, when or None)

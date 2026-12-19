"""Rasterize tummytime album pages for Classic Plus image slots."""

from datetime import date, datetime
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

COVER_SLOT = (850, 1100)
PAGE_SLOT = (965, 1175)

_PALETTE = [
    (244, 162, 97),
    (42, 157, 143),
    (231, 111, 81),
    (38, 70, 83),
    (233, 196, 106),
    (69, 123, 157),
]


class LupaPageRenderer:
    """Cover and milestone page rasters sized to the Classic Plus template."""

    def render_cover(
        self,
        *,
        baby_name: str,
        avatar_path: Path | None = None,
        avatar_bytes: bytes | None = None,
        milestone_count: int = 0,
        first_date: date | None = None,
        last_date: date | None = None,
    ) -> Image.Image:
        avatar = self._load(avatar_path) or self._load_bytes(avatar_bytes)
        base = self._cover_base(avatar, baby_name)
        subtitle = self._cover_subtitle(milestone_count, first_date, last_date)
        return self._banner(base, baby_name, subtitle)

    def render_milestone_page(
        self,
        *,
        title: str,
        achieved_at: datetime | date | None,
        photo_paths: list[Path] | None = None,
        photo_bytes: list[bytes] | None = None,
        tone: int = 0,
    ) -> Image.Image:
        images = self._load_photos(photo_paths, photo_bytes)
        base = self._milestone_base(images, title, tone)
        return self._banner(base, title, self._date_text(achieved_at))

    def _cover_base(self, avatar: Image.Image | None, baby_name: str) -> Image.Image:
        if avatar is None:
            return self._placeholder(COVER_SLOT, baby_name[:18] or "Album", tone=1)
        return self._fit(avatar, COVER_SLOT)

    def _cover_subtitle(
        self,
        milestone_count: int,
        first_date: date | None,
        last_date: date | None,
    ) -> str:
        range_txt = self._range_text(first_date, last_date)
        suffix = f" · {range_txt}" if range_txt else ""
        return f"{milestone_count} milestones{suffix}"

    @staticmethod
    def _range_text(first_date: date | None, last_date: date | None) -> str:
        if first_date and last_date:
            return f"{first_date.isoformat()} – {last_date.isoformat()}"
        if first_date:
            return first_date.isoformat()
        return ""

    def _milestone_base(self, images: list[Image.Image], title: str, tone: int) -> Image.Image:
        if not images:
            return self._placeholder(PAGE_SLOT, title[:24] or "Milestone", tone=tone)
        if len(images) == 1:
            return self._fit(images[0], PAGE_SLOT)
        if len(images) == 2:
            return self._two_up(images)
        return self._grid(images)

    def _two_up(self, images: list[Image.Image]) -> Image.Image:
        width, height = PAGE_SLOT
        base = Image.new("RGB", PAGE_SLOT, (245, 245, 248))
        half = width // 2
        base.paste(self._fit(images[0], (half, height)), (0, 0))
        base.paste(self._fit(images[1], (width - half, height)), (half, 0))
        return base

    def _grid(self, images: list[Image.Image]) -> Image.Image:
        width, height = PAGE_SLOT
        base = Image.new("RGB", PAGE_SLOT, (245, 245, 248))
        cells = images[:4]
        rows = 2 if len(cells) > 2 else 1
        cell_w, cell_h = width // 2, height // rows
        for index, cell in enumerate(cells):
            origin = ((index % 2) * cell_w, (index // 2) * cell_h)
            base.paste(self._fit(cell, (cell_w, cell_h)), origin)
        return base

    def _load_photos(
        self, photo_paths: list[Path] | None, photo_bytes: list[bytes] | None
    ) -> list[Image.Image]:
        images: list[Image.Image] = []
        for path in photo_paths or []:
            loaded = self._load(path)
            if loaded is not None:
                images.append(loaded)
        for data in photo_bytes or []:
            loaded = self._load_bytes(data)
            if loaded is not None:
                images.append(loaded)
        return images

    def _font(self, size: int) -> ImageFont.ImageFont:
        for name in (
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/TTF/DejaVuSans.ttf",
        ):
            if Path(name).is_file():
                return ImageFont.truetype(name, size=size)
        return ImageFont.load_default()

    def _load(self, path: Path | None) -> Image.Image | None:
        if path is None or not path.is_file():
            return None
        try:
            with Image.open(path) as im:
                return im.convert("RGB")
        except OSError:
            return None

    def _load_bytes(self, data: bytes | None) -> Image.Image | None:
        if not data:
            return None
        try:
            with Image.open(BytesIO(data)) as im:
                return im.convert("RGB")
        except OSError:
            return None

    def _placeholder(self, size: tuple[int, int], label: str, tone: int = 0) -> Image.Image:
        width, _height = size
        image = Image.new("RGB", size, _PALETTE[tone % len(_PALETTE)])
        draw = ImageDraw.Draw(image)
        font = self._font(max(28, width // 14))
        box = draw.textbbox((0, 0), label, font=font)
        text_w, text_h = box[2] - box[0], box[3] - box[1]
        draw.text(
            ((size[0] - text_w) / 2, (size[1] - text_h) / 2),
            label,
            fill=(255, 255, 255),
            font=font,
        )
        return image

    def _fit(self, im: Image.Image, size: tuple[int, int]) -> Image.Image:
        target_w, target_h = size
        src_w, src_h = im.size
        cropped = self._crop_to_aspect(im, target_w / target_h, src_w, src_h)
        return cropped.resize(size, Image.Resampling.LANCZOS)

    @staticmethod
    def _crop_to_aspect(im: Image.Image, target: float, src_w: int, src_h: int) -> Image.Image:
        if src_w / src_h > target:
            new_w = round(src_h * target)
            left = (src_w - new_w) // 2
            return im.crop((left, 0, left + new_w, src_h))
        new_h = round(src_w / target)
        top = (src_h - new_h) // 2
        return im.crop((0, top, src_w, top + new_h))

    def _banner(self, base: Image.Image, title: str, subtitle: str | None = None) -> Image.Image:
        image = base.copy()
        draw = ImageDraw.Draw(image, "RGBA")
        width, height = image.size
        band = int(height * 0.22)
        draw.rectangle((0, height - band, width, height), fill=(20, 20, 24, 180))
        y = height - band + 16
        draw.text(
            (24, y), title[:48], fill=(255, 255, 255, 255), font=self._font(max(26, width // 16))
        )
        if subtitle:
            draw.text(
                (24, y + 40),
                subtitle[:60],
                fill=(230, 230, 235, 255),
                font=self._font(max(18, width // 24)),
            )
        return image.convert("RGB")

    @staticmethod
    def _date_text(achieved_at: datetime | date | None) -> str | None:
        if isinstance(achieved_at, datetime):
            return achieved_at.date().isoformat()
        if isinstance(achieved_at, date):
            return achieved_at.isoformat()
        return None

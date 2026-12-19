"""Pick Lupa finish_album format, density, and theme from tool payloads."""

from typing import Any

from .tool_payload import LupaToolPayload


class LupaFormatPicker:
    """Prefer Classic Plus cover/density whose imageMin..imageMax fits the photo count."""

    def __init__(self, payload: LupaToolPayload | None = None) -> None:
        self._payload = payload or LupaToolPayload()

    def pick_format(self, formats: Any, *, format_hint: str, photo_count: int) -> dict[str, Any]:
        candidates = self.format_candidates(formats)
        fitting = [row for row in candidates if self._fits(row, photo_count)]
        pool = fitting or candidates
        if not pool:
            return {}
        best = min(pool, key=lambda row: self._score(row, format_hint))
        return {
            "cover_id": best["cover_id"],
            "density": best["density"],
            "direction": best.get("direction") or "RTL",
        }

    def pick_theme(self, themes: Any) -> dict[str, Any]:
        items = self._payload.as_list(themes)
        if not items or not isinstance(items[0], dict):
            return {}
        for key in ("theme", "theme_id", "id", "name"):
            if key in items[0] and items[0][key] is not None:
                return {"theme": items[0][key]}
        return {}

    def format_candidates(self, formats: Any) -> list[dict[str, Any]]:
        rows = self._format_rows(formats)
        candidates: list[dict[str, Any]] = []
        for fmt in rows:
            if isinstance(fmt, dict):
                candidates.extend(self._rows_for_format(fmt))
        return [row for row in candidates if row.get("cover_id") and row.get("density")]

    def _format_rows(self, formats: Any) -> list[Any]:
        if isinstance(formats, dict) and "formats" in formats:
            nested = formats["formats"]
            return nested if isinstance(nested, list) else []
        return self._payload.as_list(formats)

    def _rows_for_format(self, fmt: dict[str, Any]) -> list[dict[str, Any]]:
        format_name = str(fmt.get("format") or "")
        covers = fmt.get("covers") if isinstance(fmt.get("covers"), list) else []
        if not covers and ("cover_id" in fmt or "density" in fmt):
            return [self._flat_row(fmt, format_name)]
        rows: list[dict[str, Any]] = []
        for cover in covers:
            if isinstance(cover, dict):
                rows.extend(self._rows_for_cover(cover, format_name))
        return rows

    def _rows_for_cover(self, cover: dict[str, Any], format_name: str) -> list[dict[str, Any]]:
        cover_id = cover.get("cover_id") or cover.get("cover")
        densities = cover.get("densities") if isinstance(cover.get("densities"), list) else []
        rows: list[dict[str, Any]] = []
        for density in densities:
            if isinstance(density, dict):
                rows.append(self._density_row(density, cover, cover_id, format_name))
        return rows

    @staticmethod
    def _flat_row(fmt: dict[str, Any], format_name: str) -> dict[str, Any]:
        return {
            "format": format_name,
            "cover_id": fmt.get("cover_id") or fmt.get("cover"),
            "density": fmt.get("density") or fmt.get("density_id"),
            "direction": fmt.get("direction") or fmt.get("reading_direction"),
            "image_min": fmt.get("imageMin") or fmt.get("image_min") or 0,
            "image_max": fmt.get("imageMax") or fmt.get("image_max") or 10**9,
        }

    @staticmethod
    def _density_row(
        density: dict[str, Any],
        cover: dict[str, Any],
        cover_id: Any,
        format_name: str,
    ) -> dict[str, Any]:
        return {
            "format": format_name,
            "cover_id": cover_id,
            "density": density.get("density") or density.get("density_id"),
            "direction": density.get("direction") or cover.get("direction") or "RTL",
            "image_min": density.get("imageMin") or density.get("image_min") or 0,
            "image_max": density.get("imageMax") or density.get("image_max") or 10**9,
        }

    @staticmethod
    def _fits(row: dict[str, Any], photo_count: int) -> bool:
        return (row.get("image_min") or 0) <= photo_count <= (row.get("image_max") or 10**9)

    @staticmethod
    def _score(row: dict[str, Any], format_hint: str) -> tuple[int, int, int]:
        blob = f"{row.get('format', '')} {row.get('cover_id', '')}".lower()
        classic_keys = ("classic", "קלאסי", "plus")
        hint = format_hint.lower()
        classic = 0 if (hint == "classic" and any(key in blob for key in classic_keys)) else 1
        density = str(row.get("density") or "")
        dens_rank = 0 if density == "single" else 1 if density == "magazine" else 2
        return (classic, dens_rank, row.get("image_min") or 0)

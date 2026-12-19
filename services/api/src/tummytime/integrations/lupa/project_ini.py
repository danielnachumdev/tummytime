"""Patch Classic Plus `project.dat` image slots and common INI fields."""

import re
from pathlib import Path

_TEMPLATES = Path(__file__).resolve().parent / "templates"
_PROJECT_TEMPLATE = (_TEMPLATES / "project.dat").read_bytes()


class LupaProjectIni:
    """INI mutations Lupa expects when replacing template photos."""

    def template(self) -> bytes:
        return _PROJECT_TEMPLATE

    def set_common_field(self, project: bytes, key: str, value: str) -> bytes:
        """Set a key in the INI, preserving CRLF line endings Lupa expects."""
        pattern = re.compile(rf"(?m)^{re.escape(key)}=.*?\r?\n".encode())
        replacement = f"{key}={value}\r\n".encode()
        if pattern.search(project):
            return pattern.sub(replacement, project, count=1)
        return self._insert_common(project, replacement)

    def patch_img_section(
        self,
        project: bytes,
        *,
        page_id: int,
        stem: str,
        cache: str,
        cachehash: str,
        source_name: str,
    ) -> bytes:
        """Attach media refs to a suitable img object on ``page_id``."""
        text = project.decode("utf-8", errors="surrogateescape")
        target = self._image_slot(text, page_id)
        body = self._rewrite_media_keys(target.group(2), stem, cache, cachehash, source_name)
        new_block = f"[{page_id};img;{stem}]" + body
        return text.replace(target.group(0), new_block, 1).encode("utf-8", errors="surrogateescape")

    def thumb_members(self) -> list[tuple[str, bytes]]:
        members: list[tuple[str, bytes]] = []
        for index in range(22):
            path = _TEMPLATES / f"{index}.bmp"
            members.append((f"{index}.bmp", path.read_bytes()))
        return members

    @staticmethod
    def _insert_common(project: bytes, replacement: bytes) -> bytes:
        marker = b"[common]\r\n"
        idx = project.find(marker)
        if idx < 0:
            return project + b"\r\n" + replacement
        at = idx + len(marker)
        return project[:at] + replacement + project[at:]

    def _image_slot(self, text: str, page_id: int) -> re.Match[str]:
        section_re = re.compile(
            rf"\[{page_id};img;([0-9a-f]+)\](.*?)(?=\r?\n\[|\Z)",
            re.DOTALL,
        )
        matches = list(section_re.finditer(text))
        target = next((match for match in matches if "data={home}\\" in match.group(2)), None)
        if target is None:
            target = next((match for match in matches if "data=" not in match.group(2)), None)
        if target is None:
            raise ValueError(f"no image slot on Lupa page {page_id}")
        return target

    @staticmethod
    def _rewrite_media_keys(
        body: str, stem: str, cache: str, cachehash: str, source_name: str
    ) -> str:
        body = re.sub(r"\r?\ndata=\{home\}\\[0-9a-f]+", "", body)
        body = re.sub(r"\r?\nsource=.*", "", body)
        body = re.sub(r"\r?\ncachehash=.*", "", body)
        body = re.sub(r"\r?\ncache=.*", "", body)
        body = body.rstrip("\r\n")
        return body + (
            f"\r\ndata={{home}}\\{stem}"
            f"\r\nsource=tummytime\\{source_name}"
            f"\r\ncachehash={cachehash}"
            f"\r\ncache={cache}\r\n"
        )

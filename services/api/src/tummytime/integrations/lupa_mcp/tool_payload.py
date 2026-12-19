"""Normalize MCP tool payloads from Lupa's remote server."""

import json
from typing import Any


class LupaToolPayload:
    """Unwrap tools/call results and dig string fields out of nested payloads."""

    def unwrap(self, result: Any) -> Any:
        """Normalize MCP tools/call result (often ``{content:[{type,text|json}]}``)."""
        if not isinstance(result, dict):
            return result
        content = result.get("content")
        if isinstance(content, list) and content:
            parsed = self._unwrap_content(content)
            if parsed is not None:
                return parsed
        structured = result.get("structuredContent")
        if structured is not None:
            return structured
        return result

    def dig_str(self, payload: Any, keys: tuple[str, ...]) -> str | None:
        """Best-effort extract a string field from nested MCP tool payloads."""
        if isinstance(payload, dict):
            return self._dig_dict(payload, keys)
        if isinstance(payload, list):
            return self._dig_list(payload, keys)
        return None

    def as_list(self, payload: Any) -> list[Any]:
        if isinstance(payload, list):
            return payload
        if isinstance(payload, dict):
            return self._first_list(payload)
        return []

    def album_is_closed(self, album_status: Any, album_row: Any) -> bool:
        status = self._status_value(album_status, album_row)
        if isinstance(status, str):
            upper = status.upper()
            return "CLOSED" in upper or "READY" in upper or "GENERAT" in upper
        return False

    def _unwrap_content(self, content: list[Any]) -> Any:
        texts: list[str] = []
        for part in content:
            parsed = self._content_part(part, texts)
            if parsed is not None:
                return parsed
        return self._joined_texts(texts)

    def _content_part(self, part: Any, texts: list[str]) -> Any:
        if not isinstance(part, dict):
            return None
        if part.get("type") == "text" and isinstance(part.get("text"), str):
            texts.append(part["text"])
            return None
        if "json" in part:
            return part["json"]
        return None

    @staticmethod
    def _joined_texts(texts: list[str]) -> Any:
        if len(texts) == 1:
            try:
                return json.loads(texts[0])
            except (json.JSONDecodeError, TypeError):
                return {"text": texts[0]}
        if texts:
            return {"text": "\n".join(texts)}
        return None

    def _dig_dict(self, payload: dict[str, Any], keys: tuple[str, ...]) -> str | None:
        direct = self._direct_str(payload, keys)
        if direct:
            return direct
        return self._dig_nested(payload, keys)

    @staticmethod
    def _direct_str(payload: dict[str, Any], keys: tuple[str, ...]) -> str | None:
        for key in keys:
            value = payload.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
        return None

    def _dig_nested(self, payload: dict[str, Any], keys: tuple[str, ...]) -> str | None:
        for nested_key in ("album", "data", "result"):
            nested = payload.get(nested_key)
            if isinstance(nested, str) and nested_key in keys and nested.strip():
                return nested.strip()
            found = self.dig_str(nested, keys)
            if found:
                return found
        return None

    def _dig_list(self, payload: list[Any], keys: tuple[str, ...]) -> str | None:
        for item in payload:
            found = self.dig_str(item, keys)
            if found:
                return found
        return None

    @staticmethod
    def _first_list(payload: dict[str, Any]) -> list[Any]:
        for key in ("formats", "themes", "items", "options", "data", "albums"):
            value = payload.get(key)
            if isinstance(value, list):
                return value
        return []

    @staticmethod
    def _status_value(album_status: Any, album_row: Any) -> Any:
        status = album_status
        if isinstance(album_row, dict) and album_row.get("status"):
            status = album_row.get("status")
        if isinstance(status, dict):
            return status.get("status") or status.get("text")
        return status

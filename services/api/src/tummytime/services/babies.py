import uuid
from datetime import date, datetime
from pathlib import Path

from fastapi import HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db.models import Baby, Measurement
from ..gateways.babies import BabyGateway
from ..schemas import BabyCreate, BabyOut, BabyUpdate
from ..utils.baby_age import baby_age_days
from ..utils.baby_names import BabyNames
from ..utils.measurement_time import noon_utc_on

AVATAR_MAX_BYTES = 5 * 1024 * 1024
AVATAR_CONTENT_TYPES = frozenset({"image/jpeg", "image/png", "image/webp"})
_AVATAR_CONTENT_ALIASES = {
    "image/jpg": "image/jpeg",
    "image/pjpeg": "image/jpeg",
    "image/x-png": "image/png",
}


def birth_measurement_recorded_at(birth_date: date) -> datetime:
    """Seed birth Measurement at noon UTC on the birth calendar date."""
    return noon_utc_on(birth_date)


class BabyService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = BabyGateway(db)

    def list_babies(self, family_id: int, *, on: date | None = None) -> list[BabyOut]:
        return [self.baby_out(b, on=on) for b in self._gateway.list_for_family(family_id)]

    def create_baby(self, *, family_id: int, user_id: int, body: BabyCreate) -> BabyOut:
        baby = Baby(
            family_id=family_id,
            birth_date=body.birth_date,
            sex=body.sex,
            birth_weight_kg=body.birth_weight_kg,
            birth_height_cm=body.birth_height_cm,
            birth_head_cm=body.birth_head_cm,
            notes=body.notes,
            active=True,
        )
        try:
            BabyNames.apply_create(baby, name=body.name, name_en=body.name_en, name_he=body.name_he)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        self._gateway.add(baby)
        if (
            body.birth_weight_kg is not None
            or body.birth_height_cm is not None
            or body.birth_head_cm is not None
        ):
            self._gateway.add(
                Measurement(
                    baby_id=baby.id,
                    recorded_at=birth_measurement_recorded_at(body.birth_date),
                    weight_kg=body.birth_weight_kg,
                    height_cm=body.birth_height_cm,
                    head_cm=body.birth_head_cm,
                    notes=None,
                    created_by_user_id=user_id,
                )
            )
        return self.baby_out(self._gateway.commit_refresh(baby))

    def get_baby(self, baby: Baby, *, on: date | None = None) -> BabyOut:
        return self.baby_out(baby, on=on)

    def update_baby(self, baby: Baby, body: BabyUpdate) -> BabyOut:
        if {"name", "name_en", "name_he"} & body.model_fields_set:
            try:
                BabyNames.apply_update(
                    baby,
                    name=body.name,
                    name_en=body.name_en,
                    name_he=body.name_he,
                    name_en_set="name_en" in body.model_fields_set,
                    name_he_set="name_he" in body.model_fields_set,
                )
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
        if body.birth_date is not None:
            baby.birth_date = body.birth_date
        if body.sex is not None:
            baby.sex = body.sex
        if body.birth_weight_kg is not None:
            baby.birth_weight_kg = body.birth_weight_kg
        if body.birth_height_cm is not None:
            baby.birth_height_cm = body.birth_height_cm
        if body.birth_head_cm is not None:
            baby.birth_head_cm = body.birth_head_cm
        if body.notes is not None:
            baby.notes = body.notes
        if body.active is not None:
            baby.active = body.active
        return self.baby_out(self._gateway.commit_refresh(baby))

    def upload_avatar(self, baby: Baby, file: UploadFile, data: bytes) -> BabyOut:
        if not data:
            raise HTTPException(
                status_code=400,
                detail="Empty upload; pick a JPEG, PNG, or WebP image and try again",
            )
        if len(data) > AVATAR_MAX_BYTES:
            raise HTTPException(status_code=413, detail="Avatar too large (max 5MB)")
        content_type = self._sniff_avatar_content_type(data, file.content_type or "", file.filename)
        if content_type is None:
            raise HTTPException(
                status_code=400,
                detail="Expected a JPEG, PNG, or WebP image",
            )
        self._clear_avatar_file(baby)
        key = f"{baby.family_id}/avatars/{uuid.uuid4().hex}"
        path = self._media_root() / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        baby.avatar_storage_key = key
        baby.avatar_content_type = content_type
        return self.baby_out(self._gateway.commit_refresh(baby))

    def avatar_response(self, baby: Baby) -> FileResponse:
        if not baby.avatar_storage_key:
            raise HTTPException(status_code=404, detail="Avatar not set")
        path = self._media_root() / baby.avatar_storage_key
        if not path.is_file():
            raise HTTPException(status_code=404, detail="Avatar file missing on disk")
        return FileResponse(
            path,
            media_type=baby.avatar_content_type or "application/octet-stream",
            filename=f"baby-{baby.id}-avatar",
            content_disposition_type="inline",
        )

    def delete_avatar(self, baby: Baby) -> BabyOut:
        self._clear_avatar_file(baby)
        baby.avatar_storage_key = None
        baby.avatar_content_type = None
        return self.baby_out(self._gateway.commit_refresh(baby))

    def baby_out(self, baby: Baby, *, on: date | None = None) -> BabyOut:
        return BabyOut(
            id=baby.id,
            family_id=baby.family_id,
            name=baby.name,
            name_en=baby.name_en,
            name_he=baby.name_he,
            birth_date=baby.birth_date,
            sex=baby.sex,
            birth_weight_kg=baby.birth_weight_kg,
            birth_height_cm=baby.birth_height_cm,
            birth_head_cm=baby.birth_head_cm,
            notes=baby.notes,
            active=baby.active,
            age_days=baby_age_days(baby.birth_date, on=on),
            avatar_url=self.avatar_url(baby),
        )

    @staticmethod
    def avatar_url(baby: Baby) -> str | None:
        if not baby.avatar_storage_key:
            return None
        version = baby.avatar_storage_key.rsplit("/", 1)[-1]
        return f"/api/v1/babies/{baby.id}/avatar?v={version}"

    def _media_root(self) -> Path:
        root = Path(get_settings().media_local_root)
        root.mkdir(parents=True, exist_ok=True)
        return root

    def _clear_avatar_file(self, baby: Baby) -> None:
        if not baby.avatar_storage_key:
            return
        path = self._media_root() / baby.avatar_storage_key
        if path.is_file():
            path.unlink()

    @staticmethod
    def _sniff_avatar_content_type(data: bytes, declared: str, filename: str | None) -> str | None:
        normalized = (declared or "").lower().strip().split(";", 1)[0].strip()
        normalized = _AVATAR_CONTENT_ALIASES.get(normalized, normalized)
        if normalized in AVATAR_CONTENT_TYPES:
            return normalized
        if data.startswith(b"\x89PNG\r\n\x1a\n"):
            return "image/png"
        if data.startswith(b"\xff\xd8\xff"):
            return "image/jpeg"
        if len(data) >= 12 and data.startswith(b"RIFF") and data[8:12] == b"WEBP":
            return "image/webp"
        name = (filename or "").lower()
        if name.endswith((".jpg", ".jpeg")):
            return "image/jpeg"
        if name.endswith(".png"):
            return "image/png"
        if name.endswith(".webp"):
            return "image/webp"
        return None

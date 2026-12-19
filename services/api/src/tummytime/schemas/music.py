from pydantic import BaseModel, Field


class TrackCreateExternal(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    external_url: str = Field(min_length=1)


class TrackOut(BaseModel):
    id: int
    family_id: int
    title: str
    source: str
    external_url: str | None
    content_type: str | None
    play_url: str | None

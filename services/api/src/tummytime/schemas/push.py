from pydantic import BaseModel


class PushSubscribeBody(BaseModel):
    endpoint: str
    p256dh: str
    auth: str


class PushSubscriptionOut(BaseModel):
    id: int
    endpoint: str


class VapidPublicOut(BaseModel):
    public_key: str

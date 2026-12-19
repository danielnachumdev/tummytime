from pydantic import BaseModel


class LupaStatusOut(BaseModel):
    connected: bool
    oauth_available: bool = True
    availability: str = "available"
    public_base_url: str | None = None
    connected_at: str | None = None
    updated_at: str | None = None
    expires_at: str | None = None


class LupaAuthorizeOut(BaseModel):
    authorize_url: str
    redirect_uri: str

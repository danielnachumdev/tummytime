from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from tummytime.api.tokens.api_token_service import ApiTokenService
from tummytime.auth.rbac.permissions import Permission
from tummytime.deps import AuthContext, get_db, require
from tummytime.models import ApiToken
from tummytime.schemas import ApiTokenCreate, ApiTokenCreatedOut, ApiTokenOut, RoleOut

CanManageTokens = Annotated[AuthContext, Depends(require(Permission.TOKENS_MANAGE))]

router = APIRouter(prefix="/api/tokens", tags=["tokens"])


@router.get("", response_model=list[ApiTokenOut])
def list_tokens(
    ctx: CanManageTokens,
    db: Session = Depends(get_db),
    include_revoked: bool = Query(False),
) -> list[ApiTokenOut]:
    service = ApiTokenService(db)
    tokens = service.list_for_user(ctx.user.id, include_revoked=include_revoked)
    return [_token_out(service, token) for token in tokens]


@router.get("/roles", response_model=list[RoleOut])
def list_assignable_roles(
    ctx: CanManageTokens,
    db: Session = Depends(get_db),
) -> list[RoleOut]:
    roles = ApiTokenService(db).list_assignable_roles(ctx.user.id)
    return [
        RoleOut(id=r.id, name=r.name, description=r.description) for r in roles
    ]


@router.post("", response_model=ApiTokenCreatedOut, status_code=status.HTTP_201_CREATED)
def create_token(
    body: ApiTokenCreate,
    ctx: CanManageTokens,
    db: Session = Depends(get_db),
) -> ApiTokenCreatedOut:
    service = ApiTokenService(db)
    minted = service.mint(ctx.user.id, name=body.name, role_id=body.role_id)
    base = _token_out(service, minted.record)
    return ApiTokenCreatedOut(**base.model_dump(), token=minted.raw_token)


@router.post("/{token_id}/revoke", response_model=ApiTokenOut)
def revoke_token(
    token_id: int,
    ctx: CanManageTokens,
    db: Session = Depends(get_db),
) -> ApiTokenOut:
    service = ApiTokenService(db)
    token = service.revoke(ctx.user.id, token_id)
    return _token_out(service, token)


def _token_out(service: ApiTokenService, token: ApiToken) -> ApiTokenOut:
    return ApiTokenOut(
        id=token.id,
        name=token.name,
        role_id=token.role_id,
        role_name=service.role_name(token.role_id),
        created_at=token.created_at,
        last_used_at=token.last_used_at,
        revoked_at=token.revoked_at,
    )

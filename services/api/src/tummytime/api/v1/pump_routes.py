from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.session import get_db
from ...schemas.pump import PumpSessionCreate, PumpSessionOut, PumpSessionUpdate
from ...services.pump import PumpService

router = APIRouter()


@router.get("/pump-sessions", response_model=list[PumpSessionOut])
def list_pump_sessions(
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> list[PumpSessionOut]:
    return PumpService(db).list_sessions(ctx.family_id)


@router.post("/pump-sessions", response_model=PumpSessionOut)
def create_pump_session(
    body: PumpSessionCreate,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> PumpSessionOut:
    return PumpService(db).create_session(family_id=ctx.family_id, body=body, reporter=ctx.user)


@router.patch("/pump-sessions/{session_id}", response_model=PumpSessionOut)
def update_pump_session(
    session_id: int,
    body: PumpSessionUpdate,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> PumpSessionOut:
    return PumpService(db).update_session(
        family_id=ctx.family_id, session_id=session_id, body=body, reporter=ctx.user
    )


@router.delete("/pump-sessions/{session_id}")
def delete_pump_session(
    session_id: int,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    PumpService(db).delete_session(family_id=ctx.family_id, session_id=session_id)
    return {"status": "deleted"}

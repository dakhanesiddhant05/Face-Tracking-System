from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from .. import models, schemas
from ..auth import get_current_active_user, require_admin

router = APIRouter()


@router.get("", response_model=list[schemas.SessionOut])
def list_sessions(
    session_type: schemas.SessionType | None = None,
    active_only: bool = False,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    q = db.query(models.SessionMaster).options(joinedload(models.SessionMaster.class_))
    if session_type:
        q = q.filter(models.SessionMaster.session_type == session_type)
    if active_only:
        q = q.filter(models.SessionMaster.is_active == True)  # noqa: E712
    return q.order_by(models.SessionMaster.start_time).all()


@router.get("/active-now", response_model=schemas.SessionOut | None)
def active_session_now(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    """Return the active session whose window contains the current time."""
    now = datetime.now().time()
    sessions = (
        db.query(models.SessionMaster)
        .options(joinedload(models.SessionMaster.class_))
        .filter(models.SessionMaster.is_active == True)  # noqa: E712
        .all()
    )
    for s in sessions:
        if s.start_time <= now <= s.end_time:
            return s
    return None


@router.post("", response_model=schemas.SessionOut, status_code=201)
def create_session(
    payload: schemas.SessionCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    if payload.start_time >= payload.end_time:
        raise HTTPException(
            status_code=400, detail="start_time must be before end_time"
        )
    obj = models.SessionMaster(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    db.refresh(obj, attribute_names=["class_"])
    return obj


@router.put("/{session_id}", response_model=schemas.SessionOut)
def update_session(
    session_id: int,
    payload: schemas.SessionUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    obj = (
        db.query(models.SessionMaster)
        .options(joinedload(models.SessionMaster.class_))
        .filter(models.SessionMaster.id == session_id)
        .first()
    )
    if not obj:
        raise HTTPException(status_code=404, detail="Session not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(obj, field, value)
    start = obj.start_time
    end = obj.end_time
    if start and end and start >= end:
        raise HTTPException(
            status_code=400, detail="start_time must be before end_time"
        )
    db.commit()
    db.refresh(obj)
    db.refresh(obj, attribute_names=["class_"])
    return obj


@router.delete("/{session_id}", status_code=204)
def delete_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    obj = db.query(models.SessionMaster).filter(models.SessionMaster.id == session_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Session not found")
    db.delete(obj)
    db.commit()

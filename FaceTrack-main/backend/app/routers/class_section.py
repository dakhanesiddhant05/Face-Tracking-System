from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from ..database import get_db
from .. import models, schemas
from ..auth import get_current_active_user, require_admin

router = APIRouter()


# ── Classes ──────────────────────────────────────────────────────────────────

@router.get("/classes", response_model=list[schemas.ClassWithSections])
def list_classes(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return db.query(models.ClassMaster).order_by(models.ClassMaster.name).all()


@router.post("/classes", response_model=schemas.ClassOut, status_code=201)
def create_class(
    payload: schemas.ClassCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    obj = models.ClassMaster(name=payload.name.strip())
    db.add(obj)
    try:
        db.commit()
        db.refresh(obj)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Class name already exists")
    return obj


@router.put("/classes/{class_id}", response_model=schemas.ClassOut)
def update_class(
    class_id: int,
    payload: schemas.ClassCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    obj = db.query(models.ClassMaster).filter(models.ClassMaster.id == class_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Class not found")
    obj.name = payload.name.strip()
    try:
        db.commit()
        db.refresh(obj)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Class name already exists")
    return obj


@router.delete("/classes/{class_id}", status_code=204)
def delete_class(
    class_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    obj = db.query(models.ClassMaster).filter(models.ClassMaster.id == class_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Class not found")
    db.delete(obj)
    db.commit()


# ── Sections ─────────────────────────────────────────────────────────────────

@router.get("/classes/{class_id}/sections", response_model=list[schemas.SectionOut])
def list_sections(
    class_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    if not db.query(models.ClassMaster).filter(models.ClassMaster.id == class_id).first():
        raise HTTPException(status_code=404, detail="Class not found")
    return (
        db.query(models.SectionMaster)
        .filter(models.SectionMaster.class_id == class_id)
        .order_by(models.SectionMaster.name)
        .all()
    )


@router.post("/classes/{class_id}/sections", response_model=schemas.SectionOut, status_code=201)
def create_section(
    class_id: int,
    payload: schemas.SectionCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    if not db.query(models.ClassMaster).filter(models.ClassMaster.id == class_id).first():
        raise HTTPException(status_code=404, detail="Class not found")
    existing = (
        db.query(models.SectionMaster)
        .filter(
            models.SectionMaster.class_id == class_id,
            models.SectionMaster.name == payload.name.strip(),
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="Section already exists in this class")
    obj = models.SectionMaster(name=payload.name.strip(), class_id=class_id)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/sections/{section_id}", response_model=schemas.SectionOut)
def update_section(
    section_id: int,
    payload: schemas.SectionCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    obj = db.query(models.SectionMaster).filter(models.SectionMaster.id == section_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Section not found")
    duplicate = (
        db.query(models.SectionMaster)
        .filter(
            models.SectionMaster.class_id == payload.class_id,
            models.SectionMaster.name == payload.name.strip(),
            models.SectionMaster.id != section_id,
        )
        .first()
    )
    if duplicate:
        raise HTTPException(status_code=400, detail="Section name already exists in that class")
    obj.name = payload.name.strip()
    obj.class_id = payload.class_id
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/sections/{section_id}", status_code=204)
def delete_section(
    section_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    obj = db.query(models.SectionMaster).filter(models.SectionMaster.id == section_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Section not found")
    db.delete(obj)
    db.commit()

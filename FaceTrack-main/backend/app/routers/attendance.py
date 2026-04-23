import io
from datetime import date, datetime
from typing import Optional

import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from PIL import Image
from sqlalchemy.orm import Session

from ..database import get_db
from .. import models, schemas
from ..auth import get_current_active_user
from ..services.face_service import encoding_cache, recognize_faces

router = APIRouter()


@router.get("", response_model=list[schemas.AttendanceOut])
async def list_attendance(
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    class_name: Optional[str] = None,
    section: Optional[str] = None,
    session: Optional[str] = None,
    student_search: Optional[str] = None,
    skip: int = 0,
    limit: int = 1000,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    q = db.query(models.Attendance).join(models.Student)
    if date_from:
        q = q.filter(models.Attendance.date >= date_from)
    if date_to:
        q = q.filter(models.Attendance.date <= date_to)
    if class_name:
        q = q.filter(models.Attendance.class_name == class_name)
    if section:
        q = q.filter(models.Student.section == section)
    if session:
        q = q.filter(models.Attendance.session == session)
    if student_search:
        q = q.filter(models.Student.name.ilike(f"%{student_search}%"))
    return q.order_by(models.Attendance.date.desc()).offset(skip).limit(limit).all()


@router.get("/today", response_model=list[schemas.AttendanceOut])
async def today_attendance(
    class_name: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    q = db.query(models.Attendance).filter(models.Attendance.date == date.today())
    if class_name:
        q = q.filter(models.Attendance.class_name == class_name)
    return q.all()


@router.post("/mark-direct", response_model=schemas.ProcessImageResponse)
def mark_direct(
    body: schemas.MarkDirectRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    """
    Mark attendance for faces already identified by the WebSocket stream.
    Skips face recognition — resolves each student's class and active session
    automatically, then writes to DB instantly.
    """
    today = date.today()
    now_time = datetime.now().time()
    marked_count = 0
    recognized_out = []

    for face in body.faces:
        # ── Resolve student ──────────────────────────────────────────────────
        student = db.query(models.Student).filter(models.Student.id == face.db_id).first()
        if not student:
            continue

        class_name = student.class_name

        # ── Find active session for this student's class ─────────────────────
        # 1st priority: session linked specifically to this class
        session_obj = (
            db.query(models.SessionMaster)
            .join(models.ClassMaster, models.SessionMaster.class_id == models.ClassMaster.id)
            .filter(
                models.SessionMaster.is_active == True,
                models.SessionMaster.start_time <= now_time,
                models.SessionMaster.end_time >= now_time,
                models.ClassMaster.name == class_name,
            )
            .first()
        )
        # 2nd priority: any active session with no class restriction (global session)
        if not session_obj:
            session_obj = (
                db.query(models.SessionMaster)
                .filter(
                    models.SessionMaster.is_active == True,
                    models.SessionMaster.start_time <= now_time,
                    models.SessionMaster.end_time >= now_time,
                    models.SessionMaster.class_id == None,
                )
                .first()
            )

        no_active_session = session_obj is None
        session_name = session_obj.name if session_obj else None

        # ── Duplicate check (one attendance per student per class per day) ────
        existing = (
            db.query(models.Attendance)
            .filter(
                models.Attendance.student_id == face.db_id,
                models.Attendance.date == today,
                models.Attendance.class_name == class_name,
            )
            .first()
        )
        already_marked = existing is not None

        # Only mark if not already done AND a session is active
        if not already_marked and not no_active_session:
            att = models.Attendance(
                student_id=face.db_id,
                date=today,
                time=now_time,
                class_name=class_name,
                session=session_name,
                status=models.AttendanceStatus.present,
                confidence_score=face.confidence,
                marked_by=current_user.id,
            )
            db.add(att)
            marked_count += 1

        recognized_out.append(
            schemas.RecognitionResult(
                student_id=face.student_id,
                name=face.name,
                confidence=face.confidence,
                already_marked=already_marked,
                class_name=class_name,
                session_name=session_name,
                no_active_session=no_active_session,
            )
        )

    db.commit()
    return schemas.ProcessImageResponse(
        recognized=recognized_out,
        total_faces_detected=len(body.faces),
        marked_count=marked_count,
    )


@router.post("/process-image", response_model=schemas.ProcessImageResponse)
async def process_image(
    class_name: str = Form(...),
    session: Optional[str] = Form(None),
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    content = await image.read()
    try:
        pil_image = Image.open(io.BytesIO(content)).convert("RGB")
        img_array = np.array(pil_image)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid or unreadable image file")

    # ── Session time-window validation ──────────────────────────────────────
    if session:
        session_obj = (
            db.query(models.SessionMaster)
            .filter(models.SessionMaster.name == session)
            .first()
        )
        if session_obj:
            now_time = datetime.now().time()
            if not (session_obj.start_time <= now_time <= session_obj.end_time):
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Attendance cannot be marked for session '{session}'. "
                        f"This session runs from "
                        f"{session_obj.start_time.strftime('%I:%M %p')} to "
                        f"{session_obj.end_time.strftime('%I:%M %p')}. "
                        f"Current time is {datetime.now().strftime('%I:%M %p')}."
                    ),
                )
    # ────────────────────────────────────────────────────────────────────────

    known_encodings = encoding_cache.get(db)
    if not known_encodings:
        raise HTTPException(
            status_code=400,
            detail="No students with face encodings registered yet",
        )

    matches, total_detected = recognize_faces(img_array, known_encodings)

    today = date.today()
    now = datetime.now().time()
    marked_count = 0
    recognized_out = []

    for r in matches:
        existing = (
            db.query(models.Attendance)
            .filter(
                models.Attendance.student_id == r["db_id"],
                models.Attendance.date == today,
                models.Attendance.class_name == class_name,
            )
            .first()
        )
        already_marked = existing is not None

        if not already_marked:
            att = models.Attendance(
                student_id=r["db_id"],
                date=today,
                time=now,
                class_name=class_name,
                session=session,
                status=models.AttendanceStatus.present,
                confidence_score=r["confidence"],
                marked_by=current_user.id,
            )
            db.add(att)
            marked_count += 1

        recognized_out.append(
            schemas.RecognitionResult(
                student_id=r["student_id"],
                name=r["name"],
                confidence=r["confidence"],
                already_marked=already_marked,
            )
        )

    db.commit()
    return schemas.ProcessImageResponse(
        recognized=recognized_out,
        total_faces_detected=total_detected,
        marked_count=marked_count,
    )


@router.put("/{attendance_id}", response_model=schemas.AttendanceOut)
async def update_attendance(
    attendance_id: int,
    update: schemas.AttendanceUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    record = db.query(models.Attendance).filter(models.Attendance.id == attendance_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    record.status = update.status
    record.marked_by = current_user.id
    db.commit()
    db.refresh(record)
    return record

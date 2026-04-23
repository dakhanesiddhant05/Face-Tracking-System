import os
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..database import get_db
from .. import models, schemas
from ..auth import get_current_active_user, require_admin
from ..services.face_service import encode_face_from_path, encoding_cache

UPLOAD_DIR = "uploads"

router = APIRouter()


@router.get("", response_model=list[schemas.StudentOut])
async def list_students(
    class_name: Optional[str] = None,
    section: Optional[str] = None,
    search: Optional[str] = None,
    skip: int = 0,
    limit: int = 200,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    q = db.query(models.Student)
    if class_name:
        q = q.filter(models.Student.class_name == class_name)
    if section:
        q = q.filter(models.Student.section == section)
    if search:
        q = q.filter(models.Student.name.ilike(f"%{search}%"))
    return q.offset(skip).limit(limit).all()


@router.post("", response_model=schemas.StudentOut, status_code=201)
async def create_student(
    student_id: str = Form(...),
    name: str = Form(...),
    class_name: str = Form(...),
    section: str = Form(...),
    photo: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    if db.query(models.Student).filter(models.Student.student_id == student_id).first():
        raise HTTPException(status_code=400, detail="Student ID already registered")

    photo_path = None
    face_encoding = None

    if photo:
        ext = os.path.splitext(photo.filename)[1].lower()
        if ext not in {".jpg", ".jpeg", ".png"}:
            raise HTTPException(status_code=400, detail="Only JPG/PNG photos allowed")

        filename = f"{uuid.uuid4()}{ext}"
        photo_path = os.path.join(UPLOAD_DIR, filename)
        with open(photo_path, "wb") as f:
            content = await photo.read()
            f.write(content)

        try:
            face_encoding = encode_face_from_path(photo_path)
        except RuntimeError:
            face_encoding = None  # face_recognition not installed; save photo without encoding
        if face_encoding is None and photo:
            # Only reject if library IS available but found no face
            from ..services.face_service import FACE_RECOGNITION_AVAILABLE
            if FACE_RECOGNITION_AVAILABLE:
                os.remove(photo_path)
                raise HTTPException(
                    status_code=400,
                    detail="No face detected in the uploaded photo. Please use a clear front-facing photo.",
                )

    student = models.Student(
        student_id=student_id,
        name=name,
        class_name=class_name,
        section=section,
        photo_path=photo_path,
        face_encoding=face_encoding,
        created_by=current_user.id,
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    encoding_cache.invalidate()
    return student


@router.get("/{student_db_id}", response_model=schemas.StudentOut)
async def get_student(
    student_db_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    student = db.query(models.Student).filter(models.Student.id == student_db_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return student


@router.put("/{student_db_id}", response_model=schemas.StudentOut)
async def update_student(
    student_db_id: int,
    update: schemas.StudentUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    student = db.query(models.Student).filter(models.Student.id == student_db_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    for field, value in update.model_dump(exclude_unset=True).items():
        setattr(student, field, value)
    db.commit()
    db.refresh(student)
    return student


@router.delete("/{student_db_id}", status_code=204)
async def delete_student(
    student_db_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    student = db.query(models.Student).filter(models.Student.id == student_db_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if student.photo_path and os.path.exists(student.photo_path):
        os.remove(student.photo_path)
    db.delete(student)
    db.commit()
    encoding_cache.invalidate()


@router.post("/{student_db_id}/photo", response_model=schemas.StudentOut)
async def update_photo(
    student_db_id: int,
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    student = db.query(models.Student).filter(models.Student.id == student_db_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    ext = os.path.splitext(photo.filename)[1].lower()
    if ext not in {".jpg", ".jpeg", ".png"}:
        raise HTTPException(status_code=400, detail="Only JPG/PNG photos allowed")

    if student.photo_path and os.path.exists(student.photo_path):
        os.remove(student.photo_path)

    filename = f"{uuid.uuid4()}{ext}"
    photo_path = os.path.join(UPLOAD_DIR, filename)
    with open(photo_path, "wb") as f:
        content = await photo.read()
        f.write(content)

    try:
        face_encoding = encode_face_from_path(photo_path)
    except RuntimeError:
        face_encoding = None  # face_recognition not installed; save photo without encoding
    if face_encoding is None:
        from ..services.face_service import FACE_RECOGNITION_AVAILABLE
        if FACE_RECOGNITION_AVAILABLE:
            os.remove(photo_path)
            raise HTTPException(
                status_code=400,
                detail="No face detected in the uploaded photo. Please use a clear front-facing photo.",
            )

    student.photo_path = photo_path
    student.face_encoding = face_encoding
    db.commit()
    db.refresh(student)
    encoding_cache.invalidate()
    return student


@router.post("/{student_db_id}/enroll-faces", response_model=schemas.StudentOut)
async def enroll_faces(
    student_db_id: int,
    photos: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    """Enroll a student's face from 1–5 angle photos.

    Computes an averaged encoding across all angles for higher recognition
    confidence. The first photo is stored as the profile picture.
    """
    from ..services.face_service import encode_faces_from_multiple, FACE_RECOGNITION_AVAILABLE

    student = db.query(models.Student).filter(models.Student.id == student_db_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    if not (1 <= len(photos) <= 5):
        raise HTTPException(status_code=400, detail="Send between 1 and 5 photos")

    saved_paths: List[str] = []
    try:
        for photo in photos:
            filename = f"{uuid.uuid4()}.jpg"
            path = os.path.join(UPLOAD_DIR, filename)
            with open(path, "wb") as f:
                f.write(await photo.read())
            saved_paths.append(path)

        try:
            face_encoding = encode_faces_from_multiple(saved_paths)
        except RuntimeError:
            face_encoding = None  # library not installed

        if face_encoding is None and FACE_RECOGNITION_AVAILABLE:
            raise HTTPException(
                status_code=400,
                detail=(
                    "No face detected in any of the provided photos. "
                    "Ensure each image shows a clear, well-lit face."
                ),
            )

        # Replace existing profile photo with first capture
        if student.photo_path and os.path.exists(student.photo_path):
            os.remove(student.photo_path)

        student.photo_path = saved_paths[0]
        student.face_encoding = face_encoding

        # Only keep the first image as profile photo; discard the rest
        for path in saved_paths[1:]:
            if os.path.exists(path):
                os.remove(path)

        db.commit()
        db.refresh(student)
        encoding_cache.invalidate()
        return student

    except HTTPException:
        for path in saved_paths:
            if os.path.exists(path):
                os.remove(path)
        raise
    except Exception:
        for path in saved_paths:
            if os.path.exists(path):
                os.remove(path)
        raise HTTPException(status_code=500, detail="Failed to process photos")

from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..database import get_db
from .. import models, schemas
from ..auth import get_current_active_user
from ..services.report_service import generate_excel, generate_pdf

router = APIRouter()


@router.get("/analytics", response_model=schemas.AnalyticsOut)
async def analytics(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    today = date.today()
    total_students = db.query(models.Student).count()

    today_records = (
        db.query(models.Attendance)
        .filter(models.Attendance.date == today)
        .all()
    )
    today_present = sum(
        1 for r in today_records if r.status == models.AttendanceStatus.present
    )
    today_absent = total_students - today_present

    # Last 7 days trend
    weekly_trend = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        day_records = (
            db.query(models.Attendance)
            .filter(models.Attendance.date == d)
            .all()
        )
        present = sum(
            1 for r in day_records if r.status == models.AttendanceStatus.present
        )
        weekly_trend.append(
            schemas.DailyTrend(
                date=d.strftime("%Y-%m-%d"),
                present=present,
                absent=len(day_records) - present,
                total=len(day_records),
            )
        )

    # Overall attendance percentage
    all_records = db.query(models.Attendance).all()
    overall_pct = (
        round(
            sum(1 for r in all_records if r.status == models.AttendanceStatus.present)
            / len(all_records)
            * 100,
            1,
        )
        if all_records
        else 0.0
    )

    # Per-class stats
    class_stats: dict = {}
    classes = db.query(models.Attendance.class_name).distinct().all()
    for (cn,) in classes:
        class_records = [r for r in all_records if r.class_name == cn]
        class_present = sum(
            1 for r in class_records if r.status == models.AttendanceStatus.present
        )
        class_stats[cn] = {
            "total": len(class_records),
            "present": class_present,
            "pct": (
                round(class_present / len(class_records) * 100, 1)
                if class_records
                else 0.0
            ),
        }

    return schemas.AnalyticsOut(
        total_students=total_students,
        today_present=today_present,
        today_absent=today_absent,
        overall_attendance_pct=overall_pct,
        weekly_trend=weekly_trend,
        class_stats=class_stats,
    )


def _query_records(db, date_from, date_to, class_name):
    q = db.query(models.Attendance).join(models.Student)
    if date_from:
        q = q.filter(models.Attendance.date >= date_from)
    if date_to:
        q = q.filter(models.Attendance.date <= date_to)
    if class_name:
        q = q.filter(models.Attendance.class_name == class_name)
    return q.order_by(models.Attendance.date.desc()).all()


@router.get("/download/excel")
async def download_excel(
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    class_name: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    records = _query_records(db, date_from, date_to, class_name)
    output = generate_excel(records)
    filename = f"attendance_{date.today()}.xlsx"
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/download/pdf")
async def download_pdf(
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    class_name: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    records = _query_records(db, date_from, date_to, class_name)
    output = generate_pdf(records)
    filename = f"attendance_{date.today()}.pdf"
    return StreamingResponse(
        output,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )

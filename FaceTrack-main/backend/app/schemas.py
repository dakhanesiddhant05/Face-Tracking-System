from datetime import date, datetime, time as Time
from enum import Enum
from typing import Optional

from pydantic import BaseModel, EmailStr


class UserRole(str, Enum):
    admin = "admin"
    teacher = "teacher"


class AttendanceStatus(str, Enum):
    present = "present"
    absent = "absent"


class SessionType(str, Enum):
    shift = "shift"
    period = "period"


# --------------- Auth ---------------

class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str
    role: UserRole = UserRole.teacher


class UserOut(BaseModel):
    id: int
    username: str
    email: str
    role: UserRole
    is_active: int
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    username: Optional[str] = None


# --------------- Students ---------------

class StudentCreate(BaseModel):
    student_id: str
    name: str
    class_name: str
    section: str


class StudentUpdate(BaseModel):
    name: Optional[str] = None
    class_name: Optional[str] = None
    section: Optional[str] = None


class StudentOut(BaseModel):
    id: int
    student_id: str
    name: str
    class_name: str
    section: str
    photo_path: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# --------------- Attendance ---------------

class AttendanceOut(BaseModel):
    id: int
    student_id: int
    date: date
    time: Optional[Time] = None
    class_name: str
    session: Optional[str] = None
    status: AttendanceStatus
    confidence_score: Optional[float] = None
    student: Optional[StudentOut] = None

    model_config = {"from_attributes": True}


class AttendanceUpdate(BaseModel):
    status: AttendanceStatus


class RecognitionResult(BaseModel):
    student_id: str
    name: str
    confidence: float
    already_marked: bool
    class_name: Optional[str] = None
    session_name: Optional[str] = None
    no_active_session: bool = False


class MarkDirectItem(BaseModel):
    db_id: int
    student_id: str
    name: str
    confidence: float


class MarkDirectRequest(BaseModel):
    faces: list[MarkDirectItem]


# --------------- Class & Section Master ---------------

class ClassCreate(BaseModel):
    name: str


class ClassOut(BaseModel):
    id: int
    name: str
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class SectionCreate(BaseModel):
    name: str
    class_id: int


class SectionOut(BaseModel):
    id: int
    name: str
    class_id: int
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class ClassWithSections(BaseModel):
    id: int
    name: str
    created_at: Optional[datetime] = None
    sections: list[SectionOut] = []

    model_config = {"from_attributes": True}


class ProcessImageResponse(BaseModel):
    recognized: list[RecognitionResult]
    total_faces_detected: int
    marked_count: int


# --------------- Analytics ---------------

class DailyTrend(BaseModel):
    date: str
    present: int
    absent: int
    total: int


class AnalyticsOut(BaseModel):
    total_students: int
    today_present: int
    today_absent: int
    overall_attendance_pct: float
    weekly_trend: list[DailyTrend]
    class_stats: dict


# --------------- Session Master ---------------

class SessionCreate(BaseModel):
    name: str
    session_type: SessionType
    start_time: Time
    end_time: Time
    is_active: bool = True
    class_id: Optional[int] = None


class SessionUpdate(BaseModel):
    name: Optional[str] = None
    session_type: Optional[SessionType] = None
    start_time: Optional[Time] = None
    end_time: Optional[Time] = None
    is_active: Optional[bool] = None
    class_id: Optional[int] = None


class SessionOut(BaseModel):
    id: int
    name: str
    session_type: SessionType
    start_time: Time
    end_time: Time
    is_active: bool
    class_id: Optional[int] = None
    class_name: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}

    @classmethod
    def model_validate(cls, obj, *args, **kwargs):
        instance = super().model_validate(obj, *args, **kwargs)
        if hasattr(obj, "class_") and obj.class_ is not None:
            instance.class_name = obj.class_.name
        return instance

import enum

from sqlalchemy import (
    Boolean, Column, Date, DateTime, Enum, Float, ForeignKey,
    Integer, LargeBinary, String, Time,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from .database import Base


class UserRole(str, enum.Enum):
    admin = "admin"
    teacher = "teacher"


class AttendanceStatus(str, enum.Enum):
    present = "present"
    absent = "absent"


class SessionType(str, enum.Enum):
    shift = "shift"
    period = "period"


class SessionMaster(Base):
    __tablename__ = "session_master"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)          # e.g. "Morning Shift", "Class 1"
    session_type = Column(Enum(SessionType), nullable=False)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    class_id = Column(Integer, ForeignKey("class_master.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    class_ = relationship("ClassMaster", back_populates="sessions")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(Enum(UserRole), default=UserRole.teacher, nullable=False)
    is_active = Column(Integer, default=1)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    students = relationship("Student", back_populates="creator")
    marked_attendances = relationship("Attendance", back_populates="marker")


class Student(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    class_name = Column(String, nullable=False)
    section = Column(String, nullable=False)
    photo_path = Column(String)
    face_encoding = Column(LargeBinary)
    created_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    creator = relationship("User", back_populates="students")
    attendances = relationship("Attendance", back_populates="student", cascade="all, delete-orphan")


class ClassMaster(Base):
    __tablename__ = "class_master"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    sections = relationship("SectionMaster", back_populates="class_", cascade="all, delete-orphan")
    sessions  = relationship("SessionMaster", back_populates="class_")


class SectionMaster(Base):
    __tablename__ = "section_master"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    class_id = Column(Integer, ForeignKey("class_master.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    class_ = relationship("ClassMaster", back_populates="sections")


class Attendance(Base):
    __tablename__ = "attendance"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    date = Column(Date, nullable=False)
    time = Column(Time)
    class_name = Column(String, nullable=False)
    session = Column(String)
    status = Column(Enum(AttendanceStatus), default=AttendanceStatus.present)
    confidence_score = Column(Float)
    marked_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    student = relationship("Student", back_populates="attendances")
    marker = relationship("User", back_populates="marked_attendances")

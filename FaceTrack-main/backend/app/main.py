import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .database import engine, Base
from .routers import auth, students, attendance, reports, camera, class_section, session_master

# Create all tables on startup
Base.metadata.create_all(bind=engine)

# ── SQLite column migrations (idempotent) ────────────────────────────────────
def _run_migrations():
    with engine.connect() as conn:
        # Add class_id to session_master if missing
        cols = [r[1] for r in conn.execute(text("PRAGMA table_info(session_master)")).fetchall()]
        if "class_id" not in cols:
            conn.execute(text("ALTER TABLE session_master ADD COLUMN class_id INTEGER REFERENCES class_master(id)"))
            conn.commit()

_run_migrations()
# ─────────────────────────────────────────────────────────────────────────────

# Ensure upload directory exists
os.makedirs("uploads", exist_ok=True)

app = FastAPI(
    title="FaceTrack API",
    description="Smart Attendance System using Face Recognition",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve uploaded student photos as static files
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# Register routers
app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(students.router, prefix="/api/students", tags=["Students"])
app.include_router(attendance.router, prefix="/api/attendance", tags=["Attendance"])
app.include_router(reports.router, prefix="/api/reports", tags=["Reports"])
app.include_router(camera.router, tags=["Camera / WebSocket"])
app.include_router(class_section.router, prefix="/api/master", tags=["Class & Section Master"])
app.include_router(session_master.router, prefix="/api/master/sessions", tags=["Session Master"])


@app.get("/health", tags=["Health"])
async def health():
    return {"status": "ok", "service": "FaceTrack API"}

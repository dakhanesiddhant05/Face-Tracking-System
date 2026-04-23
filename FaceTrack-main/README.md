# FaceTrack — AI Agent Instructions

Smart attendance system using face recognition. Three sub-projects in one monorepo.

---

## Project Structure

```
FaceTrack/
├── backend/          # FastAPI Python backend
├── frontend/         # React + Vite web dashboard
├── facetrack_mobile/ # Flutter Android/iOS app
├── logs/
├── setup.sh          # First-time setup
└── restart.sh        # Restart all services
```

---

## Backend (`backend/`)

**Stack:** Python, FastAPI, SQLite, SQLAlchemy, face_recognition (dlib), OpenCV

**Run:**
```bash
cd backend
source venv/bin/activate   # or: python -m venv venv && pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Key files:**
- `app/main.py` — FastAPI app, CORS config, router registration
- `app/models.py` — SQLAlchemy ORM models
- `app/schemas.py` — Pydantic request/response schemas
- `app/database.py` — SQLite engine, session factory
- `app/auth.py` — JWT auth utilities (python-jose)
- `app/routers/` — Route handlers: auth, students, attendance, reports, camera, class_section, session_master
- `app/services/face_service.py` — face_recognition wrapper, encoding comparison
- `app/services/report_service.py` — Excel/PDF report generation (openpyxl, reportlab)
- `uploads/` — Student face photo storage (served as `/uploads/` static files)

**API base:** `http://localhost:8000`

**Key endpoints:**
| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/auth/login` | Login → returns JWT |
| GET | `/api/students` | List students |
| POST | `/api/students` | Create student with face photo |
| POST | `/api/attendance/mark-direct` | Mark attendance from image |
| GET | `/api/attendance` | Get attendance records |
| GET | `/api/reports/export` | Download Excel/PDF report |
| WS | `/ws/camera?token=<jwt>` | Real-time camera WebSocket |
| GET | `/health` | Health check |

**Auth:** Bearer JWT. All routes except `/api/auth/login` and `/health` require `Authorization: Bearer <token>`.

**WebSocket protocol (`/ws/camera`):**
- Client sends raw JPEG bytes (frames)
- Server responds with JSON: `{"faces": [{"name": str, "confidence": float, "bbox": [x,y,w,h]}], "total_detected": int, "recognized": int}`
- Frame size should be ≤ 640px wide for performance

**Database:** SQLite at `backend/app/facetrack.db` (auto-created on first run). Tables: `users`, `students`, `session_master`, `attendance`, `class_master`, `section_master`.

**macOS setup note:** `face_recognition` requires dlib → `brew install cmake` before `pip install -r requirements.txt`.

---

## Frontend (`frontend/`)

**Stack:** React 18, Vite, Zustand (state), Axios

**Run:**
```bash
cd frontend
npm install
npm run dev   # http://localhost:5173
```

**Key files:**
- `src/App.jsx` — Router, protected routes
- `src/store/useStore.js` — Zustand global store
- `src/services/api.js` — Axios instance with JWT interceptor
- `src/hooks/useWebSocket.js` — WebSocket hook
- `src/pages/` — One file per page:
  - `DashboardPage.jsx` — Stats overview
  - `StudentsPage.jsx` — Student CRUD + photo upload
  - `CameraPage.jsx` — Live camera feed via WebSocket
  - `AttendancePage.jsx` — Attendance records + filters
  - `ReportsPage.jsx` — Export Excel/PDF
  - `SessionMasterPage.jsx` — Manage exam sessions
  - `ClassSectionPage.jsx` — Manage classes and sections
  - `LoginPage.jsx` — Login form
- `src/components/Layout/Sidebar.jsx` — Nav sidebar
- `src/components/Layout/ProtectedRoute.jsx` — Auth guard

**API base URL:** `http://localhost:8000` (configured in `src/services/api.js`)

---

## Flutter Mobile App (`facetrack_mobile/`)

**Stack:** Flutter 3.29.3, Dart, camera, http, web_socket_channel, flutter_secure_storage

**Run on emulator:**
```bash
cd facetrack_mobile
flutter emulators --launch Pixel_7a_API_35
flutter run -d emulator-5554
```

**Run on real device:**
```bash
flutter run   # auto-detects connected device
# Change BACKEND_URL in lib/config/app_config.dart to your machine's local IP
```

**Key files:**
- `lib/main.dart` — Entry point, portrait orientation lock
- `lib/app.dart` — Root widget, auth routing (Login vs Camera)
- `lib/config/app_config.dart` — Backend URL config (`http://10.0.2.2:8000` for emulator, real IP for device)
- `lib/models/models.dart` — Data models: FaceResult, WsFrame, AttendanceResult, MarkDirectResponse
- `lib/services/auth_storage.dart` — JWT storage via flutter_secure_storage
- `lib/services/api_service.dart` — HTTP: login, mark-direct
- `lib/services/camera_websocket.dart` — WebSocket with auto-reconnect (3s)
- `lib/screens/login_screen.dart` — Dark theme login with "Use Demo Admin" shortcut
- `lib/screens/camera_screen.dart` — Camera feed, face bounding boxes, stats, auto-mark attendance

**Android config:**
- `android/app/build.gradle.kts` — `ndkVersion = "27.0.12077973"`, `minSdk = 21`
- `android/app/src/main/AndroidManifest.xml` — CAMERA + INTERNET permissions

**iOS config:**
- `ios/Runner/Info.plist` — NSCameraUsageDescription, NSMicrophoneUsageDescription

**Dependencies (`pubspec.yaml`):**
```
camera: ^0.11.0+2
http: ^1.2.2
flutter_secure_storage: ^9.2.2
web_socket_channel: ^3.0.1
image: ^4.2.0
permission_handler: ^11.3.1
fluttertoast: ^8.2.10
```

**Camera screen behavior:**
- Captures frames at ~5fps, resizes to 640px wide, sends JPEG bytes over WebSocket
- Draws colored bounding boxes: green (recognized ≥80%), yellow (≥70%), red (<70%)
- Auto-marks attendance when same face recognized 3× in a row
- Manual "Mark Attendance" button available

---

## Common Commands

```bash
# Start everything (backend + frontend)
./restart.sh

# Backend only
cd backend && source venv/bin/activate && uvicorn app.main:app --reload

# Frontend only
cd frontend && npm run dev

# Flutter app
cd facetrack_mobile && flutter run -d emulator-5554

# Flutter clean build
cd facetrack_mobile && flutter clean && flutter pub get && flutter run -d emulator-5554
```

---

## Known Issues & Gotchas

1. **NDK version**: Flutter camera plugin requires NDK `27.0.12077973`. If build fails with NDK mismatch, verify `android/app/build.gradle.kts`.
2. **Backend URL for real device**: Change `AppConfig.backendUrl` in `lib/config/app_config.dart` — `10.0.2.2` only works for Android emulator.
3. **face_recognition install**: Requires `cmake` + `dlib` native libs. On macOS: `brew install cmake` first.
4. **Frame size**: Send frames at ≤640px wide to backend WebSocket — larger frames cause slow face detection.
5. **CORS**: Backend allows `localhost:5173` and `localhost:3000`. Add origins in `app/main.py` if needed.
6. **SQLite migrations**: `app/main.py` has idempotent `ALTER TABLE` migrations that run on startup — safe to restart.

---

## Default Credentials

- Admin username: `admin` / password: `admin123`
- The Flutter login screen has a "Use Demo Admin" button that prefills these.

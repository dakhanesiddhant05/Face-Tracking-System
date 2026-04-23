# FaceTrack Architecture

## Overview

FaceTrack is a monorepo for a smart attendance system built around face recognition. It has three application clients sharing one backend:

- `backend/`: FastAPI API, WebSocket server, face recognition pipeline, SQLite persistence
- `frontend/`: React + Vite admin dashboard for web-based management and attendance operations
- `facetrack_mobile/`: Flutter mobile app focused on live camera attendance capture

At a high level, the backend is the system of record. Both clients authenticate with JWT, call REST endpoints for CRUD/reporting, and use a shared WebSocket endpoint for live face recognition.

## High-Level System Diagram

```text
+-------------------+          HTTP / WebSocket           +----------------------+
| React Web App     | ----------------------------------> | FastAPI Backend      |
| - Admin dashboard |                                     | - REST API           |
| - Camera page     | <---------------------------------- | - WebSocket server   |
+-------------------+          JSON / files / JWT         | - Face recognition   |
                                                           | - Report generation  |
+-------------------+                                     | - Static uploads     |
| Flutter Mobile    | ----------------------------------> |                      |
| - Login           |                                     +----------+-----------+
| - Live camera     | <----------------------------------            |
+-------------------+                                                |
                                                                      |
                                                         SQLAlchemy   |
                                                                      v
                                                           +------------------+
                                                           | SQLite Database  |
                                                           | - users          |
                                                           | - students       |
                                                           | - attendance     |
                                                           | - sessions       |
                                                           | - classes        |
                                                           | - sections       |
                                                           +------------------+

                                                           +------------------+
                                                           | uploads/         |
                                                           | student photos   |
                                                           +------------------+
```

## Monorepo Layout

```text
FaceTrack/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── auth.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── routers/
│   │   └── services/
│   └── facetrack.db
├── frontend/
│   └── src/
├── facetrack_mobile/
│   └── lib/
├── setup.sh
└── restart.sh
```

## Backend Architecture

### Responsibilities

The FastAPI backend handles:

- authentication and authorization
- student enrollment and face encoding storage
- attendance marking and duplicate prevention
- live face recognition over WebSocket
- report and analytics generation
- serving uploaded profile photos

### Main Backend Modules

- `backend/app/main.py`: app startup, CORS, static file mounting, router registration, simple startup migration
- `backend/app/auth.py`: JWT creation/validation and access guards
- `backend/app/database.py`: SQLAlchemy engine, session factory, DB dependency
- `backend/app/models.py`: ORM models and relationships
- `backend/app/schemas.py`: request/response contracts
- `backend/app/routers/*.py`: REST and WebSocket endpoints
- `backend/app/services/face_service.py`: face encoding and matching logic
- `backend/app/services/report_service.py`: Excel/PDF generation

### API Layer

The backend is organized by routers:

- `auth`: login, bootstrap first admin, admin user creation, current user
- `students`: student CRUD, photo upload, multi-photo face enrollment
- `attendance`: image processing, direct attendance marking, query/update attendance
- `reports`: dashboard analytics, Excel download, PDF download
- `class_section`: class and section master data
- `session_master`: time-bound attendance session management
- `camera`: real-time recognition WebSocket

### Service Layer

Two service modules provide the domain-heavy logic:

- `face_service.py`
  - computes face encodings from uploaded images
  - averages multi-angle encodings during enrollment
  - keeps an in-memory encoding cache for faster recognition
  - compares incoming faces against known students
- `report_service.py`
  - converts attendance records into downloadable Excel and PDF files

### Persistence Layer

SQLite is the default database. SQLAlchemy models map core business entities:

- `User`
- `Student`
- `Attendance`
- `SessionMaster`
- `ClassMaster`
- `SectionMaster`

The backend also stores uploaded student images on disk in `uploads/`, while the face embedding itself is persisted in the `students.face_encoding` column as binary data.

### Startup Behavior

On startup the backend:

1. creates tables with `Base.metadata.create_all(...)`
2. runs a small idempotent SQLite migration for `session_master.class_id`
3. ensures the `uploads/` directory exists
4. mounts `/uploads` as a static file path
5. registers REST routers and the WebSocket route

## Client Architecture

### Web Dashboard

The React frontend is an authenticated admin console.

Key responsibilities:

- login and session persistence in local storage
- student management
- attendance browsing and filtering
- real-time camera page
- reporting downloads
- class/section/session administration

Important frontend pieces:

- `frontend/src/App.jsx`: route tree and protected navigation shell
- `frontend/src/store/useStore.js`: lightweight global auth/data state via Zustand
- `frontend/src/services/api.js`: Axios client, JWT interceptor, API helper methods
- `frontend/src/hooks/useWebSocket.js`: camera WebSocket lifecycle helper
- `frontend/src/pages/*`: page-level UI per feature

The web app talks directly to `http://<host>:8000` and attaches `Authorization: Bearer <token>` automatically on API calls.

### Mobile App

The Flutter app is optimized for live recognition and attendance capture.

Key responsibilities:

- secure token storage
- login flow
- camera capture loop
- frame resize/compression before upload
- persistent WebSocket connection with auto-reconnect
- auto-marking or manual marking of recognized students

Important mobile pieces:

- `facetrack_mobile/lib/app.dart`: root auth gate
- `facetrack_mobile/lib/config/app_config.dart`: backend HTTP/WS endpoint configuration
- `facetrack_mobile/lib/services/auth_storage.dart`: secure token persistence
- `facetrack_mobile/lib/services/api_service.dart`: REST API client
- `facetrack_mobile/lib/services/camera_websocket.dart`: WebSocket client with reconnect
- `facetrack_mobile/lib/screens/camera_screen.dart`: recognition UI and mark-attendance workflow

## Authentication and Authorization

FaceTrack uses JWT bearer authentication.

Flow:

1. user logs in through `/api/auth/login`
2. backend validates credentials and returns an access token
3. clients store the token locally
4. subsequent REST calls send `Authorization: Bearer <token>`
5. protected backend routes resolve the current user from the token

Role boundaries:

- any authenticated user can access most day-to-day operations
- admin-only routes are enforced for sensitive operations like listing users and deleting students

## Core Runtime Flows

### 1. Student Enrollment Flow

```text
Client form submit
  -> POST /api/students or /api/students/{id}/enroll-faces
  -> backend saves uploaded image(s) to uploads/
  -> face_service extracts encoding(s)
  -> backend stores student row + binary face encoding
  -> encoding cache is invalidated
```

Notes:

- single-photo enrollment uses `encode_face_from_path`
- multi-photo enrollment uses averaged encodings for better robustness
- the first image is kept as the student's profile photo

### 2. Real-Time Recognition Flow

```text
Camera client captures image
  -> frame resized/compressed on client
  -> sent to /ws/camera as JSON { "frame": "<base64 jpeg>" }
  -> backend decodes image
  -> backend loads known encodings from in-memory cache
  -> backend runs recognition in a thread pool
  -> backend responds with recognized faces + positions + confidence
```

Implementation notes:

- recognition is CPU-bound and offloaded from the async event loop using `ThreadPoolExecutor`
- cached encodings avoid reloading all student embeddings on every frame
- returned face data is used by clients to draw overlays and decide whether to mark attendance

### 3. Attendance Marking Flow

There are two marking modes:

- `POST /api/attendance/process-image`
  - uploads a still image
  - backend performs recognition and writes attendance records
- `POST /api/attendance/mark-direct`
  - clients send already-recognized face identities
  - backend skips recognition and writes attendance records directly

`mark-direct` is especially important for the mobile real-time flow:

```text
WebSocket recognition result
  -> client chooses eligible recognized faces
  -> POST /api/attendance/mark-direct
  -> backend resolves student class
  -> backend checks currently active session
  -> backend prevents duplicate attendance for the same day/class
  -> backend stores attendance row
```

### 4. Reporting Flow

```text
Client requests analytics or download
  -> backend queries attendance records
  -> backend computes summary metrics or streams generated file
  -> client renders dashboard cards/charts or downloads Excel/PDF
```

## Data Model Summary

### User

- identity and login credentials
- role-based access (`admin`, `teacher`)
- creator/marker relationship to students and attendance

### Student

- business identity via `student_id`
- profile data (`name`, `class_name`, `section`)
- uploaded photo path
- persisted face encoding

### Attendance

- links a student to a date/time/class/session
- stores status and confidence score
- records which authenticated user marked it

### SessionMaster

- defines named attendance windows
- can be global or tied to a class
- used to decide whether attendance is currently allowed

### ClassMaster / SectionMaster

- master data supporting organization and filtering
- sessions can be associated with classes

## Integration Contracts

### REST

REST is used for:

- auth
- CRUD operations
- reports
- analytics
- direct attendance marking

Payloads are JSON except for file-upload endpoints, which use multipart form data.

### WebSocket

The current implementation uses:

- endpoint: `/ws/camera`
- client payload: JSON containing a base64-encoded JPEG frame
- server payload: JSON with detected face matches and count metadata

This channel is designed for low-latency recognition feedback while keeping final attendance writes on standard REST endpoints.

## Performance Considerations

The architecture includes several optimizations to keep recognition usable on modest hardware:

- client-side frame resize to about 640px width
- JPEG compression before sending frames
- thread pool offload for CPU-heavy recognition
- in-memory face encoding cache
- duplicate-attendance checks before inserts
- WebSocket for recognition, REST for durable writes

## Operational Notes

- default local backend port is `8000`
- web frontend defaults to `5173`
- Android emulator mobile backend host defaults to `10.0.2.2:8000`
- uploaded photos are stored locally, so this setup is stateful
- SQLite makes local setup simple but is best suited for single-node deployment

## Current Architectural Characteristics

### Strengths

- simple local-first setup with minimal infrastructure
- clear separation between UI clients and backend system of record
- practical hybrid model: WebSocket for live recognition, REST for transactional updates
- reusable backend shared by web and mobile

### Constraints

- SQLite and local file storage limit horizontal scalability
- face recognition is CPU-bound and depends on native libraries
- in-memory encoding cache is process-local
- no external job queue or background worker layer

## Future Evolution Paths

If FaceTrack grows beyond local or small-lab deployment, the next architectural steps would likely be:

- move from SQLite to PostgreSQL
- move uploaded media to object storage
- externalize recognition work into a worker service or queue
- centralize configuration with environment variables across all apps
- add observability around frame throughput, recognition latency, and attendance write failures

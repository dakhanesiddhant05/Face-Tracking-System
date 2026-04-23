# FaceTrack Setup Guide

This document explains how to set up and run the FaceTrack project on:

- macOS
- Windows

It covers:

- backend setup
- frontend setup
- optional Flutter mobile setup
- project run commands
- common errors and fixes

## Project Overview

FaceTrack is a monorepo with three apps:

- `backend/` - FastAPI + SQLite + face recognition
- `frontend/` - React + Vite dashboard
- `facetrack_mobile/` - Flutter mobile app

## Folder Structure

```text
FaceTrack/
├── backend/
├── frontend/
├── facetrack_mobile/
├── logs/
├── setup.sh
├── restart.sh
├── architecture.md
└── SETUP_INSTRUCTIONS.md
```

## Default Ports

- Backend API: `http://localhost:8000`
- Frontend web app: `http://localhost:5173`
- API docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`

## Default Login

- Username: `admin`
- Password: `admin123`

If this is the first run and no user exists yet, you can create the first admin from the login page.

## Prerequisites

### Required for backend + frontend

- Git
- Python 3.10 or newer
- Node.js 18 or newer
- npm

### Required for face recognition

The backend depends on:

- `cmake`
- `dlib`
- `face_recognition`

This is the most important setup area because native compilation may be required.

### Required for mobile app

- Flutter SDK
- Android Studio or Xcode
- Android emulator or physical device

## 1. Clone the Repository

If you already have the project locally, skip this section.

### macOS / Windows

```bash
git clone <your-repository-url>
cd FaceTrack
```

If you downloaded a ZIP instead, extract it and open a terminal in the project root.

## 2. macOS Setup

## 2.1 Install System Tools

Open Terminal and install Homebrew if you do not already have it:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

Install the required tools:

```bash
brew update
brew install python node cmake
```

Verify installation:

```bash
python3 --version
node --version
npm --version
cmake --version
```

## 2.2 Backend Setup on macOS

Move into the backend folder:

```bash
cd backend
```

Create a virtual environment:

```bash
python3 -m venv venv
```

Activate it:

```bash
source venv/bin/activate
```

Upgrade pip:

```bash
pip install --upgrade pip
```

Install backend dependencies:

```bash
pip install -r requirements.txt
```

If `dlib` or `face_recognition` fails during installation, run:

```bash
brew install cmake
pip install dlib
pip install face_recognition
pip install -r requirements.txt
```

Start the backend:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

You should now be able to open:

```text
http://localhost:8000/health
http://localhost:8000/docs
```

## 2.3 Frontend Setup on macOS

Open a second terminal window and go to the frontend folder:

```bash
cd /path/to/FaceTrack/frontend
```

Install dependencies:

```bash
npm install
```

Start the frontend:

```bash
npm run dev
```

Open the app:

```text
http://localhost:5173
```

## 2.4 Optional One-Step macOS Script

This project includes a macOS setup script:

```bash
chmod +x setup.sh
./setup.sh
```

After setup, you can manually run:

```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

In another terminal:

```bash
cd frontend
npm run dev
```

## 2.5 Optional macOS Restart Script

This repo also includes a restart script for macOS/Linux-style environments:

```bash
chmod +x restart.sh
./restart.sh
```

This script:

- stops any process already using ports `8000` and `5173`
- starts backend and frontend
- writes logs into `logs/`

## 3. Windows Setup

Windows setup is best done with:

- PowerShell
- Command Prompt

PowerShell examples are shown below.

## 3.1 Install System Tools on Windows

> **Important — Read before installing:**
>
> - **Python:** During installation, **check the "Add Python to PATH" checkbox** on the first screen. Without this, `python` and `pip` commands will not work in the terminal.
> - **Node.js:** Download and install from `https://nodejs.org/` (LTS version recommended). It adds `node` and `npm` to PATH automatically.
> - **CMake:** Required to compile `dlib`. Install via one of these methods:
>   - `winget install Kitware.CMake` (Windows Package Manager)
>   - `choco install cmake` (if Chocolatey is installed)
>   - Manual download: `https://cmake.org/download/` — during setup select **"Add CMake to the system PATH"**
> - **Visual Studio Build Tools:** `dlib` must be compiled from source and needs a C++ compiler. Download Build Tools from `https://visualstudio.microsoft.com/visual-cpp-build-tools/` and select the **"Desktop development with C++"** workload during installation.

Install the following:

1. Git for Windows  
   Download: `https://git-scm.com/download/win`

2. Python 3.10 or newer  
   Download: `https://www.python.org/downloads/windows/`  
   **⚠ Check "Add Python to PATH" during installation**

3. Node.js LTS  
   Download: `https://nodejs.org/`

4. CMake  
   Download: `https://cmake.org/download/`  
   OR run: `winget install Kitware.CMake`  
   **⚠ Select "Add CMake to system PATH" during installation**

5. Microsoft C++ Build Tools  
   Download: `https://visualstudio.microsoft.com/visual-cpp-build-tools/`  
   **⚠ Select "Desktop development with C++" workload**

During Python installation, make sure you check:

- `Add Python to PATH`

After installation, open PowerShell and verify:

```powershell
python --version
node --version
npm --version
cmake --version
git --version
```

## 3.2 Backend Setup on Windows

Open PowerShell in the project root and run:

```powershell
cd backend
python -m venv venv
```

Activate the virtual environment:

```powershell
.\venv\Scripts\Activate.ps1
```

If PowerShell blocks script execution, run:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\venv\Scripts\Activate.ps1
```

Upgrade pip:

```powershell
python -m pip install --upgrade pip
```

Install dependencies:

```powershell
pip install -r requirements.txt
```

If `dlib` or `face_recognition` installation fails on Windows:

1. Make sure CMake is installed
2. Make sure Visual C++ Build Tools are installed
3. Retry:

```powershell
pip install dlib
pip install face_recognition
pip install -r requirements.txt
```

If installation still fails, a common fallback is to create a fresh virtual environment and retry:

```powershell
deactivate
Remove-Item -Recurse -Force venv
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Start the backend:

```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Check backend health:

```text
http://localhost:8000/health
http://localhost:8000/docs
```

## 3.3 Frontend Setup on Windows

Open a second PowerShell window:

```powershell
cd frontend
npm install
npm run dev
```

Open:

```text
http://localhost:5173
```

## 3.4 Windows Full Run Commands

Backend terminal:

```powershell
cd /path/to/FaceTrack/backend
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Frontend terminal:

```powershell
cd /path/to/FaceTrack/frontend
npm run dev
```

## 3.5 Optional One-Step Windows Scripts

This project includes Windows batch scripts equivalent to the macOS shell scripts:

Run full setup (first time):

```bat
setup.bat
```

Restart all services:

```bat
restart.bat
```

Note:

- `setup.sh` and `restart.sh` are for macOS/Linux environments
- `setup.bat` and `restart.bat` are for Windows (Command Prompt)
- On Windows, you can also run backend and frontend manually using PowerShell as shown above

## 4. First Run Checklist

After backend and frontend are running:

1. open `http://localhost:5173`
2. log in with the default admin if it exists:
   `admin / admin123`
3. if login fails because no user exists, use the login page option to create the first admin
4. open `http://localhost:8000/docs` to confirm the backend is healthy

## 5. Database and File Storage

The project uses SQLite.

Important locations:

- database file: `backend/facetrack.db`
- uploaded student photos: `backend/uploads/` or runtime `uploads/` depending on current working directory when the backend starts

Notes:

- tables are auto-created on startup
- small idempotent SQLite migrations run automatically in `backend/app/main.py`
- you do not need to run a separate migration command

## 6. Run the Flutter Mobile App

This part is optional. The web app can run without Flutter.

## 6.1 Flutter Prerequisites

Install Flutter and verify:

```bash
flutter --version
flutter doctor
```

Fix all issues reported by `flutter doctor` before continuing.

## 6.2 Mobile Setup

Go to the mobile project:

```bash
cd facetrack_mobile
flutter pub get
```

## 6.3 Android Emulator

List emulators:

```bash
flutter emulators
```

Launch an emulator:

```bash
flutter emulators --launch <emulator_id>
```

Run the app:

```bash
flutter run
```

For Android emulator, the app default backend is already set to:

```text
http://10.0.2.2:8000
```

This matches `facetrack_mobile/lib/config/app_config.dart`.

## 6.4 Real Device Setup

If you run the mobile app on a physical Android device or iPhone, you must point the app to your machine's LAN IP.

Example:

```text
http://192.168.1.100:8000
```

You can pass it as a Dart define:

```bash
flutter run --dart-define=BACKEND_URL=http://192.168.1.100:8000
```

Or update the default value in:

- `facetrack_mobile/lib/config/app_config.dart`

Important:

- phone and computer must be on the same network
- backend must be started with host `0.0.0.0`
- local firewall must allow port `8000`

## 6.5 Android-Specific Note

The project expects:

- NDK version: `27.0.12077973`

This is configured in:

- `facetrack_mobile/android/app/build.gradle.kts`

If Android build fails with an NDK mismatch, install or select that exact NDK version in Android Studio.

## 7. Common Commands

## Backend

### macOS

```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Windows PowerShell

```powershell
cd backend
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## Frontend

### macOS / Windows

```bash
cd frontend
npm install
npm run dev
```

## Mobile

### macOS / Windows

```bash
cd facetrack_mobile
flutter pub get
flutter run
```

## 8. Troubleshooting

## Problem: `face_recognition` or `dlib` fails to install

Try these fixes:

- confirm `cmake --version` works
- on Windows, install Visual C++ Build Tools
- upgrade pip:

```bash
python -m pip install --upgrade pip setuptools wheel
```

- retry:

```bash
pip install dlib
pip install face_recognition
pip install -r backend/requirements.txt
```

## Problem: Backend starts but frontend cannot connect

Check:

- backend is running on port `8000`
- frontend is running on port `5173`
- browser console shows no blocked requests
- `http://localhost:8000/health` opens successfully

The frontend API base is derived from the browser hostname and points to port `8000`.

## Problem: CORS error

Allowed origins are currently defined in:

- `backend/app/main.py`

Default allowed dev origins include:

- `http://localhost:5173`
- `http://localhost:3000`
- `http://127.0.0.1:5173`

If you use a different port or host, add it there and restart the backend.

## Problem: Mobile app cannot reach backend

Check:

- emulator uses `10.0.2.2`
- physical device uses your computer LAN IP
- backend runs with `--host 0.0.0.0`
- firewall is not blocking port `8000`

## Problem: Port already in use

### macOS / Linux

Kill backend and frontend ports:

```bash
lsof -ti:8000 | xargs kill -9
lsof -ti:5173 | xargs kill -9
```

### Windows PowerShell

Find the process:

```powershell
netstat -ano | findstr :8000
netstat -ano | findstr :5173
```

Kill by PID:

```powershell
taskkill /PID <pid> /F
```

## Problem: PowerShell does not allow virtualenv activation

Run:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\venv\Scripts\Activate.ps1
```

## 9. Recommended Startup Order

Use this order every time:

1. start backend
2. confirm `http://localhost:8000/health`
3. start frontend
4. open `http://localhost:5173`
5. optionally start Flutter app

## 10. Quick Start Summary

## macOS

```bash
brew install python node cmake
cd FaceTrack/backend
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open another terminal:

```bash
cd FaceTrack/frontend
npm install
npm run dev
```

## Windows PowerShell

```powershell
cd FaceTrack\backend
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open another PowerShell window:

```powershell
cd FaceTrack\frontend
npm install
npm run dev
```

## 11. Useful URLs

- Frontend: `http://localhost:5173`
- Backend docs: `http://localhost:8000/docs`
- Backend health: `http://localhost:8000/health`

## 12. Useful Repo Files

- `setup.sh` - macOS setup helper
- `restart.sh` - macOS/Linux restart helper
- `setup.bat` - Windows setup helper
- `restart.bat` - Windows restart helper
- `backend/requirements.txt` - backend Python dependencies
- `backend/app/main.py` - FastAPI app, CORS, startup setup
- `facetrack_mobile/lib/config/app_config.dart` - mobile backend URL config
- `facetrack_mobile/android/app/build.gradle.kts` - Android NDK version

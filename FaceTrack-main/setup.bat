@echo off
:: ─────────────────────────────────────────────────────────────────────────────
:: FaceTrack — one-shot setup script for Windows
:: Run this script from the project root directory.
:: ─────────────────────────────────────────────────────────────────────────────

setlocal EnableDelayedExpansion
set "SCRIPT_DIR=%~dp0"
set "BACKEND=%SCRIPT_DIR%backend"
set "FRONTEND=%SCRIPT_DIR%frontend"

echo.
echo =^> FaceTrack Setup (Windows)
echo.

:: ── 1. Check Python ─────────────────────────────────────────────────────────
where python >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ERROR: Python not found in PATH.
    echo        Download and install Python 3.10+ from https://www.python.org/downloads/
    echo        Make sure to check "Add Python to PATH" during installation.
    pause
    exit /b 1
)
for /f "tokens=*" %%v in ('python --version 2^>^&1') do echo OK: %%v

:: ── 2. Check cmake (needed for dlib / face_recognition) ─────────────────────
where cmake >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo.
    echo ERROR: cmake not found in PATH.
    echo        face_recognition requires cmake + dlib to compile.
    echo        Options to install cmake on Windows:
    echo          1. Download from https://cmake.org/download/ and add to PATH
    echo          2. Run:  winget install Kitware.CMake
    echo          3. Run:  choco install cmake  (if Chocolatey is installed)
    echo.
    echo        After installing cmake, re-run this script.
    pause
    exit /b 1
)
echo OK: cmake found

:: ── 3. Check Node.js / npm ──────────────────────────────────────────────────
where npm >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ERROR: npm not found in PATH.
    echo        Download and install Node.js from https://nodejs.org/
    pause
    exit /b 1
)
for /f "tokens=*" %%v in ('node --version 2^>^&1') do echo OK: Node.js %%v

:: ── 4. Python virtual environment ───────────────────────────────────────────
echo.
echo =^> Setting up Python virtual environment ...
cd /d "%BACKEND%"

if not exist "venv\" (
    python -m venv venv
    echo OK: Virtual environment created.
) else (
    echo OK: Virtual environment already exists.
)

call venv\Scripts\activate.bat

:: ── 5. Upgrade pip ──────────────────────────────────────────────────────────
echo =^> Upgrading pip ...
python -m pip install --upgrade pip -q

:: ── 6. Install Python packages ───────────────────────────────────────────────
echo =^> Installing Python packages ... (dlib may take several minutes to compile)
pip install -r requirements.txt
if %ERRORLEVEL% neq 0 (
    echo.
    echo ERROR: pip install failed.
    echo        If dlib failed to compile, make sure Visual Studio Build Tools are installed.
    echo        Download from: https://visualstudio.microsoft.com/visual-cpp-build-tools/
    echo        Select "Desktop development with C++" workload.
    pause
    exit /b 1
)

echo.
echo Backend setup complete.

:: ── 7. Frontend ──────────────────────────────────────────────────────────────
echo =^> Installing frontend packages ...
cd /d "%FRONTEND%"
call npm install
if %ERRORLEVEL% neq 0 (
    echo ERROR: npm install failed.
    pause
    exit /b 1
)

echo.
echo Frontend setup complete.
echo.
echo ─────────────────────────────────────────────────────────────
echo   HOW TO RUN:
echo.
echo   Terminal 1 — Backend:
echo     cd backend
echo     venv\Scripts\activate
echo     uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
echo.
echo   Terminal 2 — Frontend:
echo     cd frontend
echo     npm run dev
echo.
echo   Then open:  http://localhost:5173
echo   API docs:   http://localhost:8000/docs
echo ─────────────────────────────────────────────────────────────
echo.
pause

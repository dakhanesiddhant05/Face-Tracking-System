@echo off
:: ============================================================
:: FaceTrack — Restart All Services (Windows)
:: Run this script from the project root directory.
:: ============================================================

setlocal EnableDelayedExpansion
set "PROJECT_DIR=%~dp0"
set "BACKEND_DIR=%PROJECT_DIR%backend"
set "FRONTEND_DIR=%PROJECT_DIR%frontend"
set "LOG_DIR=%PROJECT_DIR%logs"

if not exist "%LOG_DIR%\" mkdir "%LOG_DIR%"

echo.
echo ╔══════════════════════════════════════╗
echo ║   FaceTrack — Restarting Services    ║
echo ╚══════════════════════════════════════╝
echo.

:: ── 1. Kill existing processes ────────────────────────────────
echo ^> Stopping existing processes...

:: Kill process on port 8000 (backend)
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":8000 " ^| findstr "LISTENING"') do (
    taskkill /PID %%p /F >nul 2>&1
    echo   OK Backend (port 8000) stopped
)

:: Kill process on port 5173 (frontend)
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5173 " ^| findstr "LISTENING"') do (
    taskkill /PID %%p /F >nul 2>&1
    echo   OK Frontend (port 5173) stopped
)

timeout /t 1 /nobreak >nul

:: ── 2. Database — verify ──────────────────────────────────────
echo.
echo ^> Checking database...
if exist "%BACKEND_DIR%\facetrack.db" (
    echo   OK Database found: %BACKEND_DIR%\facetrack.db
) else (
    echo   . Database not found — will be created on backend startup
)

:: ── 3. Check venv ─────────────────────────────────────────────
if not exist "%BACKEND_DIR%\venv\Scripts\uvicorn.exe" (
    echo.
    echo   ERROR: Python venv not found at %BACKEND_DIR%\venv
    echo          Run setup.bat first to initialise the project.
    pause
    exit /b 1
)

:: ── 4. Start Backend ──────────────────────────────────────────
echo.
echo ^> Starting backend (FastAPI on port 8000)...
cd /d "%BACKEND_DIR%"
start "FaceTrack-Backend" /min cmd /c "venv\Scripts\activate && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 > "%LOG_DIR%\backend.log" 2>&1"
echo   OK Backend started — logs: logs\backend.log

:: ── 5. Start Frontend ─────────────────────────────────────────
echo.
echo ^> Starting frontend (Vite on port 5173)...
cd /d "%FRONTEND_DIR%"

if not exist "node_modules\" (
    echo   Installing npm dependencies...
    call npm install --silent
)

start "FaceTrack-Frontend" /min cmd /c "npm run dev -- --host > "%LOG_DIR%\frontend.log" 2>&1"
echo   OK Frontend started — logs: logs\frontend.log

:: ── 6. Health check ───────────────────────────────────────────
echo.
echo ^> Waiting for services to be ready...
timeout /t 5 /nobreak >nul

set BACKEND_OK=false
for /l %%i in (1,1,10) do (
    if "!BACKEND_OK!"=="false" (
        curl -sf http://localhost:8000/health >nul 2>&1
        if !ERRORLEVEL! equ 0 set BACKEND_OK=true
        if "!BACKEND_OK!"=="false" timeout /t 1 /nobreak >nul
    )
)

set FRONTEND_OK=false
for /l %%i in (1,1,10) do (
    if "!FRONTEND_OK!"=="false" (
        curl -sf http://localhost:5173 >nul 2>&1
        if !ERRORLEVEL! equ 0 set FRONTEND_OK=true
        if "!FRONTEND_OK!"=="false" timeout /t 1 /nobreak >nul
    )
)

:: ── 7. Summary ────────────────────────────────────────────────
echo.
echo ╔══════════════════════════════════════╗
echo ║           Service Status             ║
echo ╠══════════════════════════════════════╣
if "!BACKEND_OK!"=="true"  (echo ║  Backend   OK  http://localhost:8000  ║) else (echo ║  Backend   NO  failed (check backend.log)  ║)
if "!FRONTEND_OK!"=="true" (echo ║  Frontend  OK  http://localhost:5173  ║) else (echo ║  Frontend  NO  failed (check frontend.log) ║)
echo ║  Database  OK  SQLite (auto-managed) ║
echo ╚══════════════════════════════════════╝
echo.
echo   To tail logs:
echo     type %LOG_DIR%\backend.log
echo     type %LOG_DIR%\frontend.log
echo.
echo   To stop all services:
echo     Run stop.bat  OR  use Task Manager to close FaceTrack-Backend/Frontend windows
echo.
pause

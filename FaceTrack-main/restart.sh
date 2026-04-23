#!/bin/bash

# ============================================================
# FaceTrack — Restart All Services
# ============================================================

set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$PROJECT_DIR/backend"
FRONTEND_DIR="$PROJECT_DIR/frontend"
LOG_DIR="$PROJECT_DIR/logs"

mkdir -p "$LOG_DIR"

echo ""
echo "╔══════════════════════════════════════╗"
echo "║     FaceTrack — Restarting Services  ║"
echo "╚══════════════════════════════════════╝"
echo ""

# ── 1. Kill existing processes ────────────────────────────────
echo "► Stopping existing processes..."

# Kill uvicorn (backend)
if lsof -ti:8000 &>/dev/null; then
    lsof -ti:8000 | xargs kill -9 2>/dev/null && echo "  OK Backend (port 8000) stopped"
else
    echo "  · Backend not running on port 8000"
fi

# Kill Vite dev server (frontend)
if lsof -ti:5173 &>/dev/null; then
    lsof -ti:5173 | xargs kill -9 2>/dev/null && echo "  OK Frontend (port 5173) stopped"
else
    echo "  · Frontend not running on port 5173"
fi

sleep 1

# ── 2. Database — verify / recreate ──────────────────────────
echo ""
echo "► Checking database..."
DB_FILE="$BACKEND_DIR/facetrack.db"
if [ -f "$DB_FILE" ]; then
    echo "  OK Database found: $DB_FILE"
else
    echo "  · Database not found — will be created on backend startup"
fi

# ── 3. Start Backend ──────────────────────────────────────────
echo ""
echo "► Starting backend (FastAPI on port 8000)..."
cd "$BACKEND_DIR"

if [ ! -f "venv/bin/uvicorn" ]; then
    echo "  ERROR: Python venv not found at $BACKEND_DIR/venv"
    echo "         Run setup.sh first to initialise the project."
    exit 1
fi

UVICORN="$BACKEND_DIR/venv/bin/uvicorn"
nohup "$UVICORN" app.main:app --reload --host 0.0.0.0 --port 8000 \
    > "$LOG_DIR/backend.log" 2>&1 &
BACKEND_PID=$!
echo "  OK Backend started (PID $BACKEND_PID) — logs: logs/backend.log"
# ── 4. Start Frontend ─────────────────────────────────────────
echo ""
echo "► Starting frontend (Vite on port 5173)..."
cd "$FRONTEND_DIR"

if [ ! -d "node_modules" ]; then
    echo "  Installing npm dependencies..."
    npm install --silent
fi

nohup npm run dev -- --host \
    > "$LOG_DIR/frontend.log" 2>&1 &
FRONTEND_PID=$!
echo "  OK Frontend started (PID $FRONTEND_PID) — logs: logs/frontend.log"

# ── 5. Health check ───────────────────────────────────────────
echo ""
echo "► Waiting for services to be ready..."
sleep 4

BACKEND_OK=false
for i in {1..10}; do
    if curl -sf http://localhost:8000/health &>/dev/null; then
        BACKEND_OK=true
        break
    fi
    sleep 1
done

FRONTEND_OK=false
for i in {1..10}; do
    if curl -sf http://localhost:5173 &>/dev/null; then
        FRONTEND_OK=true
        break
    fi
    sleep 1
done

# ── 6. Summary ────────────────────────────────────────────────
echo ""
echo "╔══════════════════════════════════════╗"
echo "║           Service Status             ║"
echo "╠══════════════════════════════════════╣"
if $BACKEND_OK;  then echo "║  Backend   OK  http://localhost:8000  ║"
else                  echo "║  Backend   NO  failed (check backend.log)║"; fi
if $FRONTEND_OK; then echo "║  Frontend  OK  http://localhost:5173  ║"
else                  echo "║  Frontend  NO  failed (check frontend.log)║"; fi
echo "║  Database  OK  SQLite (auto-managed) ║"
echo "╚══════════════════════════════════════╝"
echo ""
echo "  Backend PID  : $BACKEND_PID"
echo "  Frontend PID : $FRONTEND_PID"
echo ""
echo "  To tail logs:"
echo "    tail -f $LOG_DIR/backend.log"
echo "    tail -f $LOG_DIR/frontend.log"
echo ""
echo "  To stop all services:"
echo "    lsof -ti:8000,5173 | xargs kill -9"
echo ""

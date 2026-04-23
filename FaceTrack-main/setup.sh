#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# FaceTrack — one-shot setup script for macOS
# ─────────────────────────────────────────────────────────────────────────────
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$SCRIPT_DIR/backend"
FRONTEND="$SCRIPT_DIR/frontend"

echo "==> FaceTrack Setup"
echo ""

# ── 1. Check Homebrew ────────────────────────────────────────────────────────
if ! command -v brew &>/dev/null; then
  echo "ERROR: Homebrew not found. Install it from https://brew.sh then re-run."
  exit 1
fi

# ── 2. Install cmake (needed for dlib / face_recognition) ───────────────────
if ! command -v cmake &>/dev/null; then
  echo "==> Installing cmake via Homebrew …"
  brew install cmake
else
  echo "OK: cmake already installed"
fi

# ── 3. Python virtual environment ───────────────────────────────────────────
echo "==> Setting up Python virtual environment …"
cd "$BACKEND"
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip -q

# ── 4. Install Python packages (face_recognition needs cmake + dlib) ─────────
echo "==> Installing Python packages … (dlib may take a few minutes to compile)"
pip install -r requirements.txt

echo ""
echo "Backend setup complete."

# ── 5. Frontend ──────────────────────────────────────────────────────────────
echo "==> Installing frontend packages …"
cd "$FRONTEND"
npm install

echo ""
echo "Frontend setup complete."
echo ""
echo "─────────────────────────────────────────────────────────────"
echo "  HOW TO RUN:"
echo ""
echo "  Terminal 1 — Backend:"
echo "    cd backend && source venv/bin/activate"
echo "    uvicorn app.main:app --reload --host 0.0.0.0 --port 8000"
echo ""
echo "  Terminal 2 — Frontend:"
echo "    cd frontend && npm run dev"
echo ""
echo "  Then open:  http://localhost:5173"
echo "  API docs:   http://localhost:8000/docs"
echo "─────────────────────────────────────────────────────────────"

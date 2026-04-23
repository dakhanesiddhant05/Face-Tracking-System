import asyncio
import base64
import io
import json
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from PIL import Image

from ..database import SessionLocal
from ..services.face_service import encoding_cache, recognize_faces

router = APIRouter()

# Thread pool for CPU-bound face recognition — keeps the async event loop free
# so HTTP endpoints (mark-direct, etc.) can respond while recognition runs
_executor = ThreadPoolExecutor(max_workers=2)


@router.websocket("/ws/camera")
async def camera_websocket(websocket: WebSocket):
    """
    Streams JPEG frames from the browser, runs face recognition in a thread pool
    (non-blocking), and returns bounding boxes + student names in real time.
    Expects JSON: {"frame": "<base64-encoded JPEG>"}
    Returns JSON: {"faces": [...], "count": N}
    """
    await websocket.accept()
    db = SessionLocal()
    loop = asyncio.get_event_loop()
    try:
        while True:
            try:
                data = await asyncio.wait_for(
                    websocket.receive_text(), timeout=30.0
                )
            except asyncio.TimeoutError:
                await websocket.send_text(json.dumps({"error": "timeout"}))
                break

            try:
                payload = json.loads(data)
                frame_b64 = payload.get("frame")
                if not frame_b64:
                    continue
                img_bytes = base64.b64decode(frame_b64)
                pil_image = Image.open(io.BytesIO(img_bytes)).convert("RGB")
                img_array = np.array(pil_image)
            except Exception:
                await websocket.send_text(json.dumps({"error": "invalid frame"}))
                continue

            known_encodings = encoding_cache.get(db)

            # Run CPU-intensive recognition in thread pool — does NOT block the
            # event loop, so HTTP requests like mark-direct can proceed concurrently
            matches, total_detected = await loop.run_in_executor(
                _executor, recognize_faces, img_array, known_encodings
            )

            await websocket.send_text(
                json.dumps({"faces": matches, "count": total_detected})
            )
    except WebSocketDisconnect:
        pass
    finally:
        db.close()

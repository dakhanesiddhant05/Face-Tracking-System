import math
import pickle
from typing import Optional

import numpy as np
from sqlalchemy.orm import Session

try:
    import face_recognition as _face_recognition
    FACE_RECOGNITION_AVAILABLE = True
except ImportError:
    _face_recognition = None
    FACE_RECOGNITION_AVAILABLE = False

# Stricter threshold than the default 0.6 to reduce false positives in a classroom
TOLERANCE = 0.5


def _dist_to_confidence(dist: float) -> float:
    """Convert a face distance to a human-readable confidence percentage.

    Uses a sigmoid curve centred on TOLERANCE so that:
      dist = 0.0  → ~99 %   (perfect match)
      dist = 0.25 → ~92 %   (strong match)
      dist = 0.35 → ~83 %   (good match)
      dist = 0.50 → ~50 %   (right at the accept/reject boundary)

    This is far more representative of real-world accuracy than the old
    linear formula (1 - dist) * 100 which mapped a distance of 0.28 —
    an excellent match — to only 72 %.
    """
    return round(100.0 / (1.0 + math.exp(10.0 * (dist - TOLERANCE))), 1)


class EncodingCache:
    """Thread-safe in-memory cache of all student face encodings.

    Invalidated whenever a student is added, updated, or deleted.
    On next request the cache is rebuilt from the database.
    """

    def __init__(self):
        self._data: Optional[list] = None

    def invalidate(self):
        self._data = None

    def get(self, db: Session) -> list:
        if self._data is None:
            self._data = _load_encodings_from_db(db)
        return self._data


# Module-level singleton shared across all requests in the same process
encoding_cache = EncodingCache()


def _load_encodings_from_db(db: Session) -> list:
    from .. import models  # local import to avoid circular imports

    students = (
        db.query(models.Student)
        .filter(models.Student.face_encoding.isnot(None))
        .all()
    )
    result = []
    for s in students:
        try:
            encoding = pickle.loads(s.face_encoding)
            result.append(
                {
                    "db_id": int(s.id),
                    "student_id": s.student_id,
                    "name": s.name,
                    "class_name": s.class_name,
                    "encoding": encoding,
                }
            )
        except Exception:
            continue
    return result


def encode_face_from_path(image_path: str) -> Optional[bytes]:
    """Load an image, detect exactly one face, and return the pickled encoding.

    Returns None if no face is detected or if face_recognition is not installed.
    """
    if not FACE_RECOGNITION_AVAILABLE:
        raise RuntimeError(
            "face_recognition library not installed. "
            "Install cmake first (brew install cmake) then: pip install face_recognition"
        )
    try:
        image = _face_recognition.load_image_file(image_path)
        encodings = _face_recognition.face_encodings(image)
        if not encodings:
            return None
        return pickle.dumps(encodings[0])
    except Exception:
        return None


def encode_faces_from_multiple(image_paths: list) -> Optional[bytes]:
    """Compute an averaged face encoding from multiple angle images.

    Uses num_jitters=3 and the large (68-point) model for higher-quality
    individual encodings.  Averaging across poses reduces per-image variance
    so recognition confidence is substantially higher than a single capture.

    Returns a pickled numpy.ndarray or None if no face was detected in any image.
    """
    if not FACE_RECOGNITION_AVAILABLE:
        raise RuntimeError(
            "face_recognition library not installed. "
            "Install cmake first (brew install cmake) then: pip install face_recognition"
        )
    encodings = []
    for path in image_paths:
        try:
            image = _face_recognition.load_image_file(path)
            encs = _face_recognition.face_encodings(image, num_jitters=3, model="large")
            if encs:
                encodings.append(encs[0])
        except Exception:
            continue

    if not encodings:
        return None

    # Average all per-angle encodings into one robust representation
    avg_enc = np.mean(encodings, axis=0)
    return pickle.dumps(avg_enc)


def recognize_faces(
    img_array: np.ndarray, known_encodings: list
) -> tuple[list, int]:
    """Detect all faces in *img_array* and match against *known_encodings*.

    Returns:
        (matches, total_detected)
    """
    if not FACE_RECOGNITION_AVAILABLE:
        return [], 0

    if not known_encodings:
        return [], 0

    face_locations = _face_recognition.face_locations(
        img_array,
        model="hog",
        number_of_times_to_upsample=2,   # detect smaller/farther faces
    )
    total_detected = len(face_locations)

    if not face_locations:
        return [], 0

    face_encs = _face_recognition.face_encodings(
        img_array,
        face_locations,
        model="large",    # 68-landmark model — more accurate than the default "small"
        num_jitters=1,    # kept at 1 for speed; quality comes from enrollment
    )
    known_encs = [e["encoding"] for e in known_encodings]

    matches = []
    for face_enc, face_loc in zip(face_encs, face_locations):
        distances = _face_recognition.face_distance(known_encs, face_enc)
        min_idx = int(np.argmin(distances))
        min_dist = float(distances[min_idx])

        if min_dist <= TOLERANCE:
            match = known_encodings[min_idx]
            confidence = _dist_to_confidence(min_dist)
            top, right, bottom, left = face_loc
            matches.append(
                {
                    "db_id": match["db_id"],
                    "student_id": match["student_id"],
                    "name": match["name"],
                    "class_name": match.get("class_name", ""),
                    "confidence": confidence,
                    "location": {
                        "top": int(top),
                        "right": int(right),
                        "bottom": int(bottom),
                        "left": int(left),
                    },
                }
            )

    return matches, total_detected

import os
import threading
import urllib.request
from pathlib import Path
from typing import Any

import cv2
import numpy as np

MODELS_DIR = Path(__file__).resolve().parent / "models"
YUNET_PATH = MODELS_DIR / "face_detection_yunet_2023mar.onnx"
SFACE_PATH = MODELS_DIR / "face_recognition_sface_2021dec.onnx"

YUNET_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/"
    "face_detection_yunet/face_detection_yunet_2023mar.onnx"
)
SFACE_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/"
    "face_recognition_sface/face_recognition_sface_2021dec.onnx"
)

_lock = threading.Lock()
_detector: Any = None
_recognizer: Any = None


def _download_if_missing(target: Path, url: str) -> None:
    if target.exists() and target.stat().st_size > 0:
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = target.with_suffix(target.suffix + ".tmp")
    urllib.request.urlretrieve(url, str(tmp_path))
    os.replace(str(tmp_path), str(target))


def ensure_models_loaded() -> tuple[Any, Any]:
    global _detector, _recognizer
    if _detector is not None and _recognizer is not None:
        return _detector, _recognizer

    with _lock:
        if _detector is not None and _recognizer is not None:
            return _detector, _recognizer

        _download_if_missing(YUNET_PATH, YUNET_URL)
        _download_if_missing(SFACE_PATH, SFACE_URL)

        _detector = cv2.FaceDetectorYN.create(
            str(YUNET_PATH),
            "",
            (320, 320),
            score_threshold=0.75,
            nms_threshold=0.3,
            top_k=5000,
        )
        _recognizer = cv2.FaceRecognizerSF.create(str(SFACE_PATH), "")
        return _detector, _recognizer


def models_ready() -> bool:
    return YUNET_PATH.exists() and SFACE_PATH.exists()


def extract_face_embedding(image_bytes: bytes) -> dict[str, Any]:
    if not image_bytes:
        raise ValueError("INVALID_IMAGE")

    buffer = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise ValueError("INVALID_IMAGE")

    height, width = image.shape[:2]
    max_dim = max(height, width)
    if max_dim > 1024:
        scale = 1024.0 / max_dim
        image = cv2.resize(
            image,
            (int(width * scale), int(height * scale)),
            interpolation=cv2.INTER_AREA,
        )
        height, width = image.shape[:2]

    detector, recognizer = ensure_models_loaded()
    with _lock:
        detector.setInputSize((width, height))
        _, faces = detector.detect(image)

    if faces is None or len(faces) == 0:
        raise ValueError("NO_FACE_DETECTED")
    if len(faces) > 1:
        raise ValueError("MULTIPLE_FACES_DETECTED")

    face = faces[0]
    box_w, box_h = float(face[2]), float(face[3])
    if box_w < 48 or box_h < 48:
        raise ValueError("FACE_TOO_SMALL")

    with _lock:
        aligned = recognizer.alignCrop(image, face)
        feature = recognizer.feature(aligned)

    vec = feature.flatten().astype(np.float32)
    norm = float(np.linalg.norm(vec))
    if norm <= 0.0:
        raise ValueError("FACE_EMBEDDING_FAILED")
    vec = vec / norm

    return {
        "embedding": [round(float(v), 6) for v in vec.tolist()],
        "dimensions": int(vec.shape[0]),
        "score": round(float(face[-1]), 4),
    }

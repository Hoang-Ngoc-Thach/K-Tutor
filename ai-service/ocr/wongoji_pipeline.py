import os
os.environ.setdefault("PYTHONUTF8", "1")
import sys
sys.modules["torch"] = None

import time
import cv2
import numpy as np
from pathlib import Path
from align2 import _norm, align

MODEL_DIR = Path(os.getenv("MODEL_DIR", ""))
PADDLEOCR_DIR = Path(os.getenv("PADDLEOCR_DIR", ""))
MODEL_FILES = [MODEL_DIR / "model_v2_config.yml", MODEL_DIR / "model_v2_best_accuracy.pdparams", PADDLEOCR_DIR / "ppocrv5_korean_dict.txt"]
model_loaded = all(path.is_file() for path in MODEL_FILES)
ocr_engine = None
if model_loaded:
    try:
        from paddleocr import PaddleOCR
        ocr_engine = PaddleOCR(use_angle_cls=False, lang="korean", rec_model_dir=str(MODEL_DIR), rec_char_dict_path=str(MODEL_FILES[2]), use_gpu=False, show_log=False)
    except Exception:
        model_loaded = False


def process_wongoji_image(image_bytes, corners, rows, rotation_deg=0, tilt_deg=0.0):
    if not model_loaded or ocr_engine is None:
        raise RuntimeError("OCR_MODEL_UNAVAILABLE")
    started = time.time()
    image = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("INVALID_IMAGE")
    if rotation_deg in (90, 180, 270):
        image = cv2.rotate(image, {90: cv2.ROTATE_90_CLOCKWISE, 180: cv2.ROTATE_180, 270: cv2.ROTATE_90_COUNTERCLOCKWISE}[rotation_deg])
    h, w = image.shape[:2]
    matrix = cv2.getRotationMatrix2D((w / 2, h / 2), tilt_deg, 1)
    image = cv2.warpAffine(image, matrix, (w, h), borderMode=cv2.BORDER_REPLICATE)
    source = np.asarray(corners, dtype=np.float32)
    target = np.asarray([[0, 0], [1200, 0], [1200, rows * 88], [0, rows * 88]], dtype=np.float32)
    warped = cv2.warpPerspective(image, cv2.getPerspectiveTransform(source, target), (1200, rows * 88), borderMode=cv2.BORDER_REPLICATE)
    flat = cv2.cvtColor(warped, cv2.COLOR_BGR2GRAY)
    T, H, X, info = align(flat, rows, 25)
    output_rows, confidences, flags = [], [], []
    for r in range(rows):
        y0, y1 = max(0, round(T[r]) - 10), min(flat.shape[0], round(T[r] + H[r]) + 10)
        strip = flat[y0:y1]
        cells, row_conf, row_flags = [""] * 25, [None] * 25, []
        resized = cv2.resize(strip, (960, 48))
        recognized = ocr_engine.ocr(resized, cls=False) if ocr_engine else []
        for entry in (recognized[0] if recognized and recognized[0] else []):
            box, (text, probability) = entry
            midpoint = (float(box[0][0]) + float(box[1][0]) + float(box[2][0]) + float(box[3][0])) / 4
            original_x = midpoint * (strip.shape[1] / 960)
            column = min(24, max(0, int(original_x / (flat.shape[1] / 25))))
            if row_conf[column] is None or probability > row_conf[column]:
                cells[column] = text[:2]
                row_conf[column] = float(probability)
        for c in range(25):
            x0, x1 = round(c * 48) + 5, min(flat.shape[1], round((c + 1) * 48) - 5)
            patch = strip[:, x0:x1]
            inked = patch.size and (_norm(patch) > 0).mean() >= 0.07
            probability = row_conf[c]
            if inked and probability is None:
                row_flags.append({"row": r, "column": c, "needs_input": True, "low_conf": False})
            elif probability is not None and probability < 0.70:
                row_flags.append({"row": r, "column": c, "needs_input": False, "low_conf": True})
        output_rows.append(cells)
        confidences.append(row_conf)
        flags.append([flag for flag in row_flags if flag])
    return {"rows": output_rows, "confidences": confidences, "flags": flags, "alignScore": float(info.get("score", 0)), "alignWarning": abs(info["sy"]) < 3 or info["sx"] < 3, "elapsedMs": round((time.time() - started) * 1000)}

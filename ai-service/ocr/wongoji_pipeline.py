import os

os.environ.setdefault("PYTHONUTF8", "1")
import sys

sys.modules["torch"] = None

import importlib.util
import time
from pathlib import Path

import cv2
import numpy as np
import yaml

from align2 import _norm, align

try:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except Exception:
    pass


def _resolve_nested_dir(env_value: str, expected_child: str) -> Path | None:
    if not env_value:
        return None
    base = Path(env_value)
    if (base / expected_child).exists():
        return base
    nested = base / base.name
    if (nested / expected_child).exists():
        return nested
    return base


MODEL_DIR = _resolve_nested_dir(os.getenv("MODEL_DIR", ""), "model_v2_config.yml")
PADDLEOCR_DIR = _resolve_nested_dir(os.getenv("PADDLEOCR_DIR", ""), "ppocr")

INK_THRESHOLD = 0.07
LOW_CONF_THRESHOLD = 0.70

model_loaded = False
_ocr_model = None
_characters = None


def _load_ctc_characters(paddleocr_dir: Path, cfg: dict) -> list[str]:
    try:
        from ppocr.postprocess import build_post_process

        post = build_post_process(cfg["PostProcess"], cfg["Global"])
        return post.character
    except ModuleNotFoundError:
        rec_path = paddleocr_dir / "ppocr" / "postprocess" / "rec_postprocess.py"
        spec = importlib.util.spec_from_file_location("rec_postprocess_direct", str(rec_path))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        post = mod.CTCLabelDecode(**cfg["PostProcess"], **cfg["Global"])
        return post.character


def _init_model():
    global model_loaded, _ocr_model, _characters
    if not MODEL_DIR or not PADDLEOCR_DIR:
        return
    cfg_path = MODEL_DIR / "model_v2_config.yml"
    weights_path = MODEL_DIR / "model_v2_best_accuracy.pdparams"
    dict_path = MODEL_DIR / "ppocrv5_korean_dict.txt"
    if not dict_path.is_file():
        dict_path = PADDLEOCR_DIR / "ppocr" / "utils" / "dict" / "ppocrv5_korean_dict.txt"
    if not (cfg_path.is_file() and weights_path.is_file() and dict_path.is_file() and PADDLEOCR_DIR.is_dir()):
        return

    try:
        if str(PADDLEOCR_DIR) not in sys.path:
            sys.path.insert(0, str(PADDLEOCR_DIR))
        import paddle
        from ppocr.modeling.architectures import build_model

        with open(cfg_path, encoding="utf-8") as f:
            cfg = yaml.safe_load(f)
        cfg["Global"]["use_gpu"] = False
        cfg["Global"]["character_dict_path"] = str(dict_path)
        chars = _load_ctc_characters(PADDLEOCR_DIR, cfg)
        char_num = len(chars)
        cfg["Architecture"]["Head"]["out_channels_list"] = {
            "CTCLabelDecode": char_num,
            "SARLabelDecode": char_num + 2,
            "NRTRLabelDecode": char_num + 3,
        }
        model = build_model(cfg["Architecture"])
        state_dict = paddle.load(str(weights_path))
        model.set_state_dict(state_dict)
        model.eval()
        _ocr_model = model
        _characters = chars
        model_loaded = True
    except Exception as error:
        print(f"[OCR] Failed to initialize model: {error}", file=sys.stderr)
        model_loaded = False
        _ocr_model = None
        _characters = None


_init_model()


def _preprocess_row(img_bgr, img_h=48, img_w=960):
    h, w = img_bgr.shape[:2]
    ratio = w / float(max(1, h))
    resized_w = min(img_w, max(1, int(np.ceil(img_h * ratio))))
    resized = cv2.resize(img_bgr, (resized_w, img_h))
    resized = resized.astype("float32").transpose((2, 0, 1)) / 255.0
    resized = (resized - 0.5) / 0.5
    padded = np.zeros((3, img_h, img_w), dtype=np.float32)
    padded[:, :, :resized_w] = resized
    return padded, resized_w


def _ctc_decode_with_steps(probs, characters):
    preds_idx = probs.argmax(axis=1)
    preds_prob = probs.max(axis=1)
    t_len = len(preds_idx)
    tokens = []
    i = 0
    while i < t_len:
        idx = int(preds_idx[i])
        if idx == 0:
            i += 1
            continue
        j = i + 1
        while j < t_len and int(preds_idx[j]) == idx:
            j += 1
        ch = characters[idx]
        prob = float(preds_prob[i:j].max())
        t_mid = 0.5 * (i + (j - 1))
        tokens.append((ch, prob, t_mid))
        i = j
    return tokens


def process_wongoji_image(image_bytes, corners, rows, cols=25, rotation_deg=0, tilt_deg=0.0):
    if not model_loaded or _ocr_model is None or _characters is None:
        raise RuntimeError("OCR_MODEL_UNAVAILABLE")

    import paddle

    started = time.time()
    image = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("INVALID_IMAGE")

    #Xoay ảnh theo góc người dùng lựa chọn.
    if rotation_deg in (90, 180, 270):
        rotate_map = {
            90: cv2.ROTATE_90_CLOCKWISE,
            180: cv2.ROTATE_180,
            270: cv2.ROTATE_90_COUNTERCLOCKWISE,
        }
        image = cv2.rotate(image, rotate_map[rotation_deg])

    #Làm phẳng giấy bằng 4 góc
    if tilt_deg:
        h, w = image.shape[:2]
        matrix = cv2.getRotationMatrix2D((w / 2.0, h / 2.0), -tilt_deg, 1.0)
        image = cv2.warpAffine(image, matrix, (w, h), borderMode=cv2.BORDER_REPLICATE)

    source = np.asarray(corners, dtype=np.float32)
    target_w, target_h = cols * 48, rows * 88
    target = np.asarray([[0, 0], [target_w, 0], [target_w, target_h], [0, target_h]], dtype=np.float32)
    warped = cv2.warpPerspective(
        image,
        cv2.getPerspectiveTransform(source, target),
        (target_w, target_h),
        borderMode=cv2.BORDER_REPLICATE,
    )

    T_rows, H_row, X_cols, info = align(warped, rows, cols)
    gray = cv2.cvtColor(warped, cv2.COLOR_BGR2GRAY).astype(np.float32)
    ink_map = _norm(gray)

    pad = 60
    my = 10
    padded_flat = cv2.copyMakeBorder(warped, pad, pad, 0, 0, cv2.BORDER_REPLICATE)

    #Nhận diện chữ theo từng dòng
    output_rows, confidences, flags = [], [], []
    for r in range(rows):
        y0 = int(round(float(T_rows[r]))) - my
        y1 = int(round(float(T_rows[r] + H_row))) + my
        strip = padded_flat[y0 + pad : y1 + pad]
        orig_w = strip.shape[1]

        inp, resized_w = _preprocess_row(strip)
        with paddle.no_grad():
            #đưa ảnh vào model OCR để nhận diện chữ
            logits = _ocr_model(paddle.to_tensor(inp[None, ...]))
            probs = paddle.nn.functional.softmax(logits, axis=-1).numpy()[0]

        t_steps = probs.shape[0]
        tokens = _ctc_decode_with_steps(probs, _characters)

        ink_cells = []
        for c in range(cols):
            cx0 = max(0, int(round(X_cols[c])) + 5)
            cx1 = min(ink_map.shape[1], int(round(X_cols[c + 1])) - 5)
            cy0 = max(0, int(round(T_rows[r])) + 5)
            cy1 = min(ink_map.shape[0], int(round(T_rows[r] + H_row)) - 5)
            patch = ink_map[cy0:cy1, cx0:cx1]
            ink_cells.append(bool(patch.size and (patch > 15).mean() >= INK_THRESHOLD))

        col_tokens = [[] for _ in range(cols)]
        for ch, prob, t_mid in tokens:
            if ch == " ":
                continue
            x_resized = ((t_mid + 0.5) / t_steps) * 960.0
            if x_resized > resized_w:
                continue
            x_orig = x_resized * (orig_w / float(resized_w))
            c_hit = int(np.clip(np.searchsorted(X_cols, x_orig, side="right") - 1, 0, cols - 1))
            col_tokens[c_hit].append((ch, prob))

        # Xác định ô nào có nét mực
        for c in range(cols):
            if len(col_tokens[c]) > 1:
                sorted_toks = sorted(col_tokens[c], key=lambda item: item[1], reverse=True)
                keep = [sorted_toks[0]]
                for extra_tok in sorted_toks[1:]:
                    if c + 1 < cols and ink_cells[c + 1] and not col_tokens[c + 1]:
                        col_tokens[c + 1].append(extra_tok)
                    elif c - 1 >= 0 and ink_cells[c - 1] and not col_tokens[c - 1]:
                        col_tokens[c - 1].append(extra_tok)
                col_tokens[c] = keep

        cells = [""] * cols
        row_conf = [None] * cols
        row_flags = []
        if abs(info["sy"]) < 3 or info["sx"] < 3:
            # Fallback when grid lines are weak: use raw CTC order across inked cells (M6)
            non_space = [(ch, prob) for ch, prob, _ in tokens if ch != " "]
            n_ink = sum(1 for x in ink_cells if x)
            if n_ink > 0 and len(non_space) > n_ink:
                keep_idx = set(
                    i for i, _ in sorted(enumerate(non_space), key=lambda x: x[1][1], reverse=True)[:n_ink]
                )
                non_space = [tok for i, tok in enumerate(non_space) if i in keep_idx]
            it = iter(non_space)
            #Phân phối ký tự vào từng ô
            for c in range(cols):
                if ink_cells[c]:
                    tok = next(it, None)
                    if tok:
                        cells[c] = tok[0][:2]
                        row_conf[c] = round(float(tok[1]), 4)
                        if tok[1] < LOW_CONF_THRESHOLD:
                            row_flags.append({"row": r, "column": c, "needs_input": False, "low_conf": True})
                    else:
                        row_flags.append({"row": r, "column": c, "needs_input": True, "low_conf": False})
        else:
            for c in range(cols):
                if col_tokens[c]:
                    best_ch, best_prob = max(col_tokens[c], key=lambda item: item[1])
                    if not ink_cells[c] and best_prob < 0.80:
                        continue
                    cells[c] = best_ch[:2]
                    row_conf[c] = round(float(best_prob), 4)
                    if best_prob < LOW_CONF_THRESHOLD:
                        row_flags.append({"row": r, "column": c, "needs_input": False, "low_conf": True})
                elif ink_cells[c]:
                    row_flags.append({"row": r, "column": c, "needs_input": True, "low_conf": False})

        output_rows.append(cells)
        confidences.append(row_conf)
        flags.append(row_flags)

    return {
        "rows": output_rows,
        "confidences": confidences,
        "flags": flags,
        "alignScore": {"sy": float(info["sy"]), "sx": float(info["sx"])},
        "alignWarning": bool(abs(info["sy"]) < 3 or info["sx"] < 3),
        "elapsedMs": round((time.time() - started) * 1000),
    }

import numpy as np


def _norm(g):
    gray = g if len(g.shape) == 2 else np.mean(g, axis=2)
    return (gray < 245).astype(np.uint8)


def fit_rows(d, R, P_fixed=None):
    profile = np.asarray(d, dtype=float).reshape(-1)
    height = len(profile)
    pitch = P_fixed or height / max(R, 1)
    starts = np.arange(R, dtype=float) * pitch
    return starts, pitch


def fit_cols(d, T, H, C, cw=48):
    profile = np.asarray(d, dtype=float).reshape(-1)
    width = len(profile)
    pitch = width / max(C, 1)
    return np.arange(C, dtype=float) * pitch, pitch


def align(flat, R, C, P_default=89.8):
    gray = flat if len(flat.shape) == 2 else np.mean(flat, axis=2)
    ink = gray < 235
    row_profile = ink.sum(axis=1)
    col_profile = ink.sum(axis=0)
    ys, hp = fit_rows(row_profile, R)
    xs, wp = fit_cols(col_profile, None, None, C)
    info = {"sy": hp, "sx": wp, "score": float(ink.mean())}
    return ys, np.full(R, max(1.0, hp - 8)), xs, info

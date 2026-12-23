import cv2, numpy as np
#Làm nổi bật nét chữ và đường kẻ
def _norm(g):
    return np.clip(cv2.GaussianBlur(g, (0, 0), 10) - g, 0, None)
    #Tìm vị trí các dòng ngang
def fit_rows(d, R, P_fixed=None):
    """Tim T0, pitch P, box height H. Chi tinh cac vach nam trong anh (hang cuoi co the bi cat)."""
    p = np.median(d, axis=1); p = np.convolve(p, np.ones(3)/3, 'same'); L = len(p)
    best = (-1e18, 0, 89.5, 58)
    prange = [P_fixed] if P_fixed else np.arange(80, 95.01, 0.25)
    for P in prange:
        for H in range(52, 64):
            for T0 in range(-6, 30):
                top = T0 + np.arange(R) * P
                a = np.round(top).astype(int); b = np.round(top + H).astype(int)
                ok = (a >= 0) & (b <= L - 1)
                if ok.sum() < max(4, R // 2): continue
                s = (p[a[ok]].sum() + p[b[ok]].sum()) / (2 * ok.sum())
                if s > best[0]: best = (s, T0, P, H)
    return best[1], best[2], best[3], best[0]
def fit_cols(d, T, H, C, cw=48):
    L = d.shape[1]
    bands = [d[int(t) + 8:int(t) + H - 6].mean(axis=0) for t in T if int(t) + H - 6 <= d.shape[0]]
    p = np.median(np.array(bands), axis=0); p = np.convolve(p, np.ones(3)/3, 'same')
    best = (-1e18, 0, cw)
    for P in np.arange(cw - 5, cw + 5.01, 0.1):
        for X0 in range(-24, 25):
            x = X0 + np.arange(C + 1) * P
            if x.min() < 0 or x.max() > L - 1: continue
            s = p[np.round(x).astype(int)].sum()
            if s > best[0]: best = (s, X0, P)
    X = best[1] + np.arange(C + 1) * best[2]
    # sua nho tung vach +-2
    out = []
    for x in X:
        lo, hi = max(0, int(round(x)) - 2), min(L, int(round(x)) + 3)
        out.append(lo + int(np.argmax(p[lo:hi])))
    return np.array(out, float), best[2], best[0] / (C + 1)
def align(flat, R, C, P_default=89.8):
    g = cv2.cvtColor(flat, cv2.COLOR_BGR2GRAY).astype(np.float32)
    d = _norm(g)
    T0, P, H, sy = fit_rows(d, R)
    if sy < 3:   # anh vach qua mo: dung khoang cach hang trung binh, chi tim vi tri
        T0, P, H, sy = fit_rows(d, R, P_fixed=P_default)
        sy = -sy
    T = T0 + np.arange(R) * P
    X, Px, sx = fit_cols(d, T, H, C)
    return T, H, X, dict(T0=T0, P=P, H=H, Px=Px, sy=sy, sx=sx)
def cut(flat, T, H, X, r, c, mx=3, my=10, out=(54, 78)):
    x0, x1 = int(round(X[c])) - mx, int(round(X[c + 1])) + mx
    y0, y1 = int(round(T[r])) - my, int(round(T[r] + H)) + my
    pad = 40
    p = cv2.copyMakeBorder(flat, pad, pad, pad, pad, cv2.BORDER_REPLICATE)
    cell = p[y0 + pad:y1 + pad, x0 + pad:x1 + pad]
    return cv2.resize(cell, out, interpolation=cv2.INTER_AREA)

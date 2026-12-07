"""AI 지역 배경 7장을 게임 해상도 320x180 픽셀아트로 다시 찍고, 그 지역 보스·잡몹 색에 맞춰 보정해요.
python3 art/survivor/pixelize_bgs.py -> out/backgrounds/<지역>.png (1x), <지역>_x4.png, backgrounds.json, preview_*.png

- 칸 샘플링: 원본을 320x180 칸으로 나눠 칸 가운데(30~70%)의 중앙값을 그 칸 색으로 써요
- 구역 나누기: 하늘(능선 위) / 먼 풍경(산·성·폐허, 지평선 위) / 물(있으면) / 땅
- 색 보정: 구역마다 HSV 평균을 목표값으로 옮겨요(색상은 회전, 채도·명도는 비율). 그래서 무늬·명암은 그대로예요
  보스·잡몹 팔레트와 색상이 겹치지 않게, 명도는 스프라이트 그림자(#5d4249)와 가장 어두운 색(#261b1d)이 보이게 맞췄어요
- 하늘: 보정한 하늘 칸의 줄별 중앙값을 곡선으로 맞춰 줄마다 다른 매끄러운 그라데이션으로 칠해요(구름은 따로 남겨요)
- 나머지: 가장 먼 색부터 고르는 k-평균 + 가까운 색 합치기, 외톨이 점(AI 얼룩) 정리, 지저분한 잡동사니 지우기
"""
import numpy as np, os, json
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out', 'backgrounds') + '/'
W, H = 320, 180

# horizon: 땅이 시작하는 줄, water: 물이 시작하는 줄(없으면 None)
# 목표 HSV(색상 0~360, 채도 0~1, 명도 0~1). None이면 그 구역은 손대지 않아요
BG = {
 'frost_ash': None,  # (눈밭은 pixelize_bg.py)
 'rotten_swamp': dict(src='bg_slime_ai.png', boss='slime_horror', name='썩은 늪',
     horizon=87, water=None,
     sky=(268, .42, .52), far=(262, .22, .42), ground=(88, .30, .40)),
 'ash_crater': dict(src='bg_rock_ai.png', boss='rock_golem', name='잿빛 화구',
     horizon=101, water=None,
     sky=None, far=None, ground=(330, .10, .34)),
 'black_keep': dict(src='bg_dark_ai.png', boss='dark_knight', name='검은 성채',
     horizon=95, water=None,
     sky=None, far=(262, .30, .27), ground=(236, .09, .42)),
 'burning_altar': dict(src='bg_fire_ai.png', boss='fire_demon', name='불타는 제단',
     horizon=95, water=None,
     sky=None, far=(355, .45, .22), ground=(10, .32, .29)),
 'abyss_coast': dict(src='bg_abyss_ai.png', boss='abyss_spawn', name='심연의 해안',
     horizon=98, water=87,
     sky=None, far=(252, .45, .36), water_t=(212, .55, .40), ground=(200, .38, .31)),
 'rusted_harbor': dict(src='bg_mech_ai.png', boss='aqua_mech', name='녹슨 항구',
     horizon=102, water=91,
     sky=('rot', 180, .55, 1.0), far=None, water_t=('set', 205, .45, .95), absorb=22, ground=(212, .12, .37),
     clear=[(158, 262, 180, 320)]),   # 오른쪽 아래 잔해 더미
 'golden_throne': dict(src='bg_gold_ai.png', boss='gold_demon', name='황금 왕좌',
     horizon=103, water=None,
     sky=(42, .45, .90), far=(34, .38, .74), ground=(24, .42, .58)),
}
BG.pop('frost_ash')

def rgb2hsv(c):
    c = c / 255.; r, g, b = c[..., 0], c[..., 1], c[..., 2]
    mx = c.max(-1); mn = c.min(-1); d = mx - mn
    h = np.zeros_like(mx); m = d > 1e-6
    rr = m & (mx == r); gg = m & (mx == g) & ~rr; bb = m & ~rr & ~gg
    h[rr] = ((g - b)[rr] / d[rr]) % 6; h[gg] = (b - r)[gg] / d[gg] + 2; h[bb] = (r - g)[bb] / d[bb] + 4
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    return np.stack([h * 60, s, mx], -1)

def hsv2rgb(x):
    h, s, v = x[..., 0] % 360 / 60, x[..., 1].clip(0, 1), x[..., 2].clip(0, 1)
    i = np.floor(h).astype(int) % 6; f = h - np.floor(h)
    p = v * (1 - s); q = v * (1 - s * f); t = v * (1 - s * (1 - f))
    out = np.zeros(h.shape + (3,))
    for k, (a, b, c) in enumerate([(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]):
        m = i == k; out[m] = np.stack([a[m], b[m], c[m]], -1)
    return out * 255

def grade(cells, mask, tgt):
    if tgt is None or not mask.any(): return
    hsv = rgb2hsv(cells[mask])
    if tgt[0] == 'set':   # 색상을 한 값으로 고정(반사광처럼 색이 튀는 구역용)
        hsv[:, 0] = tgt[1]; hsv[:, 1] *= tgt[2]; hsv[:, 2] *= tgt[3]
        cells[mask] = hsv2rgb(hsv); return
    if tgt[0] == 'rot':   # 평균과 무관하게 색상 회전·채도/명도 배율만 (어두운 실루엣과 밝은 하늘이 섞인 구역용)
        hsv[:, 0] += tgt[1]; hsv[:, 1] *= tgt[2]; hsv[:, 2] *= tgt[3]
        cells[mask] = hsv2rgb(hsv); return
    w = hsv[:, 1] + 1e-3   # 원 평균 색상(채도 가중)
    mh = np.degrees(np.arctan2((np.sin(np.radians(hsv[:, 0])) * w).sum(), (np.cos(np.radians(hsv[:, 0])) * w).sum()))
    ms, mv = hsv[:, 1].mean(), hsv[:, 2].mean()
    hsv[:, 0] += tgt[0] - mh
    hsv[:, 1] *= tgt[1] / max(ms, 1e-3)
    hsv[:, 2] *= tgt[2] / max(mv, 1e-3)
    cells[mask] = hsv2rgb(hsv)

def km(X, k, merge, it=25):
    C = [X[np.argmin(X.sum(1))]]
    for _ in range(k - 1):
        d = np.min(((X[:, None] - np.array(C)[None]) ** 2).sum(2), 1); C.append(X[d.argmax()])
    C = np.array(C, float)
    for _ in range(it):
        lab = ((X[:, None] - C[None]) ** 2).sum(2).argmin(1)
        for j in range(len(C)):
            if (lab == j).any(): C[j] = X[lab == j].mean(0)
    while True:
        D = np.sqrt(((C[:, None] - C[None]) ** 2).sum(2)); np.fill_diagonal(D, 1e9)
        i, j = np.unravel_index(D.argmin(), D.shape)
        if D[i, j] > merge: break
        C = np.delete(C, j, 0)
        lab = ((X[:, None] - C[None]) ** 2).sum(2).argmin(1)
        for t in range(len(C)):
            if (lab == t).any(): C[t] = X[lab == t].mean(0)
    return C

def sample(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(float)
    H0, W0, _ = a.shape; px = W0 / W; py = H0 / H
    cell = np.zeros((H, W, 3))
    for r in range(H):
        ya = int(r * py + py * .3); yb = int(r * py + py * .7) + 1
        for c in range(W):
            xa = int(c * px + px * .3); xb = int(c * px + px * .7) + 1
            cell[r, c] = np.median(a[ya:yb, xa:xb].reshape(-1, 3), 0)
    return cell

def sky_fit(c, hz, deg=4):
    """줄별 중앙값 곡선(하늘 칸만)."""
    rows = np.arange(hz)
    med = np.array([np.median(c[r], 0) for r in rows])
    return np.array([np.polyval(np.polyfit(rows, med[:, k], deg), rows) for k in range(3)]).T

def build(key, P):
    c = sample(os.path.join(HERE, 'ref', P['src']))
    hz = P['horizon']; top_end = P['water'] or hz
    lum = c.sum(2)
    # 1) 하늘 찾기(원본 색으로): 열마다 위에서 내려오며 '바로 위 하늘색'을 따라가요.
    #    더 밝은 칸은 구름(기준색 유지), 기준색에서 확실히 벗어난 칸이 3줄 이어지면 산·건물의 시작이에요
    R = np.arange(H)[:, None]; T = P.get('sky_th', 9)
    tops = np.full(W, top_end); bright = np.zeros((top_end, W), bool)
    for x in range(W):
        ref = c[0, x].copy(); dv = np.zeros(3)
        for r in range(top_end):
            exp = ref + dv
            if lum[r, x] > exp.sum() + 18: bright[r, x] = True; continue
            if all(np.sqrt(((c[min(r + k, top_end - 1), x] - (exp + dv * k)) ** 2).sum()) > T for k in range(3)):
                tops[x] = r; break
            dv = .7 * dv + .3 * (c[r, x] - ref) if r else dv; ref = c[r, x].copy()
    tops = np.minimum(tops, ndimage.median_filter(tops, size=3, mode='nearest'))
    above = R < tops[None]
    # 세로 막대 정리: 이웃 능선(중앙값)보다 높이 솟은 칸 중 하늘 곡선과 가까운 칸은 다시 하늘로 돌려요
    rr = [r for r in range(top_end) if above[r].sum() >= 10]
    md = ndimage.median_filter(np.array([np.median(c[r][above[r]], 0) for r in rr]), size=(5, 1), mode='nearest')
    grad = np.array([np.interp(np.arange(top_end), rr, md[:, k]) for k in range(3)]).T
    dg = np.sqrt(((c[:top_end] - grad[:, None]) ** 2).sum(2))
    base = ndimage.median_filter(tops, size=15, mode='nearest')
    up = np.zeros((H, W), bool); up[:top_end] = (R[:top_end] < base[None]) & ~above[:top_end] & ((dg < P.get('sky_th2', 14)) | (lum[:top_end] > grad.sum(1)[:, None] + 18))
    # 하늘로 돌린 칸은 위쪽 하늘과 이어진 것만
    lab_, _ = ndimage.label(above | up); keep = set(np.unique(lab_[0])) - {0}
    above = np.isin(lab_, list(keep)) & (above | up)
    bright = np.zeros((top_end, W), bool) | (above[:top_end] & (lum[:top_end] > grad.sum(1)[:, None] + 18))
    gl = grad.sum(1); TH = 10
    cloud = above & np.vstack([bright, np.zeros((H - top_end, W), bool)])
    far = (R < top_end) & ~above
    water = np.broadcast_to((R >= top_end) & (R < hz), (H, W)) if P["water"] else np.zeros((H, W), bool)
    ground = np.broadcast_to(R >= hz, (H, W))
    # 2) 구역별 색 보정
    g = c.copy()
    grade(g, np.broadcast_to(R < top_end, (H, W)), P.get('sky'))   # 하늘·먼 풍경은 같은 보정(경계에 이음매가 안 생기게)
    grade(g, water, P.get('water_t')); grade(g, ground, P.get('ground'))
    # 3) 하늘: 보정된 색으로 줄별 그라데이션 (구름 칸은 빼고 맞춰요)
    skycells = above & ~cloud
    rows = [r for r in range(top_end) if skycells[r].sum() >= 8]
    med = np.array([np.median(g[r][skycells[r]], 0) for r in rows])
    deg = 4 if len(rows) > 30 else 2
    sgrad = np.array([np.polyval(np.polyfit(rows, med[:, k], deg), np.arange(top_end)) for k in range(3)]).T
    # 하늘 곡선과 거의 같은 색인 칸(경계 찌꺼기)은 그라데이션으로 흡수해요
    dd = np.sqrt(((g[:top_end] - sgrad[:, None]) ** 2).sum(2))
    skycells[:top_end] |= (dd < P.get('absorb', 9)) & ~cloud[:top_end]
    sky = skycells
    # 4) 나머지 색 줄이기
    X = g[~sky]
    C = km(X, 26, 9)
    lab = np.full((H, W), -1)
    lab[~sky] = ((X[:, None] - C[None]) ** 2).sum(2).argmin(1)
    # 5) 외톨이 점 정리 (불꽃처럼 대비 큰 점은 보존)
    for _ in range(2):
        l2 = lab.copy()
        for y in range(H):
            for x in range(W):
                if lab[y, x] < 0: continue
                nb = [lab[yy, xx] for yy in range(max(0, y - 1), min(H, y + 2)) for xx in range(max(0, x - 1), min(W, x + 2)) if (yy, xx) != (y, x)]
                if lab[y, x] in nb: continue
                vals = [v for v in nb if v >= 0]
                if len(vals) < 5: continue
                mode = max(set(vals), key=vals.count)
                if np.sqrt(((C[lab[y, x]] - C[mode]) ** 2).sum()) < 45: l2[y, x] = mode
        lab = l2
    # 6) 잡동사니 지우기: 사각형 안을 바로 위 땅 줄들의 무늬로 채워요
    for (y0, x0, y1, x1) in P.get('clear', []):
        lab[y0:y1, x0:x1] = lab[y0:y1, x0 - (x1 - x0):x0]   # 바로 왼쪽 땅 무늬를 옮겨 덮어요
    img = np.zeros((H, W, 3))
    for r in range(top_end):
        img[r][sky[r]] = sgrad[r]
    for j in range(len(C)): img[lab == j] = C[j]
    img = np.round(img).clip(0, 255).astype(np.uint8)
    Image.fromarray(img).save(OUT + key + '.png')
    Image.fromarray(img).resize((W * 4, H * 4), 0).save(OUT + key + '_x4.png')
    n = len({tuple(p) for p in img.reshape(-1, 3)})
    print(f'{key:14s} colors(non-sky) {len(C):2d} total {n}')
    return dict(name=P['name'], boss=P['boss'], file=key + '.png', size=[W, H], horizon=hz,
                palette=['#%02x%02x%02x' % tuple(int(v) for v in np.round(cc).clip(0, 255)) for cc in C])

if __name__ == '__main__':
    import sys
    os.makedirs(OUT, exist_ok=True)
    keys = sys.argv[1:] or list(BG)
    meta = {k: build(k, BG[k]) for k in keys}
    jp = OUT + 'backgrounds.json'
    old = json.load(open(jp)) if os.path.exists(jp) else {}
    old.update(meta); json.dump(old, open(jp, 'w'), ensure_ascii=False, indent=1)

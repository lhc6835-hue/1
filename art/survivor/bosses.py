"""보스 20종 생성기.
python3 art/survivor/bosses.py -> art/survivor/out/bosses/ (개별 PNG, 프레임 스트립, 아틀라스, 카탈로그)

- 좀비 팩과 같은 스타일 규칙(외곽선 없음, 중심축, 손이 자루를 덮음, 발밑 그림자)을 크게 키워 적용해요.
- 모든 보스는 정면 대칭: 왼쪽 절반만 그리고 거울로 복사해요(중심축이 정확히 가운데).
  무기처럼 한쪽에만 있는 건 절대 좌표 블록으로 따로 얹어요.
- 사람형 보스는 공용 큰 몸(BIG)에 색과 부품을 얹고, 괴수형은 절반 그림을 직접 그려요.
"""
import json, os, sys, shutil, zipfile
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from zombies import PAL, font

SEM = {'1': 'k', '2': 'b', '3': 'K', '4': 'W', '5': 'K', '6': 'K', '7': 'x', '8': 'c', '9': 'i', '@': 'i',
       '0': 'r', '!': 'K', '+': 'n', '-': 'D', '=': 'K', '^': 'i'}


from bosses_art import BOSSES, BIG


def build(b):
    W = b['W']; half = W // 2
    layers = []  # (y, x, ch)
    def put_half(rows):
        for y, s in rows:
            n = len(s)
            for i, c in enumerate(s):
                if c == '.': continue
                x = half - n + i
                layers.append((y, x, c)); layers.append((y, W - 1 - x, c))
    def put_blocks(rows):
        for y, x, s in rows:
            for i, c in enumerate(s):
                if c != '.': layers.append((y, x + i, c))
    o2 = half - 20; gu = []; gb = []
    for side, y0, y1, c in b.get('grips', []):
        if side == 'l': sx, er, hand = o2 + 6, o2 + 9, [(23, o2 + 6, '112'), (24, o2 + 6, '222')]
        else: sx, er, hand = W - 1 - (o2 + 6), W - 1 - (o2 + 9), [(23, W - 1 - (o2 + 8), '211'), (24, W - 1 - (o2 + 8), '222')]
        gu += [(y, sx, c) for y in range(y0, y1 + 1)]
        gb += [(23, er, '_'), (24, er, '_')] + hand
    put_half(b.get('under_half', [])); put_blocks(b.get('under', []) + gu)
    art = b.get('art') or BIG
    put_half(list(enumerate(art.strip('\n').split('\n'))))
    put_half(b.get('half', [])); put_blocks(gb + b.get('blocks', []))
    ys = [y for y, _, _ in layers]
    y0 = min(ys) - 1; H = max(ys) - y0 + 1
    g = [['.'] * W for _ in range(H)]
    sem = dict(SEM); sem.update(b.get('colors', {}))
    for y, x, c in layers:
        if not (0 <= x < W): continue
        g[y - y0][x] = '.' if c == '_' else sem.get(c, c)
    for r in g:
        for c in r:
            assert c == '.' or c in PAL, (b['id'], c)
    return g

# ---------- 애니메이션 ----------
def copy(g): return [r[:] for r in g]
def empty(w): return ['.'] * w
def body_bottom(g):
    return max(y for y, r in enumerate(g) if any(c not in '.s' for c in r))
def shadow_top(g):
    L = body_bottom(g)
    return L + 1
def legs(g, L):
    r = g[L]; W = len(r); segs = []; cur = []
    for x, c in enumerate(r + ['.']):
        if c not in '.s': cur.append(x)
        elif cur: segs.append(cur); cur = []
    segs = [s for s in segs if len(s) >= 2]
    lf = [s for s in segs if (s[0] + s[-1]) / 2 < W / 2]
    rt = [s for s in segs if (s[0] + s[-1]) / 2 >= W / 2]
    if not lf or not rt: return None
    return max(lf, key=lambda s: s[-1]), min(rt, key=lambda s: s[0])
def breathe(g, L, keep):
    n = copy(g)
    for y in range(L - keep, 0, -1): n[y] = g[y - 1][:]
    n[0] = empty(len(g[0])); return n
def step(g, L, lg, lift):
    n = copy(g)
    for y in range(0, L): n[y] = g[y + 1][:]
    n[L] = g[L][:]
    for x in lg[lift]: n[L][x] = 's' if g[L + 1][x] == 's' else '.'
    return n
def float_up(g):
    S = shadow_top(g); n = copy(g)
    for y in range(0, S - 1): n[y] = g[y + 1][:]
    n[S - 1] = empty(len(g[0])); return n
def flash(g): return [[('F' if c not in '.s' else c) for c in r] for r in g]

def frames(b, g):
    kind = b.get('kind', 'walk'); L = body_bottom(g); slow = b.get('slow', 1.0)
    hit = ([None, 0], [70, 130])
    if kind == 'walk':
        lg = legs(g, L)
        assert lg, b['id']
        fr = [g, breathe(g, L, b.get('waist', 6)), step(g, L, lg, 0), step(g, L, lg, 1), flash(g)]
        an = {'idle': ([0, 1], [int(480 * slow)] * 2), 'walk': ([2, 0, 3, 0], [int(150 * slow)] * 4), 'hit': ([4, 0], [70, 130])}
    elif kind == 'glide':   # 로브 / 몸통이 바닥에 닿는 형태: 숨쉬기 + 들썩임
        fr = [g, breathe(g, L, b.get('waist', 6)), float_up(g), flash(g)]
        an = {'idle': ([0, 1], [int(500 * slow)] * 2), 'walk': ([0, 2], [int(200 * slow)] * 2), 'hit': ([3, 0], [70, 130])}
    elif kind == 'float':   # 공중: 위아래로 떠다님 (그림자는 고정)
        alt = b.get('alt')
        gb = apply_alt(b, g) if alt else g
        fr = [g, float_up(g), gb, float_up(gb), flash(g)]
        an = {'idle': ([0, 1, 2, 3] if alt else [0, 1], [int(220 * slow)] * (4 if alt else 2)),
              'walk': ([0, 1, 2, 3] if alt else [0, 1], [int(150 * slow)] * (4 if alt else 2)), 'hit': ([4, 0], [70, 130])}
    else: raise ValueError(kind)
    return fr, an

def apply_alt(b, g):
    """날갯짓 등 대체 프레임: alt 블록을 원본 위에 덮어써요 (y는 원본 그림 좌표 기준)."""
    W = b['W']; half = W // 2; n = copy(g); off = b['_y0']
    sem = dict(SEM); sem.update(b.get('colors', {}))
    for y, s in b['alt']:
        for i, c in enumerate(s):
            if c == '.': continue
            x = half - len(s) + i
            for xx in (x, W - 1 - x):
                n[y - off][xx] = '.' if c == '_' else sem.get(c, c)
    return n

def to_img(g):
    img = Image.new('RGBA', (len(g[0]), len(g)), (0, 0, 0, 0)); px = img.load()
    for y, r in enumerate(g):
        for x, c in enumerate(r):
            if c != '.':
                h = PAL[c]; px[x, y] = (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)
    return img

def axis_check(b, g):
    W = len(g[0])
    rows = [r for r in g if r.count('s') and all(c in '.s' for c in r)]
    if not rows: print('[경고] 그림자 없음', b['id']); return
    xs = [i for i, c in enumerate(max(rows, key=lambda r: r.count('s'))) if c == 's']
    if xs[0] + xs[-1] != W - 1: print('[경고] 그림자 중심', b['id'], xs[0], xs[-1], W)

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, 'out', 'bosses')
    if os.path.isdir(out): shutil.rmtree(out)
    for d in ('png', 'strips'): os.makedirs(os.path.join(out, d))
    assert len(BOSSES) == 20 and len({b['id'] for b in BOSSES}) == 20
    cat = []; atlas_items = []
    for i, b in enumerate(BOSSES, 1):
        # y0 기록 (alt 프레임용)
        g = build(b)
        ys = []
        b['_y0'] = 0
        g = build(b)
        # build에서 쓴 y0 다시 계산
        b['_y0'] = _y0(b)
        axis_check(b, g)
        fr, an = frames(b, g)
        name = f'{i:02d}_{b["id"]}'
        imgs = [to_img(f) for f in fr]
        imgs[0].save(os.path.join(out, 'png', name + '.png'))
        w, h = imgs[0].size
        strip = Image.new('RGBA', (w * len(imgs), h), (0, 0, 0, 0))
        for k, im in enumerate(imgs): strip.paste(im, (k * w, 0))
        strip.save(os.path.join(out, 'strips', name + '.png'))
        anim = {k: {'frames': v[0], 'durations': v[1]} for k, v in an.items()}
        meta = {'id': b['id'], 'name': b['name'], 'frameWidth': w, 'frameHeight': h, 'frames': len(imgs),
                'anchor': {'x': 0.5, 'y': round((h - 1.5) / h, 4)}, 'kind': b.get('kind', 'walk'), 'animations': anim}
        json.dump(meta, open(os.path.join(out, 'strips', name + '.json'), 'w'), ensure_ascii=False, indent=1)
        cat.append({'no': i, 'id': b['id'], 'name': b['name'], 'type': b['type'], 'description': b['desc'],
                    'width': w, 'height': h, 'kind': b.get('kind', 'walk'), 'png': f'png/{name}.png',
                    'strip': f'strips/{name}.png', 'animations': anim})
        atlas_items.append((b['id'], imgs, an))
    # 아틀라스 (선반 배치)
    AW = 512; x = y = rowh = 0; places = []
    for bid, imgs, an in atlas_items:
        for k, im in enumerate(imgs):
            w, h = im.size
            if x + w > AW: x = 0; y += rowh + 1; rowh = 0
            places.append((f'{bid}_{k}', im, x, y)); x += w + 1; rowh = max(rowh, h)
    AH = y + rowh
    atl = Image.new('RGBA', (AW, AH), (0, 0, 0, 0)); frames_js = {}
    for n, im, x, y in places:
        atl.paste(im, (x, y)); w, h = im.size
        frames_js[n] = {'frame': {'x': x, 'y': y, 'w': w, 'h': h}, 'rotated': False, 'trimmed': False,
                        'spriteSourceSize': {'x': 0, 'y': 0, 'w': w, 'h': h}, 'sourceSize': {'w': w, 'h': h},
                        'anchor': {'x': 0.5, 'y': round((h - 1.5) / h, 4)}}
    anims = {}
    for bid, imgs, an in atlas_items:
        for k, (seq, dur) in an.items(): anims[f'{bid}_{k}'] = [f'{bid}_{f}' for f in seq]
    atl.save(os.path.join(out, 'bosses_atlas.png'))
    json.dump({'frames': frames_js, 'animations': anims,
               'meta': {'image': 'bosses_atlas.png', 'format': 'RGBA8888', 'size': {'w': AW, 'h': AH}, 'scale': '1'}},
              open(os.path.join(out, 'bosses_atlas.json'), 'w'), ensure_ascii=False, indent=1)
    json.dump({'count': len(cat), 'bosses': cat}, open(os.path.join(out, 'bosses.json'), 'w'), ensure_ascii=False, indent=1)
    preview(out, cat)
    rd = os.path.join(here, 'bosses_README.md')
    if os.path.exists(rd): shutil.copy(rd, os.path.join(out, 'README.md'))
    z = os.path.join(here, 'out', 'bosses_pack.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
        for root, _, files in os.walk(out):
            for f in sorted(files):
                p = os.path.join(root, f); zf.write(p, os.path.join('bosses', os.path.relpath(p, out)))
    print('보스', len(cat), '종 완료 ->', out)

def _y0(b):
    W = b['W']; ys = []
    for y, s in b.get('under_half', []) + b.get('half', []): ys.append(y)
    for y, x, s in b.get('under', []) + b.get('blocks', []): ys.append(y)
    for side, y0, y1, c in b.get('grips', []): ys.append(y0)
    ys += [0]
    return min(ys) - 1

def preview(out, cat, S=4):
    cols = 5; cw = 60 * S; ch = 64 * S + 22
    rows = (len(cat) + cols - 1) // cols
    img = Image.new('RGBA', (cols * cw, rows * ch), (128, 107, 116, 255)); d = ImageDraw.Draw(img); f = font(11)
    for i, c in enumerate(cat):
        im = Image.open(os.path.join(out, c['png']))
        im = im.resize((im.width * S, im.height * S), Image.NEAREST)
        cx = (i % cols) * cw; cy = (i // cols) * ch
        img.paste(im, (cx + (cw - im.width) // 2, cy + ch - 22 - im.height - 4), im)
        d.text((cx + 6, cy + ch - 18), f"{c['no']:02d} {c['name']}", font=f, fill=(242, 230, 232, 255))
    img.save(os.path.join(out, 'preview.png'))

if __name__ == '__main__':
    main()

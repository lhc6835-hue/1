"""스프라이트 모션 생성기.
python3 art/survivor/anim.py  ->  art/survivor/out/anim/ 에 프레임 시트(PNG) + 메타데이터(JSON) + 미리보기 GIF

원칙: 프레임을 새로 그리지 않고 기본 스프라이트를 규칙대로 변형해요.
그래야 12px 캐릭터가 프레임마다 미묘하게 달라 보이는 일이 없어요.
다리가 없는 몬스터(슬라임, 박쥐, 정령)만 전용 프레임을 손으로 그려요.
"""
import os, re, json
from PIL import Image, ImageDraw
from sprites import SPRITES, PAL, BG, hex2

PAL = dict(PAL, F='ffffff')   # 피격 플래시 전용 흰색

def grid(art):
    rows = art.strip('\n').split('\n')
    w = max(len(r) for r in rows)
    g = [list('.' * w)] + [list(r.ljust(w, '.')) for r in rows]   # 위로 1px 여유 (몸이 뜨는 프레임용)
    return g

def copy(g): return [r[:] for r in g]
def empty_row(w): return list('.' * w)

def find_legs(g):
    """'sKssKs' 패턴 줄을 다리 줄로 보고, 두 다리의 열을 돌려줘요."""
    for y in range(len(g) - 1, -1, -1):
        m = re.search(r's[KW]ss[KW]s', ''.join(g[y]))
        if m: return y, [m.start() + 1, m.start() + 4], 's'
    return None

# 보스처럼 패턴이 다른 캐릭터는 직접 지정 (다리 줄, 다리 열, 발을 뗐을 때 남는 글자)
LEG_OVERRIDE = {'bone_king': (19, [6, 14], '.')}   # 맨 위 여유 1줄을 더한 좌표

def legs_of(key, g):
    return LEG_OVERRIDE.get(key) or find_legs(g)

# ---------- 사람형: 규칙 기반 변형 ----------
def breathe(g, L):
    """숨 내쉬기: 다리 위쪽을 1px 내려 몸통 맨 아래 줄을 덮어요 (살짝 찌그러짐)."""
    n = copy(g)
    for y in range(L - 1, 0, -1): n[y] = g[y - 1][:]
    n[0] = empty_row(len(g[0]))
    return n

def step(g, L, legs, lift, gap):
    """걷기 한 발: 몸통을 1px 들어 올리고(빈 줄은 몸통 맨 아래를 늘려 채움), 한쪽 발은 바닥에서 떼요."""
    n = copy(g)
    for y in range(0, L - 1): n[y] = g[y + 1][:]
    n[L - 1] = g[L - 1][:]
    n[L][legs[lift]] = gap
    return n

def flash(g):
    return [[('F' if c not in '.s' else c) for c in r] for r in g]

def humanoid(key, art):
    g = grid(art)
    L, legs, gap = legs_of(key, g)
    frames = [g, breathe(g, L), step(g, L, legs, 0, gap), step(g, L, legs, 1, gap), flash(g)]
    anims = {
        'idle': {'frames': [0, 1], 'ms': [420, 420]},
        'walk': {'frames': [2, 0, 3, 0], 'ms': [120, 120, 120, 120]},
        'hit':  {'frames': [4, 0], 'ms': [70, 130]},
    }
    return frames, anims, 'walk'

# ---------- 다리 없는 몬스터: 전용 프레임 ----------
SLIME_SQUASH = """
................
................
................
................
................
......GGGG......
....GGGGGGGG....
...GLLGGGGGGG...
..gGLGGGGGGGGg..
..gGGGKGGKGGGg..
..egggggggggge..
...eeeeeeeeee...
...ssssssssss...
"""
SLIME_STRETCH = """
................
.......GG.......
......GGGG......
.....GLLGGG.....
.....GLGGGG.....
....gGGGGGGg....
....gGKGGKGg....
....gGGGGGGg....
....gGGGGGGg....
....egggggge....
.....eeeeee.....
................
.....ssssss.....
"""
BAT_UP = """
..p..........p..
.pqp..p..p..pqp.
.pqqp.pppp.pqqp.
..pqqpRppRpqqp..
...pppppppppp...
......pWWp......
.......pp.......
................
................
................
......ssss......
................
"""
WISP_ALT_TOP = [
    ".......C........",
    "....C..IC...C...",
    "...CC.CIIC.CC...",
    "....CICIIICC....",
]

def shift_up(g, keep_rows_from):
    """그림자 줄(keep_rows_from 이후)은 두고 위쪽만 1px 올려요."""
    n = copy(g)
    for y in range(0, keep_rows_from - 1): n[y] = g[y + 1][:]
    n[keep_rows_from - 1] = empty_row(len(g[0]))
    return n

def slime(key, art):
    base, sq, st = grid(art), grid(SLIME_SQUASH), grid(SLIME_STRETCH)
    frames = [base, sq, st, flash(base)]
    return frames, {
        'idle': {'frames': [0, 1], 'ms': [450, 450]},
        'walk': {'frames': [1, 0, 2, 0], 'ms': [110, 110, 150, 110]},
        'hit':  {'frames': [3, 1], 'ms': [70, 130]},
    }, 'walk'

def bat(key, art):
    down, up = grid(art), grid(BAT_UP)
    shadow_y = max(y for y, r in enumerate(down) if 's' in r)
    up_hi = shift_up(up, shadow_y)        # 날개를 올릴 때 몸도 1px 뜸
    frames = [down, up_hi, flash(down)]
    return frames, {
        'idle': {'frames': [0, 1], 'ms': [160, 160]},
        'walk': {'frames': [0, 1], 'ms': [110, 110]},
        'hit':  {'frames': [2, 0], 'ms': [70, 130]},
    }, 'walk'

def wisp(key, art):
    base = grid(art)
    alt = copy(base)
    for i, r in enumerate(WISP_ALT_TOP): alt[1 + i] = list(r)
    shadow_y = max(y for y, r in enumerate(base) if 's' in r)
    frames = [base, alt, shift_up(base, shadow_y), shift_up(alt, shadow_y), flash(base)]
    return frames, {
        'idle': {'frames': [0, 1, 2, 3], 'ms': [180] * 4},
        'walk': {'frames': [0, 1, 2, 3], 'ms': [120] * 4},
        'hit':  {'frames': [4, 0], 'ms': [70, 130]},
    }, 'walk'

BUILDERS = {'slime': slime, 'bat': bat, 'frost_wisp': wisp}

def to_img(g):
    img = Image.new('RGBA', (len(g[0]), len(g)), (0, 0, 0, 0))
    for y, r in enumerate(g):
        for x, c in enumerate(r):
            if c != '.': img.putpixel((x, y), hex2(PAL[c]))
    return img

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, 'out', 'anim'); os.makedirs(out, exist_ok=True)
    chars = {}
    for key, (name, art) in SPRITES.items():
        frames, anims, move = BUILDERS.get(key, humanoid)(key, art)
        imgs = [to_img(f) for f in frames]
        fw, fh = imgs[0].size
        strip = Image.new('RGBA', (fw * len(imgs), fh), (0, 0, 0, 0))
        for i, im in enumerate(imgs): strip.alpha_composite(im, (i * fw, 0))
        strip.save(os.path.join(out, f'{key}.png'))
        meta = {'name': name, 'frameWidth': fw, 'frameHeight': fh, 'animations': anims,
                'note': '오른쪽을 보는 기준. 왼쪽으로 갈 땐 좌우 반전해서 그려요.'}
        json.dump(meta, open(os.path.join(out, f'{key}.json'), 'w'), ensure_ascii=False, indent=2)
        chars[key] = (imgs, anims)

    # 미리보기 GIF: 모두 같이 대기 -> 걷기 -> 피격 순서로 재생
    SCALE, cell, cols, pad, top = 6, 26, 5, 2, 4
    keys = list(chars)
    rows = (len(keys) + cols - 1) // cols
    W, H = cols * cell + pad * 2, rows * cell + pad * 2 + top

    def frame_at(anim, t):
        total = sum(anim['ms']); t %= total
        for f, ms in zip(anim['frames'], anim['ms']):
            if t < ms: return f
            t -= ms

    phases = [('IDLE', 'idle', 1680), ('WALK', 'walk', 1920), ('HIT', 'hit', 800)]
    gif, durs, TICK = [], [], 30
    for label, aname, length in phases:
        prev = None
        for t in range(0, length, TICK):
            state = tuple(frame_at(chars[k][1][aname], t) for k in keys)
            if state == prev: durs[-1] += TICK; continue
            prev = state
            sheet = Image.new('RGBA', (W, H), hex2(BG))
            for i, k in enumerate(keys):
                im = chars[k][0][state[i]]
                cx = pad + (i % cols) * cell + (cell - im.width) // 2
                cy = top + pad + (i // cols) * cell + (cell - im.height) // 2
                sheet.alpha_composite(im, (cx, cy))
            big = sheet.resize((W * SCALE, H * SCALE), Image.NEAREST).convert('RGB')
            ImageDraw.Draw(big).text((10, 6), label, fill=(240, 228, 230))
            gif.append(big); durs.append(TICK)
    gif[0].save(os.path.join(out, 'preview.gif'), save_all=True, append_images=gif[1:],
                duration=durs, loop=0, disposal=1)
    print(f'{len(keys)}종, GIF {len(gif)}프레임')

if __name__ == '__main__':
    main()

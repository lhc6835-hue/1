"""네크로맨서 성장 단계 5종 (레퍼런스 12px 치비 체형).
python3 art/survivor/necro.py -> art/survivor/out/necro/ (1x PNG, 프레임 스트립+JSON, 미리보기)

단계가 오를수록: 갈색 천 -> 보라 로브 -> 검은 로브와 뼈 견갑 -> 해골 얼굴의 리치 -> 보스 크기 리치 왕.
피부도 사람 -> 창백함 -> 해골로 바뀌고, 지팡이 해골과 녹색 영혼불이 점점 커져요.
"""
import os, json, re, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from zombies import PAL, font
from anim import find_legs, breathe, step, flash, shift_up, copy

def mirror(half, W):
    """왼쪽 절반(오른쪽 끝이 중심축)을 거울 복사해요."""
    out = []
    for r in half.strip('\n').split('\n'):
        r = r.rjust(W // 2, '.')
        out.append(r + r[::-1])
    return out

def stamp(rows, blocks):
    g = [list(r) for r in rows]
    for y, x, s in blocks:
        for i, c in enumerate(s):
            if c != '.': g[y][x + i] = c
    return [''.join(r) for r in g]

# 1 견습 강령술사: 갈색 천 후드, 작은 해골이 달린 나무 지팡이
S1 = """
................
...W...dd.......
..WKW.dttd......
...w.dtddtd.....
...d.dKbbKd.....
...d.dbkkbd.....
...kdtdttdtdk...
...d.dttttd.....
...d.ddttdd.....
...d.dttttd.....
...d.sKssKs.....
...dssssssss....
"""
# 2 강령술사: 보라 로브, 녹색 눈이 빛나는 해골 지팡이, 가슴의 영혼석
S2 = """
..L.L...........
...G...pp.......
..WWW.pqqp......
..LWLpqppqp.....
..wWwpKbbKp.....
...K.pbkkbp.....
...kpqpLLpqpk...
...K.pqqqqp.L...
...K.ppqqpp.....
...K.pqLLqp.....
...K.sKssKs.....
...Kssssssss....
"""
# 3 망령 군주: 검은 로브, 뼈 견갑, 창백한 얼굴과 녹색 눈, 뿔 달린 해골 지팡이
S3 = """
...L............
.w.G.w.xx....L..
..WWW.xppx......
..LWLxpxxpx.....
..wWwxLwwLx.....
...K.xwWWwx..G..
...KWWxppxWW....
...wxppLLppxw...
...K.xppppx.....
...K.xpxxpx..L..
...K.sKssKs.....
...Kssssssss....
"""
# 4 리치: 해골 얼굴, 금관, 해진 로브, 공중에 떠다님
S4 = """
..LGL.Y..Y......
..WWW.YRRY..G...
.WLWLWEppE......
..wWwEppppE..L..
...K.ELWWLE.....
...K.EWKKWE.....
...K.EwWWwE..G..
...WEppGGppEW...
...K.EppppE.....
...K.EpEEpE.L...
...K.pEppEp.....
...K.E.pp.E.....
................
.....ssssss.....
"""
# 5 리치 왕 (보스): 왼쪽 절반만 그리고 거울 복사, 지팡이와 영혼불은 따로 얹어요
S5_HALF = """
.............
.........Y...
.........Y..Y
..........YYY
.........YYRY
........EEWWW
.......EEpWWW
.......EpWKLW
.......EpWKKW
.......EpwWWW
.......EEwKWK
........EpwwW
.....WWwEEppp
....WWwWEpppp
....wWWEEpppG
.....EEEppppL
.....EpEppppp
.....EpEppEpp
.....WWEppEpp
.....wWEppEpp
......EEppEpp
.....EEpppEpp
....EEppppEpp
....E.Ep.EE.p
.............
.......ssssss
.........ssss
"""
W5 = 26
S5 = stamp(mirror(S5_HALF, W5), [
    (y, 5, 'K') for y in range(5, 23) if y not in (18, 19)] + [
    (-0 + 0, 3, '.LGL.'),
    (1, 3, 'LGXGL'), (2, 3, 'WWWWW'), (3, 3, 'WLWLW'), (4, 3, 'wWKWw'), (5, 4, 'w.w'),
    (6, 20, '....L'), (3, 21, 'G'), (12, 23, 'L'), (16, 22, 'G'), (20, 23, 'L'), (9, 1, 'G'), (14, 0, 'L'),
])

STAGES = [
    ('apprentice', '견습 강령술사', 1, S1, 'walk', '해골 지팡이를 막 손에 쥔 견습생. 약한 해골 하나를 불러내요'),
    ('necromancer', '강령술사', 2, S2, 'walk', '영혼석의 힘을 깨운 강령술사. 해골 둘을 부리고 영혼탄을 쏴요'),
    ('death_lord', '망령 군주', 3, S3, 'walk', '창백해진 얼굴의 군주. 망령이 주위를 맴돌며 적을 갉아먹어요'),
    ('lich', '리치', 4, S4, 'float', '육신을 버린 리치. 떠다니며 죽음의 파동을 일으켜요'),
    ('lich_king', '리치 왕', 5, S5, 'float', '죽음을 다스리는 왕. 언데드 군단을 한꺼번에 일으켜요 (보스 크기)'),
]

def to_grid(rows):
    rows = [r for r in (rows.strip('\n').split('\n') if isinstance(rows, str) else rows)]
    w = max(len(r) for r in rows)
    return [list('.' * w)] + [list(r.ljust(w, '.')) for r in rows]

def to_img(g):
    img = Image.new('RGBA', (len(g[0]), len(g)), (0, 0, 0, 0)); px = img.load()
    for y, r in enumerate(g):
        for x, c in enumerate(r):
            if c != '.':
                h = PAL[c]; px[x, y] = (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)
    return img

def flicker(g):
    """영혼불 깜빡임: L <-> G 를 맞바꿔요."""
    sw = {'L': 'G', 'G': 'L'}
    return [[sw.get(c, c) for c in r] for r in g]

def frames_of(g, kind):
    if kind == 'walk':
        L, legs, gap = find_legs(g)
        fr = [g, breathe(g, L), step(g, L, legs, 0, gap), step(g, L, legs, 1, gap), flash(g), flicker(g)]
        an = {'idle': ([0, 5, 1, 5], [420, 420, 420, 420]), 'walk': ([2, 0, 3, 0], [120] * 4), 'hit': ([4, 0], [70, 130])}
    else:
        S = min(y for y in range(len(g)) if 's' in g[y])
        up = shift_up(g, S)
        fr = [g, up, flicker(g), flicker(up), flash(g)]
        an = {'idle': ([0, 3, 1, 2], [260] * 4), 'walk': ([0, 3, 1, 2], [160] * 4), 'hit': ([4, 0], [70, 130])}
    return fr, an

def axis_check(key, g):
    W = len(g[0])
    row = max(g, key=lambda r: r.count('s'))
    xs = [i for i, c in enumerate(row) if c == 's']
    face = None
    for r in g:
        m = re.search(r'K[bw]{2}K|L[wW]{2}L', ''.join(r))
        if m: face = m.start() + 1.5; break
    c = (xs[0] + xs[-1]) / 2
    if face is not None and face != c: print(f'[경고] {key}: 얼굴 {face} / 그림자 {c}')

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, 'out', 'necro')
    for d in ('png', 'strips'): os.makedirs(os.path.join(out, d), exist_ok=True)
    cat = []; imgs0 = []
    for key, name, n, art, kind, desc in STAGES:
        g = to_grid(art); axis_check(key, g)
        fr, an = frames_of(g, kind)
        ims = [to_img(f) for f in fr]; w, h = ims[0].size
        fn = f'{n}_{key}'
        ims[0].save(os.path.join(out, 'png', fn + '.png'))
        st = Image.new('RGBA', (w * len(ims), h), (0, 0, 0, 0))
        for i, im in enumerate(ims): st.paste(im, (i * w, 0))
        st.save(os.path.join(out, 'strips', fn + '.png'))
        anim = {k: {'frames': v[0], 'durations': v[1]} for k, v in an.items()}
        meta = {'id': key, 'name': name, 'stage': n, 'frameWidth': w, 'frameHeight': h, 'frames': len(ims), 'kind': kind,
                'anchor': {'x': 0.5, 'y': round((h - 1.5) / h, 4)}, 'animations': anim,
                'note': '오른쪽을 보는 기준. 왼쪽으로 갈 땐 좌우 반전'}
        json.dump(meta, open(os.path.join(out, 'strips', fn + '.json'), 'w'), ensure_ascii=False, indent=1)
        cat.append(dict(meta, description=desc, png=f'png/{fn}.png', strip=f'strips/{fn}.png'))
        imgs0.append((name, n, ims))
    json.dump({'count': len(cat), 'stages': cat}, open(os.path.join(out, 'necro.json'), 'w'), ensure_ascii=False, indent=1)
    # 미리보기: 단계 순서대로 + 프레임 줄
    S = 10; cw = 30 * S; top = 30; H = 30 * S + top + 30
    pv = Image.new('RGBA', (cw * 5, H + 12 * S + 10), (128, 107, 116, 255)); d = ImageDraw.Draw(pv); f = font(11)
    for i, (name, n, ims) in enumerate(imgs0):
        im = ims[0].resize((ims[0].width * S, ims[0].height * S), Image.NEAREST)
        x = i * cw + (cw - im.width) // 2; y = top + 30 * S - im.height
        pv.paste(im, (x, y), im)
        d.text((i * cw + 10, top + 30 * S + 6), f'{n}단계  {name}', font=f, fill=(242, 230, 232, 255))
        if i < 4: d.text(((i + 1) * cw - 8, top + 15 * S), '>', font=f, fill=(251, 175, 27, 255))
        # 프레임 줄 (작게)
        s2 = max(1, min(4, (cw - 12) // (len(ims) * (fm_w := ims[0].width) + len(ims))))
        for k, fm in enumerate(ims):
            sm = fm.resize((fm.width * s2, fm.height * s2), Image.NEAREST)
            pv.paste(sm, (i * cw + 6 + k * (sm.width + s2), H + 4 + (12 * S - sm.height) // 2), sm)
    pv.save(os.path.join(out, 'preview.png'))
    print('네크로맨서', len(cat), '단계 완료 ->', out)

if __name__ == '__main__':
    main()

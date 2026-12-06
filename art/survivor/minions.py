"""보스 8종(out/bosses_pixel)의 부하 80종 생성기. 레퍼런스 12px 치비 체형, 좀비 없음.
python3 art/survivor/minions.py -> art/survivor/out/minions/

- 부하는 자기 보스의 팔레트(톤 1~6)로 칠해서 한눈에 같은 편으로 보여요.
- 체형 틀(minions_art.T)을 보스마다 다르게 골라 쓰고, 부품(parts)과 소품(blocks)으로 개성을 줘요.
- 모션 규칙은 anim.py와 같아요: 대기(숨쉬기), 걷기(발 떼기), 피격(흰색).
"""
import os, re, json, shutil, zipfile, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from zombies import PAL, font
from minions_art import T

TONES = {
    'ice':   ['d8f6fe', '96d1e8', '589ac0', '3a79a2', 'ffffff', '6ddbf7'],
    'slime': ['66ef59', '27c54b', '198b4e', '0f5a32', 'f3402e', '724384'],
    'rock':  ['dfa93f', 'bb8328', 'a84c08', '52270f', 'fd9a35', 'f87f12'],
    'dark':  ['6e5d92', '4f3e6a', '37294c', '1d2c45', 'fd0629', '8a7aa8'],
    'fire':  ['fe9f30', 'fd550d', 'd23226', '730e1f', 'fefd83', 'ffe27a'],
    'abyss': ['cb69e6', '8133aa', '4f1675', '32074c', 'eb58ce', 'fca9fd'],
    'mech':  ['befefd', '28ced9', '1283a8', '024b6b', '17e6f4', '8c979b'],
    'gold':  ['f0c960', 'c68d10', '7b5703', '2e1f01', 'f3402e', 'fff2c0'],
}
BOSS = {'ice': ('01_ice_golem', '얼음 골렘'), 'slime': ('02_slime_horror', '점액 공포체'), 'rock': ('03_rock_golem', '용암 바위 골렘'),
        'dark': ('04_dark_knight', '암흑 기사'), 'fire': ('05_fire_demon', '화염 마신'), 'abyss': ('06_abyss_spawn', '심연의 눈알 괴수'),
        'mech': ('07_aqua_mech', '청색 강철 거신'), 'gold': ('08_gold_demon', '황금 마왕')}

def spear(c='2', tip='6', y0=-2, y1=8):
    return [(y0 - 1, 13, tip)] + [(y, 13, c) for y in range(y0, y1 + 1) if y != 6] + [(6, 13, '2'), (6, 12, '2')]
def staff_l(c, top, y0=0, y1=10, hand=7):
    return top + [(y, 3, c) for y in range(y0, y1 + 1) if y != hand]
PURPLE = {'1': 'a46cb5', '2': '724384', '3': '5d2b6e', '4': '3d1a4a'}
LAVA = {'1': 'fd9a35', '2': 'f87f12', '3': 'a84c08', '4': '52270f', '5': 'fefd83'}
OBSID = {'1': '5d4a6a', '2': '38252a', '3': '261b1d', '4': '1a1214'}
STONE = {'1': 'a59887', '2': '715a67', '3': '4a3a4a', '4': '2c2226', '5': 'fbaf1b'}

# (id, 이름, 보스, 틀, 설명, 옵션)
MINIONS = [
# ---- 얼음 골렘 ----
('frost_shard', '서리 조각병', 'ice', 'golem', '어깨에 고드름이 솟은 작은 얼음 골렘', dict(parts=[(2, "...1........1..."), (1, "..1..........1..")])),
('snowball', '눈덩이 꼬마', 'ice', 'blob', '나뭇가지 팔이 달린 굴러다니는 눈덩이', dict(tones={'1': 'ffffff', '2': 'd8f6fe', '3': '96d1e8', '4': '589ac0'}, blocks=[(5, 1, 'd'), (6, 2, 'd'), (5, 14, 'd'), (6, 13, 'd')])),
('frost_spirit', '서리 정령', 'ice', 'wisp', '차가운 숨결을 뿜는 작은 정령', {}),
('ice_bat', '얼음 박쥐', 'ice', 'bat', '날개 끝이 얼어붙은 박쥐', dict(tones={'5': '6ddbf7'})),
('frost_wolf', '서리 늑대', 'ice', 'hound', '등에 얼음 갈기가 돋은 늑대', dict(parts=[(5, "....1.1.1.......")])),
('icicle_spider', '고드름 거미', 'ice', 'spider', '등에 고드름을 지고 다니는 거미', dict(parts=[(2, "......1..1......"), (1, "......1..1......")], tones={'5': '6ddbf7'})),
('ice_spearman', '얼음 창병', 'ice', 'soldier', '얼음 갑옷과 얼음 창의 병사', dict(blocks=spear('3', '1'), tones={'5': '6ddbf7'})),
('frost_mage', '서리 마법사', 'ice', 'caster', '얼음 수정 지팡이로 냉기를 쏘는 마법사', dict(blocks=staff_l('4', [(-1, 3, '6'), (0, 2, '161')], 1, 10), tones={'5': '6ddbf7'})),
('ice_crab', '얼음 집게 게', 'ice', 'crab', '집게가 얼음 결정인 게', dict(tones={'5': '3a79a2'})),
('crystal_eye', '수정 감시자', 'ice', 'eye', '얼음 수정에 박힌 감시의 눈', dict(parts=[(0, "....1......1...."), (1, "...11......11..."), (-1, ".......11.......")], tones={'5': '3a79a2'})),
# ---- 점액 공포체 ----
('green_slime', '초록 슬라임', 'slime', 'blob', '공포체에서 떨어져 나온 작은 점액', {}),
('toxic_ooze', '독 점액', 'slime', 'blob', '초록 기포가 끓는 보라색 독 점액', dict(tones=dict(PURPLE, **{'6': '66ef59'}), parts=[(4, ".....6....6....."), (7, "...6.......6....")])),
('leech', '점액 거머리', 'slime', 'serpent', '바닥을 기며 달라붙는 거머리', dict(remap={'K': '4'})),
('spore_bat', '포자 박쥐', 'slime', 'bat', '독 포자를 뿌리며 나는 보라 박쥐', dict(tones=PURPLE, parts=[(8, "..L..........L.."), (9, ".......L........")])),
('slime_eye', '점액 눈알', 'slime', 'eye', '점액이 흘러내리는 눈알', dict(parts=[(8, "....2......2...."), (9, "....2.......2...")])),
('rot_beetle', '부패 딱정벌레', 'slime', 'beetle', '점액을 등껍질에 두른 딱정벌레', dict(tones={'1': 'a46cb5', '2': '724384'})),
('slime_spider', '점액 거미', 'slime', 'spider', '점액 줄을 늘어뜨리는 거미', dict(parts=[(2, ".....2....2....."), (1, ".....2....2.....")])),
('miasma', '독기 정령', 'slime', 'wisp', '썩은 독기가 뭉친 보라 정령', dict(tones=PURPLE, remap={'K': '5'})),
('tentacle_sprout', '촉수 새싹', 'slime', 'sprout', '점액 웅덩이에서 솟은 촉수', dict(tones={'2': '724384', '1': 'a46cb5', '3': '27c54b', '4': '198b4e'})),
('slime_man', '점액 인형', 'slime', 'soldier', '사람 모양으로 굳은 점액 병사', dict(parts=[(1, "......1111......"), (2, ".....122221....."), (3, ".....2K22K2....."), (4, ".....222222....."), (9, "....s2ssss2s....")])),
# ---- 용암 바위 골렘 ----
('pebble_golem', '자갈 골렘', 'rock', 'golem', '가슴 틈에서 용암이 비치는 자갈 골렘', dict(parts=[(6, "......5..5......"), (5, ".......55.......")])),
('lava_slug', '용암 슬러그', 'rock', 'serpent', '지나간 자리를 녹이는 용암 민달팽이', dict(tones=LAVA, parts=[(6, "....5...........")])),
('ember', '불씨 정령', 'rock', 'wisp', '골렘 틈에서 튀어나온 불씨', dict(tones=LAVA)),
('rock_beetle', '바위 딱정벌레', 'rock', 'beetle', '바위 껍질의 단단한 딱정벌레', dict(parts=[(6, ".....5....5....."), (7, "....5......5....")])),
('magma_bat', '마그마 박쥐', 'rock', 'bat', '날개막에 용암이 흐르는 박쥐', dict(parts=[(5, "..5..........5..")], tones={'5': 'fd9a35'})),
('lava_blob', '용암 덩어리', 'rock', 'blob', '부글부글 끓는 용암 덩어리', dict(tones=LAVA, parts=[(3, ".......5..5....."), (5, "....5......5....")])),
('obsidian_spider', '흑요석 거미', 'rock', 'spider', '검은 유리 몸에 용암 눈의 거미', dict(tones=dict(OBSID, **{'5': 'fd9a35'}))),
('rock_miner', '바위 도깨비', 'rock', 'soldier', '곡괭이로 바위를 캐는 도깨비', dict(blocks=[(0, 11, 'TTT'), (1, 10, 'T')] + [(y, 12, 'd') for y in range(1, 9) if y != 6] + [(6, 12, '2')], parts=[(1, "................"), (3, ".....K5225K.....")])),
('lava_lizard', '용암 도마뱀', 'rock', 'hound', '등에 용암 반점이 있는 도마뱀', dict(parts=[(3, "...........___.."), (6, "....5..5..5....."), (4, "..2.............")])),
('rock_totem', '바위 토템', 'rock', 'turret', '용암 눈으로 노려보는 바위 토템', dict(parts=[(2, "......1..1......")])),
# ---- 암흑 기사 ----
('shadow_squire', '그림자 종자', 'dark', 'soldier', '암흑 기사를 따르는 어린 종자', dict(blocks=[(2, 12, '6'), (3, 12, '6'), (4, 12, '6'), (5, 11, '666'), (6, 12, '2'), (7, 12, 'K')])),
('dark_lancer', '암흑 창병', 'dark', 'soldier', '검은 창을 든 그림자 병사', dict(blocks=spear('4', '6'), parts=[(0, ".......55.......")])),
('wraith', '망령', 'dark', 'wisp', '붉은 눈으로 떠도는 그림자 망령', dict(remap={'K': '5'})),
('shadow_hound', '그림자 사냥개', 'dark', 'hound', '어둠 속에서 붉은 눈만 보이는 사냥개', {}),
('dark_bat', '어둠 박쥐', 'dark', 'bat', '기사의 성에 사는 붉은 눈 박쥐', {}),
('dark_archer', '암흑 궁수', 'dark', 'archer', '검은 활로 저주 화살을 쏘는 궁수', dict(blocks=[(4, 2, '3'), (5, 1, '3'), (6, 1, '3'), (7, 1, '3'), (8, 1, '3'), (9, 2, '3')] + [(y, 2, 'w') for y in range(5, 9) if y != 7])),
('dark_priest', '어둠 사제', 'dark', 'caster', '붉은 구슬 지팡이로 그림자를 부르는 사제', dict(blocks=staff_l('K', [(-1, 3, '5'), (0, 2, '353')], 1, 10))),
('hollow_armor', '빈 갑옷', 'dark', 'soldier', '속이 빈 채 방패를 든 갑옷', dict(blocks=[(5, 1, '66'), (6, 0, '6336'), (7, 0, '6356'), (8, 1, '66')])),
('shadow_spider', '그림자 거미', 'dark', 'spider', '기사의 그림자에서 기어 나온 거미', {}),
('cursed_sword', '저주받은 검', 'dark', 'sword', '스스로 떠다니며 베는 저주받은 검', dict(tones={'1': '8a7aa8', '2': '4f3e6a', '3': '37294c'})),
# ---- 화염 마신 ----
('fire_imp', '꼬마 임프', 'fire', 'imp', '마신의 불씨에서 태어난 장난꾸러기', {}),
('hellhound', '화염 사냥개', 'fire', 'hound', '불꽃 갈기의 사냥개', dict(parts=[(5, "....6.6.6.6....."), (4, ".....6...6......")])),
('flame_spirit', '불꽃 정령', 'fire', 'wisp', '마신 주위를 맴도는 불꽃', dict(remap={'K': '4'})),
('fire_bat', '화염 박쥐', 'fire', 'bat', '날개에 불이 붙은 박쥐', dict(tones={'5': 'fefd83'})),
('salamander', '불도롱뇽', 'fire', 'serpent', '불 속을 헤엄치는 도롱뇽', dict(parts=[(9, "...4....4.4....."), (7, "....5.5.5.......")])),
('flame_cultist', '화염 숭배자', 'fire', 'caster', '횃불을 든 마신의 숭배자', dict(tones={'1': 'd23226', '2': 'a01a24', '3': '730e1f'}, blocks=staff_l('d', [(-1, 3, '6'), (0, 2, '565'), (1, 3, '1')], 2, 10))),
('fireball', '불덩이', 'fire', 'blob', '이글거리는 불덩이', dict(parts=[(1, ".......5..5....."), (2, "......55..55...."), (3, "........11......")])),
('hell_scorpion', '지옥 전갈', 'fire', 'crab', '불침을 세운 전갈', dict(parts=[(-1, "...........5...."), (0, "..........33...."), (1, ".........3......")])),
('imp_lancer', '임프 창병', 'fire', 'imp', '삼지창을 든 임프', dict(blocks=[(-1, 12, '6.6'), (0, 12, '666')] + [(y, 13, 'K') for y in range(1, 9) if y != 6] + [(6, 13, '2'), (6, 12, '2')])),
('flaming_skull', '불타는 해골', 'fire', 'skull', '불꽃을 휘날리며 날아드는 해골', dict(remap={'K': '4'})),
# ---- 심연의 눈알 괴수 ----
('floating_eye', '떠다니는 눈알', 'abyss', 'eye', '괴수에게서 떨어져 나온 눈알', dict(tones={'5': 'eb58ce'})),
('tentacle_worm', '촉수 기생충', 'abyss', 'serpent', '촉수 사이를 파고드는 기생충', dict(parts=[(3, "..............5.")])),
('abyss_squid', '심연 오징어', 'abyss', 'squid', '먹물을 뿌리는 작은 오징어', dict(remap={'K': '5'})),
('eye_bat', '눈알 박쥐', 'abyss', 'bat', '몸통이 커다란 눈알인 박쥐', dict(parts=[(4, "......WWWW......"), (5, "......W55W......"), (6, "......WWWW......")])),
('abyss_cultist', '심연 신도', 'abyss', 'caster', '눈알 지팡이로 괴수를 섬기는 신도', dict(blocks=staff_l('4', [(-1, 2, '.W.'), (0, 2, 'W5W'), (1, 2, '.W.')], 2, 10))),
('tentacle_crab', '촉수 게', 'abyss', 'crab', '집게 대신 촉수가 달린 게', dict(parts=[(2, ".6............6."), (3, "6.6..........6.6")])),
('manyeye_slime', '다안 슬라임', 'abyss', 'blob', '눈이 여럿 달린 보라 점액', dict(parts=[(5, ".....W....W....."), (8, "....W..K.....W.."), (7, "..........W.....")])),
('abyss_jelly', '심연 해파리', 'abyss', 'jelly', '빛나는 촉수를 늘어뜨린 해파리', {}),
('abyss_angler', '심연 아귀', 'abyss', 'angler', '빛나는 미끼로 먹이를 꾀는 아귀', {}),
('tentacle_spider', '촉수 거미', 'abyss', 'spider', '다리가 촉수인 거미', dict(tones={'3': 'cb69e6'})),
# ---- 청색 강철 거신 ----
('scout_drone', '정찰 드론', 'mech', 'drone', '거신의 눈이 되는 정찰 드론', {}),
('spider_bot', '거미 로봇', 'mech', 'spider', '여섯 다리로 기는 정찰 로봇', dict(remap={'3': '6'})),
('claw_bot', '집게 로봇', 'mech', 'crab', '큰 집게로 붙잡는 로봇', dict(remap={'1': '6'})),
('turret', '포탑', 'mech', 'turret', '자동으로 조준하는 포탑', dict(blocks=[(5, 11, 'KKKK'), (4, 11, '66'), (6, 11, '66')])),
('mini_mech', '소형 기계병', 'mech', 'soldier', '거신을 축소한 보병 로봇', dict(parts=[(0, ".......6........"), (-1, ".......5........")])),
('wheel_bot', '바퀴 로봇', 'mech', 'wheel', '외바퀴로 굴러다니는 로봇', {}),
('bomb_bot', '자폭 로봇', 'mech', 'bomb', '다가와서 터지는 폭탄 로봇', dict(tones={'5': 'f3402e'})),
('mech_hound', '기계 사냥개', 'mech', 'hound', '강철 턱의 사냥개 로봇', dict(parts=[(6, "....6..6..6....."), (7, "................")])),
('shield_bot', '방패 로봇', 'mech', 'soldier', '에너지 방패를 든 로봇', dict(blocks=[(4, 1, '55'), (5, 0, '5115'), (6, 0, '5115'), (7, 0, '5115'), (8, 1, '55')])),
('repair_drone', '수리 드론', 'mech', 'drone', '렌치로 동료를 고치는 드론', dict(blocks=[(7, 9, '6'), (8, 9, '6'), (9, 8, '6.6')])),
# ---- 황금 마왕 ----
('gold_imp', '황금 임프', 'gold', 'imp', '금화를 탐내는 작은 악마', {}),
('gargoyle', '가고일', 'gold', 'bat', '마왕의 성을 지키는 돌 괴물', dict(tones=STONE, parts=[(1, ".....3....3....."), (2, "......3..3......")])),
('gold_cultist', '황금 숭배자', 'gold', 'caster', '황금 지팡이를 든 숭배자', dict(blocks=staff_l('2', [(-1, 3, '1'), (0, 2, '151')], 1, 10))),
('gold_lancer', '황금 창기사', 'gold', 'soldier', '뿔 투구에 황금 창을 든 기사', dict(blocks=spear('2', '1'), parts=[(0, ".....1....1....."), (-1, "....1......1....")])),
('gold_bat', '황금 박쥐', 'gold', 'bat', '보물 창고에 사는 박쥐', {}),
('gold_serpent', '황금 뱀', 'gold', 'serpent', '황금 비늘의 뱀', dict(parts=[(7, "....3.3.3.......")])),
('scarab', '황금 스카라브', 'gold', 'beetle', '등껍질이 금으로 된 쇠똥구리', dict(parts=[(7, ".......55.......")])),
('gold_hellhound', '지옥견', 'gold', 'hound', '황금 목걸이를 찬 지옥견', dict(tones={'1': '7b5703', '2': '4a3304', '3': '2e1f01'}, parts=[(6, "..........1111..")])),
('gold_eye', '황금 눈', 'gold', 'eye', '보물을 감시하는 황금 눈', {}),
('mimic', '보물상자 미믹', 'gold', 'mimic', '보물상자인 척하는 괴물', dict(tones={'2': 'c68d10', '3': '7b5703'})),
]

def hexrgb(h): return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)

def build(m):
    mid, name, boss, tpl, desc, opt = m
    t = T[tpl]; kind = t[0]
    def grid_of(art):
        rows = [list(r) for r in art.split('\n')]
        return rows
    def apply(rows, extra_top):
        g = [list('.' * 16) for _ in range(extra_top)] + [r[:] for r in rows]
        for y, s in opt.get('parts', []):
            for i, c in enumerate(s):
                if c == '.': continue
                g[y + extra_top][i] = '.' if c == '_' else c
        for y, x, s in opt.get('blocks', []):
            for i, c in enumerate(s):
                if c != '.': g[y + extra_top][x + i] = c
        return g
    ys = [y for y, _ in opt.get('parts', [])] + [y for y, _, _ in opt.get('blocks', [])] + [0]
    top = 1 - min(ys)   # 맨 위 1줄 여유 (뜨는 프레임용)
    g = apply(grid_of(t[1]), top)
    alt = None
    if kind == 'fly':
        alt = apply(grid_of(T[tpl + '_up']), top)
    elif kind in ('quad', 'crawl'):
        y, row = t[2]; alt = [r[:] for r in g]; alt[y + top] = list(row)
    tones = dict(zip('123456', TONES[boss])); tones.update(opt.get('tones', {}))
    remap = opt.get('remap', {})
    def color(gr):
        out = []
        for r in gr:
            out.append([remap.get(c, c) for c in r])
        return out
    return kind, color(g), (color(alt) if alt else None), tones

def copy(g): return [r[:] for r in g]
def shadow_top(g):
    for y, r in enumerate(g):
        if 's' in r and all(c in '.s' or c in 'K' for c in r) and r.count('s') >= 3: return y
    return len(g) - 1
def legs(g):
    for y in range(len(g) - 1, -1, -1):
        m = re.search(r's([^.s])ss([^.s])s', ''.join(g[y]))
        if m: return y, [m.start() + 1, m.start() + 4]
def breathe(g, L):
    n = copy(g)
    for y in range(L - 1, 0, -1): n[y] = g[y - 1][:]
    n[0] = list('.' * 16); return n
def step(g, L, lg, k):
    n = copy(g)
    for y in range(0, L - 1): n[y] = g[y + 1][:]
    n[L - 1] = g[L - 1][:]; n[L][lg[k]] = 's'; return n
def up(g):
    S = shadow_top(g); n = copy(g)
    for y in range(0, S - 1): n[y] = g[y + 1][:]
    n[S - 1] = list('.' * 16); return n
def flash(g): return [[('F' if c not in '.s' else c) for c in r] for r in g]

def frames(kind, g, alt):
    if kind == 'walk':
        L, lg = legs(g)
        return [g, breathe(g, L), step(g, L, lg, 0), step(g, L, lg, 1), flash(g)], \
               {'idle': ([0, 1], [420, 420]), 'walk': ([2, 0, 3, 0], [120] * 4), 'hit': ([4, 0], [70, 130])}
    if kind in ('quad', 'crawl'):
        S = shadow_top(g)
        return [g, alt, breathe(g, S - 1), flash(g)], \
               {'idle': ([0, 2], [400, 400]), 'walk': ([0, 1], [110, 110]) if kind == 'quad' else ([0, 1], [200, 200]), 'hit': ([3, 0], [70, 130])}
    if kind == 'fly':
        return [g, up(alt), flash(g)], {'idle': ([0, 1], [160, 160]), 'walk': ([0, 1], [110, 110]), 'hit': ([2, 0], [70, 130])}
    if kind == 'float':
        return [g, up(g), flash(g)], {'idle': ([0, 1], [300, 300]), 'walk': ([0, 1], [180, 180]), 'hit': ([2, 0], [70, 130])}
    if kind == 'hop':
        return [g, up(g), flash(g)], {'idle': ([0, 1], [380, 380]), 'walk': ([0, 1], [140, 140]), 'hit': ([2, 0], [70, 130])}

def to_img(g, tones):
    im = Image.new('RGBA', (16, len(g)), (0, 0, 0, 0)); px = im.load()
    for y, r in enumerate(g):
        for x, c in enumerate(r):
            if c == '.': continue
            h = tones.get(c) or PAL[c]
            px[x, y] = hexrgb(h)
    return im

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, 'out', 'minions')
    if os.path.isdir(out): shutil.rmtree(out)
    for d in ('png', 'strips'): os.makedirs(os.path.join(out, d))
    assert len(MINIONS) == 80 and len({m[0] for m in MINIONS}) == 80
    cat = []; items = []
    for i, m in enumerate(MINIONS, 1):
        kind, g, alt, tones = build(m)
        fr, an = frames(kind, g, alt)
        ims = [to_img(f, tones) for f in fr]
        w, h = ims[0].size; fn = f'{i:02d}_{m[2]}_{m[0]}'
        ims[0].save(os.path.join(out, 'png', fn + '.png'))
        st = Image.new('RGBA', (w * len(ims), h), (0, 0, 0, 0))
        for k, im in enumerate(ims): st.paste(im, (k * w, 0))
        st.save(os.path.join(out, 'strips', fn + '.png'))
        anim = {k: {'frames': v[0], 'durations': v[1]} for k, v in an.items()}
        meta = {'id': m[0], 'name': m[1], 'boss': BOSS[m[2]][1], 'boss_id': BOSS[m[2]][0][3:], 'frameWidth': w, 'frameHeight': h,
                'frames': len(ims), 'kind': kind, 'anchor': {'x': 0.5, 'y': round((h - 1.5) / h, 4)}, 'animations': anim}
        json.dump(meta, open(os.path.join(out, 'strips', fn + '.json'), 'w'), ensure_ascii=False, indent=1)
        cat.append(dict(meta, no=i, description=m[4], png=f'png/{fn}.png', strip=f'strips/{fn}.png'))
        items.append((m, ims, an))
    # 아틀라스
    AW = 512; x = y = rh = 0; frames_js = {}; anims = {}
    places = []
    for m, ims, an in items:
        for k, im in enumerate(ims):
            if x + 16 > AW: x = 0; y += rh + 1; rh = 0
            places.append((f'{m[0]}_{k}', im, x, y)); x += 17; rh = max(rh, im.height)
    atl = Image.new('RGBA', (AW, y + rh), (0, 0, 0, 0))
    for n, im, x, y in places:
        atl.paste(im, (x, y)); w, h = im.size
        frames_js[n] = {'frame': {'x': x, 'y': y, 'w': w, 'h': h}, 'rotated': False, 'trimmed': False,
                        'spriteSourceSize': {'x': 0, 'y': 0, 'w': w, 'h': h}, 'sourceSize': {'w': w, 'h': h}}
    for m, ims, an in items:
        for k, (seq, dur) in an.items(): anims[f'{m[0]}_{k}'] = [f'{m[0]}_{f}' for f in seq]
    atl.save(os.path.join(out, 'minions_atlas.png'))
    json.dump({'frames': frames_js, 'animations': anims, 'meta': {'image': 'minions_atlas.png', 'format': 'RGBA8888',
               'size': {'w': AW, 'h': atl.height}, 'scale': '1'}}, open(os.path.join(out, 'minions_atlas.json'), 'w'), ensure_ascii=False, indent=1)
    json.dump({'count': len(cat), 'minions': cat}, open(os.path.join(out, 'minions.json'), 'w'), ensure_ascii=False, indent=1)
    # 미리보기: 보스 한 줄씩 (보스 1x 그림 + 부하 10), 같은 배율이라 크기 비교가 돼요
    S = 5; rowh = 62; f = font(11)
    pv = Image.new('RGBA', (60 * S + 10 * 22 * S, 8 * (rowh * S + 20)), (128, 107, 116, 255)); d = ImageDraw.Draw(pv)
    for bi, (bk, (bfile, bname)) in enumerate(BOSS.items()):
        y0 = bi * (rowh * S + 20)
        b = Image.open(os.path.join(here, 'out', 'bosses_pixel', 'png', bfile + '.png'))
        b = b.resize((b.width * S, b.height * S), Image.NEAREST)
        base = y0 + rowh * S - 4
        pv.paste(b, ((60 * S - b.width) // 2, base - b.height), b)
        d.text((8, y0 + 4), bname, font=f, fill=(251, 175, 27, 255))
        mins = [(m, ims) for m, ims, an in items if m[2] == bk]
        for k, (m, ims) in enumerate(mins):
            im = ims[0].resize((16 * S, ims[0].height * S), Image.NEAREST)
            x = 60 * S + k * 22 * S + 3 * S
            pv.paste(im, (x, base - im.height), im)
            d.text((x - 4, base + 4), m[1], font=f, fill=(242, 230, 232, 255))
    pv.save(os.path.join(out, 'preview.png'))
    z = os.path.join(here, 'out', 'minions_pack.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
        for root, _, files in os.walk(out):
            for fname in sorted(files):
                p = os.path.join(root, fname); zf.write(p, os.path.join('minions', os.path.relpath(p, out)))
    print('부하', len(cat), '종 완료 ->', out)

if __name__ == '__main__':
    main()

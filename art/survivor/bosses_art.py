"""보스 20종 그림 데이터. bosses.py가 불러와 렌더링해요.
- half: 중심축 왼쪽 절반 줄(오른쪽 정렬, 거울 복사). '.' 그대로, '_' 지우기.
- blocks: 절대 좌표 (y, x, 줄). 한쪽에만 있는 무기·소품.
- under_half / under: 몸 뒤에 깔리는 것(날개, 망토, 후광).
- 숫자/기호는 의미 글자(zombies.py와 같음): 1 2 피부, 3 눈, 6 7 머리카락, 8 9 @ 옷, + - 하의/허리띠, = 신발.
"""

BIG = """
....................
....................
...............77777
.............7766666
............76666666
...........766666666
...........766111111
...........7611KK111
...........721131111
...........721131111
............21111111
............22111111
......^^^^...2222222
.....^^^^^^988888888
.....^^^^^^988888888
......^^^^@988888888
.......@@@9888888888
.......@@@9888888888
.......@@@9888888888
.......@@@9888888888
.......@@@9888888888
.......@@@9888888888
.......@@@----------
.......112++++++++++
.......222++++++++++
..........++++++++++
............+++++++.
............+++++++.
............+++++++.
............=======.
...........========.
.........sssssssssss
...........sssssssss
"""

def blk(y, x, art):
    return [(y + i, x, r) for i, r in enumerate(art.strip('\n').split('\n'))]

def rows(y, art):
    return [(y + i, r) for i, r in enumerate(art.strip('\n').split('\n'))]

def A(w, art):
    out = []
    for r in art.strip('\n').split('\n'):
        assert len(r) <= w, (len(r), r)
        out.append(r.rjust(w, '.') if len(r) < w and r.startswith('<') is False else r)
    return '\n'.join(out)

def grip(W, side, y0, y1, c):
    o = (W - 32) // 2
    if side == 'r':
        out = [(20, o + 23, '_'), (21, o + 23, '_')]
        out += [(y, o + 25, c) for y in range(y0, y1 + 1) if y not in (20, 21)]
        out += [(20, o + 24, '2'), (20, o + 25, '1'), (21, o + 24, '2'), (21, o + 25, '2')]
    else:
        out = [(20, o + 8, '_'), (21, o + 8, '_')]
        out += [(y, o + 6, c) for y in range(y0, y1 + 1) if y not in (20, 21)]
        out += [(20, o + 6, '1'), (20, o + 7, '2'), (21, o + 6, '2'), (21, o + 7, '2')]
    return out

ROBE_FLOOR = rows(22, """
.........8888888
..........888888
.........8888888
........8888888-
........--------
""")
ROBE_FLOAT = ROBE_FLOOR[:4] + [(26, '________________')]

BOSSES = []
def boss(**k): BOSSES.append(k)

# 1 성광 단장 ---------------------------------------------------------
boss(id='paladin', name='성광 단장', type='좀비 사냥꾼', W=36,
     desc='황금 망치를 든 성기사단의 단장. 망치를 내려찍어 주변을 정화해요',
     colors={'6': 'y', '7': 'Y', '8': 'l', '9': 'S', '@': 'T', '-': 'Y', '+': 'T', '=': 'U'},
     under_half=rows(14, """
.....r
.....rr
.....rr
.....rr
....rrr
....rrr
....rrr
....rrr
....rrrr
...rrmrr
...rmrrmr
...rrrrrr
"""),
     half=rows(12, """
.....yYYY.......
.....YYYY.......
......YO.......Y
..............YY
...............Y
""") + [(5, ".......YYYYYYYYY")],
     blocks=[(5, 17, 'CC')] + grip(36, 'r', -1, 26, 'T') + blk(-6, 23, """
..yyyyy..
.yYYYYYy.
yYYYCYYYy
YYYYYYYYY
.OOOOOOO.
"""))

# 2 퇴마 대주교 -------------------------------------------------------
boss(id='archbishop', name='퇴마 대주교', type='좀비 사냥꾼', W=36, kind='glide',
     desc='성광 지팡이로 언데드를 정화하는 대주교. 주변에 성스러운 빛을 뿌려요',
     colors={'6': 'W', '7': 'w', '8': 'S', '9': 'l', '@': 'S', '+': 'S', '-': 'Y', '=': 'S'},
     half=rows(-5, """
...............S
..............SS
.............SSY
............SSSY
...........SSSSY
..........SSSSSY
..........SSSSSY
..........YYYYYY
""") + ROBE_FLOOR + [(y, "............RR..") for y in range(13, 26)] + rows(10, """
..........WWWWWW
.........wWWWWWW
.........wWWWWWW
..........wWWWWW
...........wWWWW
............wWWW
.............wWW
"""),
     blocks=grip(36, 'l', -3, 25, 'Y') + blk(-8, 6, """
.yyy.
yCCCy
yCICy
yCCCy
.yyy.
""") + [(4, 31, 'X'), (11, 33, 'X'), (17, 31, 'X'), (1, 4, 'X')])

# 3 화염방사 중장갑병 --------------------------------------------------
boss(id='flamer', name='화염방사 중장갑병', type='좀비 사냥꾼', W=44,
     desc='방독면과 연료통을 멘 중장갑병. 앞쪽 부채꼴을 불바다로 만들어요',
     colors={'8': 'O', '9': 'Y', '@': 'O', '+': 'O', '-': 'K', '=': 'K', '6': 'U', '7': 'U'},
     under_half=rows(10, """
....mR
...mRRo
...mRRo
...mRRo
...mRRo
...mRRo
...mRRo
...mRRo
...mRRo
...mRRo
....mm
"""),
     half=rows(2, """
...........UUUUU
.........UUUUUUU
........UUTTTTTT
.......UTTTTTTTT
.......UTTTTTTTT
.......UTKKKKTTT
.......UKCCCCKTT
.......UKCICCKTT
.......UTKKKKTUU
........UTTTTUKK
.........UUUUKTT
......UUU.....KK
......UU........
...............K
.........YKYKYKY
""") + [(y, "........U") for y in ()],
     blocks=blk(18, 29, """
...UUU......
..UTTTTTTTKK
12UUUTTTTTKK
22.KU.....K.
""") + blk(16, 40, """
.Y..
YOY.
ORXY
YOR.
.Y..
"""))

# 4 특수부대 사령관 ----------------------------------------------------
boss(id='commander', name='특수부대 사령관', type='좀비 사냥꾼', W=44,
     desc='베레모와 선글라스의 사령관. 개틀링 기관총을 난사해요',
     colors={'6': 'D', '7': 'D', '8': 'Q', '9': 'H', '@': 'H', '+': 'Q', '-': 'D', '=': 'K'},
     half=rows(2, """
..........eeeeee
........egggggg.
.......ggggggggg
.......eeeeeeeee
""") + [(3, "........eggggggg"), (8, ".........KKKKKKK"), (9, ".........KKKK..."), (8, ".........C......"),
        (11, "............DDDD")],
     blocks=[(2, 32, 'gg'), (3, 32, 'ggg'), (4, 33, 'gg'), (3, 13, 'Y')] + blk(13, 15, """
Yd..........
.dYd........
...dYd......
.....dYd....
.......dYd..
.........dYd
""") + blk(18, 30, """
.UUUU.........
UTTTTTTTTTTTTT
1lllllllllllKK
2TTTTTTTTTTTTT
.UKKU.........
"""))

# 5 괴물 사냥꾼 대장 ---------------------------------------------------
boss(id='hunter', name='괴물 사냥꾼 대장', type='좀비 사냥꾼', W=44,
     desc='넓은 챙 모자와 은빛 석궁의 베테랑 사냥꾼. 관통 화살을 쏴요',
     colors={'3': 'Y', '6': 'w', '7': 'q', '8': 'D', '9': 'd', '@': 'D', '+': 'x', '-': 'K', '=': 'K'},
     half=rows(-2, """
...........DDDDD
..........DDDDDD
..........DDDDDD
..........mmmmmm
...DDDDDDDDDDDDD
.....dDDDDDDDDDD
""") + rows(12, """
.........RRRRRRR
........RmRRRRRR
..............l.
................
..............l.
""") + rows(22, """
........DD
........Dd
........D.
"""),
     blocks=[(14, 12, 'R'), (15, 12, 'm'), (16, 11, 'R')] + blk(14, 29, """
..........l
..........lw
...........w
.........l.w
TTddddddddKw
1Kdddddddl.w
2..........w
..........lw
..........l.
"""))

# 6 대마법사 ----------------------------------------------------------
boss(id='archmage', name='대마법사', type='좀비 사냥꾼', W=44, kind='float', slow=1.2,
     desc='별무늬 모자의 대마법사. 떠다니며 거대한 마력 구체를 떨어뜨려요',
     colors={'6': 'W', '7': 'w', '8': 'V', '9': 'B', '@': 'V', '+': 'V', '-': 'Y', '=': 'V'},
     half=rows(-9, """
..............VV
.............VVV
.............VVV
............VVVV
............VVYV
...........VVVVV
..........VVVVVV
..........VVVVVV
.........VVVVVVV
........YYYYYYYY
...VVVVVVVVVVVVV
......VVVVVVVVVV
""") + [(7, "..........WWW...")] + rows(10, """
..........WWWWWW
.........wWWWWWW
.........wWWWWWW
..........wWWWWW
..........wWWWWW
...........wWWWW
............wWWW
.............wWW
..............wW
""") + ROBE_FLOAT + [(23, "...........Y....")],
     blocks=[(-11, 21, 'BB'), (-10, 22, 'B')] + grip(44, 'l', -6, 24, 'd') + blk(-11, 8, """
.CCC.
CIWIC
CWICC
CIICC
.CCC.
d.d.d
""") + [(2, 36, 'X'), (9, 39, 'X'), (16, 37, 'X'), (12, 3, 'X')])

# 7 쇼군 --------------------------------------------------------------
boss(id='shogun', name='망령 사냥 쇼군', type='좀비 사냥꾼', W=44,
     desc='금빛 초승달 투구의 쇼군. 긴 칼로 크게 베어 넘겨요',
     colors={'6': 'x', '7': 'x', '8': 'm', '9': 'o', '@': 'r', '+': 'K', '-': 'Y', '=': 'K'},
     half=rows(-4, """
........Y.......
.........Y......
..........YY....
............YYYY
..........xxxxxx
........xxxxxxxx
.......xxxxxxxxx
......xxxxxxxxxx
.....mmmmmmmmmmm
....mmmmYYYYYYYY
....rmm.........
....rrm.........
....rr..........
.....r..........
""") + rows(11, """
..........rrrrrr
.........rrrrrrr
....rmmm........
....mYmm........
....mmmm.Y.Y.Y.Y
....YYYY........
....mmmm.Y.Y.Y.Y
""") + rows(20, """
.........mmmmmmm
.........YmYmYmY
.........mmmmmmm
"""),
     blocks=grip(44, 'r', 18, 25, 'K') + [(17, 30, 'YYY')] + [(y, 31, 'lS') for y in range(-8, 17)] + [(-9, 31, 'l')])

# 8 백신 박사 ---------------------------------------------------------
boss(id='doctor', name='백신 박사', type='좀비 사냥꾼', W=44,
     desc='거대 주사기를 든 미친 과학자. 백신을 뿌려 좀비를 녹여요',
     colors={'6': 'w', '7': 'q', '8': 'S', '9': 'S', '@': 'l', '+': 'U', '-': 'U', '=': 'K'},
     half=[(1, "..........w..w.."), (5, ".......UUUUUUUUU"), (6, "........UCCU....")] + rows(10, """
........iiiiiiii
........iiiiiiii
.........iiiiiii
..........l.....
...........l....
""") + [(y, "...............B") for y in range(13, 19)] + rows(22, """
........ll
........ll
........l.
"""),
     blocks=blk(-4, 30, """
KKKKK
..K..
..K..
..K..
lllll
lLLLl
lLLLl
lLLLl
lLLwl
lLLLl
lLLLl
lLLwl
lLLLl
lLLLl
lLLwl
lLLLl
lLLLl
lLLwl
lLLLl
lWLLl
lLLLl
lLLLl
lllll
..T..
..T..
..T..
..T..
..T..
""") + [(20, 29, '21'), (21, 29, '22'), (20, 28, '_'), (21, 28, '_')])

# 9 발키리 ------------------------------------------------------------
boss(id='valkyrie', name='발키리', type='좀비 사냥꾼', W=44,
     desc='날개 투구와 원형 방패의 전사. 창을 던져 일직선을 꿰뚫어요',
     colors={'6': 'y', '7': 'Y', '8': 'Y', '9': 'y', '@': 'k', '+': 'B', '-': 'Y', '=': 'd'},
     half=rows(-1, """
..S.............
..SW............
...SW...........
...SWW....llllll
....SWW..lllllll
....SWWllllllll.
.....SSlTTTTTTTT
""") + [(4, "........llllllll")] + rows(20, """
.........BBBBBBB
.........BBBBBBB
........BjBjBjBj
"""),
     blocks=grip(44, 'l', -6, 26, 'd') + blk(-10, 9, """
.l.
lll
lSl
.l.
""") + blk(13, 29, """
..YYYYY..
.YBBBBBY.
YBBjBBBBY
YBjBBBBBY
YBBBYBBBY
YBBYlYBBY
YBBBYBBBY
YBBBBBBBY
.YBBBBBY.
..YYYYY..
"""))

# 10 서리 거인 --------------------------------------------------------
boss(id='frost_giant', name='서리 거인', type='거대 괴수', W=44, slow=1.3,
     desc='뿔 투구와 얼음 곤봉의 거인. 내려칠 때마다 땅이 얼어붙어요',
     colors={'1': 'i', '2': 'c', '3': 'C', '6': 'W', '7': 'I', '8': 'i', '9': 'I', '@': 'c', '+': 'w', '-': 'd', '=': 'D'},
     half=rows(-2, """
.....W..........
.....WW.........
......WW........
......wWW.......
.......wWTTTTTTT
.........TTTTTTT
........TTTTTTTT
.......lllllllll
""") + [(8, "...........K....")] + rows(10, """
..........WWWWWW
.........IWWWWWW
........IWWWWWWW
....wwwwIWWWWWWW
....wWWwwIWWWWWW
....wWwwW.IWWWWW
.....ww....IWWWW
............IWWW
.............IW.
"""),
     blocks=grip(44, 'r', 1, 25, 'c') + blk(-6, 26, """
...I...
..IWI..
.ICWCI.
ICIWICI
ICWIWCI
.ICICI.
..IcI..
"""))

# 11 대천사 -----------------------------------------------------------
WING = """
......SS
...SSSSWW
.SSWWWWWWW
SWWWWWWWWWW
SWWWlWWWWWWW
.WWlWWlWWWWWW
.WlWWlWWlWWWW
..WlWlWWlWWWW
..lWlWlWWlWWW
...WlWlWlWWW
...lWlWlWlWW
....wlWlWlW
....lwlWlWl
.....wlwlW
.....lwlwl
......wlw
......lw
.......w
"""
boss(id='archangel', name='심판의 대천사', type='거대 괴수', W=52, kind='float',
     desc='거대한 날개와 불꽃 검의 천사. 하늘에서 빛의 기둥을 내리꽂아요',
     colors={'6': 'y', '7': 'Y', '8': 'S', '9': 'S', '@': 'l', '+': 'S', '-': 'Y', '=': 'S'},
     under_half=[(2 + i, r.ljust(26, '.')) for i, r in enumerate(WING.strip('\n').split('\n'))],
     half=[(-4, 'XXXX'), (-3, 'X.....'), (-2, 'XXXX')] + rows(13, """
YYYYY
yYYYY
.YYYY
..YYY
""") + ROBE_FLOAT,
     blocks=grip(52, 'r', 19, 24, 'D') + [(18, 33, 'YYYYY')] +
            [(y, 35, 'XY' if y % 3 else 'XO') for y in range(-6, 18)] + [(-7, 35, 'X')] +
            [(-3, 37, 'O'), (3, 37, 'Y'), (9, 37, 'O'), (0, 34, 'O'), (12, 34, 'Y')])

# 12 사자왕 -----------------------------------------------------------
boss(id='lion_king', name='사자왕 레오', type='좀비 사냥꾼', W=44,
     desc='황금 갈기의 사자 기사. 포효로 주변 좀비를 밀쳐내요',
     colors={'1': 't', '2': 'n', '3': 'K', '6': 'O', '7': 'd', '8': 'Y', '9': 'y', '@': 'O', '+': 'r', '-': 'K', '=': 'd'},
     under_half=[(y, "....rr") for y in range(14, 25)] + [(25, "...rrr")],
     half=rows(-1, """
...........d..d.
.........dOOdOO.
........dOOOOOOO
.......dOOYOOOOO
......dOOYOOOOOO
.....dOOYOOOOOOO
.....dOYOOOOOOOO
....dOOYOO111111
....dOYOO1111111
....dOYOO1131111
....dOYOO1131111
....dOOYO1111tWW
.....dOOYO111WWK
.....dOOOYO11WWW
......dOOOOYOOOO
........dOOOOOOO
..........dOOOOO
"""),
     blocks=grip(44, 'r', 17, 24, 'D') + [(16, 28, 'YYYYY')] + [(y, 29, 'Sl') for y in range(-8, 16)] + [(-9, 29, 'S')])

# 13 강철 거신 --------------------------------------------------------
boss(id='mech', name='강철 거신 MK-7', type='거대 괴수', W=40, slow=1.4,
     desc='좀비 소탕용 거대 로봇. 양팔 포로 미사일을 퍼부어요',
     art=A(20, """
....................
................UUUU
...............UTTTT
...............UKKKK
...............UKCCC
...............UKKKK
................UTTT
.....UUUUU.....UUUUU
....UTTTTTU..UTTTTTT
...UTllllTTUUTTlllll
...UTlTRTTTUTTlKKKKK
...UTlTTTTTUTTlKCCCC
...UTTTTTTTUTTlKCCCI
...UUTTTTTUUTTlKKKKK
....UUUUUUUTUTTTTTTT
....UTTTTU..UTTTTTTT
....UTYYTU..UUYKYKYK
....UTTTTU..UUUUUUUU
...UTTTTTTU..UTTTU..
...UTKKKKTU..UTlTU..
...UKK.KKKU..UTlTU..
....U....U...UTTTU..
............UUTTTUU.
............UTTlTTU.
............UTTTTTU.
...........UUUUUUUU.
..........UTTTTTTTU.
..........UKKKKKKKU.
......ssssssssssssss
........ssssssssssss
"""), blocks=[(20, 4, 'O'), (20, 8, 'O'), (20, 31, 'O'), (20, 35, 'O')])

# 14 룬 골렘 ----------------------------------------------------------
boss(id='golem', name='룬 골렘', type='거대 괴수', W=44, slow=1.5,
     desc='고대 룬이 새겨진 바위 거인. 땅을 내리쳐 충격파를 일으켜요',
     art=A(22, """
......................
......................
.................qqqqq
................qwwwww
................qwwWww
................qwCwww
................qqwwww
.........qqq......qqqq
.......qqwwwq...qqwwww
......qwwWWwwqqqwwwwww
.....qwwWwwwwqwwwwwwww
.....qwwwwwwqqwwwwwwww
.....qwwwwwqqwwwwwCwww
.....qqwwqqqwwwwwCCCww
....qwwqqqqwwwwwwwCwww
....qwwwwwq.qqwwwwwwww
...qwwGwwwwq.qwwwwwwww
...qwGwwwwwq.qwwwwwwww
...qwwwCwwwq.qqwwwwqqq
...qqwwwwwqq..qwwwq...
....qqqqqqq...qwwwq...
..............qwwwq...
.............qqwwwqq..
.............qWWwwWq..
.......sssssssssssssss
.........sssssssssssss
"""))

# 15 고목 수호자 ------------------------------------------------------
boss(id='treant', name='고목 수호자', type='거대 괴수', W=44, slow=1.5,
     desc='천 년 묵은 나무 거인. 뿌리를 뻗어 좀비를 묶어요',
     art=A(22, """
......................
............gggGGGGGGG
........ggggGGGGLGGGGG
.....gggGGGGGLGGGGGGGG
...ggGGGLGGGGGGGGGeGGG
..gGGGGGGGGeGGGLGGGGGG
.gGGGLGGGGGGGGGGGGGeGG
.gGGGGGGeGGGGGGeGGGGGG
..ggGGGGGGGLGGGGGGGGGG
...eggGGeGGGGGGggGGeGG
.....eeeggeeggddddeggg
..............dddddddd
..............ddDddddd
..............dKKddddd
..d...........dKLddDdd
..dd.........ddddddddd
...ddd.....dddDddddddd
.....ddddddddddddKdKdK
.......dddd...dddddddd
..............dDdddddd
..............ddddDddd
..............dddddddd
.............ddDdddDdd
...........dddD..dDddd
..........dD.dd...ddDd
......ssssssssssssssss
........ssssssssssssss
"""), colors={})

# 16 진홍 용 ----------------------------------------------------------
boss(id='dragon', name='진홍 용', type='거대 괴수', W=56, slow=1.4,
     desc='날개를 펼친 붉은 용. 불길을 길게 내뿜어요',
     under_half=rows(3, """
oo..........................
.ooo........................
..oooo......................
..rooooo....................
..rrrooooo..................
..rrrrrrooooo...............
...rrrrrrrrooooo............
...rrrmrrrrrrrooo...........
...rrmrrrmrrrrrrr...........
....mrrrmrrrrmrrr...........
....mrrmrrrrmrrrr...........
.....rrmrrrmrrrr............
.....r..rrmrrrr.............
........r...rrr.............
"""),
     art=A(28, """
............................
............................
................W...........
................WW..........
.................WW...oooooo
..................WWoooooooo
...................ooooooooo
...................oYKoooooo
...................oooooooom
....................oooooooo
....................mooooooo
.....................moooKoo
......................mWmWmm
.......................mmmmm
.................mmooooyyyyy
................moooootyyyyy
...............mooooooyyyyyy
...............moooootyyyyyy
...............mooooooyyyyyy
...............moooootyyyyyy
...............mmooooooyyyyy
................mooooootyyyy
................moooooo.yyyy
...............mooooom......
...............moooom.......
..............mWoWoWm.......
...........sssssssssssssssss
.............sssssssssssssss
"""), blocks=blk(16, 41, """
.....mo
....mo.
...mo..
..mo...
.mo....
mo.....
"""))

# 17 불사조 -----------------------------------------------------------
boss(id='phoenix', name='불사조', type='거대 괴수', W=52, kind='float',
     desc='불꽃 날개의 신조. 쓰러뜨려도 한 번 되살아나요',
     art=A(26, """
..........................
.........................Y
........................YX
.......................YXO
.......................XOO
......................OOOO
......................OKOO
...Y..................OOOY
...YO.................OOYY
..YOOO...............OOOOY
..YOOOOO..........ROOOOOOO
..OOOOOOOOO......ROOOOXXXX
...ROOOOOOOOOO..ROOOOXXXXX
....RROOOOOOOOOOOOOOOXXXXX
.....RRRROOOOOOOOOOOOXXXXX
.......RRRRROOOOOOOOOOXXXX
..........RRRRROOOOOOOOXXX
.............RRRROOOOOOOOO
................RROOOOOOOO
..................RROOOOYO
...................RROOYOO
.....................RYO.O
.....................Y..O.
..........................
..........................
..............ssssssssssss
................ssssssssss
"""), alt=rows(9, """
..........................
..........................
..........................
...Y...........ROOOOO.....
..YOOO.......RROOOO.......
..YOOOOO...RRROOOOO.......
...ROOOOOOOOOOOOOO........
....RRRROOOOOOOOOO........
"""))

# 18 심해 크라켄 ------------------------------------------------------
boss(id='kraken', name='심해 크라켄', type='거대 괴수', W=48, kind='glide', slow=1.3,
     desc='늪에서 올라온 거대 문어. 촉수로 휩쓸고 먹물을 뿌려요',
     art=A(24, """
........................
...................vvvvv
.................vvhhhhh
................vhhhvvvv
...............vhhvvvvvv
...............vhvvvvvvv
..............vvvvvvvvvv
..............vvvvvvvhvv
..............vvvvvvvvvv
..............vvvvvvvvvv
..............vvvvvvvvvv
..............vYYYvvvvvv
..............vYKKYvvvvv
..............vYKKYvvvvv
...............vYYvvvvvv
...............Evvvvvvvv
..............EvvEvvEvvE
...EE.......EvvvEvvvEvvv
..EvvE.....EvvvEvvEvvvEv
..Ev.vE...EvhvEvvEvhvEvv
...v..vEEEvvEvvhvvEvvEvh
.....hvvvvvhvvEvvEvvvEvv
......vhvhvvvEvvhvvhvvE.
.......sssssssssssssssss
.........sssssssssssssss
"""))

# 19 황금 스핑크스 ----------------------------------------------------
boss(id='sphinx', name='황금 스핑크스', type='거대 괴수', W=48, kind='glide', slow=1.5,
     desc='사막의 수수께끼 수호자. 눈에서 모래 광선을 쏴요',
     under_half=rows(4, """
yY
yYY
.yYYY
..yYYY
..yyYYY
...yyYYYO
....yyYYOO
.....yyYOO
......yYOO
.......yOO
"""),
     art=A(24, """
........................
....................BBBB
..................BYBBYB
.................BBYBBYB
................BYBBYBBY
................BYBYYYYY
...............BBYBttttt
...............BYBtttttt
...............BBYtKttKt
...............BYBtKttKt
...............BBYtttttt
...............BYBnttttt
...............BBYBnnttt
................BYB..YYY
.................B...YYY
...............yyy...yYY
.............yyyyyyyyyyy
............yyYyyyyyyyyy
...........yyYYyyyyyyyyy
..........yYYYYyyyyyyyyy
..........yYYYYyyytyyyyy
..........yYYYyyyyyytyyy
...........yYYyyyyyyyy..
............yyyyyyyyyyy.
...........yWyWyy.yWyWy.
........ssssssssssssssss
..........ssssssssssssss
"""))

# 20 태양 거신 --------------------------------------------------------
boss(id='sun_titan', name='태양 거신', type='거대 괴수', W=48, slow=1.4,
     desc='태양 원반을 등에 진 황금 거인. 주변을 태양열로 태워요',
     colors={'1': 'y', '2': 'Y', '3': 'W', '6': 'O', '7': 'o', '8': 'Y', '9': 'y', '@': 'O', '+': 'R', '-': 'o', '=': 'Y'},
     under_half=rows(-6, """
...........Y......
...........YO.....
.....Y.....YO..Y..
......Y...OOOO.Y..
.......YOOOOOOOOY.
.......OOYYYYYYOOO
......OOYYyyyyyYYO
......OYYyyXXXXyyY
.....OOYyyXX......
.....OYYyX........
.....OYyyX........
..YYYOYyX.........
.....OYyX.........
.....OYyyX........
.....OYYyX........
.....OOYyyX.......
......OYYyyX......
......OOYYyyX.....
.......OOYYYyy....
.......YOOOOOOOY..
......Y...OOOO.Y..
.....Y.....YO..Y..
...........Y......
"""),
     half=rows(12, """
.....OOOO.......
....OYYYY.......
.....OO.........
""") + [(5, ".......YYYYYYYYY"), (4, "............Y..Y")],
     blocks=[])

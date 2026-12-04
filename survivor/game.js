'use strict';
{
// ============================================================
//  어스름 황야 — 탑다운 뱀서라이크 프로토타입
//  스프라이트: art/survivor (anim.py 출력), 빌드: survivor/build.py
// ============================================================
const $ = s => document.querySelector(s);
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- 팔레트 (레퍼런스 추출) ----------
const PAL = {
  K: '#261b1d', x: '#38252a', s: '#5d4249', b: '#a7584f', k: '#e89262', t: '#c39870', n: '#9a6c63',
  w: '#a59887', W: '#d9c9c7', R: '#f3402e', o: '#da493f', m: '#b93930', r: '#8b1f31', p: '#5a2b4e',
  q: '#715a67', O: '#fa7e36', Y: '#fbaf1b', y: '#f2be3c', I: '#aee1e5', i: '#88aec6', c: '#658d97',
  C: '#6ddbf7', B: '#538bf5', V: '#5557b4', G: '#67a83d', g: '#268158', e: '#2b534a', L: '#a8d65a',
  F: '#ffffff', D: '#6a5560', H: '#8a757f', E: '#5f4b55',
};

function art(rows) {               // 글자 그림 -> 캔버스
  rows = rows.trim().split('\n').map(r => r.trim());
  const c = document.createElement('canvas');
  c.width = Math.max(...rows.map(r => r.length)); c.height = rows.length;
  const x = c.getContext('2d');
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') { x.fillStyle = PAL[ch]; x.fillRect(i, j, 1, 1); } }));
  return c;
}
function rotGrid(rows, times) {    // 글자 그림을 90도씩 회전
  let g = rows.trim().split('\n').map(r => [...r.trim()]);
  for (let k = 0; k < times; k++) g = g[0].map((_, i) => g.map(r => r[i]).reverse());
  return g.map(r => r.join('')).join('\n');
}

// ---------- 아이콘 8x8 ----------
const ICON_ART = {
  fist: `........\n..kkkk..\n.kkkkkk.\n.kbkbkb.\n.kkkkkk.\n..bkkkb.\n...OOO..\n...OYO..`,
  soul: `..gGGg..\n.gLWWLg.\n.GKWWKG.\n.GWWWWG.\n.gWKKWg.\n..gGGg..\n...LL...\n....L...`,
  gun: `........\n........\nKiiiiIK.\n.KKKKnnK\n....KnK.\n....Knn.\n.....nn.\n........`,
  hammer: `.wWWWw..\n.WyYyW..\n.wWWWw..\n...K....\n...K....\n...K....\n...n....\n........`,
  frost: `..ICCI..\n.C....C.\nI..II..I\nC.I..I.C\nC.I..I.C\nI..II..I\n.C....C.\n..ICCI..`,
  bolt: `....Yy..\n...Yy...\n..Yy....\n.YYYYy..\n...yY...\n..yY....\n.yY.....\n.Y......`,
  heart: `........\n.RR..RR.\nRyRRRRRm\nRRRRRRRm\n.RRRRRm.\n..RRRm..\n...Rm...\n........`,
  boots: `........\n..tt....\n..tn....\n..tn....\n..ttn...\n..tttnn.\n..nnnnn.\n........`,
  ring: `...RR...\n..RmmR..\n..YRRY..\n.Y....Y.\n.Y....Y.\n.Y....Y.\n..YyyY..\n........`,
  glass: `.tttttt.\n..IIII..\n..IyyI..\n...yy...\n...Iy...\n..IyyI..\n..yyyy..\n.tttttt.`,
  magnet: `.WW..WW.\n.RR..RR.\n.RR..RR.\n.RR..RR.\n.RR..RR.\n.RmRRmR.\n..RmmR..\n........`,
  moss: `.....GG.\n...GGLG.\n..GLLGG.\n.GLGGG..\n.GGGg...\n.gGg....\ng.......\n........`,
  meat: `........\n...RRR..\n..RmRRR.\n.RRRmRR.\n.RRRRm..\n..WRm...\n.WW.....\nW.......`,
};
const ICON = {};
for (const k in ICON_ART) ICON[k] = art(ICON_ART[k]);
function iconCanvas(name, px) {
  const c = document.createElement('canvas'); c.width = c.height = 8;
  c.getContext('2d').drawImage(ICON[name], 0, 0);
  c.style.width = c.style.height = px + 'px';
  return c;
}

// ---------- 소품/발사체 그림 ----------
const HAMMER_UP = `wWWWw\nWyYyW\nwWWWw\n..K..\n..K..\n..n..`;
const HAMMER = [0, 1, 2, 3].map(r => art(rotGrid(HAMMER_UP, r))); // 위, 오른쪽, 아래, 왼쪽
const CHEST = art(`.tttttt.\ntnYnnYnt\nYYYYYYYY\ntnnKKnnt\ntnnYYnnt\ntnnnnnnt\n.ssssss.`);
const MEAT = ICON.meat;
const PROPS = [
  [art(`D..D.\n.DDD.\nDDHDD`), 30],
  [art(`D.D\n.D.\nDDD`), 30],
  [art(`.qq.\nqwwq\nEqqE`), 14],
  [art(`.R..\nRyR.\n.R.R\n.gRy\n..gR`), 8],
  [art(`.www.\nwWWWw\nwWKWw\nwKKKw\nwwKww\nwWWWw\nEEEEE`), 5],
  [art(`W...W\n.W.W.\n..W..\n.W.W.`), 6],
  [art(`n...n\n.n.n.\nn.n.n\n.nnn.\n..n..\n.EEE.`), 7],
];

// ---------- 스프라이트 ----------
const SPR = {};
function loadSprites() {
  const A = window.ASSETS.sprites;
  return Promise.all(Object.keys(A).map(key => new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const m = A[key].meta;
      // 죽을 때 흩어질 파편 색: 기본 프레임의 대표색
      const c = document.createElement('canvas'); c.width = m.frameWidth; c.height = m.frameHeight;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, cnt = {};
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        const h = '#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
        if (h === PAL.s) continue;
        cnt[h] = (cnt[h] || 0) + 1;
      }
      const cols = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0]);
      SPR[key] = { img, fw: m.frameWidth, fh: m.frameHeight, an: m.animations, cols, name: m.name };
      res();
    };
    img.src = A[key].src;
  })));
}
function frameOf(an, t) {
  const total = an.ms.reduce((a, b) => a + b, 0);
  let ms = (t * 1000) % total;
  for (let i = 0; i < an.frames.length; i++) { if (ms < an.ms[i]) return an.frames[i]; ms -= an.ms[i]; }
  return an.frames[0];
}

// ---------- 게임 데이터 ----------
const HEROES = {
  monk:        { name: '수도승',   hp: 120, spd: 60, w: 'fist',   bio: '맨손으로 싸우는 수행자. 튼튼하고 근접 공격이 강해요.' },
  necromancer: { name: '강령술사', hp: 85,  spd: 56, w: 'soul',   bio: '적을 쫓아가는 영혼탄을 쏴요. 대신 몸이 약해요.' },
  gunslinger:  { name: '총잡이',   hp: 100, spd: 66, w: 'gun',    bio: '가장 가까운 적을 빠르게 쏴요. 발이 제일 빨라요.' },
  paladin:     { name: '성기사',   hp: 150, spd: 52, w: 'hammer', bio: '몸 주위를 도는 망치로 버텨요. 느리지만 단단해요.' },
};
const L5 = (a, l) => a[Math.min(l, a.length) - 1];
const WEAPONS = {
  fist: { name: '기공권', desc: ['가장 가까운 적 쪽으로 기를 담은 주먹을 휘둘러요.', '피해 +5, 범위 +4', '앞뒤를 동시에 쳐요', '피해 +6, 범위 +4', '공격 속도 +45%'],
    st: l => ({ dmg: L5([14, 19, 19, 25, 25], l), cd: L5([.95, .95, .95, .95, .65], l), r: L5([24, 28, 28, 32, 32], l), both: l >= 3 }) },
  soul: { name: '영혼탄', desc: ['가까운 적을 쫓아가는 영혼탄을 쏴요.', '영혼탄 +1개', '피해 +3, 관통 +1', '영혼탄 +1개', '피해 +4, 영혼탄 +1개, 관통 +1, 공격 속도 증가'],
    st: l => ({ dmg: L5([11, 11, 14, 14, 18], l), cd: L5([.9, .9, .9, .9, .72], l), n: L5([1, 2, 2, 3, 4], l), pierce: L5([1, 1, 2, 2, 3], l) }) },
  gun: { name: '리볼버', desc: ['가장 가까운 적에게 총을 쏴요.', '피해 +2, 공격 속도 증가', '탄환 +1발', '관통 +1', '탄환 +1발, 피해 +3'],
    st: l => ({ dmg: L5([9, 11, 11, 11, 14], l), cd: L5([.55, .48, .48, .48, .48], l), n: L5([1, 1, 2, 2, 3], l), pierce: L5([1, 1, 1, 2, 2], l) }) },
  hammer: { name: '신성 망치', desc: ['몸 주위를 도는 망치 2개가 적을 밀쳐내요.', '피해 +3', '망치 +1개, 회전 속도 증가', '망치 +1개', '피해 +4, 회전 속도 증가'],
    st: l => ({ dmg: L5([10, 13, 13, 13, 17], l), n: L5([2, 2, 3, 4, 4], l), spin: L5([3.2, 3.2, 3.6, 3.6, 4.2], l), r: 28 }) },
  frost: { name: '서리 고리', desc: ['주변 적에게 냉기 피해를 주고 느리게 해요.', '범위 +4, 피해 +1', '범위 +4, 피해 +2', '범위 +4, 피해 +1', '범위 +6, 피해 +2'],
    st: l => ({ dmg: L5([4, 5, 7, 8, 10], l), r: L5([24, 28, 32, 36, 42], l), tick: .5 }) },
  bolt: { name: '낙뢰', desc: ['무작위 적에게 번개를 떨어뜨려요.', '피해 +6, 범위 증가', '번개 +1개', '피해 +8, 재사용 대기시간 감소', '번개 +1개, 피해 +11'],
    st: l => ({ dmg: L5([24, 30, 30, 38, 49], l), cd: L5([2.4, 2.4, 2.4, 2, 2], l), n: L5([1, 1, 2, 2, 3], l), aoe: L5([14, 16, 16, 18, 18], l) }) },
};
const PASSIVES = {
  heart:  { name: '강철 심장',   desc: '최대 체력 +20%' },
  boots:  { name: '질풍 장화',   desc: '이동 속도 +10%' },
  ring:   { name: '힘의 반지',   desc: '모든 피해 +10%' },
  glass:  { name: '모래시계',    desc: '재사용 대기시간 -8%' },
  magnet: { name: '자석 부적',   desc: '경험치 흡수 범위 +35%' },
  moss:   { name: '재생의 이끼', desc: '초당 체력 0.4 회복' },
};
const FOES = {
  slime:      { hp: 9,    spd: 24, dmg: 5,  xp: 1, r: 5 },
  bat:        { hp: 5,    spd: 44, dmg: 4,  xp: 1, r: 4, wobble: true },
  skeleton:   { hp: 20,   spd: 30, dmg: 8,  xp: 2, r: 5 },
  mushroom:   { hp: 42,   spd: 17, dmg: 11, xp: 3, r: 6 },
  frost_wisp: { hp: 16,   spd: 23, dmg: 6,  xp: 3, r: 5, ranged: true },
  bone_king:  { hp: 1500, spd: 21, dmg: 18, xp: 0, r: 9, boss: true },
};
const WIN_TIME = 600;

// ---------- 화면 ----------
const cv = $('#game'), out = cv.getContext('2d');
const low = document.createElement('canvas'), g = low.getContext('2d');
let VW = 320, VH = 200, SCALE = 3, DPR = 1, vignette = null;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 3);
  const W = innerWidth, H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  const cssScale = Math.max(2, Math.floor(Math.min(W / 300, H / 190)));
  SCALE = Math.max(1, Math.round(cssScale * DPR));
  VW = Math.ceil(cv.width / SCALE); VH = Math.ceil(cv.height / SCALE);
  low.width = VW; low.height = VH;
  out.imageSmoothingEnabled = false; g.imageSmoothingEnabled = false;
  vignette = document.createElement('canvas'); vignette.width = VW; vignette.height = VH;
  const v = vignette.getContext('2d');
  const gr = v.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * .3, VW / 2, VH / 2, Math.hypot(VW, VH) * .62);
  gr.addColorStop(0, 'rgba(20,13,16,0)'); gr.addColorStop(1, 'rgba(20,13,16,.55)');
  v.fillStyle = gr; v.fillRect(0, 0, VW, VH);
}
addEventListener('resize', resize);

// ---------- 땅 ----------
function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function smooth(x, y) {           // 저주파 값 노이즈 (흙길 얼룩)
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const TILES = [[], []];
function makeTiles() {
  const sets = [['#77626c', '#6e5964', '#83707a'], ['#6c5862', '#64505a', '#78646e']];
  sets.forEach((cl, si) => {
    for (let v = 0; v < 6; v++) {
      const c = document.createElement('canvas'); c.width = c.height = 16;
      const x = c.getContext('2d'); x.fillStyle = cl[0]; x.fillRect(0, 0, 16, 16);
      for (let i = 0; i < 9; i++) {
        const h1 = hash(v * 31 + i, si * 7 + i * 3), h2 = hash(i * 13 + v, si + 99);
        x.fillStyle = i % 3 ? cl[1] : cl[2];
        x.fillRect((h1 * 16) | 0, (h2 * 16) | 0, i % 4 ? 1 : 2, 1);
      }
      TILES[si].push(c);
    }
  });
}
function drawGround(cx, cy) {
  const x0 = Math.floor((cx - VW / 2) / 16) - 1, y0 = Math.floor((cy - VH / 2) / 16) - 1;
  const ox = Math.round(cx - VW / 2), oy = Math.round(cy - VH / 2);
  for (let ty = y0; ty < y0 + VH / 16 + 3; ty++) for (let tx = x0; tx < x0 + VW / 16 + 3; tx++) {
    g.drawImage(TILES[0][(hash(tx, ty) * 6) | 0], tx * 16 - ox, ty * 16 - oy);
  }
  // 소품: 48px 칸마다 하나 있을 수도
  const px0 = Math.floor((cx - VW / 2) / 48) - 1, py0 = Math.floor((cy - VH / 2) / 48) - 1;
  for (let py = py0; py < py0 + VH / 48 + 3; py++) for (let px = px0; px < px0 + VW / 48 + 3; px++) {
    const h = hash(px + 1000, py - 1000);
    if (h > .42) continue;
    let r = hash(px * 3, py * 5) * 100, pr = PROPS[0];
    for (const p of PROPS) { if (r < p[1]) { pr = p; break; } r -= p[1]; }
    g.drawImage(pr[0], px * 48 + ((hash(px, py + 7) * 40) | 0) - ox, py * 48 + ((hash(px + 7, py) * 40) | 0) - oy);
  }
}

// ---------- 소리 ----------
let AC = null, muted = false;
const lastSfx = {};
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } } if (AC && AC.state === 'suspended') AC.resume().catch(() => {}); }
function sfx(kind) {
  if (!AC || muted) return;
  const now = AC.currentTime, gap = { hit: .045, gem: .04, shot: .07 }[kind] || 0;
  if (gap && lastSfx[kind] && now - lastSfx[kind] < gap) return;
  lastSfx[kind] = now;
  const tone = (f, f2, dur, type, vol, delay = 0) => {
    const o = AC.createOscillator(), gn = AC.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, now + delay); o.frequency.exponentialRampToValueAtTime(f2, now + delay + dur);
    gn.gain.setValueAtTime(vol, now + delay); gn.gain.exponentialRampToValueAtTime(.0001, now + delay + dur);
    o.connect(gn).connect(AC.destination); o.start(now + delay); o.stop(now + delay + dur + .02);
  };
  if (kind === 'hit') tone(220, 90, .06, 'square', .03);
  else if (kind === 'gem') tone(900 + Math.random() * 300, 1500, .05, 'square', .025);
  else if (kind === 'shot') tone(600, 200, .05, 'square', .02);
  else if (kind === 'hurt') tone(160, 60, .18, 'sawtooth', .06);
  else if (kind === 'level') [523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.01, .12, 'square', .04, i * .07));
  else if (kind === 'bolt') tone(1200, 80, .2, 'sawtooth', .04);
  else if (kind === 'boss') tone(90, 40, .8, 'sawtooth', .08);
  else if (kind === 'pick') [660, 990].forEach((f, i) => tone(f, f, .08, 'triangle', .05, i * .06));
}

// ---------- 입력 ----------
const keys = {};
let joy = null;
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if ((e.code === 'Escape' || e.code === 'KeyP') && S && !S.over) { if (overlay === 'pause') resume(); else if (!overlay) pauseGame(); }
  if (e.code === 'KeyM') toggleMute();
  if (overlay === 'levelup' && /^Digit[1-3]$/.test(e.code)) { const b = $('#cards').children[+e.code.slice(5) - 1]; if (b) b.click(); }
  if (overlay === 'title' && (e.code === 'Enter' || e.code === 'Space')) startGame(selHero);
  if (overlay === 'title' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD')) {
    const ks = Object.keys(HEROES); selHero = ks[(ks.indexOf(selHero) + (e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : ks.length - 1)) % ks.length]; markHero();
  }
});
addEventListener('keyup', e => { keys[e.code] = false; });
cv.addEventListener('pointerdown', e => { if (overlay) return; audio(); joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (joy && e.pointerId === joy.id) { joy.x = e.clientX; joy.y = e.clientY; } });
const endJoy = e => { if (joy && e.pointerId === joy.id) joy = null; };
cv.addEventListener('pointerup', endJoy); cv.addEventListener('pointercancel', endJoy);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; joy = null; if (S && !S.over && !overlay) pauseGame(); });
function moveInput() {
  let x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let y = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (joy) {
    const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy);
    if (d > 6) { const k = Math.min(1, d / 36); x = dx / d * k; y = dy / d * k; }
  }
  const d = Math.hypot(x, y);
  return d > 1 ? { x: x / d, y: y / d } : { x, y };
}

// ---------- 상태 ----------
let S = null, overlay = 'title', selHero = 'monk';
const need = l => Math.floor(4 + l * 2.6 + l * l * .12);
function newGame(hk) {
  const h = HEROES[hk];
  S = {
    hk, hero: h, t: 0, over: false,
    p: { x: 0, y: 0, hp: h.hp, maxhp: h.hp, dir: { x: 1, y: 0 }, face: 1, inv: 0, hit: 0, at: 0, moving: false },
    weapons: [], passives: [], lvl: 1, xp: 0, need: need(1), kills: 0, pending: 0, chest: 0,
    enemies: [], shots: [], eshots: [], gems: [], items: [], fx: [], parts: [], nums: [],
    spawnAcc: 0, done: {}, shake: 0, boss: null, slotsKey: '',
  };
  addWeapon(h.w);
}
const plv = id => (S.passives.find(p => p.id === id) || { lv: 0 }).lv;
const dmgMul = () => 1 + .1 * plv('ring');
const cdMul = () => 1 - .08 * plv('glass');
const magR = () => 26 * (1 + .35 * plv('magnet'));
function addWeapon(id) { S.weapons.push({ id, lv: 1, t: .3, ang: 0 }); }

// ---------- 공간 격자 ----------
const CELL = 16;
let grid = new Map();
const ckey = (cx, cy) => (cx + 32768) * 65536 + (cy + 32768);
function buildGrid() {
  grid = new Map();
  for (const e of S.enemies) {
    const k = ckey(Math.floor(e.x / CELL), Math.floor(e.y / CELL));
    let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(e);
  }
}
function near(x, y, r, fn) {
  const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const a = grid.get(ckey(cx, cy)); if (a) for (const e of a) if (!e.dead && fn(e) === false) return;
  }
}
function nearest(x, y, maxR, skip) {
  let best = null, bd = maxR * maxR;
  for (const e of S.enemies) {
    if (e.dead || (skip && skip.has(e))) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// ---------- 적 ----------
function spawn(key, x, y, mul = 1) {
  const d = FOES[key], m = S.t / 60;
  const hpMul = d.boss ? mul : 1 + m * .25;
  if (x === undefined) {
    const a = rnd(0, TAU), R = Math.hypot(VW, VH) / 2 + 14;
    x = S.p.x + Math.cos(a) * R; y = S.p.y + Math.sin(a) * R;
  }
  const e = { key, d, x, y, hp: d.hp * hpMul, max: d.hp * hpMul, kx: 0, ky: 0, hit: 0, slow: 0, at: rnd(0, 1), face: 1, cd: rnd(1, 2.5), hc: 0, ph: rnd(0, TAU), s1: 3, s2: 5 };
  S.enemies.push(e);
  return e;
}
function mix(m) {
  if (m < 1) return [['slime', 1]];
  if (m < 2) return [['slime', 3], ['bat', 2]];
  if (m < 3) return [['slime', 2], ['bat', 2], ['skeleton', 2]];
  if (m < 4) return [['bat', 2], ['skeleton', 3], ['mushroom', 1]];
  if (m < 5) return [['skeleton', 3], ['mushroom', 1], ['frost_wisp', 1], ['bat', 2]];
  if (m < 7) return [['skeleton', 3], ['mushroom', 2], ['frost_wisp', 2], ['bat', 3], ['slime', 2]];
  return [['skeleton', 3], ['mushroom', 3], ['frost_wisp', 2], ['bat', 3]];
}
function wpick(list) { let tot = list.reduce((a, b) => a + b[1], 0), r = Math.random() * tot; for (const [k, w] of list) { if ((r -= w) < 0) return k; } return list[0][0]; }
const EVENTS = [
  [75, () => swarm('bat', 26)],
  [150, () => ring('slime', 26, 120)],
  [215, () => swarm('bat', 34)],
  [300, () => summonBoss(1)],
  [390, () => ring('skeleton', 30, 130)],
  [460, () => swarm('bat', 50)],
  [540, () => summonBoss(2.4)],
];
function swarm(key, n) {
  const a = rnd(0, TAU), R = Math.hypot(VW, VH) / 2 + 20;
  for (let i = 0; i < n; i++) spawn(key, S.p.x + Math.cos(a) * R + rnd(-24, 24), S.p.y + Math.sin(a) * R + rnd(-24, 24));
}
function ring(key, n, R) { for (let i = 0; i < n; i++) { const a = i / n * TAU; spawn(key, S.p.x + Math.cos(a) * R, S.p.y + Math.sin(a) * R); } }
function summonBoss(mul) {
  const a = rnd(0, TAU), R = Math.min(VW, VH) / 2 + 20;
  S.boss = spawn('bone_king', S.p.x + Math.cos(a) * R, S.p.y + Math.sin(a) * R, mul);
  S.boss.mul = mul; S.shake = 6; sfx('boss');
  $('#bossname').textContent = mul > 1 ? '분노한 해골 군주' : '해골 군주';
  $('#bossbar').hidden = false;
}
function director(dt) {
  for (const ev of EVENTS) if (S.t >= ev[0] && !S.done[ev[0]]) { S.done[ev[0]] = 1; ev[1](); }
  const m = S.t / 60;
  let rate = .9 + m * 1.1; if (S.boss) rate *= .45;
  S.spawnAcc += rate * dt;
  while (S.spawnAcc >= 1) { S.spawnAcc--; if (S.enemies.length < 320) spawn(wpick(mix(m))); }
}

function hurt(e, dmg, nx, ny, kb) {
  if (e.dead) return;
  dmg = Math.max(1, Math.round(dmg * dmgMul() * rnd(.9, 1.1)));
  e.hp -= dmg; e.hit = .1;
  if (!e.d.boss && kb) { e.kx += nx * kb; e.ky += ny * kb; }
  if (S.nums.length < 90) S.nums.push({ x: e.x + rnd(-3, 3), y: e.y - SPR[e.key].fh + 4, v: dmg, t: 0, c: '#ffffff' });
  sfx('hit');
  if (e.hp <= 0) kill(e);
}
function burst(x, y, cols, n, z = 6, sp = 50) {
  for (let i = 0; i < n && S.parts.length < 700; i++) {
    const a = rnd(0, TAU), v = rnd(sp * .3, sp);
    S.parts.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .6, vz: rnd(30, 90), c: pick(cols), t: rnd(.4, .8) });
  }
}
function kill(e) {
  e.dead = true; S.kills++;
  burst(e.x, e.y, SPR[e.key].cols, e.d.boss ? 60 : 8, 6);
  S.fx.push({ k: 'pop', x: e.x, y: e.y - 6, t: 0, life: .12, r: e.d.r + 2 });
  if (e.d.boss) {
    for (let i = 0; i < 40; i++) dropGem(e.x + rnd(-30, 30), e.y + rnd(-30, 30), 5);
    S.items.push({ k: 'chest', x: e.x, y: e.y });
    S.shake = 8; S.boss = null; $('#bossbar').hidden = true;
    S.fx.push({ k: 'ring', x: e.x, y: e.y - 8, t: 0, life: .6, r: 60, c: PAL.y });
    sfx('boss');
    return;
  }
  dropGem(e.x, e.y, e.d.xp);
  if (Math.random() < .012) S.items.push({ k: 'meat', x: e.x, y: e.y });
}
function dropGem(x, y, v) {
  if (S.gems.length > 380) { pick(S.gems).v += v; return; }
  S.gems.push({ x, y, v, mag: false, sp: 0 });
}

// ---------- 무기 ----------
function fireWeapon(w, dt) {
  const p = S.p, st = WEAPONS[w.id].st(w.lv);
  if (w.id === 'hammer') {
    w.ang += st.spin * dt;
    for (let i = 0; i < st.n; i++) {
      const a = w.ang + i / st.n * TAU, hx = p.x + Math.cos(a) * st.r, hy = p.y + Math.sin(a) * st.r * .8;
      near(hx, hy, 12, e => {
        if (e.hc > 0) return;
        const d = Math.hypot(e.x - hx, e.y - hy);
        if (d < e.d.r + 5) { e.hc = .45; const nx = (e.x - p.x) / (Math.hypot(e.x - p.x, e.y - p.y) || 1), ny = (e.y - p.y) / (Math.hypot(e.x - p.x, e.y - p.y) || 1); hurt(e, st.dmg, nx, ny, 90); }
      });
    }
    return;
  }
  w.t -= dt;
  if (w.t > 0) return;
  if (w.id === 'frost') {
    w.t = st.tick;
    near(p.x, p.y, st.r + 6, e => { if (Math.hypot(e.x - p.x, e.y - p.y) < st.r + e.d.r) { e.slow = .7; hurt(e, st.dmg, 0, 0, 0); } });
    return;
  }
  w.t = (st.cd || 1) * cdMul();
  if (w.id === 'fist') {
    const tg = nearest(p.x, p.y, st.r + 24);   // 가까운 적이 있으면 그쪽으로, 없으면 바라보는 방향으로
    if (tg) p.face = tg.x >= p.x ? 1 : -1;
    const dirs = [tg ? Math.atan2(tg.y - p.y, tg.x - p.x) : Math.atan2(p.dir.y, p.dir.x)]; if (st.both) dirs.push(dirs[0] + Math.PI);
    for (const a of dirs) {
      S.fx.push({ k: 'arc', a, r: st.r, t: 0, life: .2 });
      near(p.x, p.y, st.r + 8, e => {
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
        let da = Math.atan2(dy, dx) - a; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (d < st.r + e.d.r && (Math.abs(da) < 1.15 || d < 8)) hurt(e, st.dmg, dx / d, dy / d, 120);
      });
    }
    sfx('shot');
  } else if (w.id === 'soul') {
    const used = new Set();
    for (let i = 0; i < st.n; i++) {
      const tg = nearest(p.x, p.y, 170, used); if (tg) used.add(tg);
      const a = tg ? Math.atan2(tg.y - p.y, tg.x - p.x) + rnd(-1.2, 1.2) : rnd(0, TAU);
      S.shots.push({ k: 'soul', x: p.x, y: p.y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, tg, life: 2.6, dmg: st.dmg, pierce: st.pierce, hits: new Set() });
    }
    if (!used.size) w.t = .3;
    else sfx('shot');
  } else if (w.id === 'gun') {
    const tg = nearest(p.x, p.y, 190);
    if (!tg) { w.t = .15; return; }
    const a0 = Math.atan2(tg.y - p.y, tg.x - p.x);
    for (let i = 0; i < st.n; i++) {
      const a = a0 + (i - (st.n - 1) / 2) * .16;
      S.shots.push({ k: 'bullet', x: p.x + Math.cos(a) * 6, y: p.y + Math.sin(a) * 6, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, life: .9, dmg: st.dmg, pierce: st.pierce, hits: new Set() });
    }
    p.face = Math.cos(a0) >= 0 ? 1 : -1;
    S.fx.push({ k: 'muzzle', a: a0, t: 0, life: .06 });
    sfx('shot');
  } else if (w.id === 'bolt') {
    const vis = S.enemies.filter(e => !e.dead && Math.abs(e.x - p.x) < VW / 2 && Math.abs(e.y - p.y) < VH / 2);
    if (!vis.length) { w.t = .3; return; }
    for (let i = 0; i < st.n; i++) {
      const tg = pick(vis), pts = [];
      let y = tg.y - VH, x = tg.x + rnd(-10, 10);
      while (y < tg.y - 6) { pts.push([x, y]); y += rnd(8, 14); x += rnd(-6, 6); }
      pts.push([tg.x, tg.y - 4]);
      S.fx.push({ k: 'bolt', pts, x: tg.x, y: tg.y, r: st.aoe, t: 0, life: .22 });
      near(tg.x, tg.y, st.aoe + 8, e => { const dx = e.x - tg.x, dy = e.y - tg.y, d = Math.hypot(dx, dy) || 1; if (d < st.aoe + e.d.r) hurt(e, st.dmg, dx / d, dy / d, 60); });
      burst(tg.x, tg.y, [PAL.y, PAL.Y, PAL.F], 10, 2, 70);
    }
    S.shake = Math.max(S.shake, 1.5);
    sfx('bolt');
  }
}

// ---------- 갱신 ----------
function update(dt) {
  S.t += dt;
  const p = S.p, mv = moveInput();
  p.moving = !!(mv.x || mv.y);
  if (p.moving) {
    const d = Math.hypot(mv.x, mv.y); p.dir = { x: mv.x / d, y: mv.y / d };
    if (Math.abs(mv.x) > .1) p.face = mv.x > 0 ? 1 : -1;
    const spd = S.hero.spd * (1 + .1 * plv('boots'));
    p.x += mv.x * spd * dt; p.y += mv.y * spd * dt;
  }
  p.at += dt; p.inv -= dt; p.hit -= dt;
  if (plv('moss')) p.hp = Math.min(p.maxhp, p.hp + .4 * plv('moss') * dt);
  director(dt);
  buildGrid();

  // 적
  const farR = Math.hypot(VW, VH) * .75 + 40;
  for (const e of S.enemies) {
    if (e.dead) continue;
    e.at += dt; e.hit -= dt; e.slow -= dt; e.hc -= dt; e.cd -= dt;
    let dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (!e.d.boss && d > farR) {      // 너무 멀어진 적은 앞쪽으로 다시 데려와요
      const a = p.moving ? Math.atan2(p.dir.y, p.dir.x) + rnd(-.8, .8) : rnd(0, TAU), R = Math.hypot(VW, VH) / 2 + 14;
      e.x = p.x + Math.cos(a) * R; e.y = p.y + Math.sin(a) * R; continue;
    }
    let sp = e.d.spd * (e.slow > 0 ? .5 : 1), ux = dx / d, uy = dy / d;
    if (e.d.wobble) { const w = Math.sin(e.at * 6 + e.ph) * .6; const tx = ux - uy * w, ty = uy + ux * w; ux = tx; uy = ty; }
    if (e.d.ranged) {
      if (d < 62) { ux = -ux; uy = -uy; } else if (d < 100) sp *= .25;
      if (d < 130 && e.cd <= 0) { e.cd = rnd(2.2, 3); S.eshots.push({ k: 'ice', x: e.x, y: e.y, vx: dx / d * 70, vy: dy / d * 70, life: 3, dmg: e.d.dmg }); }
    }
    if (e.d.boss) {
      e.s1 -= dt; e.s2 -= dt;
      if (e.s1 <= 0) { e.s1 = 3.4; const n = e.mul > 1 ? 18 : 12; for (let i = 0; i < n; i++) { const a = i / n * TAU + e.at; S.eshots.push({ k: 'bone', x: e.x, y: e.y, vx: Math.cos(a) * 58, vy: Math.sin(a) * 58, life: 4, dmg: 9 }); } }
      if (e.s2 <= 0) { e.s2 = 6.5; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; spawn('skeleton', e.x + Math.cos(a) * 20, e.y + Math.sin(a) * 20); } S.fx.push({ k: 'ring', x: e.x, y: e.y - 8, t: 0, life: .4, r: 26, c: PAL.p }); }
    }
    e.kx *= Math.exp(-10 * dt); e.ky *= Math.exp(-10 * dt);
    const vx = ux * sp + e.kx, vy = uy * sp + e.ky;
    e.x += vx * dt; e.y += vy * dt;
    if (Math.abs(ux) > .15) e.face = ux > 0 ? 1 : -1;
    // 서로 밀어내기
    near(e.x, e.y, 12, o => {
      if (o === e) return;
      const ox = e.x - o.x, oy = e.y - o.y, md = e.d.r + o.d.r, d2 = ox * ox + oy * oy;
      if (d2 < md * md && d2 > .01) { const dd = Math.sqrt(d2), push = (md - dd) / dd * (e.d.boss ? .05 : .35); e.x += ox * push; e.y += oy * push; }
    });
    // 접촉 피해
    if (d < e.d.r + 5 && p.inv <= 0) hurtPlayer(e.d.dmg);
  }
  S.enemies = S.enemies.filter(e => !e.dead);
  buildGrid();

  for (const w of S.weapons) fireWeapon(w, dt);

  // 내 발사체
  for (const s of S.shots) {
    s.life -= dt;
    if (s.k === 'soul') {
      if (!s.tg || s.tg.dead) s.tg = nearest(s.x, s.y, 140, s.hits);
      if (s.tg) {
        const want = Math.atan2(s.tg.y - s.y, s.tg.x - s.x); let cur = Math.atan2(s.vy, s.vx);
        let da = Math.atan2(Math.sin(want - cur), Math.cos(want - cur)); cur += clamp(da, -7 * dt, 7 * dt);
        const v = Math.min(150, Math.hypot(s.vx, s.vy) + 160 * dt); s.vx = Math.cos(cur) * v; s.vy = Math.sin(cur) * v;
      }
      if (Math.random() < .5 && S.parts.length < 700) S.parts.push({ x: s.x, y: s.y, z: 6, vx: 0, vy: 0, vz: 5, c: pick([PAL.g, PAL.G, PAL.L]), t: .3 });
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    near(s.x, s.y, 10, e => {
      if (s.pierce <= 0 || s.hits.has(e)) return;
      if (Math.hypot(e.x - s.x, e.y - s.y) < e.d.r + 3) {
        s.hits.add(e); s.pierce--;
        const v = Math.hypot(s.vx, s.vy) || 1; hurt(e, s.dmg, s.vx / v, s.vy / v, 50);
        if (s.k === 'soul' && s.pierce > 0) s.tg = null;
      }
    });
    if (s.pierce <= 0) s.life = 0;
  }
  S.shots = S.shots.filter(s => s.life > 0);

  // 적 발사체
  for (const s of S.eshots) {
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
    if (Math.hypot(s.x - p.x, s.y - p.y) < 6) { s.life = 0; if (p.inv <= 0) hurtPlayer(s.dmg); }
  }
  S.eshots = S.eshots.filter(s => s.life > 0);

  // 경험치 보석
  const mr = magR();
  for (const gm of S.gems) {
    const dx = p.x - gm.x, dy = p.y - gm.y, d = Math.hypot(dx, dy) || 1;
    if (!gm.mag && d < mr) gm.mag = true;
    if (gm.mag) { gm.sp = Math.min(260, gm.sp + 420 * dt); gm.x += dx / d * gm.sp * dt; gm.y += dy / d * gm.sp * dt; }
    if (d < 6) { gm.got = true; S.xp += gm.v; sfx('gem'); }
  }
  S.gems = S.gems.filter(gm => !gm.got);
  while (S.xp >= S.need) { S.xp -= S.need; S.lvl++; S.need = need(S.lvl); S.pending++; }

  for (const it of S.items) {
    const d = Math.hypot(p.x - it.x, p.y - it.y);
    if (d < 10) {
      it.got = true; sfx('pick');
      if (it.k === 'meat') { p.hp = Math.min(p.maxhp, p.hp + 30); S.nums.push({ x: p.x, y: p.y - 18, v: 30, t: 0, c: PAL.L }); }
      else { S.chest++; p.hp = Math.min(p.maxhp, p.hp + p.maxhp * .3); }
    }
  }
  S.items = S.items.filter(it => !it.got);

  // 이펙트/파편/숫자
  for (const f of S.fx) f.t += dt;
  S.fx = S.fx.filter(f => f.t < f.life);
  for (const q of S.parts) {
    q.t -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vz -= 260 * dt; q.z += q.vz * dt;
    if (q.z < 0) { q.z = 0; q.vz *= -.35; q.vx *= .5; q.vy *= .5; }
  }
  S.parts = S.parts.filter(q => q.t > 0);
  for (const n of S.nums) n.t += dt;
  S.nums = S.nums.filter(n => n.t < .6);
  S.shake = Math.max(0, S.shake - dt * 12);

  if (p.hp <= 0) return endGame(false);
  if (S.t >= WIN_TIME) return endGame(true);
  if (S.chest > 0) { S.chest--; openLevelUp(true); }
  else if (S.pending > 0) { S.pending--; openLevelUp(false); }
}
function hurtPlayer(dmg) {
  const p = S.p;
  p.hp -= dmg; p.inv = .5; p.hit = .12; S.shake = Math.max(S.shake, 2.5);
  S.nums.push({ x: p.x, y: p.y - 18, v: dmg, t: 0, c: PAL.R });
  sfx('hurt');
}

// ---------- 그리기 ----------
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
function drawNum(v, x, y, col) {
  const s = String(v), w = s.length * 4 - 1; x = Math.round(x - w / 2); y = Math.round(y);
  for (const pass of [0, 1]) {
    g.fillStyle = pass ? col : PAL.K;
    for (let i = 0; i < s.length; i++) { const b = DIG[+s[i]]; for (let j = 0; j < 15; j++) if (b[j] === '1') g.fillRect(x + i * 4 + (j % 3), y + ((j / 3) | 0) + (pass ? 0 : 1), 1, 1); }
  }
}
function px(x, y, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
function line(x0, y0, x1, y1, c) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; g.fillStyle = c;
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / (n || 1)), Math.round(y0 + (y1 - y0) * i / (n || 1)), 1, 1);
}
function drawSprite(key, f, x, y, flip, alpha = 1) {
  const s = SPR[key], dx = Math.round(x - s.fw / 2), dy = Math.round(y - s.fh + 2);
  if (alpha < 1) g.globalAlpha = alpha;
  if (flip) { g.save(); g.translate(dx + s.fw, dy); g.scale(-1, 1); g.drawImage(s.img, f * s.fw, 0, s.fw, s.fh, 0, 0, s.fw, s.fh); g.restore(); }
  else g.drawImage(s.img, f * s.fw, 0, s.fw, s.fh, dx, dy, s.fw, s.fh);
  g.globalAlpha = 1;
}
const GEM = { 1: ['C', 'I', 'c'], 5: ['G', 'L', 'e'], 20: ['R', 'y', 'r'] };

function render(cam, demo) {
  const ox = Math.round(cam.x - VW / 2), oy = Math.round(cam.y - VH / 2);
  drawGround(cam.x, cam.y);
  if (!S || demo) { drawDemo(ox, oy); finish(); return; }
  const p = S.p, X = x => Math.round(x - ox), Y = y => Math.round(y - oy);

  // 바닥 층: 서리 고리, 보석, 아이템
  const fw = S.weapons.find(w => w.id === 'frost');
  if (fw) {
    const r = WEAPONS.frost.st(fw.lv).r, n = Math.floor(TAU * r / 3);
    for (let i = 0; i < n; i++) {
      if (i % 4 === 3) continue; const a = i / n * TAU + S.t * .8;
      px(X(p.x + Math.cos(a) * r), Y(p.y + Math.sin(a) * r * .8), i % 2 ? PAL.I : PAL.i);
    }
    for (let i = 0; i < 6; i++) { const a = rnd(0, TAU), rr = rnd(0, r); px(X(p.x + Math.cos(a) * rr), Y(p.y + Math.sin(a) * rr * .8), PAL.C); }
  }
  for (const gm of S.gems) {
    const c = GEM[gm.v >= 20 ? 20 : gm.v >= 5 ? 5 : 1], x = X(gm.x), y = Y(gm.y) - 3 + (Math.sin(S.t * 5 + gm.x) > .7 ? -1 : 0);
    px(x, y, PAL[c[1]]); px(x - 1, y + 1, PAL[c[0]]); px(x, y + 1, PAL[c[1]]); px(x + 1, y + 1, PAL[c[0]]); px(x - 1, y + 2, PAL[c[2]]); px(x, y + 2, PAL[c[0]]); px(x + 1, y + 2, PAL[c[2]]); px(x, y + 3, PAL[c[2]]);
  }
  for (const it of S.items) {
    const im = it.k === 'chest' ? CHEST : MEAT, bob = Math.sin(S.t * 4) > 0 ? 0 : -1;
    g.fillStyle = PAL.s; g.fillRect(X(it.x) - 3, Y(it.y), 7, 1);
    g.drawImage(im, X(it.x) - (im.width >> 1), Y(it.y) - im.height + bob);
  }

  // 인물: y 순서대로
  const actors = S.enemies.slice(); actors.push(p); actors.sort((a, b) => a.y - b.y);
  for (const a of actors) {
    if (a === p) {
      const s = SPR[S.hk];
      const f = p.hit > 0 ? s.an.hit.frames[0] : frameOf(p.moving ? s.an.walk : s.an.idle, p.at);
      drawSprite(S.hk, f, X(p.x), Y(p.y), p.face < 0, p.inv > 0 && !(p.hit > 0) && Math.floor(p.inv * 20) % 2 ? .45 : 1);
    } else {
      const s = SPR[a.key];
      drawSprite(a.key, a.hit > 0 ? s.an.hit.frames[0] : frameOf(s.an.walk, a.at), X(a.x), Y(a.y), a.face < 0);
      if (a.slow > 0 && Math.sin(a.at * 20) > .5) px(X(a.x) + rnd(-4, 4), Y(a.y) - rnd(2, 10), PAL.I);
    }
  }

  // 망치
  const hw = S.weapons.find(w => w.id === 'hammer');
  if (hw) {
    const st = WEAPONS.hammer.st(hw.lv);
    for (let i = 0; i < st.n; i++) {
      const a = hw.ang + i / st.n * TAU, hx = p.x + Math.cos(a) * st.r, hy = p.y + Math.sin(a) * st.r * .8 - 7;
      for (let k = 1; k <= 3; k++) { const b = a - k * .16; px(X(p.x + Math.cos(b) * st.r), Y(p.y + Math.sin(b) * st.r * .8 - 7), k === 1 ? PAL.y : PAL.Y); }
      const dir = Math.round(((a % TAU) + TAU) % TAU / (TAU / 4)) % 4; // 0:오른쪽 1:아래 2:왼쪽 3:위
      const im = HAMMER[[1, 2, 3, 0][dir]];
      g.drawImage(im, X(hx) - (im.width >> 1), Y(hy) - (im.height >> 1));
    }
  }

  // 발사체
  for (const s of S.shots) {
    const x = X(s.x), y = Y(s.y) - 6;
    if (s.k === 'soul') { g.fillStyle = PAL.L; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); px(x, y, PAL.W); }
    else { const v = Math.hypot(s.vx, s.vy); line(x, y, x - s.vx / v * 3, y - s.vy / v * 3, PAL.O); px(x, y, PAL.y); }
  }
  for (const s of S.eshots) {
    const x = X(s.x), y = Y(s.y) - 6;
    if (s.k === 'ice') { px(x, y, PAL.W); px(x - 1, y, PAL.C); px(x + 1, y, PAL.C); px(x, y - 1, PAL.C); px(x, y + 1, PAL.C); }
    else { const fl = Math.floor(S.t * 12) % 2; line(x - (fl ? 1 : 0), y - (fl ? 0 : 1), x + (fl ? 1 : 0), y + (fl ? 0 : 1), PAL.W); px(x, y, PAL.w); }
  }

  // 효과
  for (const f of S.fx) {
    const k = f.t / f.life;
    if (f.k === 'arc') {
      const span = 2.3 * Math.min(1, k * 2.2), rr = f.r * (.7 + .3 * k), cx = X(p.x), cy = Y(p.y) - 6;
      for (let a = -1.15; a <= -1.15 + span; a += .07) {
        const edge = a > -1.15 + span - .3;
        px(cx + Math.cos(f.a + a) * rr, cy + Math.sin(f.a + a) * rr * .8, edge ? PAL.W : PAL.Y);
        px(cx + Math.cos(f.a + a) * (rr - 2), cy + Math.sin(f.a + a) * (rr - 2) * .8, k > .6 ? PAL.m : PAL.O);
      }
    } else if (f.k === 'muzzle') {
      const cx = X(p.x + Math.cos(f.a) * 8), cy = Y(p.y + Math.sin(f.a) * 8) - 6;
      px(cx, cy, PAL.W); px(cx + 1, cy, PAL.y); px(cx - 1, cy, PAL.y); px(cx, cy + 1, PAL.Y); px(cx, cy - 1, PAL.Y);
    } else if (f.k === 'bolt') {
      if (k < .6) for (let i = 0; i < f.pts.length - 1; i++) { const [a, b] = f.pts[i], [c, d] = f.pts[i + 1]; line(X(a) + 1, Y(b), X(c) + 1, Y(d), PAL.Y); line(X(a), Y(b), X(c), Y(d), PAL.F); }
      const rr = f.r * (.4 + .6 * k), n = 24;
      for (let i = 0; i < n; i++) { const a = i / n * TAU; px(X(f.x) + Math.cos(a) * rr, Y(f.y) + Math.sin(a) * rr * .7, k < .5 ? PAL.y : PAL.O); }
    } else if (f.k === 'ring') {
      const rr = f.r * k, n = Math.max(12, rr * 2 | 0);
      for (let i = 0; i < n; i++) { if (i % 3 === 2) continue; const a = i / n * TAU; px(X(f.x) + Math.cos(a) * rr, Y(f.y) + Math.sin(a) * rr * .7, f.c); }
    } else if (f.k === 'pop') {
      const rr = 1 + f.r * k;
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; px(X(f.x) + Math.cos(a) * rr, Y(f.y) + Math.sin(a) * rr, PAL.W); }
    }
  }
  for (const q of S.parts) px(X(q.x), Y(q.y - q.z), q.c);
  for (const n of S.nums) drawNum(n.v, X(n.x), Y(n.y) - n.t * 16, n.c);

  // 체력 바 (발밑)
  const bx = X(p.x) - 7, by = Y(p.y) + 3;
  g.fillStyle = PAL.K; g.fillRect(bx - 1, by - 1, 16, 4);
  g.fillStyle = PAL.r; g.fillRect(bx, by, 14, 2);
  g.fillStyle = PAL.R; g.fillRect(bx, by, Math.max(0, Math.round(14 * p.hp / p.maxhp)), 2);
  finish();
}
function finish() {
  g.drawImage(vignette, 0, 0);
  if (joy && !overlay) {
    const k = SCALE / DPR, jx = joy.ox / k, jy = joy.oy / k, dx = (joy.x - joy.ox) / k, dy = (joy.y - joy.oy) / k, d = Math.hypot(dx, dy), m = Math.min(d, 18);
    const n = 28; for (let i = 0; i < n; i++) { const a = i / n * TAU; px(jx + Math.cos(a) * 18, jy + Math.sin(a) * 18, 'rgba(242,230,232,.45)'); }
    g.fillStyle = 'rgba(242,230,232,.5)'; const kx = jx + (d ? dx / d * m : 0), ky = jy + (d ? dy / d * m : 0); g.fillRect(Math.round(kx) - 3, Math.round(ky) - 3, 6, 6);
  }
  const sh = S && S.shake > 0 ? S.shake : 0;
  out.fillStyle = PAL.K; out.fillRect(0, 0, cv.width, cv.height);
  out.drawImage(low, Math.round(rnd(-sh, sh)) * SCALE, Math.round(rnd(-sh, sh)) * SCALE, VW * SCALE, VH * SCALE);
}

// 타이틀 배경: 몬스터들이 어슬렁거려요
const demo = { t: 0, cam: { x: 0, y: 0 }, mobs: [] };
function drawDemo(ox, oy) {
  const list = demo.mobs.slice().sort((a, b) => a.y - b.y);
  for (const m of list) drawSprite(m.key, frameOf(SPR[m.key].an.walk, m.at), Math.round(m.x - ox), Math.round(m.y - oy), m.vx < 0);
}
function updateDemo(dt) {
  demo.t += dt; demo.cam.x += 8 * dt; demo.cam.y += 3 * dt;
  if (demo.mobs.length < 14 && Math.random() < dt * 3) {
    const side = Math.random() < .5 ? -1 : 1;
    demo.mobs.push({ key: pick(['slime', 'bat', 'skeleton', 'mushroom', 'frost_wisp']), x: demo.cam.x - side * (VW / 2 + 12), y: demo.cam.y + rnd(-VH / 2 + 20, VH / 2 - 10), vx: side * rnd(10, 22), at: rnd(0, 1) });
  }
  for (const m of demo.mobs) { m.x += m.vx * dt; m.at += dt; }
  demo.mobs = demo.mobs.filter(m => Math.abs(m.x - demo.cam.x) < VW / 2 + 30);
}

// ---------- UI ----------
function show(id) {
  overlay = id;
  for (const o of document.querySelectorAll('.ov')) o.classList.toggle('on', o.id === id);
  $('#hud').classList.toggle('on', !!S && id !== 'title');
}
const heroCanvases = [];
function buildTitle() {
  const box = $('#heroes');
  box.innerHTML = '';
  for (const k in HEROES) {
    const h = HEROES[k], b = document.createElement('button');
    b.className = 'hero panel'; b.dataset.k = k;
    const c = document.createElement('canvas'); c.width = 16; c.height = SPR[k].fh;
    heroCanvases.push([c, k]);
    const wpn = WEAPONS[h.w].name;
    b.append(c);
    b.insertAdjacentHTML('beforeend', `<h3></h3>
      <div class="stat"><span>체력</span><div class="m"><i style="width:${h.hp / 150 * 100}%;background:#f3402e"></i></div></div>
      <div class="stat"><span>속도</span><div class="m"><i style="width:${h.spd / 66 * 100}%;background:#6ddbf7"></i></div></div>
      <div class="wpn"></div><p class="bio"></p>`);
    b.querySelector('h3').textContent = h.name;
    b.querySelector('.wpn').append(iconCanvas(h.w, 16), document.createTextNode(wpn));
    b.querySelector('.bio').textContent = h.bio;
    b.addEventListener('click', () => { selHero = k; startGame(k); });
    b.addEventListener('mouseenter', () => { selHero = k; markHero(); });
    box.append(b);
  }
  markHero();
  let best = 0; try { best = +localStorage.getItem('dusk-best') || 0; } catch (e) {}
  $('#best').textContent = best ? `최고 기록 ${fmt(best)}` : '';
}
function markHero() { for (const b of document.querySelectorAll('.hero')) b.classList.toggle('sel', b.dataset.k === selHero); }
function drawHeroCards() {
  for (const [c, k] of heroCanvases) {
    const x = c.getContext('2d'), s = SPR[k];
    x.clearRect(0, 0, c.width, c.height);
    const an = k === selHero ? s.an.walk : s.an.idle;
    x.drawImage(s.img, frameOf(an, demo.t) * s.fw, 0, s.fw, s.fh, 0, 0, s.fw, s.fh);
  }
}
const fmt = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function startGame(k) {
  audio(); newGame(k); joy = null; show(null); refreshSlots();
}
function pauseGame() {
  if (!S || S.over) return;
  const list = $('#pauseList'); list.innerHTML = '';
  for (const w of S.weapons) list.append(cardEl(w.id, WEAPONS[w.id].name, `Lv ${w.lv}`, WEAPONS[w.id].desc[0], null));
  for (const p of S.passives) list.append(cardEl(p.id, PASSIVES[p.id].name, `Lv ${p.lv}`, PASSIVES[p.id].desc, null));
  show('pause');
}
function resume() { show(null); }
function toggleMute() { muted = !muted; $('#mute').textContent = muted ? '소리 꺼짐' : '소리 켜짐'; }
$('#pauseBtn').addEventListener('click', pauseGame);
$('#resume').addEventListener('click', resume);
$('#mute').addEventListener('click', toggleMute);
$('#quit').addEventListener('click', () => { S = null; show('title'); });
$('#again').addEventListener('click', () => startGame(S.hk));
$('#toTitle').addEventListener('click', () => { S = null; buildTitle(); show('title'); });

function cardEl(icon, name, tag, desc, onClick, isNew) {
  const b = document.createElement(onClick ? 'button' : 'div');
  b.className = 'card';
  b.append(iconCanvas(icon, 40));
  const d = document.createElement('div');
  const nm = document.createElement('b'); nm.textContent = name;
  const em = document.createElement('em'); em.textContent = tag; if (isNew) em.className = 'new'; nm.append(em);
  const sm = document.createElement('small'); sm.textContent = desc;
  d.append(nm, sm); b.append(d);
  if (onClick) b.addEventListener('click', onClick);
  return b;
}
function options() {
  const o = [];
  for (const w of S.weapons) if (w.lv < 5) o.push({ t: 'w', id: w.id, lv: w.lv + 1, wt: 2 });
  if (S.weapons.length < 4) for (const id in WEAPONS) if (!S.weapons.some(w => w.id === id)) o.push({ t: 'w', id, lv: 1, wt: 1.2 });
  for (const id in PASSIVES) {
    const pv = S.passives.find(x => x.id === id);
    if (pv) { if (pv.lv < 5) o.push({ t: 'p', id, lv: pv.lv + 1, wt: 1.4 }); }
    else if (S.passives.length < 4) o.push({ t: 'p', id, lv: 1, wt: 1 });
  }
  const res = [];
  while (res.length < 3 && o.length) {
    let tot = o.reduce((a, b) => a + b.wt, 0), r = Math.random() * tot, i = 0;
    for (; i < o.length - 1; i++) if ((r -= o[i].wt) < 0) break;
    res.push(o.splice(i, 1)[0]);
  }
  if (!res.length) res.push({ t: 'heal' });
  return res;
}
function applyOpt(op) {
  const p = S.p;
  if (op.t === 'w') { const w = S.weapons.find(x => x.id === op.id); if (w) w.lv++; else addWeapon(op.id); }
  else if (op.t === 'p') {
    const pv = S.passives.find(x => x.id === op.id); if (pv) pv.lv++; else S.passives.push({ id: op.id, lv: 1 });
    if (op.id === 'heart') { const nm = S.hero.hp * (1 + .2 * plv('heart')); p.hp += nm - p.maxhp; p.maxhp = nm; }
  } else p.hp = Math.min(p.maxhp, p.hp + 40);
  refreshSlots();
  S.fx.push({ k: 'ring', x: p.x, y: p.y - 6, t: 0, life: .4, r: 24, c: PAL.y });
  show(null);
}
function openLevelUp(chest) {
  sfx('level');
  $('#luTitle').textContent = chest ? '보물상자!' : `레벨 업! Lv ${S.lvl}`;
  const box = $('#cards'); box.innerHTML = '';
  for (const op of options()) {
    let el;
    if (op.t === 'heal') el = cardEl('meat', '구운 고기', '회복', '체력을 40 회복해요.', () => applyOpt(op));
    else if (op.t === 'w') el = cardEl(op.id, WEAPONS[op.id].name, op.lv === 1 ? '새 무기' : `Lv ${op.lv - 1} → ${op.lv}`, WEAPONS[op.id].desc[op.lv - 1], () => applyOpt(op), op.lv === 1);
    else el = cardEl(op.id, PASSIVES[op.id].name, op.lv === 1 ? '새 패시브' : `Lv ${op.lv - 1} → ${op.lv}`, PASSIVES[op.id].desc, () => applyOpt(op), op.lv === 1);
    box.append(el);
  }
  show('levelup');
  setTimeout(() => { const f = box.querySelector('button'); if (f && overlay === 'levelup') f.focus({ preventScroll: true }); }, 50);
}
function refreshSlots() {
  const key = S.weapons.map(w => w.id + w.lv).join() + '|' + S.passives.map(p => p.id + p.lv).join();
  if (key === S.slotsKey) return; S.slotsKey = key;
  const box = $('#slots'); box.innerHTML = '';
  for (const it of [...S.weapons, ...S.passives]) {
    const d = document.createElement('div'); d.className = 'slot';
    d.append(iconCanvas(it.id, 16)); const b = document.createElement('b'); b.textContent = it.lv; d.append(b);
    box.append(d);
  }
}
function endGame(win) {
  hud(); S.over = true;
  let best = 0; try { best = +localStorage.getItem('dusk-best') || 0; if (S.t > best) localStorage.setItem('dusk-best', S.t); } catch (e) {}
  $('#endTitle').textContent = win ? '살아남았어요!' : '쓰러졌어요';
  $('#endSub').textContent = win ? `${S.hero.name}이(가) 황야의 밤을 버텨냈어요.` : (S.t > best ? '새 최고 기록이에요!' : `최고 기록 ${fmt(Math.max(best, S.t))}`);
  $('#sTime').textContent = fmt(Math.min(S.t, WIN_TIME)); $('#sLv').textContent = S.lvl; $('#sKill').textContent = S.kills;
  $('#bossbar').hidden = true;
  show('end');
}
let hudCache = {};
function hud() {
  const set = (id, v) => { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } };
  set('#time', fmt(S.t)); set('#kills', `처치 ${S.kills}`); set('#lvl', `Lv ${S.lvl}`);
  $('#xpfill').style.width = `calc(${(S.xp / S.need * 100).toFixed(1)}% - 2px)`;
  if (S.boss) $('#bossfill').style.width = (S.boss.hp / S.boss.max * 100).toFixed(1) + '%';
}

// ---------- 루프 ----------
let last = 0;
function loop(ts) {
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (S && !S.over && !overlay) { update(dt); }
  if (S && !S.over) hud();
  if (!S) { updateDemo(dt); drawHeroCards(); render(demo.cam, true); }
  else render(S.p, false);
  requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && S && !S.over && !overlay) pauseGame(); });

// 테스트용 훅 (자동 플레이 검증)
window.__dusk = { get S() { return S; }, step: dt => update(dt), options, applyOpt, startGame, get overlay() { return overlay; } };

resize(); makeTiles();
loadSprites().then(() => { $('#loading').remove(); buildTitle(); show('title'); requestAnimationFrame(loop); });
}

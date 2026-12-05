// The game: owns the save state and ties the world, the player, NPCs, dialogue, UI and saving together.
// Also implements the `g` API the story data calls (q/qStart/flag/give/rel/...), see data/dialogue.js.
import { W, H, TILE } from "../core/util.js";
import { Area } from "../world/area.js";
import { computeEnv, weatherFor, seasonOf, dateLabel, SEC_PER_HOUR, WeatherState } from "../time/clock.js";
import { Camera } from "../camera/camera.js";
import { Player } from "../player/player.js";
import { MAPS } from "../data/maps/index.js";
import { NPCS } from "../data/npcs.js";
import { ITEMS } from "../data/items.js";
import { QUESTS } from "../data/quests.js";
import { talkTo } from "../data/dialogue.js";
import { renderWorld } from "../world/render.js";
import { bakeSheet, frameAt, drawFrame } from "../sprites/sheet.js";
import { playerDesign } from "../sprites/designs.js";
import { npcDesign } from "../sprites/npcdesigns.js";
import { ANIMS } from "../sprites/anims.js";
import { Dialogue } from "./dialogue.js";
import { newState, makeStore } from "./state.js";
import { HUD } from "../ui/hud.js";

const REACH = 18;                                   // how close (px) the player must be to interact
const SCHED_ANIM = { sleep: "lie", water: "stir", craft: "tinker" };
const DAY_MIN = 24 * 60;
/** Korean particle by final consonant: josa("브람", "과", "와") -> "브람과" */
const josa = (w, withCoda, without) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? withCoda : without); };

class NPC {
  constructor(id, sheet) { this.id = id; this.sheet = sheet; this.x = 0; this.y = 0; this.facing = -1; this.anim = "idle"; this.t = Math.random() * 3; this.home = 0; this.emote = null; }
  get data() { return NPCS[this.id]; }
}

export class Game {
  constructor(input, opts = {}) {
    this.input = input; this.store = opts.store || makeStore(); this.audio = opts.audio || null;
    this.camera = new Camera(); this.hud = new HUD(this); this.areas = new Map(); this.sheets = new Map();
    this.state = newState(); this.player = new Player(this); this.npcs = []; this.t = 12;
    this.dialogue = null; this.menu = null; this.target = null; this.mode = "title"; this.camView = { x: 0, y: 0 };
    this.pending = null; this.autosaveT = 0;
    this.playerSheet = bakeSheet(playerDesign({}));
    this.loadMap(this.state.map, { spot: "start" });
    if (!opts.skipTitle) this.openTitle(); else this.mode = "play";
  }

  // ------------------------------------------------------------------ world
  area(id) {
    const season = seasonOf(this.state.day);
    const key = id + ":" + season;
    if (!this.areas.has(key)) this.areas.set(key, new Area(MAPS[id](), season));
    return this.areas.get(key);
  }
  /** the first floor below open air at x (skips a ceiling above, as in interiors) */
  groundY(x, from = 0) {
    const m = this.cur.map, solid = (y) => { const t = m.at(x, y); return t >= 1 && t <= 8; };
    let y = Math.max(0, from);
    while (y < this.cur.Hpx && solid(y)) y++;
    while (y < this.cur.Hpx && !solid(y)) y++;
    return y;
  }
  /** arrive in a map at a door, a named spot, or a tile x */
  loadMap(id, at = {}) {
    const st = this.state;
    st.map = id; this.cur = this.area(id); this.data = this.cur.data;
    this.cur.onThunder = (d) => this.audio?.thunder?.(d);
    let x = 48, y = null;
    const d = this.data;
    if (at.door) { const door = d.doors.find((o) => o.id === at.door); const spot = d.spots[at.door]; const p = door || spot; if (p) { x = p.x + (spot && !door ? 0 : 0); y = p.y; } }
    else if (at.spot && d.spots[at.spot]) { x = d.spots[at.spot].x; y = d.spots[at.spot].y; }
    else if (at.tx !== undefined) x = at.tx * TILE + 4;
    else if (at.x !== undefined) { x = at.x; y = at.y; }
    if (y === null || y === undefined) y = this.groundY(x);
    this.player.place(x, y, at.facing || st.facing || 1);
    this.camera.setBounds(0, 0, this.cur.Wpx, this.cur.Hpx);
    this.camera.interior = !!d.interior;
    this.camera.snap(this.player.x, this.player.y);
    this.placeNPCs();
    if (this.mode !== "title") this.hud.showBanner(d.name || id, d.interior ? null : dateLabel(st.day));
    if (this.audio) { if (d.music) this.audio.playMusic(d.music); this.audio.setAmbience(Object.fromEntries((d.ambience || []).map((a) => [a, 0.7]))); }
  }
  /** fade out, switch map, fade in; the save happens on arrival */
  travel(id, at) {
    if (this.pending) return;
    this.hud.fadeTo = 1;
    this.pending = { id, at, t: 0 };
  }

  // ------------------------------------------------------------------ NPCs follow their schedules
  where(id) {
    const n = NPCS[id], h = this.hour;
    const outdoors = !this.data.interior, bad = ["rain", "storm"].includes(this.dayWeather);
    const sched = (bad && n.rain) || (n.healthy && this.flag("helped_bram") ? n.healthy : n.schedule) || [];
    let e = null; for (const s of sched) if (h >= s[0]) e = s;
    if (!e) e = sched[sched.length - 1];
    return e && { map: e[1], tx: e[2], anim: e[3] || "idle", outdoors };
  }
  sheetFor(id) {
    if (!this.sheets.has(id)) {
      const names = ["idle", "walk", "talk", "think", ...new Set(Object.values(SCHED_ANIM).concat(["read", "sit", "eat", "hammer", "chop", "lie"]))].filter((n) => ANIMS[n]);
      this.sheets.set(id, bakeSheet(npcDesign(id), names));
    }
    return this.sheets.get(id);
  }
  placeNPCs() {
    const keep = new Map(this.npcs.map((n) => [n.id, n]));
    this.npcs = [];
    for (const id in NPCS) {
      const w = this.where(id);
      if (!w || w.map !== this.state.map) continue;
      const n = keep.get(id) || new NPC(id, this.sheetFor(id));
      const anim = SCHED_ANIM[w.anim] || w.anim;
      if (!keep.has(id) || n.home !== w.tx) { n.x = w.tx * TILE + 4; n.y = this.groundY(n.x); n.home = w.tx; }
      n.anim = n.sheet.meta.anims[anim] ? anim : "idle"; n.schedAnim = n.anim;
      this.npcs.push(n);
    }
  }
  npcEmote(id, anim, t) { const n = this.npcs.find((o) => o.id === id); if (n && n.sheet.meta.anims[anim]) { n.anim = anim; n.t = 0; n.emoteT = t; } }

  // ------------------------------------------------------------------ interaction
  interactables() {
    const d = this.data, st = this.state, out = [];
    for (const o of d.doors) out.push({ x: o.x + 4, y: o.y, h: 30, verb: o.label || "들어가기", act: () => this.useDoor(o) });
    for (const o of d.gathers) {
      if (st.gathered[o.id] === st.day || (o.quest && this.q(o.quest) < 0 && o.hidden)) continue;
      if (ITEMS[o.kind]?.kind === "key" && this.count(o.kind) && o.once !== false && st.gathered[o.id]) continue;
      out.push({ x: o.x, y: o.y, h: 16, verb: o.tool === "axe" ? "통나무 다듬기" : `${ITEMS[o.kind]?.name || o.kind} 줍기`, act: () => this.gatherAt(o) });
    }
    for (const n of this.npcs) out.push({ x: n.x, y: n.y, h: 34, verb: `${josa(NPCS[n.id].name, "과", "와")} 이야기`, act: () => this.talk(n) });
    for (const s of d.seats || []) out.push({ x: s.x, y: s.y, h: 20, verb: "앉기", act: () => this.player.act("sit", 2.5, null) });
    for (const p of d.props) if (p.kind === "sign") out.push({ x: p.x, y: p.y, h: 22, verb: "표지판 읽기", act: () => this.say(["n", p.text || (d.id === "forest_edge" ? "→ 솔빛 마을" : "길 안내판")]) });
    for (const e of d.echoes || []) out.push({ x: e.x, y: e.y, h: 26, verb: "희미한 기척", act: () => this.state.abilities.lantern ? this.toast("메아리가 반응한다… (기억의 등불 연출 준비 중)") : this.toast("무언가 남아 있는 것 같다. 지금은 보이지 않는다.") });
    return out;
  }
  findTarget() {
    const p = this.player; let best = null, bd = REACH;
    if (!p.onGround) return null;
    for (const o of this.interactables()) { const dx = Math.abs(o.x - p.x), dy = Math.abs(o.y - p.y); if (dy < 20 && dx < bd) { bd = dx; best = o; } }
    return best;
  }
  useDoor(o) {
    if (o.locked) return this.say(["n", o.locked]);
    if (o.needs && !this.flag(o.needs)) return this.say(["n", "안쪽은 너무 높다. 지금은 닿을 방법이 없다."]);
    if (!o.to) return;
    this.travel(o.to, { door: o.toDoor });
  }
  gatherAt(o) {
    if (o.tool && !this.has(o.tool)) return this.toast(o.tool === "axe" ? "손도끼가 있으면 다듬을 수 있겠다." : "도구가 필요하다.");
    this.player.act(o.tool === "axe" ? "chop" : "gather", o.tool ? 1.2 : 0.6, () => {
      this.state.gathered[o.id] = this.state.day;
      this.give(o.kind, o.n || 1);
    });
  }
  talk(n) {
    const st = this.state;
    n.facing = this.player.x < n.x ? -1 : 1; this.player.facing = n.x < this.player.x ? -1 : 1;
    n.anim = "talk";
    if (st.talkedDay[n.id] !== st.day) { st.talkedDay[n.id] = st.day; this.rel(n.id, 8); }
    this.open(n.id, talkTo(n.id, this), () => { n.anim = n.schedAnim; });
  }
  /** start a conversation; Dialogue registers itself as g.dialogue and may finish at once (only effects) */
  open(speaker, nodes, after) {
    const d = new Dialogue(this, speaker, nodes, () => { if (this.dialogue === d) this.dialogue = null; after && after(); });
    if (d.done && this.dialogue === d) this.dialogue = null;
  }
  /** a one-off line (narration or the player's thought) through the dialogue box */
  say(...nodes) { this.open("n", nodes); }

  // ------------------------------------------------------------------ g API for the story data
  get hour() { return this.state.time / 60; }
  get day() { return this.state.day; }
  get season() { return seasonOf(this.state.day); }
  get weather() { return this.data?.interior ? "clear" : this.dayWeather; }
  /** the weather outside, wherever the player is (indoors it keeps going: wet streets when you step out) */
  get dayWeather() { return weatherFor(this.state.day, this.season); }
  get playerName() { return this.state.playerName; }
  q(id) { const s = this.state.quests[id]; return !s ? -1 : s.done ? 99 : s.step; }
  qStart(id) { if (this.state.quests[id]) return; this.state.quests[id] = { step: 0, done: false, t: this.state.day }; this.toast(`새 의뢰: ${QUESTS[id]?.name || id}`); }
  qStep(id, n) { const s = this.state.quests[id]; if (s && !s.done) { s.step = n; this.toast(`의뢰 갱신: ${QUESTS[id]?.name || id}`); } }
  qDone(id) { const s = this.state.quests[id] || (this.state.quests[id] = { step: 0 }); s.done = true; this.toast(`의뢰 완료: ${QUESTS[id]?.name || id}`); }
  flag(k) { return !!this.state.flags[k]; }
  set(k, v = true) { this.state.flags[k] = v; }
  has(id, n = 1) { return (this.state.inv[id] || 0) >= n; }
  count(id) { return this.state.inv[id] || 0; }
  give(id, n = 1, quiet = false) {
    this.state.inv[id] = (this.state.inv[id] || 0) + n;
    if (ITEMS[id]?.slot === "weapon" && !this.state.equip.weapon) { this.state.equip.weapon = id; this.state.flags.hasSword = true; this.refreshLook(); }
    if (!quiet) this.toast(`${ITEMS[id]?.name || id}${n > 1 ? ` ×${n}` : ""} 획득`);
  }
  take(id, n = 1) { this.state.inv[id] = Math.max(0, (this.state.inv[id] || 0) - n); if (!this.state.inv[id]) delete this.state.inv[id]; }
  rel(id, n) { this.state.rel[id] = (this.state.rel[id] || 0) + n; }
  hearts(id) { return Math.floor((this.state.rel[id] || 0) / 100); }
  xp(n) { this.state.xp += n; }
  money(n) { this.state.money += n; if (n) this.toast(`${n > 0 ? "+" : ""}${n} 실버`); }
  learn(id) { this.state.learned[id] = true; this.toast("새로 배움"); }
  unlock(a) { this.state.abilities[a] = true; }
  equip(slot, id) { this.state.equip[slot] = id; this.refreshLook(); }
  glyphCount() { return ["glyph_ravine", "glyph_cave", "glyph_ruins"].filter((k) => this.flag(k)).length; }
  chronicleCount() { return ["page1", "page2", "page3", "page4", "page5"].filter((k) => this.has(k)).length; }
  feathers() { return this.count("feather"); }
  isFestival() { return false; }
  toast(m) { this.hud.toast(m); }
  openShop(id) { this.toast("상점은 아직 준비 중이다."); }
  lanternCutscene() { this.toast("(등불 연출 준비 중)"); }
  askName() {
    let v = null;
    try { v = typeof window !== "undefined" && window.prompt ? window.prompt("이름을 알려 주세요", this.state.playerName) : null; } catch { v = null; }   // sandboxes may block prompt
    if (v && v.trim()) this.state.playerName = v.trim().slice(0, 10);
  }
  refreshLook() { this.playerSheet = bakeSheet(playerDesign(this.state.equip)); }
  // calls the controller makes
  sfx(n) { this.audio?.sfx(n); } fx() {} splash() {} useSkill() {} damagePlayer() {}
  footstep() { this.audio?.step(this.data.biome === "interior" ? "wood" : "soil"); }

  // ------------------------------------------------------------------ saving
  save(quiet = false) {
    const st = this.state;
    st.x = Math.round(this.player.x); st.y = Math.round(this.player.y); st.facing = this.player.facing;
    const ok = this.store.save(st);
    if (!quiet) this.toast(ok ? "저장했다." : "저장하지 못했다.");
    return ok;
  }
  continueGame() {
    const s = this.store.load();
    if (!s) return false;
    this.state = s; this.refreshLook();
    this.loadMap(s.map, { x: s.x ?? 48, y: s.y ?? undefined, facing: s.facing });
    return true;
  }
  newGame() {
    this.state = newState(); this.refreshLook();
    this.state.inv.letter = 1;
    this.loadMap("forest_edge", { spot: "start" });
    this.say(["n", "…숲의 냄새. 눈을 뜨니 이끼 위였다."], ["n", "손에는 봉인된 편지 한 통. 받는 사람: 솔빛 마을, 오르다."], ["p", "여기가 어디지… 길을 따라가 보자."]);
  }

  // ------------------------------------------------------------------ menus
  openTitle() {
    this.mode = "title";
    const has = this.store.has();
    this.menu = { kind: "title", sel: has ? 1 : 0, items: [
      { label: "새로 시작", go: () => { this.menu = null; this.mode = "play"; this.newGame(); } },
      { label: "이어하기", disabled: !has, go: () => { this.menu = null; this.mode = "play"; if (!this.continueGame()) this.toast("저장된 기록이 없다."); } },
    ], note: "이동 A/D · 점프 Space · 상호작용 E · 메뉴 Esc" };
  }
  openPause() {
    this.menu = { kind: "pause", sel: 0, items: [
      { label: "계속하기", go: () => (this.menu = null) },
      { label: "저장하기", go: () => { this.save(); this.menu = null; } },
      { label: "타이틀로", go: () => { this.save(true); this.openTitle(); } },
    ] };
  }
  updateMenu() {
    const m = this.menu, n = m.items.length, i = this.input;
    const step = (d) => { let s = m.sel; for (let k = 0; k < n; k++) { s = (s + d + n) % n; if (!m.items[s].disabled) break; } m.sel = s; };
    if (i.hit("up")) step(-1);
    if (i.hit("down")) step(1);
    if (i.hit("confirm")) m.items[m.sel].go();
    else if (m.kind === "pause" && i.hit("cancel")) this.menu = null;
  }

  // ------------------------------------------------------------------ frame
  update(dt) {
    const st = this.state, input = this.input;
    this.t += dt;
    this.hud.update(dt);
    // map change in progress: wait for the fade, switch, save, fade back in
    if (this.pending) {
      this.pending.t += dt;
      if (this.hud.fade > 0.98 && !this.pending.done) { this.pending.done = true; this.loadMap(this.pending.id, this.pending.at); this.save(true); this.hud.fadeTo = 0; }
      if (this.pending.done && this.hud.fade < 0.02) this.pending = null;
    }
    if (this.mode === "play" && !this.menu && !this.pending) {
      // the clock runs while you play (not in menus or conversations)
      if (!this.dialogue) {
        const before = Math.floor(st.time / 60);
        st.time += dt * 60 / SEC_PER_HOUR; st.playTime += dt;
        if (st.time >= DAY_MIN) { st.time -= DAY_MIN; st.day++; }
        if (Math.floor(st.time / 60) !== before) this.placeNPCs();
      }
    }
    if (!this.wx) this.wx = new WeatherState(this.dayWeather);
    this.wx.set(this.dayWeather);
    const wx = this.wx;
    this.env = computeEnv({ time: st.time, weather: wx.cur, weatherFrom: wx.from, weatherK: wx.k, wet: wx.wet, cover: wx.cover, windDir: wx.windDir }, this.t, this.data.interior, this.data.biome);
    if (this.mode === "play" && !this.menu) wx.update(dt, computeEnv({ time: st.time, weather: wx.cur, weatherFrom: wx.from, weatherK: wx.k }, this.t, false, "forest"));
    const free = this.mode === "play" && !this.menu && !this.dialogue && !this.pending;
    if (this.menu) this.updateMenu();
    else if (this.dialogue) this.dialogue.update(dt, input);
    else if (free) {
      if (input.hit("menu")) { this.openPause(); input.consume("menu"); }
      this.target = this.findTarget();
      if (this.target && input.hit("interact")) { input.consume("interact"); input.consume("next"); input.consume("confirm"); this.target.act(); this.target = null; }
    }
    if (!free) this.target = null;
    this.player.update(dt, input, this.cur.map, free && !this.player.lock);
    this.checkEdges();
    this.checkTriggers();
    for (const n of this.npcs) {
      n.t += dt;
      if (n.emoteT !== undefined) { n.emoteT -= dt; if (n.emoteT <= 0) { n.emoteT = undefined; n.anim = this.dialogue ? "talk" : n.schedAnim; } }
      if (!this.dialogue && n.anim === n.schedAnim && n.schedAnim === "idle") n.facing = this.player.x < n.x ? -1 : 1;
    }
    this.camera.update(dt, this.player);
    // rooms smaller than the screen sit in the middle of it instead of against the top-left corner
    const cx = this.cur.Wpx < W ? -Math.round((W - this.cur.Wpx) / 2) : this.camera.sx;
    const cy = this.cur.Hpx < H ? -Math.round((H - this.cur.Hpx) / 2) : this.camera.sy;
    this.camView = { x: cx, y: cy };
    this.cur.ambient?.update(dt, this.camView, this.env);
    // autosave every two minutes of play
    if (this.mode === "play") { this.autosaveT += dt; if (this.autosaveT > 120 && !this.dialogue) { this.autosaveT = 0; this.save(true); } }
  }
  checkEdges() {
    const p = this.player, d = this.data;
    for (const e of d.exits || []) {
      const out = e.side === "left" ? p.x < 6 : p.x > this.cur.Wpx - 6;
      if (!out) continue;
      if (e.blocked || !e.to) { p.x = e.side === "left" ? 10 : this.cur.Wpx - 10; p.vx = 0; if (e.blocked && !this.dialogue) this.say(["n", e.blocked]); return; }
      this.state.facing = e.side === "left" ? -1 : 1;
      this.travel(e.to, { tx: e.toX, facing: this.state.facing });
      return;
    }
  }
  checkTriggers() {
    const p = this.player, st = this.state;
    for (const t of this.data.triggers || []) {
      const key = this.data.id + ":" + t.id;
      if (st.seen[key] || p.x < t.x0 || p.x > t.x1) continue;
      st.seen[key] = true;
      if (t.id === "enter_village" && this.q("m_letter") === 0) this.qStep("m_letter", 1);
      if (t.id === "see_village") this.toast("나무 사이로 지붕들이 보인다.");
    }
  }
  draw(ctx, dt) {
    const cam = this.camView, p = this.player;
    renderWorld(ctx, this.cur, cam, this.env, (w) => {
      const act = [];
      for (const n of this.npcs) {
        const a = n.sheet.meta.anims[n.anim] ? n.anim : "idle";
        drawFrame(w, n.sheet, a, frameAt(n.sheet.meta, a, n.t * 1000), n.facing, n.x - cam.x, n.y - cam.y);
        act.push({ x: n.x, y: n.y });
      }
      const meta = this.playerSheet.meta, name = meta.anims[p.anim] ? p.anim : "idle";
      drawFrame(w, this.playerSheet, name, frameAt(meta, name, p.animT * 1000), p.facing, p.x - cam.x, p.y - cam.y);
      act.push({ x: p.x, y: p.y });
      return act;
    }, dt, p);
    this.hud.draw(ctx);
  }
}

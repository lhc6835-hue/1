// Input: rebindable actions over keyboard, mouse and a standard gamepad.
// Systems ask for actions ("jump", "interact"), never for raw keys.

export const DEFAULT_BINDS = {
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  jump: ["Space"],
  run: ["ShiftLeft", "ShiftRight"],
  interact: ["KeyE"],
  tool: ["KeyQ"],
  attack: ["KeyX", "Mouse0"],
  dodge: ["KeyC", "Mouse2"],
  skill: ["KeyR"],
  guard: ["KeyV"],
  inventory: ["Tab", "KeyI"],
  map: ["KeyM"],
  quests: ["KeyJ"],
  menu: ["Escape"],
  confirm: ["Enter", "KeyE", "Space"],
  cancel: ["Escape", "Backspace"],
  next: ["KeyE", "Enter", "Space", "Mouse0"],
};
export const ACTION_NAMES = {
  left: "왼쪽", right: "오른쪽", up: "위 / 사다리 오르기", down: "아래 / 내려가기", jump: "점프", run: "달리기",
  interact: "상호작용", tool: "도구 사용", attack: "공격", dodge: "회피 구르기", skill: "기억의 빛(기술)", guard: "막기",
  inventory: "가방", map: "지도", quests: "퀘스트 일지", menu: "메뉴",
};
const PAD = { jump: [0], interact: [2], attack: [1], dodge: [5], tool: [3], skill: [4], run: [7], guard: [6], inventory: [8], menu: [9], map: [], quests: [], confirm: [0], cancel: [1], next: [0] };

export class Input {
  constructor() {
    this.binds = structuredClone(DEFAULT_BINDS);
    this.down = new Set();
    this.pressed = new Set();   // edge this frame
    this.released = new Set();
    this.mouse = { x: 0, y: 0 };
    this.listeners = [];
    this.capture = null;        // rebinding callback
    this.padPrev = [];
    this.padAxis = 0; this.padAxisY = 0;
    this.lastDevice = "keyboard";
    const kd = (code) => {
      if (this.capture) { const cb = this.capture; this.capture = null; cb(code); return; }
      if (!this.down.has(code)) this.pressed.add(code);
      this.down.add(code);
      this.lastDevice = "keyboard";
    };
    const ku = (code) => { this.down.delete(code); this.released.add(code); };
    // on-screen touch buttons drive the same codes as the keyboard
    this.press = (code) => { if (!this.down.has(code)) this.pressed.add(code); this.down.add(code); this.lastDevice = "touch"; };
    this.release = (code) => { if (this.down.has(code)) ku(code); };
    addEventListener("keydown", (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (["Tab", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Backspace"].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      kd(e.code);
      for (const l of this.listeners) l(e.code, e);
    });
    addEventListener("keyup", (e) => ku(e.code));
    addEventListener("blur", () => { this.down.clear(); });
    addEventListener("mousedown", (e) => { if (e.target.closest && e.target.closest("#ui .panel, #ui button, #touch")) return; kd("Mouse" + e.button); });
    addEventListener("mouseup", (e) => ku("Mouse" + e.button));
    addEventListener("contextmenu", (e) => e.preventDefault());
  }
  load(binds) { if (binds) for (const k in DEFAULT_BINDS) if (Array.isArray(binds[k])) this.binds[k] = binds[k].slice(0, 3); }
  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = pads && [...pads].find((x) => x);
    if (!p) { this.padAxis = 0; this.padAxisY = 0; return; }
    const now = p.buttons.map((b) => b.pressed);
    now.forEach((v, i) => {
      const code = "Pad" + i;
      if (v && !this.padPrev[i]) { this.pressed.add(code); this.down.add(code); this.lastDevice = "pad"; }
      if (!v && this.padPrev[i]) { this.down.delete(code); this.released.add(code); }
    });
    this.padPrev = now;
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    this.padAxis = Math.abs(ax) > 0.3 ? ax : (now[14] ? -1 : now[15] ? 1 : 0);
    this.padAxisY = Math.abs(ay) > 0.4 ? ay : (now[12] ? -1 : now[13] ? 1 : 0);
  }
  codes(action) { return [...(this.binds[action] || []), ...(PAD[action] || []).map((i) => "Pad" + i)]; }
  held(action) {
    if (action === "left" && this.padAxis < -0.3) return true;
    if (action === "right" && this.padAxis > 0.3) return true;
    if (action === "up" && this.padAxisY < -0.5) return true;
    if (action === "down" && this.padAxisY > 0.5) return true;
    return this.codes(action).some((c) => this.down.has(c));
  }
  hit(action) { return this.codes(action).some((c) => this.pressed.has(c)); }
  up(action) { return this.codes(action).some((c) => this.released.has(c)); }
  axis() { return (this.held("right") ? 1 : 0) - (this.held("left") ? 1 : 0); }
  consume(action) { for (const c of this.codes(action)) this.pressed.delete(c); }
  endFrame() { this.pressed.clear(); this.released.clear(); }
  keyLabel(code) {
    if (!code) return "-";
    if (code.startsWith("Key")) return code.slice(3);
    if (code.startsWith("Digit")) return code.slice(5);
    if (code.startsWith("Arrow")) return { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓" }[code];
    if (code === "Mouse0") return "좌클릭";
    if (code === "Mouse2") return "우클릭";
    if (code === "Space") return "Space";
    if (code.startsWith("Shift")) return "Shift";
    if (code === "Escape") return "Esc";
    return code;
  }
  label(action) { return this.keyLabel(this.binds[action]?.[0]); }
}

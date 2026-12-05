// Touch controls and fullscreen.
// The on-screen buttons press the same key codes the keyboard does, so the game never knows the difference.
// Left thumb: a pad (slide between left/right, push up/down for ladders and menus).
// Right thumb: jump, interact, run (hold). A small menu button sits in the top corner.

export const isTouch = () => matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

const CSS = `
#touch { position: fixed; inset: 0; pointer-events: none; z-index: 5; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
#touch .b { position: absolute; pointer-events: auto; touch-action: none; display: grid; place-items: center;
  border-radius: 50%; background: rgba(20, 26, 22, .38); border: 2px solid rgba(232, 220, 184, .35); color: rgba(232, 220, 184, .85);
  font: 600 15px/1 system-ui, sans-serif; }
#touch .b.on { background: rgba(232, 220, 184, .28); border-color: rgba(232, 220, 184, .7); }
#touch .pad { left: calc(18px + env(safe-area-inset-left)); bottom: calc(18px + env(safe-area-inset-bottom)); width: 150px; height: 150px; }
#touch .pad i { position: absolute; font-style: normal; opacity: .8; font-size: 18px; }
#touch .pad .l { left: 14px; top: 50%; transform: translateY(-50%); } #touch .pad .r { right: 14px; top: 50%; transform: translateY(-50%); }
#touch .pad .u { top: 10px; left: 50%; transform: translateX(-50%); } #touch .pad .d { bottom: 10px; left: 50%; transform: translateX(-50%); }
#touch .pad .k { width: 54px; height: 54px; border-radius: 50%; background: rgba(232, 220, 184, .22); position: absolute; left: 48px; top: 48px; transition: transform .05s; }
#touch .jump { right: calc(20px + env(safe-area-inset-right)); bottom: calc(26px + env(safe-area-inset-bottom)); width: 76px; height: 76px; }
#touch .act { right: calc(108px + env(safe-area-inset-right)); bottom: calc(18px + env(safe-area-inset-bottom)); width: 60px; height: 60px; }
#touch .run { right: calc(34px + env(safe-area-inset-right)); bottom: calc(114px + env(safe-area-inset-bottom)); width: 56px; height: 56px; font-size: 13px; }
#touch .menu { right: calc(12px + env(safe-area-inset-right)); top: calc(10px + env(safe-area-inset-top)); width: 40px; height: 40px; font-size: 18px; border-radius: 10px; }
#touch .fs { left: calc(12px + env(safe-area-inset-left)); top: calc(10px + env(safe-area-inset-top)); width: 40px; height: 40px; font-size: 18px; border-radius: 10px; }
#rotate { position: fixed; inset: 0; z-index: 9; display: none; place-items: center; text-align: center; background: #070a09; color: #e8dcb8; font: 16px/1.6 system-ui, sans-serif; }
@media (orientation: portrait) { body.touch #rotate { display: grid; } }
body.touch #hint, :fullscreen #hint { display: none; }
`;

/** request fullscreen (needs a user gesture); on phones also try to hold landscape */
export function goFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) return;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return;
  try {
    const p = req.call(el, { navigationUI: "hide" });
    Promise.resolve(p).then(() => {
      screen.orientation?.lock?.("landscape").catch(() => {});
      // in fullscreen Esc normally leaves fullscreen; where the browser allows it, give Esc to the game's menu
      navigator.keyboard?.lock?.(["Escape"]).catch(() => {});
    }).catch(() => {});
  } catch (e) { /* not allowed here (iPhone Safari): play in the page */ }
}

/** fullscreen on the first click / tap / key press */
export function fullscreenOnStart() {
  const go = () => { goFullscreen(); removeEventListener("pointerdown", go, true); removeEventListener("keydown", go, true); };
  addEventListener("pointerdown", go, true); addEventListener("keydown", go, true);
}

export function mountTouch(input) {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const rot = document.createElement("div"); rot.id = "rotate"; rot.innerHTML = "<div>화면을 가로로 돌려 주세요<br><small style=\"opacity:.7\">가로 화면에서 플레이할 수 있어요</small></div>";
  document.body.appendChild(rot);
  if (!isTouch()) return null;
  document.body.classList.add("touch");
  const root = document.createElement("div"); root.id = "touch";
  root.innerHTML = `<div class="b pad"><i class="l">◀</i><i class="r">▶</i><i class="u">▲</i><i class="d">▼</i><div class="k"></div></div>
    <div class="b jump">점프</div><div class="b act">E</div><div class="b run">달리기</div><div class="b menu">≡</div><div class="b fs">⛶</div>`;
  document.body.appendChild(root);

  // a plain button: holds its codes while a finger is on it
  const button = (sel, codes, onDown) => {
    const el = root.querySelector(sel); let id = null;
    const down = (e) => { e.preventDefault(); if (id !== null) return; id = e.pointerId; el.setPointerCapture?.(e.pointerId); el.classList.add("on"); codes.forEach((c) => input.press(c)); onDown?.(); navigator.vibrate?.(8); };
    const up = (e) => { if (e.pointerId !== id) return; id = null; el.classList.remove("on"); codes.forEach((c) => input.release(c)); };
    el.addEventListener("pointerdown", down); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("lostpointercapture", up);
  };
  button(".jump", ["Space"]);
  button(".act", ["KeyE"]);
  button(".run", ["ShiftLeft"]);
  button(".menu", ["Escape"]);
  button(".fs", [], () => (document.fullscreenElement ? document.exitFullscreen?.() : goFullscreen()));

  // the pad: one finger, direction from where it sits relative to the centre, so sliding left↔right works
  const pad = root.querySelector(".pad"), knob = pad.querySelector(".k");
  let pid = null; const held = new Set();
  const set = (codes) => {
    for (const c of held) if (!codes.includes(c)) { input.release(c); held.delete(c); }
    for (const c of codes) if (!held.has(c)) { input.press(c); held.add(c); }
  };
  const move = (e) => {
    const r = pad.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const codes = [];
    if (Math.abs(dx) > 14) codes.push(dx < 0 ? "ArrowLeft" : "ArrowRight");
    if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx) * 0.7) codes.push(dy < 0 ? "ArrowUp" : "ArrowDown");
    set(codes);
    const m = Math.min(1, 46 / Math.hypot(dx, dy || 1));
    knob.style.transform = `translate(${dx * m}px, ${dy * m}px)`;
  };
  const end = (e) => { if (e.pointerId !== pid) return; pid = null; set([]); knob.style.transform = ""; pad.classList.remove("on"); };
  pad.addEventListener("pointerdown", (e) => { e.preventDefault(); if (pid !== null) return; pid = e.pointerId; pad.setPointerCapture?.(e.pointerId); pad.classList.add("on"); move(e); });
  pad.addEventListener("pointermove", (e) => e.pointerId === pid && move(e));
  pad.addEventListener("pointerup", end); pad.addEventListener("pointercancel", end); pad.addEventListener("lostpointercapture", end);
  // leaving the page (app switch) must not leave a direction stuck
  addEventListener("blur", () => { set([]); });
  return root;
}

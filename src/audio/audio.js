// Audio: streamed music and ambience (HTMLAudio through WebAudio gain nodes, crossfaded), recorded footsteps,
// and small synthesized UI/action sounds. Every external file is listed in docs/ASSET_CREDITS.md.
// Synthesized sounds are ELENDIR's own (made here in code) and are marked as such in the credits.

const MUSIC = {
  forest_day: "assets/audio/music/forest_day.mp3",
  forest_glade: "assets/audio/music/forest_glade.mp3",
  village_hush: "assets/audio/music/village_hush.mp3",
  village_day: "assets/audio/music/village_day.mp3",
  inn_cider: "assets/audio/music/inn_cider.mp3",
  night_stars: "assets/audio/music/night_stars.mp3",
  ruins: "assets/audio/music/ruins.mp3",
  boss: "assets/audio/music/boss.mp3",
};
const AMB = {
  birds: "assets/audio/ambience/birds.mp3",
  rain: "assets/audio/ambience/rain.mp3",
  crickets: "assets/audio/ambience/crickets.mp3",
  forest_wind: "assets/audio/ambience/forest_wind.mp3",
  waterfall: "assets/audio/ambience/waterfall.mp3",
};
const STEPS = ["assets/audio/sfx/step01.mp3", "assets/audio/sfx/step02.mp3", "assets/audio/sfx/step03.mp3", "assets/audio/sfx/step04.mp3"];

export class Audio {
  constructor() {
    this.ctx = null; this.vol = { master: 0.8, music: 0.6, amb: 0.6, sfx: 0.8 };
    this.music = null; this.musicId = null; this.amb = new Map(); this.stepBufs = [];
    this.unlocked = false; this.muted = false;
  }
  /** must be called from a user gesture */
  unlock() {
    if (this.unlocked) { this.ctx?.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.master);
      this.applyVolumes();
      this.unlocked = true;
      // footsteps decoded into buffers so they can overlap and be pitched
      STEPS.forEach((u, i) => fetch(u).then((r) => r.arrayBuffer()).then((a) => this.ctx.decodeAudioData(a)).then((b) => (this.stepBufs[i] = b)).catch(() => {}));
      if (this.pendingMusic) this.playMusic(this.pendingMusic);
      if (this.pendingAmb) this.setAmbience(this.pendingAmb);
    } catch (e) { console.warn("audio unavailable", e); }
  }
  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.muted ? 0 : this.vol.master;
    this.sfxBus.gain.value = this.vol.sfx;
    if (this.music) this.music.gain.gain.value = this.vol.music * this.music.k;
    for (const a of this.amb.values()) a.gain.gain.value = this.vol.amb * a.k;
  }
  track(url, loop = true) {
    const el = new window.Audio(url); el.loop = loop; el.preload = "auto"; el.crossOrigin = "anonymous";
    const src = this.ctx.createMediaElementSource(el), gain = this.ctx.createGain();
    gain.gain.value = 0; src.connect(gain); gain.connect(this.master);
    return { el, gain, k: 1 };
  }
  fade(t, to, sec) {
    const g = t.gain.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(to, now + sec);
  }
  playMusic(id, sec = 2.5) {
    if (!this.ctx) { this.pendingMusic = id; return; }
    if (id === this.musicId) return;
    this.musicId = id;
    const old = this.music;
    if (old) { this.fade(old, 0, sec); setTimeout(() => { old.el.pause(); old.el.src = ""; }, sec * 1000 + 100); }
    this.music = null;
    if (!id || !MUSIC[id]) return;
    const t = this.track(MUSIC[id]);
    t.el.play().catch(() => {});
    this.fade(t, this.vol.music, sec);
    this.music = t;
  }
  /** ambience: { name: level 0..1 } — layers fade in/out independently (rain over birds, waterfall near falls) */
  setAmbience(levels) {
    if (!this.ctx) { this.pendingAmb = levels; return; }
    for (const name in AMB) {
      const want = levels[name] || 0;
      let a = this.amb.get(name);
      if (want > 0.01 && !a) { a = this.track(AMB[name]); a.k = 0; a.el.play().catch(() => {}); this.amb.set(name, a); }
      if (!a) continue;
      if (Math.abs(a.k - want) > 0.02) { a.k = want; this.fade(a, this.vol.amb * want, 1.5); }
      if (want <= 0.01 && a.k <= 0.01 && !a.stopping) {
        a.stopping = true;
        setTimeout(() => { if (a.k <= 0.01) { a.el.pause(); this.amb.delete(name); } a.stopping = false; }, 1700);
      }
    }
  }
  duck(k = 0.4, sec = 0.4) { if (this.music) this.fade(this.music, this.vol.music * k, sec); }
  unduck(sec = 0.8) { if (this.music) this.fade(this.music, this.vol.music, sec); }

  step(surface = "soil") {
    if (!this.ctx || !this.stepBufs.length) return;
    const b = this.stepBufs[Math.floor(Math.random() * this.stepBufs.length)];
    if (!b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; s.playbackRate.value = { soil: 1, wood: 1.25, stone: 1.4, grass: 0.9, water: 0.7 }[surface] * (0.92 + Math.random() * 0.16);
    g.gain.value = { soil: 0.35, wood: 0.45, stone: 0.4, grass: 0.25, water: 0.4 }[surface] ?? 0.3;
    s.connect(g); g.connect(this.sfxBus); s.start();
  }

  // ---- synthesized sfx (ELENDIR original, generated at runtime)
  tone(f0, f1, dur, type = "sine", vol = 0.2, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, vol = 0.2, freq = 1200, q = 1, delay = 0, type = "bandpass") {
    const c = this.ctx, t = c.currentTime + delay, n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start(t);
  }
  /** distant thunder: a low rumble arriving `delay` seconds after the flash (light travels faster than sound) */
  thunder(delay = 1) { if (!this.ctx || this.muted) return; this.noise(2.6, 0.3, 140, 0.5, delay); this.noise(0.7, 0.2, 380, 0.8, delay); }
  sfx(name) {
    if (!this.ctx) return;
    switch (name) {
      case "jump": this.noise(0.08, 0.08, 900, 0.8); break;
      case "land": this.noise(0.09, 0.12, 300, 0.7); break;
      case "landHeavy": this.noise(0.18, 0.25, 180, 0.6); this.tone(90, 40, 0.15, "sine", 0.2); break;
      case "step": break;
      case "swing1": case "swing2": this.noise(0.12, 0.14, 2600, 1.4, 0, "highpass"); break;
      case "swing3": this.noise(0.18, 0.2, 1800, 1, 0, "highpass"); break;
      case "hit": this.noise(0.07, 0.25, 900, 1.2); this.tone(220, 80, 0.1, "square", 0.08); break;
      case "hurt": this.tone(330, 120, 0.2, "sawtooth", 0.1); this.noise(0.1, 0.15, 600); break;
      case "roll": this.noise(0.2, 0.08, 500, 0.8); break;
      case "guard": this.tone(1200, 900, 0.12, "triangle", 0.12); this.noise(0.05, 0.15, 3000, 2); break;
      case "pickup": this.tone(880, 1320, 0.1, "triangle", 0.12); this.tone(1320, 1760, 0.12, "triangle", 0.1, 0.07); break;
      case "gather": this.noise(0.15, 0.1, 1500, 0.6); this.tone(660, 990, 0.12, "triangle", 0.08, 0.1); break;
      case "chop": this.noise(0.06, 0.3, 700, 1.5); this.tone(160, 90, 0.08, "square", 0.08); break;
      case "mine": this.tone(1600, 1400, 0.08, "square", 0.08); this.noise(0.06, 0.2, 2500, 2); break;
      case "splash": this.noise(0.35, 0.2, 1400, 0.5); break;
      case "cast": this.noise(0.25, 0.1, 2200, 0.5, 0, "highpass"); break;
      case "plop": this.tone(400, 160, 0.12, "sine", 0.2); this.noise(0.15, 0.08, 1800, 0.6); break;
      case "bite": this.tone(500, 700, 0.06, "square", 0.08); this.tone(500, 700, 0.06, "square", 0.08, 0.1); break;
      case "reel": this.noise(0.04, 0.06, 3000, 3); break;
      case "catch": [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.18, "triangle", 0.1, i * 0.08)); break;
      case "lose": this.tone(400, 200, 0.3, "triangle", 0.1); break;
      case "cook": this.noise(0.5, 0.06, 4000, 0.5, 0, "highpass"); break;
      case "craft": this.tone(700, 600, 0.06, "square", 0.08); this.tone(700, 600, 0.06, "square", 0.08, 0.15); break;
      case "done": [659, 880].forEach((f, i) => this.tone(f, f, 0.2, "triangle", 0.12, i * 0.1)); break;
      case "open": this.tone(500, 700, 0.08, "triangle", 0.08); break;
      case "close": this.tone(700, 500, 0.08, "triangle", 0.08); break;
      case "move": this.tone(900, 900, 0.03, "square", 0.04); break;
      case "confirm": this.tone(660, 990, 0.08, "triangle", 0.1); break;
      case "cancel": this.tone(500, 330, 0.08, "triangle", 0.08); break;
      case "talk": this.tone(300 + Math.random() * 120, 280, 0.035, "square", 0.025); break;
      case "door": this.noise(0.25, 0.12, 300, 0.7); this.tone(140, 90, 0.2, "sine", 0.1); break;
      case "quest": [523, 659, 784].forEach((f, i) => this.tone(f, f * 1.01, 0.35, "sine", 0.1, i * 0.12)); break;
      case "levelup": [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.3, "triangle", 0.1, i * 0.09)); break;
      case "memory": [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, f * 0.998, 0.9, "sine", 0.07, i * 0.15)); this.noise(1.2, 0.03, 5000, 0.4, 0, "highpass"); break;
      case "secret": [587, 740, 880, 1175].forEach((f, i) => this.tone(f, f, 0.4, "sine", 0.08, i * 0.1)); break;
      case "skill": this.tone(400, 1200, 0.4, "sine", 0.12); this.noise(0.6, 0.06, 3500, 0.6, 0, "highpass"); break;
      case "enemyDie": this.noise(0.3, 0.15, 500, 0.6); this.tone(300, 60, 0.3, "sawtooth", 0.06); break;
      case "slam": this.noise(0.5, 0.35, 120, 0.5, 0, "lowpass"); this.tone(70, 30, 0.5, "sine", 0.35); break;
      case "roar": this.tone(110, 70, 0.9, "sawtooth", 0.12); this.noise(0.9, 0.12, 400, 0.6); break;
      case "buzz": this.tone(220, 230, 0.15, "sawtooth", 0.025); break;
      case "save": [523, 784].forEach((f, i) => this.tone(f, f, 0.25, "sine", 0.1, i * 0.12)); break;
      case "thunder": this.noise(2.2, 0.35, 90, 0.4, 0, "lowpass"); break;
      case "bell": [392, 784, 1176].forEach((f, i) => this.tone(f, f * 0.995, 2.4, "sine", 0.12 / (i + 1), 0)); break;
    }
  }
}

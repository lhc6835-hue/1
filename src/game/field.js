// Field preview: the real Player controller, tile collision and camera walking a real map with every
// background layer live. Not the full game (no saves, dialogue or UI) — it exists so art can be judged in motion.
import { W, H } from "../core/util.js";
import { Area } from "../world/area.js";
import { computeEnv, WeatherState } from "../time/clock.js";
import { Camera } from "../camera/camera.js";
import { Player } from "../player/player.js";
import { MAPS } from "../data/maps/index.js";
import { renderWorld } from "../world/render.js";
import { bakeSheet, frameAt, drawFrame } from "../sprites/sheet.js";
import { playerDesign } from "../sprites/designs.js";

const ANIM_OF = { turn: "idle", apex: "apex", rise: "rise", fall: "fall" };

export class Field {
  constructor(opts = {}) {
    const data = MAPS[opts.map || "forest_edge"]();
    this.data = data;
    this.area = new Area(data, opts.season || "summer");
    this.state = { time: (opts.hour ?? 9) * 60, weather: opts.weather || "clear", wet: opts.wet, cover: opts.cover, abilities: {}, flags: { hasSword: true } };
    this.camera = new Camera();
    this.camera.setBounds(0, 0, this.area.Wpx, this.area.Hpx);
    this.player = new Player(this);
    const s = data.spots.start || { x: 48, y: 0 };
    this.player.place(s.x, opts.y ?? s.y, 1);
    this.camera.snap(this.player.x, this.player.y);
    this.sheet = bakeSheet(playerDesign({}));
    this.t = 12; this.clockRun = !!opts.clock;
  }
  // the controller calls back into the game for these; the preview keeps them quiet
  sfx() {} fx() {} footstep() {} splash() {} useSkill() {} damagePlayer() {}
  update(dt, input) {
    this.t += dt;
    if (this.clockRun) this.state.time = (this.state.time + dt * 4) % 1440;
    const wx = this.wx || (this.wx = new WeatherState(this.state.weather));
    wx.set(this.state.weather);
    this.env = computeEnv({ ...this.state, weather: wx.cur, weatherFrom: wx.from, weatherK: wx.k, wet: this.state.wet ?? wx.wet, cover: this.state.cover ?? wx.cover }, this.t, this.data.interior, this.data.biome);
    wx.update(dt, this.env);
    this.player.update(dt, input, this.area.map, true);
    this.camera.update(dt, this.player);
    this.area.ambient?.update(dt, { x: this.camera.sx, y: this.camera.sy }, this.env);
  }
  draw(ctx, dt) {
    const cam = { x: this.camera.sx, y: this.camera.sy }, p = this.player;
    renderWorld(ctx, this.area, cam, this.env, (w) => {
      const meta = this.sheet.meta, name = meta.anims[p.anim] ? p.anim : ANIM_OF[p.anim] || "idle";
      drawFrame(w, this.sheet, name, frameAt(meta, name, p.animT * 1000), p.facing, p.x - cam.x, p.y - cam.y);
      return [{ x: p.x, y: p.y }];
    }, dt, p);
  }
}

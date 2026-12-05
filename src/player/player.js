// Player controller: intent from input -> velocities -> moveBody (collision lives in world/tiles.js).
// Also owns the animation state machine, so motion and pose never disagree.

import { approach, clamp, TILE, sign } from "../core/util.js";
import { moveBody, T } from "../world/tiles.js";
import { poseFor } from "../characters/anim.js";

// ground speeds are calmer than the old ones; air keeps the old speeds so every jump still reaches as far
const GRAV = 900, WALK = 54, RUN = 108, AIR_WALK = 68, AIR_RUN = 128, ACC = 700, DEC = 900, AIR = 520;
const JUMP = 292, COYOTE = 0.1, BUFFER = 0.13;

export class Player {
  constructor(game) {
    this.g = game;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.w = 8; this.h = 22;
    this.facing = 1; this.onGround = false;
    this.anim = "idle"; this.animT = 0; this.dist = 0;
    this.coyote = 0; this.jumpBuf = 0; this.jumping = false;
    this.climbing = false; this.vineClimb = false; this.swimming = false; this.gliding = false;
    this.lock = 0; this.lockAnim = null;     // an action that holds the body (gather, cook, talk)
    this.inv = 0; this.hurtT = 0;
    this.combo = 0; this.attackT = -1; this.attackQueued = false; this.attackHit = new Set();
    this.rollT = -1; this.guarding = false; this.skillT = -1;
    this.fallPeak = 0; this.turnT = 0; this.landT = 0;
    this.platform = null; this.prevPlat = null;
    this.stepAcc = 0;
    this.carry = null; // held item for display (fishing rod etc.)
  }
  place(x, y, facing) { this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.onGround = true; this.climbing = false; this.swimming = false; if (facing) this.facing = facing; this.fallPeak = y; }
  setAnim(a) { if (this.anim !== a) { this.anim = a; this.animT = 0; } }
  /** start a held action (gathering, cooking...) for d seconds; onDone fires at the end */
  act(anim, d, onDone, opts = {}) { this.lock = d; this.lockAnim = anim; this.animT = 0; this.anim = anim; this.onActDone = onDone; this.vx = opts.keepVx ? this.vx : 0; }

  update(dt, input, map, free) {
    const g = this.g, st = g.state;
    this.animT += dt;
    if (this.inv > 0) this.inv -= dt;
    if (this.hurtT > 0) this.hurtT -= dt;
    // locked actions
    if (this.lock > 0) {
      this.lock -= dt;
      this.vx = approach(this.vx, 0, DEC * dt);
      this.physics(dt, map, input);
      if (this.lock <= 0) { this.lock = 0; const f = this.onActDone; this.onActDone = null; this.lockAnim = null; f && f(); }
      return;
    }
    const ax = free ? input.axis() : 0;
    const wantRun = free && input.held("run");
    const up = free && input.held("up"), down = free && input.held("down");

    // ---- ladders / vines
    const midY = this.y - this.h / 2;
    const onLadder = map.at(this.x, midY) === T.LADDER || map.at(this.x, midY) === T.LADDER_TOP || map.at(this.x, this.y + 2) === T.LADDER_TOP;
    const onVine = st.abilities.vine && (map.at(this.x, midY) === T.VINE || map.at(this.x + this.facing * 5, midY) === T.VINE);
    if (!this.climbing && free && ((onLadder && (up || (down && map.at(this.x, this.y + 2) === T.LADDER_TOP))) || (onVine && up))) {
      this.climbing = true; this.vineClimb = !onLadder; this.vx = 0; this.vy = 0;
      if (onLadder) this.x = Math.floor(this.x / TILE) * TILE + TILE / 2;
      if (down && map.at(this.x, this.y + 2) === T.LADDER_TOP) this.y += 3;
    }
    if (this.climbing) {
      const stillOn = this.vineClimb ? map.at(this.x, midY) === T.VINE || map.at(this.x + this.facing * 5, midY) === T.VINE || map.at(this.x, this.y - 2) === T.VINE
        : [T.LADDER, T.LADDER_TOP].includes(map.at(this.x, this.y - 1)) || [T.LADDER, T.LADDER_TOP].includes(map.at(this.x, midY));
      const cv = (up ? -1 : 0) + (down ? 1 : 0);
      this.vy = cv * 52; this.vx = this.vineClimb ? ax * 30 : 0;
      if (cv) this.dist += Math.abs(this.vy * dt);
      this.setAnim("climb");
      if (free && input.hit("jump")) { this.climbing = false; this.vy = -JUMP * 0.75; this.vx = ax * AIR_WALK; g.sfx("jump"); }
      else {
        const prevY = this.y;
        this.y += this.vy * dt; this.x += this.vx * dt;
        // reach the top: stand on the ladder top / ledge
        if (!stillOn || map.at(this.x, this.y - 1) === T.AIR && cv < 0) {
          this.climbing = false;
          if (cv < 0) { this.y = Math.floor(prevY / TILE) * TILE; this.vy = 0; this.onGround = true; }
        }
        // reach the floor
        if (cv > 0) { const f = map.floorAt(this.x, prevY - 1, this.y + 1, "center", prevY, false); if (f !== null && map.at(this.x, f + 2) !== T.LADDER && map.at(this.x, f + 2) !== T.LADDER_TOP) { this.y = f; this.climbing = false; this.onGround = true; } }
      }
      return;
    }

    // ---- water
    const inWater = map.at(this.x, this.y - 8) === T.WATER;
    if (inWater !== this.swimming) { this.swimming = inWater; if (inWater) { g.splash(this.x, this.y - 8, Math.abs(this.vy)); this.vy *= 0.3; } }

    // ---- combat actions
    if (this.rollT >= 0) {
      this.rollT += dt;
      this.vx = this.facing * (this.rollT < 0.28 ? 175 : 60);
      this.setAnim("roll");
      if (this.rollT > 0.36) { this.rollT = -1; this.setAnim("idle"); }
      this.physics(dt, map, input);
      return;
    }
    if (this.attackT >= 0) {
      this.attackT += dt;
      const dur = [0, 0.34, 0.34, 0.46][this.combo];
      if (free && input.hit("attack") && this.attackT > 0.12) this.attackQueued = true;
      this.vx = approach(this.vx, (this.attackT < 0.18 && this.attackT > 0.09 ? this.facing * 70 : 0), 900 * dt);
      if (this.attackT >= dur) {
        if (this.attackQueued && this.combo < 3) this.startAttack(this.combo + 1);
        else { this.attackT = -1; this.combo = 0; this.setAnim("idle"); }
      }
      this.physics(dt, map, input);
      return;
    }
    if (this.skillT >= 0) {
      this.skillT += dt; this.vx = 0; this.setAnim("skill");
      if (this.skillT > 0.7) { this.skillT = -1; }
      this.physics(dt, map, input);
      return;
    }
    if (free && st.flags.hasSword && input.hit("attack") && !this.swimming) { this.startAttack(1); return; }
    if (free && input.hit("dodge") && this.onGround && st.flags.hasSword) { this.rollT = 0; this.inv = Math.max(this.inv, 0.3); g.sfx("roll"); g.fx("dust", this.x, this.y, { dir: -this.facing }); return; }
    if (free && input.hit("skill") && st.abilities.lantern) { g.useSkill(); return; }
    this.guarding = free && input.held("guard") && this.onGround && st.flags.hasSword;

    // ---- horizontal
    let target = ax * (this.onGround ? (wantRun ? RUN : WALK) : (wantRun ? AIR_RUN : AIR_WALK));
    if (this.guarding) target = ax * 22;
    if (this.swimming) target = ax * 48;
    const a = !this.onGround ? AIR : ax ? ACC : DEC;
    this.vx = approach(this.vx, target, a * dt);
    if (ax && sign(ax) !== this.facing && !this.guarding) {
      if (this.onGround && Math.abs(this.vx) < 80) this.turnT = 0.09;
      this.facing = sign(ax);
    }
    // ---- jump
    if (this.onGround) this.coyote = COYOTE; else this.coyote -= dt;
    if (free && input.hit("jump")) this.jumpBuf = BUFFER; else this.jumpBuf -= dt;
    const drop = free && down && this.jumpBuf > 0 && this.onGround && [T.PLATFORM, T.LADDER_TOP, T.MEMORY].includes(map.at(this.x, this.y + 2));
    if (drop) { this.dropT = 0.2; this.jumpBuf = 0; this.onGround = false; this.y += 1; }
    if (this.swimming) {
      if (free && input.held("jump")) this.vy = approach(this.vy, -70, 500 * dt);
      if (free && input.hit("jump") && map.at(this.x, this.y - 18) !== T.WATER) { this.vy = -JUMP * 0.8; this.swimming = false; g.sfx("jump"); }
    } else if (this.jumpBuf > 0 && this.coyote > 0) {
      this.vy = -JUMP; this.jumpBuf = 0; this.coyote = 0; this.jumping = true; this.onGround = false;
      this.setAnim("rise"); g.sfx("jump"); g.fx("dust", this.x, this.y, { n: 3 });
    }
    if (this.jumping && free && !input.held("jump") && this.vy < -90) { this.vy *= 0.5; this.jumping = false; }
    // glide
    this.gliding = !this.onGround && !this.swimming && st.abilities.glide && free && input.held("jump") && this.vy > 20;

    this.physics(dt, map, input);
    this.pickAnim(dt, ax, wantRun);
  }

  startAttack(n) {
    this.combo = n; this.attackT = 0; this.attackQueued = false; this.attackHit.clear();
    this.setAnim("attack" + n); this.animT = 0;
    this.g.sfx("swing" + n);
  }

  physics(dt, map, input) {
    const g = this.g;
    if (this.dropT > 0) this.dropT -= dt;
    if (this.swimming) { this.vy = approach(this.vy, 26, 260 * dt); }
    else if (this.gliding) this.vy = Math.min(this.vy + GRAV * 0.25 * dt, 34);
    else this.vy = Math.min(this.vy + GRAV * dt, 420);
    const wasGround = this.onGround;
    // moving platform carry
    if (this.platform && this.onGround) { this.x += this.platform.ddx || 0; this.y += this.platform.ddy || 0; }
    if (!this.onGround && this.vy < 0) this.fallPeak = this.y;
    if (this.onGround) this.fallPeak = this.y;
    else this.fallPeak = Math.min(this.fallPeak, this.y);
    const r = moveBody(this, map, dt, { drop: this.dropT > 0 });
    this.platform = r.platform;
    if (r.landed && !wasGround) {
      const fall = this.y - this.fallPeak;
      if (fall > 40) { this.landT = fall > 90 ? 0.16 : 0.1; g.fx("land", this.x, this.y, { big: fall > 90 }); g.sfx(fall > 90 ? "landHeavy" : "land"); if (fall > 90) g.camera.shake(1.2, 0.15); }
      else g.sfx("step");
      this.jumping = false;
      if (fall > 170 && !this.g.state.abilities.glide) g.damagePlayer(Math.floor((fall - 160) / 25), 0, "fall");
    }
    // thorns
    if (map.boxHas(this.x - 3, this.y - this.h, this.x + 3, this.y, T.THORN) && this.inv <= 0) g.damagePlayer(1, -this.facing, "thorn");
    // footsteps
    if (this.onGround && Math.abs(this.vx) > 10 && this.attackT < 0) {
      this.dist += Math.abs(this.vx) * dt;
      this.stepAcc += Math.abs(this.vx) * dt;
      const stride = Math.abs(this.vx) > 84 ? 25 : 14.5;   // half a walk/run cycle of the sheet
      if (this.stepAcc > stride) { this.stepAcc = 0; g.footstep(this); }
    }
  }

  pickAnim(dt, ax, run) {
    if (this.turnT > 0) { this.turnT -= dt; this.setAnim("turn"); return; }
    if (this.landT > 0) { this.landT -= dt; this.setAnim("land"); return; }
    if (this.swimming) return this.setAnim("swim");
    if (this.guarding) return this.setAnim("guard");
    if (!this.onGround) {
      if (this.gliding) return this.setAnim("glide");
      if (this.vy < -60) return this.setAnim("rise");
      if (this.vy < 60) return this.setAnim("apex");
      return this.setAnim("fall");
    }
    if (Math.abs(this.vx) > 84) return this.setAnim("run");
    if (Math.abs(this.vx) > 6) return this.setAnim("walk");
    this.setAnim(this.g.state.idleOverride || "idle");
  }

  pose() {
    return poseFor({ anim: this.anim, t: this.animT, dist: this.dist, seed: 3, item: this.carry, flash: this.hurtT > 0.35 });
  }
  /** attack hitbox while the strike is live */
  hitbox() {
    if (this.attackT < 0) return null;
    const w = 0.09, live = this.combo === 3 ? [w + 0.05, w + 0.2] : [w, w + 0.12];
    if (this.attackT < live[0] || this.attackT > live[1]) return null;
    const reach = this.combo === 3 ? 26 : 20;
    return { x0: this.facing > 0 ? this.x : this.x - reach, x1: this.facing > 0 ? this.x + reach : this.x, y0: this.y - 24, y1: this.y - 2, dmg: this.combo === 3 ? 2 : 1, dir: this.facing, combo: this.combo };
  }
}

// Dialogue runner: plays the node lists from data/dialogue.js one line at a time.
// Node types: "text" (the speaker), ["p", text] (player), ["n", text] (narration), [npcId, text] (someone else),
// { choice: [[label, nodes, cond?]] }, { do: (g) => void }, { emote: anim, t }, and (g) => nodes (expanded in place).
import { NPCS } from "../data/npcs.js";

export class Dialogue {
  constructor(g, speaker, nodes, onEnd) {
    this.g = g; this.speaker = speaker; this.queue = [...nodes]; this.onEnd = onEnd;
    this.line = null; this.choice = null; this.sel = 0; this.shown = 0; this.wait = 0; this.done = false;
    g.dialogue = this;                    // effects check g.dialogue to see whether they replaced this conversation
    this.next();
  }
  nameOf(who) {
    if (who === "p") return this.g.state.playerName;
    if (who === "n") return null;
    return NPCS[who]?.name || who;
  }
  /** advance to the next thing that needs the player (a line or a choice), running effects on the way */
  next() {
    this.line = null; this.choice = null; this.shown = 0;
    while (this.queue.length) {
      const n = this.queue.shift();
      if (n === false || n === null || n === undefined) continue;
      if (typeof n === "function") { const r = n(this.g); if (Array.isArray(r)) this.queue.unshift(...r); continue; }
      if (typeof n === "string") { this.line = { who: this.speaker, name: this.nameOf(this.speaker), text: n }; return; }
      if (Array.isArray(n)) { this.line = { who: n[0], name: this.nameOf(n[0]), text: String(n[1]), narration: n[0] === "n" }; return; }
      if (n.do) { n.do(this.g); if (this.g.dialogue !== this) return; continue; }      // an effect may open a shop/prompt
      if (n.emote) { this.g.npcEmote?.(this.speaker, n.emote, n.t || 1); this.wait = n.t || 1; continue; }
      if (n.choice) {
        const opts = n.choice.filter((c) => !c[2] || c[2](this.g));
        if (opts.length) { this.choice = opts; this.sel = 0; return; }
        continue;
      }
    }
    this.done = true;
    this.onEnd && this.onEnd();
  }
  update(dt, input) {
    if (this.done) return;
    if (this.wait > 0) { this.wait -= dt; return; }
    if (this.line) {
      const full = this.line.text.length;
      if (this.shown < full) {
        this.shown = Math.min(full, this.shown + dt * 38);
        if (input.hit("next") || input.hit("confirm")) this.shown = full;   // first press finishes the line
        return;
      }
      if (input.hit("next") || input.hit("confirm")) this.next();
      return;
    }
    if (this.choice) {
      if (input.hit("up")) this.sel = (this.sel + this.choice.length - 1) % this.choice.length;
      if (input.hit("down")) this.sel = (this.sel + 1) % this.choice.length;
      if (input.hit("confirm") || input.hit("next")) { const c = this.choice[this.sel]; this.queue.unshift(...(c[1] || [])); this.next(); }
    }
  }
}

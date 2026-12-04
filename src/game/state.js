// Save state: everything that must survive a reload, and nothing that can be rebuilt from data.
// Saved as JSON in localStorage. A version number guards against loading a save from an incompatible build;
// missing fields in an older save are filled from a fresh state, so adding fields never breaks old saves.

const KEY = "elendir.save";
export const SAVE_VERSION = 1;

export function newState() {
  return {
    v: SAVE_VERSION,
    playerName: "순례자",
    map: "forest_edge", x: null, y: null, facing: 1, spot: "start",
    time: 7.5 * 60, day: 1,                 // minutes since midnight; day 1 = spring 1
    hp: 10, hpMax: 10, en: 20, enMax: 20, money: 0, xp: 0,
    inv: {},                                // item id -> count
    equip: { weapon: null, body: null, cape: null, charm: null, head: null },
    flags: { hasSword: false },
    quests: { m_letter: { step: 0, done: false, t: 0 } },
    rel: {},                                // npc id -> points
    talkedDay: {},                          // npc id -> last day talked (first talk each day gives points)
    gathered: {},                           // gather id -> day it was taken
    abilities: {},                          // vine, glide, lantern ...
    learned: {},                            // recipes and crafts
    seen: {},                               // triggers already fired
    playTime: 0,
  };
}

function merge(base, saved) {
  for (const k in saved) {
    if (saved[k] && typeof saved[k] === "object" && !Array.isArray(saved[k]) && base[k] && typeof base[k] === "object") merge(base[k], saved[k]);
    else base[k] = saved[k];
  }
  return base;
}

/** the store is injectable so tools and tests can save without a browser profile */
export function makeStore(storage = globalThis.localStorage) {
  return {
    has() { try { return !!storage?.getItem(KEY); } catch { return false; } },
    load() {
      try {
        const raw = storage?.getItem(KEY);
        if (!raw) return null;
        const s = JSON.parse(raw);
        if (!s || typeof s !== "object" || s.v !== SAVE_VERSION) return null;
        return merge(newState(), s);
      } catch { return null; }
    },
    save(state) {
      try { storage?.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
    },
    clear() { try { storage?.removeItem(KEY); } catch {} },
  };
}

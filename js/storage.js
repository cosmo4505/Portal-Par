// Progress survives reloads. Portals may block storage in iframes, so every
// access is guarded and the game simply forgets when it is unavailable.
const KEY = 'portal-par:v1';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}

export function createStore() {
  const data = { best: {}, crowns: {}, looks: {}, seen: [], muted: false, ...read() };
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage blocked */ }
  };
  return {
    get muted() { return data.muted; },
    setMuted(value) { data.muted = value; save(); },
    isCleared: (id) => id in data.best,
    hasCrown: (id) => Boolean(data.crowns[id]),
    record(id, strokes, crown) {
      data.best[id] = Math.min(strokes, data.best[id] ?? Infinity);
      if (crown) data.crowns[id] = true;
      save();
    },
    get looks() { return data.looks; },
    setLook(kind, look) { data.looks[kind] = look; save(); },
    hasSeen: (id) => data.seen.includes(id),
    markSeen(ids) { data.seen = [...new Set([...data.seen, ...ids])]; save(); },
    resetProgress() { Object.assign(data, { best: {}, crowns: {}, looks: {}, seen: [] }); save(); },
  };
}

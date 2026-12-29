// What crowns earn. Everything here is cosmetic: no look changes how the ball rolls.
// To add one, list it here and draw it under the same id in js/looks.js.

/** `crowns` counts every world. `world` asks for every crown in that world number. */
export const REWARDS = [
  { crowns: 0, items: ['ball:classic', 'trail:chalk', 'putter:steel'] },
  { crowns: 2, items: ['ball:beach'] },
  { crowns: 4, items: ['trail:sunbeam'] },
  { crowns: 6, items: ['putter:pencil'] },
  { world: 1, items: ['ball:cookie', 'trail:crumbs'] },
  { crowns: 10, items: ['ball:tennis'] },
  { crowns: 13, items: ['trail:rainbow'] },
  { world: 2, items: ['ball:planet', 'trail:comet'] },
  { crowns: 16, items: ['ball:gold', 'putter:gold'] },
  { crowns: 20, items: ['putter:wrench'] },
  { world: 3, items: ['ball:clockwork', 'trail:sparks'] },
  { crowns: 24, items: ['ball:crystal'] },
];

export const NAMES = {
  'ball:classic': 'Classic', 'ball:beach': 'Beach Ball', 'ball:cookie': 'Cookie',
  'ball:tennis': 'Tennis Ball', 'ball:planet': 'Planet', 'ball:gold': 'Gold Ball',
  'ball:clockwork': 'Clockwork', 'ball:crystal': 'Crystal',
  'trail:chalk': 'Chalk', 'trail:sunbeam': 'Sunbeam', 'trail:crumbs': 'Crumbs',
  'trail:rainbow': 'Rainbow', 'trail:comet': 'Comet', 'trail:sparks': 'Sparks',
  'putter:steel': 'Steel', 'putter:pencil': 'Pencil', 'putter:gold': 'Gold Putter', 'putter:wrench': 'Wrench',
};

const DEFAULTS = { ball: 'classic', trail: 'chalk', putter: 'steel' };

export function createRewards(levels, store) {
  const worlds = [...new Set(levels.map((l) => l.world))];
  const crownsIn = (list) => list.filter((l) => store.hasCrown(l.id)).length;

  /** Crowns still needed, 0 when earned. */
  function missing(reward) {
    if (!reward.world) return Math.max(0, reward.crowns - crownsIn(levels));
    const own = levels.filter((l) => l.world === worlds[reward.world - 1]);
    return own.length ? own.length - crownsIn(own) : Infinity;
  }

  const rewards = {
    total: () => crownsIn(levels),
    /** Every item in earning order: { id, kind, look, name, open, need }. */
    items: () => REWARDS.flatMap((r) => r.items.map((id) => {
      const [kind, look] = id.split(':');
      return { id, kind, look, name: NAMES[id], open: !missing(r), need: r.world ? `Complete World\u00a0${r.world}` : `${r.crowns} crowns` };
    })),
    openIds: () => REWARDS.filter((r) => !missing(r)).flatMap((r) => r.items),
    /** The closest reward still to earn, or null once everything is open. */
    next() {
      const locked = REWARDS.map((r) => ({ ...r, left: missing(r) })).filter((r) => r.left > 0 && r.left < Infinity);
      return locked.sort((a, b) => a.left - b.left)[0] ?? null;
    },
    /** What the player is using. Anything not earned falls back to the default. */
    looks() {
      const open = rewards.openIds();
      return Object.fromEntries(Object.entries(DEFAULTS).map(([kind, look]) => {
        const chosen = store.looks[kind];
        return [kind, open.includes(`${kind}:${chosen}`) ? chosen : look];
      }));
    },
    use(ids) {
      const open = rewards.openIds();
      for (const id of ids) if (open.includes(id)) store.setLook(...id.split(':'));
    },
    /** Earned items the player has not looked at in the collection yet. */
    hasNew: () => rewards.openIds().some((id) => !REWARDS[0].items.includes(id) && !store.hasSeen(id)),
    markSeen: () => store.markSeen(rewards.openIds()),
  };
  return rewards;
}

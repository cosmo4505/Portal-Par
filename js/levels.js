// Loads the world list and each world's JSON. Adding a world means adding one
// JSON file and one line in levels/worlds.json.
export async function loadWorlds() {
  const getJson = async (path) => {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
    return res.json();
  };
  const { worlds } = await getJson('./levels/worlds.json');
  return Promise.all(worlds.map((file) => getJson(`./levels/${file}`)));
}

/** One flat, ordered list of levels, each knowing which world it belongs to. */
export function flattenLevels(worlds) {
  return worlds.flatMap((world, w) => world.levels.map((level, i) => ({
    ...level,
    world,
    label: `${w + 1}-${i + 1}`,
  })));
}

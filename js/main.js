import { DEV } from './config.js';
import { loadWorlds, flattenLevels } from './levels.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { createStore } from './storage.js';
import { createRewards } from './rewards.js';
import { createUI } from './ui.js';
import { createGame } from './game.js';
import { platform } from './platform.js';

async function boot() {
  const levels = flattenLevels(await loadWorlds()).filter((l) => DEV || !l.world.draft);
  const canvas = document.getElementById('game');
  const store = createStore();
  const rewards = createRewards(levels, store);
  const game = createGame({
    levels, canvas, store, rewards, platform,
    renderer: createRenderer(canvas, document.getElementById('stage')),
    audio: createAudio(store.muted),
    makeUI: (actions) => createUI(levels, store, rewards, actions),
  });
  if (DEV) window.portalPar = game;
  platform.loaded();

  let last = performance.now();
  requestAnimationFrame(function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); // cap, so a hidden tab does not fast-forward
    last = now;
    game.update(dt);
    requestAnimationFrame(frame);
  });
}

boot().catch((err) => {
  console.error(err);
  document.getElementById('hint').textContent = 'The game could not load. Please refresh the page.';
});

// Everything drawn with HTML: score, level strip, result card, dev selector.
import { DEV, RULES } from './config.js';
import { thumbnail } from './looks.js';
import { NAMES } from './rewards.js';

const $ = (id) => document.getElementById(id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function createUI(levels, store, rewards, actions) {
  const strip = $('levels');
  const select = $('dev-level');

  $('retry').onclick = actions.reset;
  $('mute').onclick = actions.toggleMute;
  $('open-looks').onclick = openCollection;
  $('close-looks').onclick = () => $('looks').close();
  $('looks').onclick = (e) => { if (e.target === $('looks')) $('looks').close(); }; // the backdrop
  $('looks').onclose = () => { $('open-looks').blur(); actions.resume(); };

  if (DEV) {
    $('dev').hidden = false;
    for (const [i, level] of levels.entries()) select.add(new Option(`${level.label} ${level.name}`, i));
    select.add(new Option('Reset progress', 'reset'));
    select.onchange = () => {
      const { value } = select;
      select.blur(); // hand the keyboard back to the game
      if (value === 'reset') actions.resetProgress();
      else actions.goTo(Number(value));
    };
  }

  function showLevel(level, index) {
    $('level-label').textContent = level.label;
    $('level-name').textContent = level.name;
    $('hint').textContent = level.hint ?? '';
    $('par').innerHTML = `Par ${level.par} · <b>Crown in ${level.par - RULES.crownMargin}</b>`;
    if (DEV) select.value = index;
    showNew();
    const buttons = levels.map((l, i) => {
      if (l.world !== level.world) return null;
      const b = document.createElement('button');
      const crown = store.hasCrown(l.id);
      b.textContent = l.label.split('-')[1];
      b.className = [i === index && 'current', crown ? 'crown' : store.isCleared(l.id) && 'done'].filter(Boolean).join(' ');
      b.disabled = !actions.isUnlocked(i);
      b.setAttribute('aria-label', `Level ${l.label}${crown ? ', crown earned' : b.disabled ? ', locked' : ''}`);
      b.onclick = () => { b.blur(); actions.goTo(i); };
      return b;
    });
    strip.replaceChildren(...buttons.filter(Boolean), ...nearbyWorlds(level.world));
  }

  /** Buttons to the worlds either side. A locked one shows its crown count. */
  function nearbyWorlds(current) {
    const at = actions.worlds.indexOf(current);
    return [actions.worlds[at - 1], actions.worlds[at + 1]].filter(Boolean).map((world) => {
      const { number, need, have, after, open } = actions.worldStatus(world);
      const b = document.createElement('button');
      b.className = open ? 'world' : 'world locked';
      b.innerHTML = open
        ? `World ${number}`
        : `<svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.500 11h13v9h-13z"/></svg>World ${number}${after ? '' : `<b>${have}/${need}</b><svg class="gold" viewBox="0 0 48 36"><path d="M4 32 2 8l12 9L24 2l10 15 12-9-2 24z"/></svg>`}`;
      b.setAttribute('aria-label', open ? `Go to World ${number}, ${world.name}` : `World ${number}, ${world.name}, locked: ${after ? `finish ${after} first` : `${have} of ${need} crowns`}`);
      b.onclick = () => { b.blur(); actions.visitWorld(world); };
      return b;
    });
  }

  function showStrokes(strokes, max, extra) {
    const total = max + extra;
    $('balls').replaceChildren(...Array.from({ length: total }, (_, i) => {
      const el = document.createElement('i');
      if (i >= max) el.classList.add('extra');
      if (i < strokes) el.classList.add('used');
      return el;
    }));
    $('balls').setAttribute('aria-label', `${plural(total - strokes, 'shot')} left`);
  }

  const showNew = () => $('open-looks').classList.toggle('new', rewards.hasNew());

  /** The player's balls, trails and putters, earned or not. */
  function openCollection() {
    actions.stopAiming();
    showCollection();
    rewards.markSeen();
    showNew();
    if (!$('looks').open) { actions.pause(); actions.track('button', 'collection', 'interact'); $('looks').showModal(); }
  }

  function showCollection() {
    const items = rewards.items();
    const wearing = rewards.looks();
    $('looks-count').textContent = plural(rewards.total(), 'crown');
    $('looks-list').replaceChildren(...[['ball', 'Balls'], ['trail', 'Trails'], ['putter', 'Putters']].map(([kind, title]) => {
      const group = document.createElement('section');
      const heading = document.createElement('h3');
      heading.textContent = title;
      const tiles = document.createElement('div');
      tiles.className = 'tiles';
      tiles.append(...items.filter((item) => item.kind === kind).map((item) => {
        const used = wearing[kind] === item.look;
        const b = document.createElement('button');
        const note = document.createElement('small');
        note.textContent = !item.open ? item.need : used ? 'In use' : store.hasSeen(item.id) || item.need === '0 crowns' ? '' : 'New';
        b.className = used ? 'used' : '';
        b.disabled = !item.open;
        b.setAttribute('aria-pressed', used);
        b.append(thumbnail(kind, item.look, 56), item.name, note);
        b.onclick = () => {
          rewards.use([item.id]);
          actions.wearLooks();
          showCollection();
          $('looks-list').querySelector(`[data-id="${item.id}"]`).focus({ preventScroll: true });
        };
        b.dataset.id = item.id;
        return b;
      }));
      group.append(heading, tiles);
      return group;
    }));
  }

  /** On the result card: what this crown just earned, or how far the next reward is. */
  function showReward(earned, next) {
    const box = $('card-reward');
    const ids = earned.length ? earned : next?.items ?? [];
    box.hidden = !ids.length;
    if (!ids.length) return;
    const names = ids.map((id) => NAMES[id]).join(' + ');
    const pictures = document.createElement('div');
    pictures.append(...ids.map((id) => thumbnail(...id.split(':'), ids.length > 2 ? 36 : 44)));
    const label = document.createElement('p');
    const strong = document.createElement('b');
    strong.textContent = names;
    label.append(earned.length ? 'You earned' : `${plural(next.left, 'more crown')}${next.world ? ` in World ${next.world}` : ''} for`, strong);
    box.className = earned.length ? 'earned' : '';
    box.replaceChildren(pictures, label);
    if (!earned.length) return;
    const use = document.createElement('button');
    use.textContent = 'Use';
    use.onclick = () => {
      rewards.use(ids);
      rewards.markSeen();
      actions.wearLooks();
      showNew();
      use.textContent = 'In use';
      use.disabled = true;
    };
    box.append(use);
  }

  function showCard({ title, text, crown = false, buttons, earned = [], next = null }) {
    showReward(earned, next);
    $('card-title').textContent = title;
    $('card-text').textContent = text;
    $('card-crown').style.display = crown ? '' : 'none';
    $('card-actions').replaceChildren(...buttons.map(({ label, action, primary }) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.classList.toggle('primary', Boolean(primary));
      b.onclick = action;
      return b;
    }));
    $('card').hidden = false;
    $('card-actions').firstElementChild.focus({ preventScroll: true });
  }

  return {
    showLevel, showStrokes, showCard, plural,
    collectionOpen: () => $('looks').open,
    hideCard() { $('card').hidden = true; },
    showMuted(muted) {
      $('mute').classList.toggle('muted', muted);
      $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
    },
  };
}

// Everything drawn with HTML: score, level strip, result card, dev selector.
import { DEV, RULES } from './config.js';

const $ = (id) => document.getElementById(id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function createUI(levels, store, actions) {
  const strip = $('levels');
  const select = $('dev-level');

  $('retry').onclick = actions.reset;
  $('mute').onclick = actions.toggleMute;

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
    select.value = index;
    strip.replaceChildren(...levels.map((l, i) => {
      if (l.world !== level.world) return '';
      const b = document.createElement('button');
      const crown = store.hasCrown(l.id);
      b.textContent = l.label.split('-')[1];
      b.className = [i === index && 'current', crown ? 'crown' : store.isCleared(l.id) && 'done'].filter(Boolean).join(' ');
      b.disabled = !actions.isUnlocked(i);
      b.setAttribute('aria-label', `Level ${l.label}${crown ? ', crown earned' : b.disabled ? ', locked' : ''}`);
      b.onclick = () => { b.blur(); actions.goTo(i); };
      return b;
    }));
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

  function showCard({ title, text, crown = false, buttons }) {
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
    hideCard() { $('card').hidden = true; },
    showMuted(muted) {
      $('mute').classList.toggle('muted', muted);
      $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
    },
  };
}

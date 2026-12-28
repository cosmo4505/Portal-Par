// Rules and flow: whose turn it is, stroke counting, winning, losing, reviving.
import { AIM, PHYS, RULES } from './config.js';
import { createSim, cloneSim, step, stepGates, shoot, isMoving } from './physics.js';
import { createEffects } from './effects.js';
import { createInput } from './input.js';

// ready -> swinging -> rolling -> ready | won | failed; failed -> ad -> ready
export function createGame({ levels, canvas, renderer, audio, store, platform, makeUI }) {
  const fx = createEffects();
  let index = 0;
  let level;
  let sim;
  let state = 'ready';
  let strokes = 0;
  let extra = 0;
  let aim = null; // { dx, dy, power, preview }
  let club = null; // { dx, dy, power, age, struck }
  let sinking = null; // { x, y, vx, vy, age }
  let clock = 0;
  let backlog = 0;
  let rollTime = 0;
  let timer = 0;
  let playing = false;

  const isUnlocked = (i) => i === 0 || store.isCleared(levels[i].id) || store.isCleared(levels[i - 1].id);
  const ui = makeUI({
    reset, goTo, isUnlocked, toggleMute,
    resetProgress() { store.resetProgress(); goTo(0); },
  });
  const input = createInput(canvas, { onPress: audio.unlock, onRelease: release });

  function setPlaying(value) {
    if (value === playing) return;
    playing = value;
    if (value) platform.gameplayStart(); else platform.gameplayStop();
  }

  function goTo(i) {
    if (state === 'ad') return;
    index = i;
    level = levels[i];
    renderer.setLevel(level);
    reset();
  }

  function reset() {
    if (state === 'ad') return;
    clearTimeout(timer);
    input.cancel();
    sim = createSim(level);
    fx.clear();
    state = 'ready';
    strokes = extra = rollTime = backlog = 0;
    aim = club = sinking = null;
    ui.hideCard();
    ui.showLevel(level, index);
    ui.showStrokes(strokes, level.maxStrokes, extra);
  }

  function toggleMute() {
    audio.unlock();
    audio.setMuted(!audio.muted);
    store.setMuted(audio.muted);
    ui.showMuted(audio.muted);
  }

  /** Slingshot: the shot goes opposite to the drag, whatever way the board is turned. */
  function readAim(drag) {
    const pull = renderer.toBoardVector(drag.startX - drag.x, drag.startY - drag.y);
    const length = Math.hypot(pull.x, pull.y);
    const power = Math.min(1, length / renderer.fullPull);
    if (power < AIM.cancelAt) return null;
    return { dx: pull.x / length, dy: pull.y / length, power: (power - AIM.cancelAt) / (1 - AIM.cancelAt) };
  }

  function release(drag) {
    const shot = state === 'ready' && readAim(drag);
    aim = null;
    if (!shot) return;
    club = { ...shot, age: 0, struck: false };
    state = 'swinging';
    setPlaying(true);
  }

  function strike() {
    club.struck = true;
    shoot(sim, club.dx, club.dy, club.power);
    audio.play('putt', club.power);
    strokes++;
    rollTime = 0;
    state = 'rolling';
    ui.showStrokes(strokes, level.maxStrokes, extra);
  }

  /** Runs the real physics ahead for a short distance, so the dots never lie. */
  function preview({ dx, dy, power }) {
    const ghost = cloneSim(sim);
    stepGates(ghost, AIM.swingTime);
    shoot(ghost, dx, dy, power);
    let left = AIM.previewBase + AIM.previewPower * power;
    const dots = [];
    let sinceDot = 0;
    for (let i = 0; i < 480 && left > 0 && isMoving(ghost) && !ghost.sunk; i++) {
      const { x, y } = ghost.ball;
      step(ghost);
      const moved = Math.hypot(ghost.ball.x - x, ghost.ball.y - y);
      left -= moved;
      sinceDot += moved;
      if (sinceDot >= 17) { // place the dot between steps so spacing stays even
        sinceDot -= 17;
        const back = sinceDot / moved;
        dots.push({ x: ghost.ball.x + (x - ghost.ball.x) * back, y: ghost.ball.y + (y - ghost.ball.y) * back });
      }
    }
    return dots;
  }

  function handleEvents() {
    for (const e of sim.events.splice(0)) {
      if (e.type === 'bounce') { fx.bounce(e); audio.play(e.material, e.speed); }
      else if (e.type === 'lip') audio.play('lip');
      else if (e.type === 'sand') { audio.play('sand', e.speed); fx.sand(e.x, e.y, e.speed, 12); }
      else if (e.type === 'sink') win(e);
    }
  }

  function win(e) {
    state = 'won';
    aim = null;
    input.cancel();
    sinking = { x: e.x, y: e.y, vx: e.vx, vy: e.vy, age: 0 };
    const crown = strokes <= level.par - RULES.crownMargin;
    store.record(level.id, strokes, crown);
    ui.showLevel(level, index);
    audio.play('sink');
    if (crown) setTimeout(() => audio.play('crown'), 520);
    fx.sink(sim.cup.x, sim.cup.y, crown);
    setPlaying(false);
    timer = setTimeout(() => showWin(crown), 1000);
  }

  function showWin(crown) {
    const last = index === levels.length - 1;
    const under = level.par - strokes;
    const title = strokes === 1 ? 'Hole in one!'
      : under > 0 ? `${under} under par!` : under === 0 ? 'Made par' : 'In the cup';
    let text = `${ui.plural(strokes, 'stroke')}, par ${level.par}.`;
    if (last) {
      const crowns = levels.filter((l) => store.hasCrown(l.id)).length;
      text += ` World 1 finished with ${crowns} of ${levels.length} crowns.`;
    } else if (!crown) text += ` Sink it in ${level.par - RULES.crownMargin} for the crown.`;
    ui.showCard({
      title, text, crown,
      buttons: [
        { label: last ? 'Back to level 1' : 'Next level', primary: true, action: () => next(last ? 0 : index + 1) },
        { label: 'Play again', action: reset },
      ],
    });
  }

  async function next(i) {
    if (state === 'ad') return;
    state = 'ad';
    ui.hideCard();
    audio.setPaused(true);
    try { await platform.commercialBreak(); } catch (err) { console.warn(err); }
    audio.setPaused(false);
    state = 'ready';
    goTo(i);
  }

  function fail() {
    state = 'failed';
    aim = null;
    input.cancel();
    audio.play('fail');
    setPlaying(false);
    const buttons = [{ label: 'Retry', primary: true, action: reset }];
    if (extra < RULES.revivesPerAttempt) buttons.push({ label: 'Watch Ad (+1 Shot)', action: revive });
    ui.showCard({ title: 'Out of strokes', text: 'That was your last shot. Go again?', buttons });
  }

  async function revive() {
    if (state !== 'failed') return;
    state = 'ad';
    ui.hideCard();
    audio.setPaused(true);
    let earned = false;
    try { earned = await platform.rewardedBreak(); } catch (err) { console.warn(err); }
    audio.setPaused(false);
    if (!earned) { fail(); return; }
    extra++;
    state = 'ready';
    ui.showStrokes(strokes, level.maxStrokes, extra);
  }

  function simulate(dt) {
    backlog += dt;
    while (backlog >= PHYS.step) {
      backlog -= PHYS.step;
      const { x, y } = sim.ball;
      step(sim);
      fx.roll(sim.ball.x - x, sim.ball.y - y);
      if (sim.events.length) handleEvents();
      if (sim.sunk) return;
    }
  }

  function update(dt) {
    clock += dt;
    if (club) {
      club.age += dt;
      if (!club.struck && club.age >= AIM.swingTime) strike();
      else if (club.age > AIM.swingTime + 0.3) club = null;
    }
    if (state === 'ready' || state === 'swinging' || state === 'rolling') simulate(dt);
    if (state === 'rolling') {
      rollTime += dt;
      if (rollTime > 15) sim.ball.vx = sim.ball.vy = 0; // safety net, never expected
      if (!isMoving(sim)) {
        if (strokes >= level.maxStrokes + extra) fail(); else state = 'ready';
      }
    }
    if (sim.inSand && isMoving(sim) && Math.random() < 0.4) {
      fx.sand(sim.ball.x, sim.ball.y, Math.hypot(sim.ball.vx, sim.ball.vy), 1);
    }
    if (sinking) sinking.age += dt;

    aim = state === 'ready' && input.drag ? readAim(input.drag) : null;
    if (aim) { aim.preview = preview(aim); input.drag.pulled = true; }
    // Pulled back and then returned: letting go now cancels.
    const cancelling = state === 'ready' && !aim && Boolean(input.drag?.pulled);
    fx.update(dt, sim.ball, isMoving(sim));
    renderer.draw({ sim, fx, aim, club, sinking, cancelling, clock });
  }

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyR' && !e.repeat) reset();
    else if (e.code === 'KeyM' && !e.repeat) toggleMute();
    else if (e.code === 'Escape') input.cancel();
    else if (/^(Arrow|Space|Page)/.test(e.code) && e.target === document.body) e.preventDefault(); // no page scroll in portals
  });
  document.addEventListener('visibilitychange', () => { if (state !== 'ad') audio.setPaused(document.hidden); });

  ui.showMuted(audio.muted);
  const firstOpen = levels.findIndex((l) => !store.isCleared(l.id));
  goTo(Math.max(0, firstOpen));

  return {
    update,
    /** Read-only snapshot for tests and debugging. */
    inspect: () => ({ level: level.id, state, strokes, extra, ball: { ...sim.ball }, aim }),
  };
}

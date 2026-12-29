// Rules and flow: whose turn it is, stroke counting, winning, losing, reviving.
import { AIM, PHYS, RULES } from './config.js';
import { createSim, cloneSim, step, stepGates, shoot, isMoving } from './physics.js';
import { createEffects } from './effects.js';
import { createInput } from './input.js';

// ready -> swinging -> rolling -> ready | won | failed; failed -> ad -> ready
export function createGame({ levels, canvas, renderer, audio, store, rewards, platform, makeUI }) {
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
  let offered = false; // the extra shot was already offered and used, or no ad was available
  let taught = false; // the player has pulled back at least once

  const worlds = [...new Set(levels.map((l) => l.world))];
  /** A world opens after one level is beaten, or once the world before it has enough crowns. */
  function worldStatus(world) {
    const number = worlds.indexOf(world) + 1;
    const before = worlds[number - 2];
    const after = before && levels.find((l) => l.id === world.unlockAfter);
    if (after) return { number, after: after.label, open: store.isCleared(after.id) };
    const need = before ? world.unlockCrowns ?? 0 : 0;
    const have = levels.filter((l) => l.world === before && store.hasCrown(l.id)).length;
    return { number, need, have, open: have >= need };
  }
  const startsWorld = (i) => levels[i - 1]?.world !== levels[i].world;
  const isUnlocked = (i) => worldStatus(levels[i].world).open && (startsWorld(i) || store.isCleared(levels[i].id) || store.isCleared(levels[i - 1].id));
  const ui = makeUI({
    reset, goTo, isUnlocked, toggleMute, visitWorld, worlds, worldStatus, wearLooks, stopAiming: () => input.cancel(),
    pause, resume, busy: () => state === 'ad', track: platform.track,
    resetProgress() { store.resetProgress(); wearLooks(); goTo(0); },
  });
  const input = createInput(canvas, { onPress: press, onRelease: release });

  /** Puts the chosen ball, trail and putter on the table. */
  function wearLooks() {
    const looks = rewards.looks();
    renderer.setLooks(looks);
    fx.setTrail(looks.trail);
  }

  function setPlaying(value) {
    if (value === playing) return;
    playing = value;
    if (value) platform.gameplayStart(); else platform.gameplayStop();
  }

  const inPlay = () => state === 'ready' || state === 'swinging' || state === 'rolling';
  /** Portals count play from the first touch, not from when the page loads. */
  function press() {
    audio.unlock();
    if (inPlay()) setPlaying(true);
  }
  let paused = false; // a menu covers a round that was under way
  function pause() {
    paused = playing;
    setPlaying(false);
  }
  function resume() {
    if (paused && inPlay()) setPlaying(true);
    paused = false;
  }

  function goTo(i) {
    if (state === 'ad') return;
    index = i;
    level = levels[i];
    renderer.setLevel(level);
    reset();
  }

  /** Opens a world at its first unfinished level, or explains what it needs. */
  function visitWorld(world) {
    if (state === 'ad') return;
    const { number, need, have, after, open } = worldStatus(world);
    if (open) {
      const own = levels.filter((l) => l.world === world);
      goTo(levels.indexOf(own.find((l) => !store.isCleared(l.id)) ?? own[0]));
      return;
    }
    if (state !== 'ready') return; // never cover a shot in progress
    input.cancel();
    pause();
    ui.showCard({
      title: `World ${number}: ${world.name}`,
      text: after ? `Finish level ${after} to open it.` : `Earn ${ui.plural(need - have, 'more crown')} in World ${number - 1} to open it. Beat par on a level to win its crown.`,
      buttons: [{ label: 'Keep playing', primary: true, action: () => { ui.hideCard(); resume(); } }],
    });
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
    offered = false;
    ui.hideCard();
    ui.showLevel(level, index);
    ui.showStrokes(strokes, level.maxStrokes, extra);
  }

  function toggleMute() {
    if (state === 'ad') return;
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
    if (++strokes === 1) platform.track('level', level.label, 'start');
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
      if (ghost.events.splice(0).some((e) => e.type === 'portal')) { // show where it comes out
        left = Math.max(left, 200);
        sinceDot = 0;
        continue;
      }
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

  /** Before the first ever shot: a hand pulls back and lets go, on a loop. */
  function demonstrate() {
    const t = (clock % 2.8) / 2.8;
    if (t > 0.82) return null;
    const u = Math.min(1, t / 0.5);
    const power = 0.04 + 0.5 * u * u * (3 - 2 * u);
    const { ball, cup } = sim;
    const far = Math.hypot(cup.x - ball.x, cup.y - ball.y);
    const shot = { dx: (cup.x - ball.x) / far, dy: (cup.y - ball.y) / far, power };
    return { ...shot, preview: preview(shot), hand: Math.min(1, t / 0.08, (0.82 - t) / 0.08) };
  }

  function handleEvents() {
    for (const e of sim.events.splice(0)) {
      if (e.type === 'bounce') { fx.bounce(e); audio.play(e.material, e.speed); }
      else if (e.type === 'lip') audio.play('lip');
      else if (e.type === 'portal') { audio.play('portal'); fx.warp(e); }
      else if (e.type === 'press') { audio.play('press'); fx.press(e); }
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
    const upcoming = worlds[worlds.indexOf(level.world) + 1];
    const wasOpen = upcoming && worldStatus(upcoming).open;
    const had = rewards.openIds();
    store.record(level.id, strokes, crown);
    const earned = rewards.openIds().filter((id) => !had.includes(id));
    const opened = upcoming && !wasOpen && worldStatus(upcoming).open;
    platform.track('level', level.label, 'complete');
    for (const id of earned) platform.track('cosmetic', id, 'unlocked');
    ui.showLevel(level, index);
    audio.play('sink');
    if (crown) setTimeout(() => audio.play('crown'), 520);
    fx.sink(sim.cup.x, sim.cup.y, crown);
    setPlaying(false);
    timer = setTimeout(() => showWin(crown, upcoming, opened, earned), 1000);
  }

  function showWin(crown, upcoming, opened, earned) {
    const course = levels.filter((l) => l.world === level.world);
    const last = level === course.at(-1);
    const under = level.par - strokes;
    const title = strokes === 1 ? 'Hole in one!'
      : under > 0 ? `${under} under par!` : under === 0 ? 'Made par' : 'In the cup';
    let text = `${ui.plural(strokes, 'stroke')}, par ${level.par}.`;
    const status = upcoming && worldStatus(upcoming);
    const visit = { label: `Go to World ${status?.number}`, action: () => next(() => visitWorld(upcoming)) };
    if (last) {
      const crowns = course.filter((l) => store.hasCrown(l.id)).length;
      text += ` ${level.world.name} finished with ${crowns} of ${course.length} crowns.`;
      if (status?.need && !status.open) text += ` ${ui.plural(status.need - status.have, 'more crown')} to open World ${status.number}.`;
    } else if (!crown) text += ` Sink it in ${level.par - RULES.crownMargin} for the crown.`;
    if (opened) text += ` World ${status.number} is open: ${upcoming.name}!`;

    const buttons = [{ label: 'Play again', action: () => next(reset) }];
    if (!last) buttons.unshift({ label: 'Next level', action: () => next(() => goTo(index + 1)) });
    else buttons.unshift({ label: 'Back to level 1', action: () => next(() => goTo(levels.indexOf(course[0]))) });
    if (opened && status.after && !last) buttons.splice(1, 0, visit); // an early door: carrying on stays first
    else if (opened || (last && status?.open)) buttons.unshift(visit);
    buttons[0].primary = true;
    ui.showCard({ title, text, crown, buttons, earned, next: rewards.next() });
  }

  /** Leaves the result card, with room for an ad, then moves on. */
  async function next(go) {
    if (state === 'ad') return;
    state = 'ad';
    ui.hideCard();
    audio.setPaused(true);
    try { await platform.commercialBreak(); } catch (err) { console.warn(err); }
    audio.setPaused(false);
    state = 'ready';
    go();
    setPlaying(true);
  }

  function fail() {
    state = 'failed';
    aim = null;
    input.cancel();
    audio.play('fail');
    setPlaying(false);
    showFail();
  }

  function showFail() {
    const buttons = [{ label: 'Retry', primary: true, action: () => { platform.track('level', level.label, 'fail'); next(reset); } }];
    if (!offered && extra < RULES.revivesPerAttempt && platform.canReward()) {
      buttons.push({ label: '🎬 Watch ad: +1 shot', action: revive });
      platform.track('rewarded', 'extra-shot', 'visible');
    }
    ui.showCard({ title: 'Out of strokes', text: 'That was your last shot. Go again?', buttons });
  }

  async function revive() {
    if (state !== 'failed') return;
    state = 'ad';
    offered = true;
    platform.track('rewarded', 'extra-shot', 'interact');
    ui.hideCard();
    audio.setPaused(true);
    let earned = false;
    try { earned = await platform.rewardedBreak(); } catch (err) { console.warn(err); }
    audio.setPaused(false);
    if (!earned) { state = 'failed'; showFail(); return; }
    extra++;
    state = 'ready';
    setPlaying(true);
    audio.play('press');
    ui.showStrokes(strokes, level.maxStrokes, extra);
  }

  function simulate(dt) {
    backlog += dt;
    while (backlog >= PHYS.step) {
      backlog -= PHYS.step;
      const { x, y } = sim.ball;
      step(sim);
      if (!sim.events.some((e) => e.type === 'portal')) fx.roll(sim.ball.x - x, sim.ball.y - y);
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
    if (aim) { aim.preview = preview(aim); input.drag.pulled = taught = true; }
    // Pulled back and then returned: letting go now cancels.
    const cancelling = state === 'ready' && !aim && Boolean(input.drag?.pulled);
    fx.update(dt, sim.ball, isMoving(sim));
    const lesson = index === 0 && !taught && state === 'ready' && !strokes && !input.drag && !store.isCleared(level.id);
    if (lesson) aim = demonstrate();
    renderer.draw({ sim, fx, aim, club, sinking, cancelling, clock });
  }

  window.addEventListener('keydown', (e) => {
    if (state === 'ad') { e.preventDefault(); return; }
    if (ui.collectionOpen()) return; // the collection handles its own keys
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyR' && !e.repeat) reset();
    else if (e.code === 'KeyM' && !e.repeat) toggleMute();
    else if (e.code === 'Escape') input.cancel();
    else if (/^(Arrow|Space|Page)/.test(e.code) && e.target === document.body) e.preventDefault(); // no page scroll in portals
  });
  document.addEventListener('visibilitychange', () => { if (state !== 'ad') audio.setPaused(document.hidden); });

  ui.showMuted(audio.muted);
  wearLooks();
  const firstOpen = levels.findIndex((l, i) => isUnlocked(i) && !store.isCleared(l.id));
  goTo(Math.max(0, firstOpen));

  return {
    update,
    /** Read-only snapshot for tests and debugging. */
    inspect: () => ({ level: level.id, state, strokes, extra, ball: { ...sim.ball }, aim }),
  };
}

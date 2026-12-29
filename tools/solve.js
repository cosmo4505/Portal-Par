// Headless playtest: checks every level is well formed and can be cleared for a crown.
// Run tools/solve.sh, which plays the levels in parallel. One level: jsc -m tools/solve.js -- w1-3
import { createSim, cloneSim, insideOutline, step, shoot, isMoving } from '../js/physics.js';
import { PHYS, RULES } from '../js/config.js';

const allLevels = JSON.parse(readFile('levels/worlds.json')).worlds
  .flatMap((file) => JSON.parse(readFile(`levels/${file}`)).levels);
const ANGLES = 180;
const POWERS = [0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
const WAITS = [0, 0.9, 1.8, 2.7];
const BEAM = 14;

/** The same position after letting the gates run for a while. */
function waited(from, wait) {
  const sim = cloneSim(from);
  for (let t = 0; t < wait; t += PHYS.step) step(sim);
  return sim;
}

function play(from, angle, power) {
  const sim = cloneSim(from);
  shoot(sim, Math.cos(angle), Math.sin(angle), power);
  let steps = 0;
  while (!sim.sunk && (isMoving(sim)) && steps < 240 * 20) { step(sim); steps++; }
  const { x, y } = sim.ball;
  if (!insideOutline(sim.outline, x, y)) throw new Error(`escaped: ${x},${y}`);
  sim.seconds = steps / 240;
  return sim;
}

let failed = false;
const only = globalThis.arguments?.[0];
const levels = allLevels.filter((l) => !only || l.id === only);
if (!levels.length) throw new Error(`No level called ${only}`);
for (const level of levels) {
  const waits = level.obstacles.some((o) => o.type === 'gate') ? WAITS : [0];
  // Spread the beam over the board: keep one state per cell, preferring any unseen cell.
  let states = [createSim(level)];
  const seen = new Set();
  const report = [];
  let solvedIn = 0;
  let longest = 0;
  for (let shot = 1; shot <= level.maxStrokes && !solvedIn; shot++) {
    let sinks = 0;
    let tries = 0;
    const next = new Map();
    const starts = states.flatMap((s) => waits.map((w) => waited(s, w)));
    for (const s of starts) for (const p of POWERS) for (let a = 0; a < ANGLES; a++) {
      const r = play(s, (a / ANGLES) * Math.PI * 2, p);
      tries++;
      longest = Math.max(longest, r.seconds);
      if (r.sunk) { sinks++; continue; }
      const key = `${Math.round(r.ball.x / 60)},${Math.round(r.ball.y / 60)},${r.gates.filter((g) => g.open).length}`;
      if (!seen.has(key)) { seen.add(key); next.set(key, r); }
    }
    report.push(`shot ${shot}: ${sinks}/${tries} sink`);
    if (sinks) solvedIn = shot;
    const all = [...next.values()];
    // Share the beam between stages of progress: doors opened, and which island the ball is on.
    const stages = new Map();
    for (const s of all) {
      const stage = `${s.gates.filter((g) => g.open).length},${s.outline.findIndex((points) => insideOutline([points], s.ball.x, s.ball.y))}`;
      if (!stages.has(stage)) stages.set(stage, []);
      stages.get(stage).push(s);
    }
    const share = Math.ceil(BEAM / stages.size);
    states = [...stages.values()].flatMap((group) => {
      const stride = Math.max(1, group.length / share);
      return Array.from({ length: Math.min(share, group.length) }, (_, i) => group[Math.floor(i * stride)]);
    });
  }
  const target = level.par - RULES.crownMargin;
  const ok = solvedIn > 0 && solvedIn <= target && longest < 12; // a longer roll means a stuck ball
  failed ||= !ok;
  print(`${ok ? 'ok  ' : 'FAIL'} ${level.id} ${level.name}: best found ${solvedIn || '-'}, crown needs ${target}, longest roll ${longest.toFixed(1)}s | ${report.join(', ')}`);
}
if (failed) throw new Error('needs work'); // jsc ignores quit codes, but a throw fails the run

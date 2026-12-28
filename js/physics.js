// Pure simulation: no DOM, no rendering, no randomness. The same step() drives
// the live game, the aim preview and the headless solver in tools/.
import { BOARD, PHYS } from './config.js';

const TAU = Math.PI * 2;
const smooth = (u) => u * u * (3 - 2 * u);

function rectPoints({ x, y, w, h, angle = 0 }) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const c = Math.cos((angle * TAU) / 360);
  const s = Math.sin((angle * TAU) / 360);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
    .map(([px, py]) => ({ x: cx + px * c - py * s, y: cy + px * s + py * c }));
}

/** Turns level JSON into collision shapes: convex point lists plus a rounding radius. */
export function buildSolids(level) {
  const solids = [];
  for (const o of level.obstacles) {
    if (o.type === 'wall') {
      solids.push({ points: rectPoints(o), round: 0, material: 'wood', source: o });
    } else if (o.type === 'bumper') {
      solids.push({
        points: [{ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }],
        round: (o.thickness ?? 24) / 2,
        material: 'rubber',
        source: o,
      });
    } else if (o.type === 'gate') {
      solids.push({ points: rectPoints(o), round: 0, material: 'wood', source: o, gate: true });
    }
  }
  return solids;
}

/** Gate travel from 0 to 1 and back, resting at each end for `hold` of the period. */
export function gateTravel(gate, clock) {
  const hold = gate.hold ?? 0.2;
  const move = 0.5 - hold;
  let u = (clock / gate.period + (gate.phase ?? 0)) % 1;
  if (u < 0) u += 1;
  if (u < hold) return 0;
  if (u < 0.5) return smooth((u - hold) / move);
  if (u < 0.5 + hold) return 1;
  return 1 - smooth((u - 0.5 - hold) / move);
}

export function createSim(level) {
  const solids = buildSolids(level);
  return {
    level,
    solids,
    sand: level.obstacles.filter((o) => o.type === 'sand'),
    gates: solids.filter((s) => s.gate).map((solid) => {
      const k = gateTravel(solid.source, 0);
      return { solid, clock: 0, ox: solid.source.dx * k, oy: solid.source.dy * k, vx: 0, vy: 0 };
    }),
    ball: { x: level.ball.x, y: level.ball.y, vx: 0, vy: 0 },
    cup: level.cup,
    inSand: false,
    overCup: false,
    sunk: false,
    events: [],
  };
}

/** Independent copy for look-ahead. Static geometry is shared. */
export function cloneSim(sim) {
  return {
    ...sim,
    ball: { ...sim.ball },
    gates: sim.gates.map((g) => ({ ...g })),
    events: [],
  };
}

export const speedOf = (sim) => Math.hypot(sim.ball.vx, sim.ball.vy);
export const isMoving = (sim) => sim.ball.vx !== 0 || sim.ball.vy !== 0;

export function shoot(sim, dirX, dirY, power) {
  const v = PHYS.minShot + (PHYS.maxShot - PHYS.minShot) * power;
  sim.ball.vx = dirX * v;
  sim.ball.vy = dirY * v;
}

function insideSand(s, x, y) {
  const r = Math.min(s.radius ?? 60, s.w / 2, s.h / 2);
  const dx = Math.max(Math.abs(x - s.x - s.w / 2) - (s.w / 2 - r), 0);
  const dy = Math.max(Math.abs(y - s.y - s.h / 2) - (s.h / 2 - r), 0);
  return dx * dx + dy * dy <= r * r;
}

/** Nearest contact between a point and a convex shape: outward normal and distance. */
function contact(points, px, py) {
  const n = points.length;
  let best = Infinity;
  let bx = 0;
  let by = 0;
  let inside = n > 2;
  let deepest = -Infinity;
  let dnx = 0;
  let dny = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len2 = ex * ex + ey * ey;
    const t = Math.max(0, Math.min(1, ((px - a.x) * ex + (py - a.y) * ey) / len2));
    const qx = px - (a.x + ex * t);
    const qy = py - (a.y + ey * t);
    const d2 = qx * qx + qy * qy;
    if (d2 < best) { best = d2; bx = qx; by = qy; }
    if (n > 2) {
      const len = Math.sqrt(len2);
      const side = ((px - a.x) * ey - (py - a.y) * ex) / len;
      if (side > 0) inside = false;
      if (side > deepest) { deepest = side; dnx = ey / len; dny = -ex / len; }
    }
  }
  if (inside) return { nx: dnx, ny: dny, dist: deepest };
  const d = Math.sqrt(best) || 1e-6;
  return { nx: bx / d, ny: by / d, dist: d };
}

function bounce(sim, nx, ny, material, sx = 0, sy = 0) {
  const b = sim.ball;
  const rx = b.vx - sx;
  const ry = b.vy - sy;
  const vn = rx * nx + ry * ny;
  if (vn >= 0) return;
  const m = PHYS[material];
  const hit = -vn;
  let out = hit < 14 ? 0 : hit * m.bounce;
  if (m.kick && hit > m.kickAbove) out += m.kick;
  const tx = (rx - vn * nx) * m.grip;
  const ty = (ry - vn * ny) * m.grip;
  b.vx = tx + nx * out + sx;
  b.vy = ty + ny * out + sy;
  if (hit > 14) {
    sim.events.push({
      type: 'bounce', material, speed: hit, nx, ny,
      x: b.x - nx * PHYS.ballR, y: b.y - ny * PHYS.ballR,
    });
  }
}

function collideSolid(sim, solid, ox, oy, sx, sy) {
  const b = sim.ball;
  const c = contact(solid.points, b.x - ox, b.y - oy);
  const gap = c.dist - solid.round - PHYS.ballR;
  if (gap >= 0) return false;
  b.x -= c.nx * gap;
  b.y -= c.ny * gap;
  bounce(sim, c.nx, c.ny, solid.material, sx, sy);
  return true;
}

function collideFrame(sim) {
  const b = sim.ball;
  const r = PHYS.ballR;
  if (b.x < r) { b.x = r; bounce(sim, 1, 0, 'wood'); }
  if (b.x > BOARD.w - r) { b.x = BOARD.w - r; bounce(sim, -1, 0, 'wood'); }
  if (b.y < r) { b.y = r; bounce(sim, 0, 1, 'wood'); }
  if (b.y > BOARD.h - r) { b.y = BOARD.h - r; bounce(sim, 0, -1, 'wood'); }
}

function moveGate(gate, dt) {
  const src = gate.solid.source;
  gate.clock += dt;
  const k = gateTravel(src, gate.clock);
  const ox = src.dx * k;
  const oy = src.dy * k;
  gate.vx = (ox - gate.ox) / dt;
  gate.vy = (oy - gate.oy) / dt;
  gate.ox = ox;
  gate.oy = oy;
}

/** True when the ball is still buried in something after collisions were resolved. */
function isPinned(sim) {
  const { x, y } = sim.ball;
  const r = PHYS.ballR - 0.5;
  if (x < r || y < r || x > BOARD.w - r || y > BOARD.h - r) return true;
  for (const s of sim.solids) {
    if (!s.gate && contact(s.points, x, y).dist - s.round < r) return true;
  }
  for (const g of sim.gates) {
    if (contact(g.solid.points, x - g.ox, y - g.oy).dist < r) return true;
  }
  return false;
}

function cupForces(sim, dt) {
  const b = sim.ball;
  const c = PHYS.cup;
  const dx = sim.cup.x - b.x;
  const dy = sim.cup.y - b.y;
  const d = Math.hypot(dx, dy) || 1e-6;
  const v = Math.hypot(b.vx, b.vy);

  if (d < PHYS.cupR) {
    const catchSpeed = c.catchEdge + (c.catchCentre - c.catchEdge) * (1 - d / PHYS.cupR);
    if (v <= catchSpeed) {
      sim.sunk = true;
      sim.events.push({ type: 'sink', speed: v, x: b.x, y: b.y, vx: b.vx, vy: b.vy });
      b.vx = b.vy = 0;
      return;
    }
    if (!sim.overCup) {
      sim.overCup = true;
      sim.events.push({ type: 'lip', speed: v, x: b.x, y: b.y });
    }
    const keep = Math.exp(-c.rimDrag * dt);
    b.vx = (b.vx + (dx / d) * c.rimPull * dt) * keep;
    b.vy = (b.vy + (dy / d) * c.rimPull * dt) * keep;
    return;
  }
  sim.overCup = false;
  if (d < PHYS.cupR + c.slopeReach && v < c.slopeBelow) {
    b.vx += (dx / d) * c.slopePull * dt;
    b.vy += (dy / d) * c.slopePull * dt;
  }
}

export function step(sim, dt = PHYS.step) {
  if (sim.sunk) return;
  const b = sim.ball;
  const undo = sim.gates.map((g) => ({ ...g }));
  for (const g of sim.gates) moveGate(g, dt);

  cupForces(sim, dt);
  if (sim.sunk) return;

  const wasInSand = sim.inSand;
  sim.inSand = sim.sand.some((s) => insideSand(s, b.x, b.y));
  let v = Math.hypot(b.vx, b.vy);
  if (sim.inSand && !wasInSand && v > 60) sim.events.push({ type: 'sand', speed: v, x: b.x, y: b.y });
  if (v > 0) {
    const f = sim.inSand ? PHYS.sand : PHYS.felt;
    const next = Math.min(PHYS.maxSpeed, Math.max(0, v - (f.flat + f.drag * v) * dt));
    b.vx *= next / v;
    b.vy *= next / v;
    v = next;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;

  const { vx, vy } = b;
  let gateTouch = false;
  for (const g of sim.gates) gateTouch = collideSolid(sim, g.solid, g.ox, g.oy, g.vx, g.vy) || gateTouch;
  for (const s of sim.solids) if (!s.gate) collideSolid(sim, s, 0, 0, 0, 0);
  collideFrame(sim);

  // A gate that would crush the ball against something waits instead, and the
  // ball keeps its own speed so it can settle rather than rattle in the gap.
  if (gateTouch && isPinned(sim)) {
    b.vx = vx;
    b.vy = vy;
    sim.gates.forEach((g, i) => Object.assign(g, undo[i], { vx: 0, vy: 0 }));
    for (const g of sim.gates) collideSolid(sim, g.solid, g.ox, g.oy, 0, 0);
    for (const s of sim.solids) if (!s.gate) collideSolid(sim, s, 0, 0, 0, 0);
    collideFrame(sim);
  }
}

/** Advances gates only: used for the short wait while the club swings. */
export function stepGates(sim, seconds) {
  for (const g of sim.gates) moveGate(g, seconds);
}

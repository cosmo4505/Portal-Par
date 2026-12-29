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

/** The course as written in the level: one or more separate islands of { points, corner }. */
export function courseIslands(level) {
  if (!level.outline) return [{ points: [[0, 0], [BOARD.w, 0], [BOARD.w, BOARD.h], [0, BOARD.h]], corner: 0 }];
  return Array.isArray(level.outline) ? level.outline : [level.outline];
}

/** The edge of the felt: a closed list of points per island, corners rounded into short segments. */
export function buildOutline(level) {
  return courseIslands(level).map(({ points, corner = 0 }) => {
    const raw = points.map(([x, y]) => ({ x, y }));
    return raw.flatMap((p, i) => {
      const a = raw[(i + raw.length - 1) % raw.length];
      const b = raw[(i + 1) % raw.length];
      const la = Math.hypot(a.x - p.x, a.y - p.y);
      const lb = Math.hypot(b.x - p.x, b.y - p.y);
      const cut = Math.min(corner, la / 2, lb / 2);
      if (!cut) return [p];
      const s = { x: p.x + ((a.x - p.x) / la) * cut, y: p.y + ((a.y - p.y) / la) * cut };
      const e = { x: p.x + ((b.x - p.x) / lb) * cut, y: p.y + ((b.y - p.y) / lb) * cut };
      return Array.from({ length: 9 }, (_, k) => {
        const t = k / 8;
        const u = 1 - t;
        return {
          x: u * u * s.x + 2 * u * t * p.x + t * t * e.x,
          y: u * u * s.y + 2 * u * t * p.y + t * t * e.y,
        };
      });
    });
  });
}

export function insideOutline(islands, x, y) {
  return islands.some((points) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i];
      const b = points[j];
      if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  });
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
    } else if (o.type === 'planet') {
      solids.push({ points: [{ x: o.x, y: o.y }], round: o.r, material: 'wood', source: o });
    } else if (o.type === 'gate' || o.type === 'door') {
      solids.push({ points: rectPoints(o), round: 0, material: 'wood', source: o, gate: true });
    }
  }
  return solids;
}

/**
 * Gate travel from 0 to 1 and back, resting at each end for `hold` of the period.
 * A door travels once and stays open; its clock only starts when its button is pressed.
 */
export function gateTravel(gate, clock) {
  if (gate.type === 'door') return smooth(Math.min(1, clock / PHYS.doorTime));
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
    outline: buildOutline(level),
    sand: level.obstacles.filter((o) => o.type === 'sand'),
    planets: level.obstacles.filter((o) => o.type === 'planet'),
    belts: level.obstacles.filter((o) => o.type === 'belt'),
    buttons: level.obstacles.filter((o) => o.type === 'button'),
    portals: level.obstacles.filter((o) => o.type === 'portal'),
    leaving: null, // the ring the ball just came out of, ignored until it rolls clear
    gates: solids.filter((s) => s.gate).map((solid) => {
      const k = gateTravel(solid.source, 0);
      return { solid, open: solid.source.type === 'gate', clock: 0, ox: solid.source.dx * k, oy: solid.source.dy * k, vx: 0, vy: 0 };
    }),
    ball: { x: level.ball.x, y: level.ball.y, vx: 0, vy: 0 },
    cup: level.cup,
    checkedX: 0,
    checkedY: 0,
    clearance: 0,
    trapped: 0, // steps in a row a gate has been held up by the ball
    wayOut: 1,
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
    const t = Math.max(0, Math.min(1, ((px - a.x) * ex + (py - a.y) * ey) / (len2 || 1)));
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

/** Resolves contact with one solid. Returns the free gap, or 0 when they touched. */
function collideSolid(sim, solid, ox, oy, sx, sy) {
  const b = sim.ball;
  const c = contact(solid.points, b.x - ox, b.y - oy);
  const gap = c.dist - solid.round - PHYS.ballR;
  if (gap >= 0) return gap;
  b.x -= c.nx * gap;
  b.y -= c.ny * gap;
  bounce(sim, c.nx, c.ny, solid.material, sx, sy);
  return 0;
}

/** Offset from the nearest point of segment a-b to (x, y). */
function fromSegment(a, b, x, y) {
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1)));
  return { x: x - a.x - ex * t, y: y - a.y - ey * t };
}

/** The ball never covers its own radius in one step, so it is always inside when this runs. */
function collideFrame(sim) {
  const b = sim.ball;
  const r = PHYS.ballR;
  let gap = Infinity;
  for (const pts of sim.outline) for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const o = fromSegment(pts[j], pts[i], b.x, b.y);
    const d2 = o.x * o.x + o.y * o.y;
    gap = Math.min(gap, d2);
    if (d2 >= r * r || d2 === 0) continue;
    const d = Math.sqrt(d2);
    const nx = o.x / d;
    const ny = o.y / d;
    b.x += nx * (r - d);
    b.y += ny * (r - d);
    bounce(sim, nx, ny, 'wood');
  }
  return Math.max(0, Math.sqrt(gap) - r);
}

/**
 * Everything that never moves. The nearest gap is remembered, and nothing is
 * checked again until the ball has travelled far enough to possibly close it.
 */
function collideStatic(sim) {
  const b = sim.ball;
  if (Math.hypot(b.x - sim.checkedX, b.y - sim.checkedY) < sim.clearance) return;
  let gap = Infinity;
  for (const s of sim.solids) if (!s.gate) gap = Math.min(gap, collideSolid(sim, s, 0, 0, 0, 0));
  gap = Math.min(gap, collideFrame(sim));
  sim.checkedX = b.x;
  sim.checkedY = b.y;
  sim.clearance = gap;
}

function moveGate(gate, dt) {
  const src = gate.solid.source;
  if (gate.open) gate.clock += dt;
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
  if (!insideOutline(sim.outline, x, y)) return true;
  for (const pts of sim.outline) for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const o = fromSegment(pts[j], pts[i], x, y);
    if (o.x * o.x + o.y * o.y < r * r) return true;
  }
  for (const s of sim.solids) {
    if (!s.gate && contact(s.points, x, y).dist - s.round < r) return true;
  }
  for (const g of sim.gates) {
    if (contact(g.solid.points, x - g.ox, y - g.oy).dist < r) return true;
  }
  return false;
}

/** Sends a trapped ball across the gate's path: the side it is already on, or else the way it is rolling. */
function squeezeOut(sim, gate) {
  const b = sim.ball;
  const { x, y, w, h, dx, dy } = gate.solid.source;
  const len = Math.hypot(dx, dy) || 1;
  const sx = -dy / len;
  const sy = dx / len;
  const along = b.vx * sx + b.vy * sy;
  const offset = (b.x - gate.ox - x - w / 2) * sx + (b.y - gate.oy - y - h / 2) * sy;
  const outside = Math.abs(offset) > (Math.abs(sx) * w + Math.abs(sy) * h) / 2;
  // Blocked that way for a while (a corner or slope): try the other, turn about.
  const flip = Math.floor(sim.trapped / 60) % 2 ? -1 : 1;
  if (!sim.trapped) sim.wayOut = Math.sign(!outside && Math.abs(along) > 20 ? along : offset) || 1;
  const side = sim.wayOut * flip;
  sim.trapped++;
  const speed = Math.max(Math.abs(along), PHYS.squeeze);
  if (sim.trapped === 1 && Math.abs(along) < PHYS.squeeze / 2) {
    sim.events.push({ type: 'bounce', material: 'wood', speed, nx: sx * side, ny: sy * side, x: b.x, y: b.y });
  }
  b.vx = sx * side * speed;
  b.vy = sy * side * speed;
}

/** The belt under the ball, if any. */
const beltAt = (sim, x, y) => sim.belts.find((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h);

/** On a belt, friction pulls the ball towards the belt's own speed instead of towards rest. */
function rideBelt(b, belt, dt) {
  const a = (belt.heading * TAU) / 360;
  const sx = Math.cos(a) * belt.speed;
  const sy = Math.sin(a) * belt.speed;
  const rx = b.vx - sx;
  const ry = b.vy - sy;
  const slip = Math.hypot(rx, ry);
  const keep = slip && Math.max(0, slip - (PHYS.belt.flat + PHYS.belt.drag * slip) * dt) / slip;
  b.vx = sx + rx * keep;
  b.vy = sy + ry * keep;
}

/** Rolling over a button opens every door that shares its `opens` name, for good. */
function pressButtons(sim) {
  const { x, y } = sim.ball;
  for (const button of sim.buttons) {
    if (Math.hypot(x - button.x, y - button.y) > PHYS.buttonR) continue;
    const shut = sim.gates.filter((g) => !g.open && g.solid.source.name === button.opens);
    if (!shut.length) continue;
    for (const g of shut) g.open = true;
    sim.events.push({ type: 'press', x: button.x, y: button.y, colour: button.colour });
  }
}
export const isPressed = (sim, button) => sim.gates.some((g) => g.open && g.solid.source.name === button.opens);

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

function planetPull(sim, dt) {
  const b = sim.ball;
  const v = Math.hypot(b.vx, b.vy);
  if (!v) return;
  for (const p of sim.planets) {
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const d = Math.hypot(dx, dy) || 1e-6;
    if (d >= p.reach) continue;
    const a = PHYS.planet.pull * (1 - d / p.reach) * Math.min(1, v / PHYS.planet.fullAbove);
    b.vx += (dx / d) * a * dt;
    b.vy += (dy / d) * a * dt;
  }
}

/**
 * Portals come in pairs, each end with a heading in degrees. A ball rolling in
 * along one heading rolls out along the other; any other angle turns by the same amount.
 */
function usePortals(sim) {
  const b = sim.ball;
  if (sim.leaving && Math.hypot(b.x - sim.leaving.x, b.y - sim.leaving.y) > PHYS.portal.ring + 4) sim.leaving = null;
  for (const pair of sim.portals) for (const [from, to] of [[pair.a, pair.b], [pair.b, pair.a]]) {
    const dx = b.x - from.x;
    const dy = b.y - from.y;
    if (from === sim.leaving || Math.hypot(dx, dy) > PHYS.portal.catchAt) continue;
    const turn = ((to.heading - from.heading) * TAU) / 360;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const { vx, vy } = b;
    sim.events.push({ type: 'portal', from, to, colour: pair.colour, speed: Math.hypot(vx, vy) });
    b.x = to.x + dx * c - dy * s;
    b.y = to.y + dx * s + dy * c;
    b.vx = vx * c - vy * s;
    b.vy = vx * s + vy * c;
    sim.leaving = to;
    return;
  }
}

export function step(sim, dt = PHYS.step) {
  if (sim.sunk) return;
  const b = sim.ball;
  const undo = sim.gates.map((g) => ({ ...g }));
  for (const g of sim.gates) moveGate(g, dt);

  cupForces(sim, dt);
  if (sim.sunk) return;
  if (sim.planets.length) planetPull(sim, dt);

  const wasInSand = sim.inSand;
  sim.inSand = sim.sand.some((s) => insideSand(s, b.x, b.y));
  let v = Math.hypot(b.vx, b.vy);
  if (sim.inSand && !wasInSand && v > 60) sim.events.push({ type: 'sand', speed: v, x: b.x, y: b.y });
  const belt = sim.belts.length ? beltAt(sim, b.x, b.y) : null;
  if (belt) {
    rideBelt(b, belt, dt);
    v = Math.hypot(b.vx, b.vy);
  } else if (v > 0) {
    const f = sim.inSand ? PHYS.sand : PHYS.felt;
    const next = Math.min(PHYS.maxSpeed, Math.max(0, v - (f.flat + f.drag * v) * dt));
    b.vx *= next / v;
    b.vy *= next / v;
    v = next;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (sim.portals.length && v > 0) usePortals(sim);

  const { vx, vy } = b;
  let presser = null;
  for (const g of sim.gates) if (!collideSolid(sim, g.solid, g.ox, g.oy, g.vx, g.vy)) presser = g;
  collideStatic(sim);

  // A gate that would crush the ball against something waits for a moment while
  // the ball is squeezed out sideways, so gates never stay stuck on a resting ball.
  if (presser && isPinned(sim)) {
    b.vx = vx;
    b.vy = vy;
    squeezeOut(sim, presser);
    sim.gates.forEach((g, i) => Object.assign(g, undo[i], { vx: 0, vy: 0 }));
    for (const g of sim.gates) collideSolid(sim, g.solid, g.ox, g.oy, 0, 0);
    sim.clearance = 0;
    collideStatic(sim);
  } else sim.trapped = 0;
  if (sim.buttons.length) pressButtons(sim);
}

/** Advances gates only: used for the short wait while the club swings. */
export function stepGates(sim, seconds) {
  for (const g of sim.gates) moveGate(g, seconds);
}

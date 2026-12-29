// Short-lived visuals: trail, squash, particles, shake, and the rolling surface
// of the ball. Reads simulation state and never changes it.
import { PHYS } from './config.js';
import { TRAILS } from './looks.js';

const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const CONFETTI = ['#f4b93a', '#d8503f', '#fff6e0', '#2f6ea8', '#8fd19e'];

export function createEffects() {
  // Evenly spread points on a sphere, drawn as dimples so the ball visibly rolls.
  const dimples = Array.from({ length: 26 }, (_, i) => {
    const z = 1 - (2 * (i + 0.5)) / 26;
    const r = Math.sqrt(1 - z * z);
    return { x: Math.cos(i * 2.39996) * r, y: Math.sin(i * 2.39996) * r, z };
  });

  // The ball's own x, y and z directions, for looks with a pattern.
  const axes = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }];
  const surface = [...dimples, ...axes];
  let style = TRAILS.chalk;
  let sinceDrop = 0;

  const fx = {
    trail: [],
    particles: [],
    dimples,
    axes,
    setTrail(look) { style = TRAILS[look]; fx.trail.length = 0; },
    shakeX: 0,
    shakeY: 0,
    clear() { fx.trail.length = 0; fx.particles.length = 0; squash = null; shake = 0; },
    bounce, sand, sink, warp, press, roll, update, ballShape,
  };
  let squash = null;
  let shake = 0;
  let clock = 0;

  function spray(x, y, count, make) {
    for (let i = 0; i < count; i++) {
      const p = { x, y, age: 0, spin: 0, angle: Math.random() * 6.28, drag: 4, ...make(i) };
      fx.particles.push(p);
    }
  }

  function bounce(e) {
    const strength = Math.min(1, e.speed / 900);
    squash = { nx: e.nx, ny: e.ny, amount: (e.material === 'rubber' ? 0.2 : 0.12) + strength * 0.26, age: 0 };
    if (!calm) shake = Math.max(shake, strength * strength * 5);
    if (e.speed < 260) return;
    const colour = e.material === 'rubber' ? '#f2a093' : '#f0d3a2';
    spray(e.x, e.y, 3 + Math.round(strength * 5), () => {
      const a = Math.atan2(e.ny, e.nx) + (Math.random() - 0.5) * 2;
      const v = 60 + Math.random() * 170 * strength;
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.3, size: 2.4, colour };
    });
  }
  function sand(x, y, speed, count) {
    spray(x, y, count, () => {
      const a = Math.random() * 6.28;
      const v = Math.random() * Math.min(120, speed * 0.25);
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4, size: 2.3, colour: '#f7e4b6' };
    });
  }
  function sink(x, y, crown) {
    spray(x, y, calm ? 8 : crown ? 60 : 30, (i) => {
      const a = Math.random() * 6.28;
      const v = 80 + Math.random() * 320;
      return {
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8 + Math.random() * 0.6, size: 5, drag: 3,
        spin: (Math.random() - 0.5) * 16, confetti: true,
        colour: crown && i % 2 ? '#f4b93a' : CONFETTI[i % CONFETTI.length],
      };
    });
  }

  function press({ x, y, colour }) { burst([{ x, y }], colour); }

  function warp({ from, to, colour }) {
    fx.trail.length = 0; // otherwise the trail would streak across the table
    burst([from, to], colour);
  }

  /** A ring of sparks flying out from each spot. */
  function burst(spots, colour) {
    for (const { x, y } of spots) {
      spray(x, y, 14, (i) => {
        const a = (i / 14) * 6.28;
        return { x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 20, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, life: 0.45, size: 2.6, colour };
      });
    }
  }

  /** Leaves the trail's bits along the last stretch the ball covered. */
  function drop(ball, travelled) {
    const { every, life, size, spread, colours } = style.drops;
    const speed = Math.hypot(ball.vx, ball.vy);
    for (sinceDrop += travelled; sinceDrop >= every; sinceDrop -= every) {
      const back = Math.min(sinceDrop, travelled) / speed;
      spray(ball.x - ball.vx * back, ball.y - ball.vy * back, 1, () => ({
        x: ball.x - ball.vx * back + (Math.random() - 0.5) * spread * 2,
        y: ball.y - ball.vy * back + (Math.random() - 0.5) * spread * 2,
        vx: ball.vx * 0.12, vy: ball.vy * 0.12,
        life: life * (0.6 + Math.random() * 0.4),
        size: size * (0.6 + Math.random() * 0.7),
        colour: colours[Math.floor(Math.random() * colours.length)],
      }));
    }
  }

  /** Rotates the ball's surface about the axis the ball rolls around. */
  function roll(dx, dy) {
    const dist = Math.hypot(dx, dy);
    if (!dist) return;
    const ux = dx / dist;
    const uy = dy / dist;
    const c = Math.cos(dist / PHYS.ballR);
    const s = Math.sin(dist / PHYS.ballR);
    for (const p of surface) {
      const along = p.x * ux + p.y * uy;
      const next = along * c + p.z * s;
      p.z = p.z * c - along * s;
      p.x += ux * (next - along);
      p.y += uy * (next - along);
    }
  }

  function update(dt, ball, rolling) {
    clock += dt;
    const speed = Math.hypot(ball.vx, ball.vy);
    const heat = Math.max(0, Math.min(1, (speed - style.from) / (style.full - style.from)));
    if (rolling) fx.trail.push({ x: ball.x, y: ball.y, t: clock, heat });
    if (rolling && heat && style.drops) drop(ball, speed * dt);
    while (fx.trail.length && clock - fx.trail[0].t > style.life) fx.trail.shift();
    fx.trailNow = clock;

    if (squash && (squash.age += dt) > 0.32) squash = null;
    shake *= Math.exp(-14 * dt);
    fx.shakeX = Math.sin(clock * 90) * shake;
    fx.shakeY = Math.cos(clock * 77) * shake;

    fx.particles = fx.particles.filter((p) => (p.age += dt) < p.life);
    for (const p of fx.particles) {
      const keep = Math.exp(-p.drag * dt);
      p.vx *= keep;
      p.vy *= keep;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
    }
  }

  /** Axis and scale for drawing the ball: squashed on impact, stretched at speed. */
  function ballShape(ball) {
    if (squash) {
      const k = squash.amount * Math.exp(-11 * squash.age) * Math.cos(squash.age * 34);
      return { angle: Math.atan2(squash.ny, squash.nx), along: 1 - k, across: 1 + k * 0.7 };
    }
    const k = Math.min(1, Math.hypot(ball.vx, ball.vy) / 1400) * 0.2;
    return { angle: Math.atan2(ball.vy, ball.vx), along: 1 + k, across: 1 - k * 0.6 };
  }

  return fx;
}

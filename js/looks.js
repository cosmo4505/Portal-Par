// How each ball, trail and putter is drawn. The table and the collection's
// thumbnails share this file, so a thumbnail always matches the real thing.
import { PHYS } from './config.js';

const TAU = Math.PI * 2;

export function roundedRect(c, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

// ---- balls ----------------------------------------------------------------

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v) => Math.max(0, Math.min(1, v));

const [WHITE, RED, YELLOW, BLUE] = ['#fffaf0', '#e8503f', '#ffc83a', '#3d8fe0'].map(hex);
const PANELS = [RED, WHITE, YELLOW, WHITE, BLUE, WHITE];
const [FELT, SEAM] = ['#d9f04a', '#fffff4'].map(hex);
const [DOUGH, BAKED, CHOC] = ['#efc488', '#d99a55', '#57301b'].map(hex);
const [MINT, PINK, LILAC, CREAM] = ['#8df0e0', '#ff9ccb', '#c3a2ff', '#fff3d2'].map(hex);
const [BRASS, COPPER, STEEL, SLOT] = ['#e0a544', '#c9703a', '#9db3c6', '#5a3a22'].map(hex);
const ICE = ['#e9fbff', '#a9e4ff', '#d7c8ff', '#8fd0f5', '#ffffff', '#ffd3ee'].map(hex);
const [GOLD, PALE] = ['#f5b82a', '#ffe38a'].map(hex);

/** Evenly spread points on a unit sphere. */
const spread = (n) => Array.from({ length: n }, (_, i) => {
  const z = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(1 - z * z);
  return [Math.cos(i * 2.39996) * r, Math.sin(i * 2.39996) * r, z];
});
const CHIPS = spread(17);
const FACETS = spread(30);

/** Colour of each ball at a point (x, y, z) on its surface, plus how shiny it is. */
const BALLS = {
  beach: {
    shine: 0.5,
    at: (x, y, z) => (Math.abs(z) > 0.93 ? WHITE : PANELS[Math.floor((Math.atan2(y, x) / TAU + 1) * 6) % 6]),
  },
  tennis: {
    shine: 0.08,
    at: (x, y, z) => mix(SEAM, FELT, clamp((Math.abs(z - 1.3 * (x * x - y * y)) - 0.13) * 8)),
  },
  cookie: {
    shine: 0.05,
    at(x, y, z) {
      let near = -1;
      for (const [a, b, c] of CHIPS) near = Math.max(near, x * a + y * b + z * c);
      return near > 0.98 ? CHOC : mix(DOUGH, BAKED, 0.35 + 0.35 * Math.sin(x * 9 + y * 4) * Math.sin(y * 8 - z * 6));
    },
  },
  planet: {
    shine: 0.3,
    at(x, y, z) {
      if ((x - 0.75) ** 2 + (y - 0.35) ** 2 + (z - 0.45) ** 2 * 2.5 < 0.09) return CREAM;
      const band = Math.sin(z * 7 + Math.sin(Math.atan2(y, x) * 3) * 0.45);
      return band > 0 ? mix(PINK, CREAM, band * 0.6) : mix(LILAC, MINT, -band);
    },
  },
  // Riveted brass plates with a steel cog at each end.
  clockwork: {
    shine: 0.6,
    at(x, y, z) {
      const around = Math.atan2(y, x) / TAU + 0.5;
      const end = Math.abs(z);
      if (end > 0.97) return SLOT;
      if (end > (Math.floor(around * 16) % 2 ? 0.78 : 0.68)) return STEEL;
      const plate = around * 4;
      const seam = Math.abs(plate - Math.round(plate)) * Math.sqrt(1 - z * z);
      if (seam < 0.032 || end < 0.03) return SLOT;
      const rivet = (Math.abs(plate % 1 - 0.5) - 0.3) ** 2 * 2.5 + (end - 0.3) ** 2;
      return rivet < 0.009 ? STEEL : Math.floor(plate) % 2 === (z > 0 ? 1 : 0) ? BRASS : COPPER;
    },
  },
  // Flat facets: each point takes the colour of the nearest one.
  crystal: {
    shine: 0.9,
    at(x, y, z) {
      let best = -1;
      let second = -1;
      let facet = 0;
      FACETS.forEach(([a, b, c], i) => {
        const near = x * a + y * b + z * c;
        if (near > best) { second = best; best = near; facet = i; } else if (near > second) second = near;
      });
      return best - second < 0.018 ? ICE[4] : mix(ICE[facet % 6], ICE[3], (facet % 5) * 0.2);
    },
  },
  gold: {
    shine: 1,
    at(x, y, z) {
      let near = -1;
      for (const [a, b, c] of CHIPS) near = Math.max(near, x * a + y * b + z * c);
      return near > 0.975 ? PALE : GOLD;
    },
  },
};

const SPRITE = 64;

function createSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE;
  const c = canvas.getContext('2d');
  return { canvas, c, image: c.createImageData(SPRITE, SPRITE), pose: '' };
}
let tableSprite = null;

/** Shades a patterned ball pixel by pixel, so the pattern truly rolls. */
function ballSprite(sprite, look, axes, light) {
  const { at, shine } = BALLS[look];
  const pose = [look, light.x, ...axes.flatMap((a) => [a.x, a.y, a.z])].join();
  if (sprite.pose === pose) return sprite.canvas; // not rolling
  sprite.pose = pose;
  const { data } = sprite.image;
  const [ax, ay, az] = axes;
  const half = SPRITE / 2;
  const edge = half - 1;
  const lx = light.x * 0.62;
  const ly = light.y * 0.62;
  const lz = 0.78;
  for (let j = 0, o = 0; j < SPRITE; j++) for (let i = 0; i < SPRITE; i++, o += 4) {
    const x = (i + 0.5 - half) / edge;
    const y = (j + 0.5 - half) / edge;
    const d = Math.sqrt(x * x + y * y);
    const cover = clamp((1 - d) * edge + 0.5);
    data[o + 3] = cover * 255;
    if (!cover) continue;
    const z = Math.sqrt(Math.max(0, 1 - d * d));
    const colour = at(
      x * ax.x + y * ax.y + z * ax.z,
      x * ay.x + y * ay.y + z * ay.z,
      x * az.x + y * az.y + z * az.z,
    );
    const lit = Math.max(0, x * lx + y * ly + z * lz);
    const tone = 0.5 + 0.55 * lit;
    const glint = shine * 255 * Math.max(0, lit * 2 * z - lz) ** 14 * 3;
    for (let k = 0; k < 3; k++) data[o + k] = colour[k] * tone + glint;
  }
  sprite.c.putImageData(sprite.image, 0, 0);
  return sprite.canvas;
}

/** Draws a ball centred on the origin. `surface` is { dimples, axes } from the effects. */
export function paintBall(c, look, r, light, surface, sprite = null) {
  if (BALLS[look]) {
    sprite ??= tableSprite ??= createSprite();
    c.drawImage(ballSprite(sprite, look, surface.axes, light), -r, -r, r * 2, r * 2);
    return;
  }
  const body = c.createRadialGradient(light.x * r * 0.4, light.y * r * 0.4, r * 0.1, 0, 0, r);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.6, '#f5efe2');
  body.addColorStop(1, '#bfb49d');
  c.fillStyle = body;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();
  for (const p of surface.dimples) {
    if (p.z < 0.15) continue;
    c.fillStyle = `rgba(120,104,80,${0.34 * p.z})`;
    c.beginPath();
    c.arc(p.x * r * 0.92, p.y * r * 0.92, r * 0.12, 0, TAU);
    c.fill();
  }
}

// ---- trails ---------------------------------------------------------------

/**
 * `life` is seconds, `from` the ball speed where the trail starts to show and
 * `full` where it is strongest. `bands` are colours side by side, each fading
 * from the first colour at the tail to the last at the ball. `drops` leaves bits behind.
 */
export const TRAILS = {
  chalk: { life: 0.2, from: 380, full: 980, alpha: 0.45, bands: [['255,252,236', '255,252,236']] },
  sunbeam: { life: 0.42, from: 40, full: 380, alpha: 0.95, bands: [['255,80,40', '255,170,20', '255,232,110']] },
  crumbs: {
    life: 0.25, from: 40, full: 500, alpha: 0.4, bands: [['239,196,136', '255,236,200']],
    drops: { every: 9, life: 0.9, size: 2.6, spread: 8, colours: ['#efc488', '#d99a55', '#57301b', '#ffe2b0'] },
  },
  rainbow: {
    life: 0.45, from: 40, full: 340, alpha: 0.9,
    bands: ['255,92,92', '255,170,60', '255,232,90', '104,214,120', '90,170,255', '186,130,255'].map((v) => [v, v]),
  },
  comet: {
    life: 0.5, from: 40, full: 380, alpha: 0.85, bands: [['110,90,255', '90,210,255', '240,255,255']],
    drops: { every: 15, life: 0.6, size: 1.9, spread: 9, colours: ['#ffffff', '#bdf3ff', '#ffe9a0'] },
  },
  sparks: {
    life: 0.22, from: 40, full: 380, alpha: 0.8, bands: [['255,90,20', '255,240,190']],
    drops: { every: 6, life: 0.5, size: 1.8, spread: 11, colours: ['#fff6c8', '#ffd257', '#ff9a2e', '#ff5a1f'] },
  },
};

/** Tapered ribbon through `points` ({ x, y, t, heat }), so overlapping pieces never show as beads. */
export function paintTrail(c, look, points, now) {
  const { life, alpha, bands } = TRAILS[look];
  const heat = Math.max(0, ...points.map((p) => p.heat));
  if (points.length < 3 || heat <= 0) return;
  const sides = points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const half = PHYS.ballR * 0.85 * Math.max(0, 1 - (now - p.t) / life);
    return { x: p.x, y: p.y, nx: (-(b.y - a.y) / len) * half, ny: ((b.x - a.x) / len) * half };
  });
  const tail = points[0];
  const head = points[points.length - 1];
  bands.forEach((colours, n) => {
    const from = (n / bands.length) * 2 - 1;
    const to = ((n + 1) / bands.length) * 2 - 1;
    const fade = c.createLinearGradient(tail.x, tail.y, head.x, head.y);
    colours.forEach((rgb, i) => {
      const at = i / (colours.length - 1);
      fade.addColorStop(at, `rgba(${rgb},${alpha * heat * at})`);
    });
    c.fillStyle = fade;
    c.beginPath();
    for (const s of sides) c.lineTo(s.x + s.nx * from, s.y + s.ny * from);
    for (let i = sides.length - 1; i >= 0; i--) c.lineTo(sides[i].x + sides[i].nx * to, sides[i].y + sides[i].ny * to);
    c.fill();
  });
}

// ---- putters --------------------------------------------------------------

const PUTTERS = {
  steel: { shaft: '#d5d9dc', grip: '#2b2320', head: ['#8d9498', '#e9edef', '#ffffff'], mark: '#d8503f' },
  gold: { shaft: '#ffe08a', grip: '#6d2036', head: ['#b77d12', '#f9c840', '#fff3bd'], mark: '#6d2036' },
};

function stroke(c, colour, width, x1, y1, x2, y2) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}

/** Top-down putter facing right, with the middle of its face at the origin. */
export function paintClub(c, look, { shadow, noShadow }) {
  // The shaft rises towards the player and so casts a longer shadow.
  shadow(c, 14, 0.35, 8);
  if (look === 'pencil') {
    // Eraser end down: the rubber is the putter's face.
    c.lineCap = 'butt';
    stroke(c, '#f2b632', 11, -8, 6, -47, 130);
    noShadow(c);
    stroke(c, '#ffd768', 3.600, -8, 6, -47, 130);
    stroke(c, '#f1d3a4', 9, -47, 130, -50.500, 141);
    stroke(c, '#3a3432', 5, -50.500, 141, -52.500, 147);
    shadow(c, 5, 0.45, 6);
    c.fillStyle = '#b9c2c6';
    c.beginPath();
    roundedRect(c, -19, -20, 10, 40, 2);
    c.fill();
    c.fillStyle = '#f58ea0';
    c.beginPath();
    roundedRect(c, -11, -20, 11, 40, 4);
    c.fill();
    noShadow(c);
    c.fillStyle = 'rgba(60,40,30,0.35)';
    c.fillRect(-17, -20, 1.500, 40);
    c.fillRect(-13.500, -20, 1.500, 40);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fillRect(-4, -17, 2, 34);
    return;
  }
  if (look === 'wrench') {
    c.lineCap = 'round';
    stroke(c, '#aab4c1', 12, -16, 10, -50, 140);
    noShadow(c);
    stroke(c, '#e3e9f0', 3, -18, 10, -52, 138);
    shadow(c, 5, 0.45, 6);
    // Open jaws, with a flat face to putt with.
    const steel = c.createLinearGradient(-34, -10, 0, 10);
    steel.addColorStop(0, '#8b95a3');
    steel.addColorStop(1, '#f2f6fa');
    c.fillStyle = steel;
    c.beginPath();
    c.moveTo(0, -20);
    c.lineTo(0, 20);
    c.lineTo(-20, 22);
    c.quadraticCurveTo(-36, 16, -33, -2);
    c.lineTo(-32, -20);
    c.lineTo(-21, -21);
    c.lineTo(-20, -5);
    c.lineTo(-11, -5);
    c.lineTo(-11, -20);
    c.fill();
    noShadow(c);
    return;
  }
  const { shaft, grip, head, mark } = PUTTERS[look];
  c.lineCap = 'round';
  stroke(c, shaft, 4, -7, 13, -34, 98);
  stroke(c, grip, 8.500, -34, 98, -51, 150);
  shadow(c, 5, 0.45, 6);
  const metal = c.createLinearGradient(-14, 0, 0, 0);
  [0, 0.7, 1].forEach((at, i) => metal.addColorStop(at, head[i]));
  c.fillStyle = metal;
  c.beginPath();
  roundedRect(c, -14, -20, 14, 40, 4);
  c.fill();
  noShadow(c);
  c.fillStyle = mark;
  c.fillRect(-12, -1.300, 11, 2.600);
}

// ---- thumbnails -----------------------------------------------------------

const LAMP = { x: -0.62, y: -0.78 };
// A three-quarter view that shows each pattern off.
const POSE = {
  dimples: spread(26).map(([x, y, z]) => ({ x, y, z })),
  axes: [{ x: 0.82, y: 0.35, z: 0.45 }, { x: -0.55, y: 0.66, z: 0.51 }, { x: -0.12, y: -0.67, z: 0.73 }],
};

const thumbnails = new Map();

/** A square canvas showing one item, `size` CSS pixels wide. Drawn once, then reused. */
export function thumbnail(kind, look, size) {
  const key = `${kind}:${look}:${size}`;
  if (!thumbnails.has(key)) thumbnails.set(key, drawThumbnail(kind, look, size));
  return thumbnails.get(key);
}

function drawThumbnail(kind, look, size) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(3, window.devicePixelRatio || 1) * (size / 64);
  canvas.width = canvas.height = Math.round(64 * scale);
  canvas.style.width = canvas.style.height = `${size}px`;
  const c = canvas.getContext('2d');
  c.scale(scale, scale);
  const kit = {
    shadow(ctx, height, alpha, blur) {
      ctx.shadowColor = `rgba(30,14,4,${alpha})`;
      ctx.shadowOffsetX = ctx.shadowOffsetY = height * 0.3 * scale;
      ctx.shadowBlur = blur * 0.5 * scale;
    },
    noShadow(ctx) { ctx.shadowColor = 'transparent'; },
  };
  // A patch of felt, so pale trails show up.
  c.fillStyle = '#3f8f55';
  c.beginPath();
  roundedRect(c, 0, 0, 64, 64, 12);
  c.fill();
  c.clip();
  if (kind === 'ball') {
    c.translate(32, 31);
    kit.shadow(c, 8, 0.45, 12);
    c.fillStyle = '#777';
    c.beginPath();
    c.arc(0, 0, 21, 0, TAU);
    c.fill();
    kit.noShadow(c);
    // Its own sprite: phones may copy it late, after a shared one had moved on to the next ball.
    paintBall(c, look, 22, LAMP, POSE, createSprite());
  } else if (kind === 'trail') {
    const { life, drops } = TRAILS[look];
    const points = Array.from({ length: 24 }, (_, i) => {
      const u = i / 23;
      return { x: 6 + u * 42, y: 48 - u * 26 - Math.sin(u * 3.1) * 7, t: u * life, heat: 1 };
    });
    paintTrail(c, look, points, life);
    if (drops) points.forEach((p, i) => {
      if (i % 2) return;
      c.fillStyle = drops.colours[(i / 2) % drops.colours.length];
      c.beginPath();
      c.arc(p.x + Math.sin(i * 7) * 6, p.y + Math.cos(i * 5) * 7, drops.size * 0.8, 0, TAU);
      c.fill();
    });
    c.translate(48, 22);
    paintBall(c, 'classic', 9, LAMP, POSE);
  } else {
    c.translate(46, 20);
    c.scale(0.62, 0.62);
    c.rotate(0.25);
    paintClub(c, look, kit);
  }
  return canvas;
}

// Canvas drawing, on two stacked canvases. The board never changes during a level,
// so it is painted once; each frame redraws only the few things that move.
import { AIM, BOARD, PHYS } from './config.js';
import { buildOutline, courseIslands } from './physics.js';
import { paintSpaceMarkings, drawPortals, drawPlanetPull, SPACE_PIECES } from './scenery-space.js';
import { paintDecor, paintMarkings, drawMovingDecor } from './scenery.js';

const LIGHT = { x: -0.62, y: -0.78 }; // direction towards the lamp, in screen space
const { w: W, h: H, frame: F } = BOARD;
const RING = 25; // power ring around the ball

/** Small seeded generator, so wood grain is identical on every repaint. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundedRect(c, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

/** Fills the current clip area with wood grain running along the longer side. */
function grain(c, x, y, w, h, colour, dark, seed) {
  const rnd = seeded(seed);
  const wide = w >= h;
  const long = wide ? w : h;
  const short = wide ? h : w;
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
  c.strokeStyle = dark;
  for (let v = 0; v < short; v += 1.5 + rnd() * 4) {
    c.globalAlpha = 0.07 + rnd() * 0.2;
    c.lineWidth = 0.5 + rnd() * 1.3;
    const phase = rnd() * 6.28;
    const sway = 0.6 + rnd() * 1.8;
    c.beginPath();
    for (let u = 0; u <= long + 20; u += 20) {
      const o = v + Math.sin(u * 0.011 + phase) * sway;
      if (wide) c.lineTo(x + u, y + o); else c.lineTo(x + o, y + u);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
}

export function createRenderer(canvas, stage) {
  const ctx = canvas.getContext('2d');
  const board = document.createElement('canvas');
  board.id = 'board';
  canvas.before(board);
  let level = null;
  let outline = null;
  let view = null;
  let noise = null;

  // ---- view ---------------------------------------------------------------

  function layout() {
    const box = stage.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const turned = window.innerHeight > window.innerWidth;
    const bw = W + F * 2 + 12;
    const bh = H + F * 2 + 12;
    const scale = Math.max(0.05, Math.min(box.width / (turned ? bh : bw), box.height / (turned ? bw : bh)));
    view = {
      dpr, scale, px: scale * dpr,
      angle: turned ? -Math.PI / 2 : 0,
      cx: (box.left + box.width / 2) * dpr,
      cy: (box.top + box.height / 2) * dpr,
    };
    for (const c of [canvas, board]) {
      c.width = Math.round(window.innerWidth * dpr);
      c.height = Math.round(window.innerHeight * dpr);
    }
    if (level) paintBoard();
  }

  /** Board units on, with the origin at the felt's top-left corner. */
  function useBoard(c, shakeX = 0, shakeY = 0) {
    c.setTransform(1, 0, 0, 1, view.cx + shakeX * view.px, view.cy + shakeY * view.px);
    c.rotate(view.angle);
    c.scale(view.px, view.px);
    c.translate(-W / 2, -H / 2);
  }

  /** Converts a screen direction to a board direction. */
  function unturn(x, y) {
    const cos = Math.cos(-view.angle);
    const sin = Math.sin(-view.angle);
    return { x: x * cos - y * sin, y: x * sin + y * cos };
  }

  /** Canvas shadows ignore transforms, which keeps the lamp fixed when the board turns. */
  function shadow(c, height, alpha = 0.4, blur = height * 1.1) {
    c.shadowColor = `rgba(30,14,4,${alpha})`;
    c.shadowOffsetX = -LIGHT.x * height * view.px;
    c.shadowOffsetY = -LIGHT.y * height * view.px;
    c.shadowBlur = blur * view.px;
  }
  const noShadow = (c) => { c.shadowColor = 'transparent'; };

  /** Edge stroke that is bright towards the lamp and dark away from it. */
  function bevel(c, x, y, w, h, width = 2, strength = 1) {
    const l = unturn(LIGHT.x, LIGHT.y);
    const reach = (Math.abs(l.x) * w + Math.abs(l.y) * h) / 2;
    const mx = x + w / 2;
    const my = y + h / 2;
    const g = c.createLinearGradient(mx + l.x * reach, my + l.y * reach, mx - l.x * reach, my - l.y * reach);
    g.addColorStop(0, `rgba(255,248,228,${0.75 * strength})`);
    g.addColorStop(0.45, 'rgba(255,248,228,0.1)');
    g.addColorStop(0.55, 'rgba(60,28,8,0.08)');
    g.addColorStop(1, `rgba(60,28,8,${0.55 * strength})`);
    c.strokeStyle = g;
    c.lineWidth = width;
    c.stroke();
  }

  // ---- static layers ------------------------------------------------------

  /** Walls that meet the frame are drawn slightly longer so no gap shows. */
  function wallBox(o) {
    if (o.angle || o.type === 'gate') return o;
    const l = o.x <= 0 ? 10 : 0;
    const t = o.y <= 0 ? 10 : 0;
    const r = o.x + o.w >= W ? 10 : 0;
    const b = o.y + o.h >= H ? 10 : 0;
    return { x: o.x - l, y: o.y - t, w: o.w + l + r, h: o.h + t + b };
  }

  function placeBox(c, o, draw) {
    c.save();
    c.translate(o.x + o.w / 2, o.y + o.h / 2);
    if (o.angle) c.rotate((o.angle * Math.PI) / 180);
    draw(-o.w / 2, -o.h / 2, o.w, o.h);
    c.restore();
  }

  function outlinePath(c) {
    c.beginPath();
    for (const island of outline) {
      island.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.closePath();
    }
  }

  function bumperPath(c, o) {
    c.beginPath();
    c.moveTo(o.x1, o.y1);
    c.lineTo(o.x2, o.y2);
  }

  function noisePattern(c) {
    if (!noise) {
      noise = document.createElement('canvas');
      noise.width = noise.height = 160;
      const n = noise.getContext('2d');
      const image = n.createImageData(160, 160);
      const rnd = seeded(7);
      for (let i = 0; i < image.data.length; i += 4) {
        const light = rnd() > 0.5 ? 255 : 0;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = light;
        image.data[i + 3] = rnd() * 15;
      }
      n.putImageData(image, 0, 0);
    }
    return c.createPattern(noise, 'repeat');
  }

  function paintFelt(c) {
    const t = level.world.theme;
    const { obstacles, cup } = level;

    // Table planks fill the whole window.
    c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    const sw = board.width / view.dpr;
    const sh = board.height / view.dpr;
    for (let y = 0, i = 0; y < sh; y += 118, i++) {
      c.save();
      c.beginPath();
      c.rect(0, y, sw, 118);
      c.clip();
      grain(c, 0, y, Math.max(sw, 119), 118, t.table, t.tableDark ?? '#1d0e06', 40 + i);
      c.fillStyle = 'rgba(15,6,2,0.5)';
      c.fillRect(0, y, sw, 1.5);
      c.restore();
    }
    const glow = c.createRadialGradient(sw * 0.42, sh * 0.35, 0, sw / 2, sh / 2, Math.hypot(sw, sh) * 0.6);
    glow.addColorStop(0, t.glow ?? 'rgba(255,196,120,0.17)');
    glow.addColorStop(1, 'rgba(10,3,0,0.42)');
    c.fillStyle = glow;
    c.fillRect(0, 0, sw, sh);

    useBoard(c);
    shadow(c, 16, 0.65, 30);
    c.fillStyle = c.strokeStyle = t.woodDark;
    c.lineJoin = 'round';
    c.lineWidth = F * 2;
    outlinePath(c);
    c.stroke();
    c.fill();
    noShadow(c);

    // Felt, clipped so shadows stay on the playfield.
    c.save();
    outlinePath(c);
    c.clip();
    const felt = c.createRadialGradient(W * 0.42, H * 0.38, 60, W / 2, H / 2, W * 0.62);
    felt.addColorStop(0, t.felt);
    felt.addColorStop(1, t.feltDark);
    c.fillStyle = felt;
    c.fillRect(0, 0, W, H);
    (t.space ? paintSpaceMarkings : paintMarkings)(c, level, -view.angle);
    c.fillStyle = noisePattern(c);
    c.fillRect(0, 0, W, H);

    for (const o of obstacles) {
      if (o.type !== 'sand') continue;
      const r = o.radius ?? 60;
      c.fillStyle = t.sand;
      c.beginPath();
      roundedRect(c, o.x, o.y, o.w, o.h, r);
      c.fill();
      c.save();
      c.clip();
      const rnd = seeded(o.x * 31 + o.y);
      for (let i = 0; i < (o.w * o.h) / 60; i++) {
        c.fillStyle = rnd() > 0.45 ? 'rgba(150,104,44,0.28)' : 'rgba(255,250,228,0.55)';
        c.fillRect(o.x + rnd() * o.w, o.y + rnd() * o.h, 1.6, 1.6);
      }
      // A ring drawn outside the patch throws its shadow in, so the sand looks sunken.
      shadow(c, 5, 0.5, 9);
      c.fillStyle = '#000';
      c.beginPath();
      c.rect(o.x - 60, o.y - 60, o.w + 120, o.h + 120);
      roundedRect(c, o.x, o.y, o.w, o.h, r);
      c.fill('evenodd');
      c.restore();
      c.strokeStyle = t.space ? 'rgba(12,14,48,0.6)' : 'rgba(28,84,46,0.6)';
      c.lineWidth = 2.5;
      c.beginPath();
      roundedRect(c, o.x, o.y, o.w, o.h, r);
      c.stroke();
    }

    // Slots the gates slide along.
    for (const o of obstacles) {
      if (o.type !== 'gate') continue;
      const mx = o.x + o.w / 2;
      const my = o.y + o.h / 2;
      const len = Math.hypot(o.dx, o.dy) || 1;
      const half = (Math.abs(o.dx) * o.w + Math.abs(o.dy) * o.h) / len / 2 - 8;
      const ux = o.dx / len;
      const uy = o.dy / len;
      c.lineCap = 'round';
      for (const [style, width] of [['rgba(255,255,255,0.18)', 8], ['rgba(14,48,26,0.75)', 5]]) {
        c.strokeStyle = style;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(mx - ux * half, my - uy * half);
        c.lineTo(mx + ux * (len + half), my + uy * (len + half));
        c.stroke();
      }
    }

    // Shadows of everything that stands on the felt.
    shadow(c, 8, 0.48);
    c.fillStyle = '#000';
    for (const o of obstacles) {
      if (o.type !== 'wall') continue;
      placeBox(c, wallBox(o), (x, y, w, h) => { c.beginPath(); roundedRect(c, x, y, w, h, 5); c.fill(); });
    }
    c.strokeStyle = '#000';
    c.lineCap = 'round';
    for (const o of obstacles) {
      if (o.type !== 'bumper') continue;
      c.lineWidth = o.thickness ?? 24;
      bumperPath(c, o);
      c.stroke();
    }
    shadow(c, 11, 0.5);
    outlinePath(c);
    c.rect(-W, -H, W * 3, H * 3);
    c.fill('evenodd');
    noShadow(c);

    // Cup.
    const R = PHYS.cupR;
    const l = unturn(LIGHT.x, LIGHT.y);
    c.fillStyle = 'rgba(255,255,255,0.8)';
    c.beginPath();
    c.arc(cup.x, cup.y, R + 2.5, 0, 7);
    c.fill();
    const hole = c.createRadialGradient(cup.x - l.x * 7, cup.y - l.y * 7, 2, cup.x, cup.y, R);
    hole.addColorStop(0, '#37443a');
    hole.addColorStop(1, '#0d150f');
    c.fillStyle = hole;
    c.beginPath();
    c.arc(cup.x, cup.y, R, 0, 7);
    c.fill();
    c.restore();
  }

  function paintWood(c) {
    const t = level.world.theme;
    useBoard(c);
    level.obstacles.forEach((o, i) => {
      if (o.type === 'wall') {
        placeBox(c, wallBox(o), (x, y, w, h) => {
          c.beginPath();
          roundedRect(c, x, y, w, h, 5);
          c.save();
          c.clip();
          grain(c, x, y, w, h, t.wood, t.woodDark, i * 17 + 5);
          c.beginPath();
          roundedRect(c, x + 1, y + 1, w - 2, h - 2, 5);
          bevel(c, x, y, w, h, 3);
          c.restore();
        });
      } else if (o.type === 'bumper') {
        const width = o.thickness ?? 24;
        const l = unturn(LIGHT.x, LIGHT.y);
        c.lineCap = 'round';
        for (const [style, lw, shift] of [
          ['rgba(80,16,10,1)', width, 0], [t.rubber, width - 3, 0.8],
          ['rgba(255,214,200,0.55)', width * 0.2, width * 0.22],
        ]) {
          c.save();
          c.translate(l.x * shift, l.y * shift);
          c.strokeStyle = style;
          c.lineWidth = lw;
          bumperPath(c, o);
          c.stroke();
          c.restore();
        }
        for (const [x, y] of [[o.x1, o.y1], [o.x2, o.y2]]) {
          c.fillStyle = '#e9c88f';
          c.beginPath();
          c.arc(x, y, width * 0.17, 0, 7);
          c.fill();
        }
      }
    });

    paintRim(c);
  }

  /** One mitred plank per side of an island. */
  function rimPlanks(c, { points, corner = 0 }, t) {
    const raw = points.map(([x, y]) => ({ x, y }));
    const fillet = corner * 0.6;
    const n = raw.length;
    // Mitre direction at every corner; the points run clockwise.
    const mitre = raw.map((p, i) => {
      const a = raw[(i + n - 1) % n];
      const b = raw[(i + 1) % n];
      const la = Math.hypot(p.x - a.x, p.y - a.y);
      const lb = Math.hypot(b.x - p.x, b.y - p.y);
      const n1 = { x: (p.y - a.y) / la, y: -(p.x - a.x) / la };
      const n2 = { x: (b.y - p.y) / lb, y: -(b.x - p.x) / lb };
      const k = 1 + n1.x * n2.x + n1.y * n2.y;
      return { x: (n1.x + n2.x) / k, y: (n1.y + n2.y) / k };
    });
    raw.forEach((p, i) => {
      const q = raw[(i + 1) % n];
      const m = mitre[i];
      const k = mitre[(i + 1) % n];
      const out = F + fillet;
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      c.save();
      c.beginPath();
      c.moveTo(p.x + m.x * out, p.y + m.y * out);
      c.lineTo(q.x + k.x * out, q.y + k.y * out);
      c.lineTo(q.x - k.x * fillet, q.y - k.y * fillet);
      c.lineTo(p.x - m.x * fillet, p.y - m.y * fillet);
      c.closePath();
      c.clip();
      c.save();
      c.translate(p.x, p.y);
      c.rotate(Math.atan2(q.y - p.y, q.x - p.x));
      grain(c, -out * 2, -out - 4, len + out * 4, out + fillet + 8, t.wood, t.woodDark, 90 + i);
      c.restore();
      c.strokeStyle = 'rgba(70,34,10,0.45)';
      c.lineWidth = 1.5;
      c.stroke();
      c.restore();
    });
  }

  /** The wooden rim: planks cut down to a band around the outline. */
  function paintRim(target) {
    const t = level.world.theme;
    const layer = document.createElement('canvas');
    layer.width = board.width;
    layer.height = board.height;
    const c = layer.getContext('2d');
    useBoard(c);
    courseIslands(level).forEach((island) => rimPlanks(c, island, t));
    // Keep only the band around the outline.
    c.lineJoin = 'round';
    c.globalCompositeOperation = 'destination-in';
    outlinePath(c);
    c.lineWidth = F * 2;
    c.stroke();
    c.globalCompositeOperation = 'destination-out';
    c.fill();
    c.globalCompositeOperation = 'source-atop';
    // Rounded outer and inner edges, lit from the lamp.
    const l = unturn(LIGHT.x, LIGHT.y);
    for (const [shift, colour] of [[-2.5, 'rgba(60,28,8,0.5)'], [2.5, 'rgba(255,248,228,0.7)']]) {
      const edge = document.createElement('canvas');
      edge.width = board.width;
      edge.height = board.height;
      const e = edge.getContext('2d');
      useBoard(e);
      e.fillStyle = e.strokeStyle = colour;
      e.fillRect(-W, -H, W * 3, H * 3);
      e.globalCompositeOperation = 'destination-out';
      e.translate(-l.x * shift, -l.y * shift);
      e.lineJoin = 'round';
      e.strokeStyle = '#000';
      e.lineWidth = F * 2;
      outlinePath(e);
      e.stroke();
      e.fill();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(edge, 0, 0);
      useBoard(c);
    }
    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.drawImage(layer, 0, 0);
    target.restore();
    target.strokeStyle = 'rgba(60,28,8,0.6)';
    target.lineWidth = 2;
    outlinePath(target);
    target.stroke();
  }

  const decorKit = () => ({ shadow, noShadow, turn: -view.angle, light: unturn(LIGHT.x, LIGHT.y) });

  function paintBoard() {
    const c = board.getContext('2d');
    paintFelt(c);
    paintWood(c);
    // Props beside the board would sit under the controls on phones.
    const beside = !view.angle && window.innerHeight > 500;
    const pieces = level.decor.filter((d) => beside || (d.x > -F && d.x < W + F));
    const planets = level.obstacles.filter((o) => o.type === 'planet');
    paintDecor(c, [...pieces, ...planets], decorKit(), SPACE_PIECES);
  }

  // ---- moving things ------------------------------------------------------

  function drawGates(sim) {
    if (!sim.gates.length) return;
    const t = level.world.theme;
    // Gates slide into the rim and walls, so only let them paint on open felt.
    ctx.save();
    outlinePath(ctx);
    ctx.clip();
    for (const o of level.obstacles) {
      if (o.type !== 'wall') continue;
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      placeBox(ctx, o, (x, y, w, h) => roundedRect(ctx, x, y, w, h, 5));
      ctx.clip('evenodd');
    }
    for (const g of sim.gates) {
      const o = g.solid.source;
      ctx.save();
      ctx.translate(g.ox, g.oy);
      placeBox(ctx, o, (x, y, w, h) => {
        ctx.beginPath();
        roundedRect(ctx, x, y, w, h, 5);
        shadow(ctx, 8, 0.45);
        ctx.fillStyle = t.gate;
        ctx.fill();
        noShadow(ctx);
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(255,246,224,0.9)';
        const vertical = h > w;
        const long = vertical ? h : w;
        for (const at of [0.12, 0.88]) {
          if (vertical) ctx.fillRect(x, y + long * at - 5, w, 10); else ctx.fillRect(x + long * at - 5, y, 10, h);
        }
        ctx.restore();
        ctx.beginPath();
        roundedRect(ctx, x + 1, y + 1, w - 2, h - 2, 5);
        bevel(ctx, x, y, w, h, 2.5, 0.9);
      });
      ctx.restore();
    }
    ctx.restore();
  }

  /** One tapered ribbon, so overlapping pieces never show as beads. */
  function drawTrail(fx) {
    const pts = fx.trail;
    const heat = Math.max(0, ...pts.map((p) => p.heat));
    if (pts.length < 3 || heat <= 0) return;
    const left = [];
    const right = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const half = PHYS.ballR * 0.85 * Math.max(0, 1 - (fx.trailNow - pts[i].t) / 0.2);
      const nx = (-(b.y - a.y) / len) * half;
      const ny = ((b.x - a.x) / len) * half;
      left.push([pts[i].x + nx, pts[i].y + ny]);
      right.push([pts[i].x - nx, pts[i].y - ny]);
    }
    const head = pts[pts.length - 1];
    const fade = ctx.createLinearGradient(pts[0].x, pts[0].y, head.x, head.y);
    fade.addColorStop(0, 'rgba(255,252,236,0)');
    fade.addColorStop(1, `rgba(255,252,236,${0.45 * heat})`);
    ctx.fillStyle = fade;
    ctx.beginPath();
    for (const [x, y] of left) ctx.lineTo(x, y);
    for (const [x, y] of right.reverse()) ctx.lineTo(x, y);
    ctx.fill();
  }

  function drawBall(x, y, scale, shape, fx, shade = 0) {
    const r = PHYS.ballR * scale;
    const l = unturn(LIGHT.x, LIGHT.y);
    if (!shade) {
      const sx = x - l.x * 6;
      const sy = y - l.y * 6;
      const soft = ctx.createRadialGradient(sx, sy, r * 0.35, sx, sy, r * 1.35);
      soft.addColorStop(0, 'rgba(12,34,18,0.55)');
      soft.addColorStop(1, 'rgba(12,34,18,0)');
      ctx.fillStyle = soft;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.35, 0, 7);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(shape.angle);
    ctx.scale(shape.along, shape.across);
    ctx.rotate(-shape.angle);
    const body = ctx.createRadialGradient(l.x * r * 0.4, l.y * r * 0.4, r * 0.1, 0, 0, r);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.6, '#f5efe2');
    body.addColorStop(1, '#bfb49d');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 7);
    ctx.fill();
    for (const p of fx.dimples) {
      if (p.z < 0.15) continue;
      ctx.fillStyle = `rgba(120,104,80,${0.34 * p.z})`;
      ctx.beginPath();
      ctx.arc(p.x * r * 0.92, p.y * r * 0.92, r * 0.12, 0, 7);
      ctx.fill();
    }
    if (shade) {
      ctx.fillStyle = `rgba(10,20,13,${shade})`;
      ctx.beginPath();
      ctx.arc(0, 0, r + 0.5, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFlag(sim, clock) {
    const { cup, ball } = sim;
    const near = Math.hypot(ball.x - cup.x, ball.y - cup.y);
    const alpha = sim.sunk ? 0 : Math.max(0.12, Math.min(1, (near - 45) / 70));
    if (!alpha) return;
    ctx.save();
    ctx.translate(cup.x, cup.y);
    ctx.rotate(-view.angle); // the flag stays upright when the board turns
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(12,34,18,0.35)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(34, 26);
    ctx.stroke();
    ctx.strokeStyle = '#fff8e6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(9, -52);
    ctx.stroke();
    const flap = Math.sin(clock * 3) * 2.5;
    ctx.fillStyle = level.world.theme.rubber;
    ctx.beginPath();
    ctx.moveTo(9, -53);
    ctx.quadraticCurveTo(24, -52 + flap, 37, -42 + flap);
    ctx.quadraticCurveTo(22, -38 - flap, 6.200, -33);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const powerColour = (p) => `hsl(${50 - p * 44} 95% ${66 - p * 8}%)`;

  function drawAim(sim, aim) {
    const { x, y } = sim.ball;
    const colour = powerColour(aim.power);
    aim.preview.forEach((d, i) => {
      if (Math.hypot(d.x - x, d.y - y) < PHYS.ballR + 6) return;
      const fade = 1 - i / aim.preview.length;
      ctx.fillStyle = `rgba(255,253,242,${0.45 + fade * 0.5})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 2.3 + fade * 1.5, 0, 7);
      ctx.fill();
    });
    // Power ring: fills both ways from the club side towards the target.
    const back = Math.atan2(-aim.dy, -aim.dx);
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(12,40,22,0.4)';
    ctx.beginPath();
    ctx.arc(x, y, RING, 0, 7);
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, RING, back - Math.PI * aim.power, back + Math.PI * aim.power);
    ctx.stroke();
  }

  /** Top-down putter. `gap` is the space between the club face and the ball. */
  function drawClub(x, y, dx, dy, gap, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.translate(-PHYS.ballR - gap, 0);
    // Shaft, rising towards the player and so casting a longer shadow.
    ctx.lineCap = 'round';
    shadow(ctx, 14, 0.35, 8);
    ctx.strokeStyle = '#d5d9dc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-7, 13);
    ctx.lineTo(-34, 98);
    ctx.stroke();
    ctx.strokeStyle = '#2b2320';
    ctx.lineWidth = 8.500;
    ctx.beginPath();
    ctx.moveTo(-34, 98);
    ctx.lineTo(-51, 150);
    ctx.stroke();
    // Head.
    shadow(ctx, 5, 0.45, 6);
    const steel = ctx.createLinearGradient(-14, 0, 0, 0);
    steel.addColorStop(0, '#8d9498');
    steel.addColorStop(0.7, '#e9edef');
    steel.addColorStop(1, '#ffffff');
    ctx.fillStyle = steel;
    ctx.beginPath();
    roundedRect(ctx, -14, -20, 14, 40, 4);
    ctx.fill();
    noShadow(ctx);
    ctx.fillStyle = '#d8503f';
    ctx.fillRect(-12, -1.3, 11, 2.600);
    ctx.restore();
  }

  // Even the softest shot starts with the club clear of the power ring.
  const pullGap = (power) => RING - PHYS.ballR + 8 + power * 78;

  function clubGap(club) {
    if (!club.struck) {
      const u = Math.min(1, club.age / AIM.swingTime);
      return pullGap(club.power) * (1 - u * u);
    }
    const u = Math.min(1, (club.age - AIM.swingTime) / 0.3);
    return -(14 + club.power * 26) * (1 - (1 - u) ** 3);
  }

  /** Shown on the ball once a pulled-back shot is returned to where the drag began. */
  function drawCancel({ x, y }) {
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(225,228,222,0.8)';
    ctx.beginPath();
    ctx.arc(x, y, RING, 0, 7);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-view.angle);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#5b3a26';
    ctx.beginPath();
    for (const s of [-1, 1]) { ctx.moveTo(-4.5, -4.5 * s); ctx.lineTo(4.5, 4.5 * s); }
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles(fx) {
    for (const p of fx.particles) {
      ctx.globalAlpha = Math.min(1, (1 - p.age / p.life) * 2);
      ctx.fillStyle = p.colour;
      if (p.confetti) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillRect(-p.size / 2, -p.size, p.size, p.size * 2 * Math.abs(Math.cos(p.angle * 1.7)) + 1);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, 7);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function draw({ sim, fx, aim, club, sinking, cancelling, clock }) {
    const { ball, cup } = sim;
    const sx = fx.shakeX;
    const sy = fx.shakeY;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const shaking = Math.abs(sx) + Math.abs(sy) > 0.05;
    const shift = shaking ? `translate(${sx * view.scale}px, ${sy * view.scale}px)` : '';
    if (board.style.transform !== shift) board.style.transform = shift;
    useBoard(ctx, sx, sy);

    if (sinking) {
      // Drops in with its last bit of speed, held inside the hole.
      const u = Math.min(1, sinking.age / 0.26);
      const ease = 1 - (1 - u) ** 2;
      const shape = { angle: 0, along: 1, across: 1 };
      ctx.save();
      ctx.beginPath();
      ctx.arc(cup.x, cup.y, PHYS.cupR + (1 - u) * PHYS.ballR, 0, 7);
      ctx.clip();
      const swing = Math.sin(u * Math.PI) * 0.018;
      drawBall(
        sinking.x + (cup.x - sinking.x) * ease + sinking.vx * swing,
        sinking.y + (cup.y - sinking.y) * ease + sinking.vy * swing,
        1 - ease * 0.24, shape, fx, 0.02 + ease * 0.38,
      );
      ctx.restore();
    }

    drawPlanetPull(ctx, sim.planets, clock);
    drawPortals(ctx, sim.portals, clock, decorKit());
    drawTrail(fx);
    drawGates(sim);
    drawMovingDecor(ctx, level, sim.gates[0]?.clock ?? clock, decorKit());
    if (aim) drawAim(sim, aim);
    if (!sinking) drawBall(ball.x, ball.y, sim.overCup ? 1.1 : 1, fx.ballShape(ball), fx);
    if (cancelling) drawCancel(ball);
    drawFlag(sim, clock);
    if (aim) drawClub(ball.x, ball.y, aim.dx, aim.dy, pullGap(aim.power), 1);
    if (club) {
      const at = club.from ??= { x: ball.x, y: ball.y };
      const fade = club.struck ? 1 - Math.min(1, (club.age - AIM.swingTime) / 0.3) : 1;
      drawClub(at.x, at.y, club.dx, club.dy, clubGap(club), fade);
    }
    drawParticles(fx);
  }

  const api = {
    draw,
    setLevel(next) { level = next; outline = buildOutline(level); paintBoard(); },
    /** Finger travel for a full-power shot, in CSS pixels. */
    get fullPullPx() { return Math.max(110, Math.min(200, Math.min(window.innerWidth, window.innerHeight) * 0.34)); },
    get fullPull() { return api.fullPullPx / view.scale; },
    toBoardVector(x, y) {
      const v = unturn(x, y);
      return { x: v.x / view.scale, y: v.y / view.scale };
    },
  };

  layout();
  // Covers window resizes, rotation, and HUD rows changing height.
  new ResizeObserver(layout).observe(stage);
  window.addEventListener('resize', layout);
  return api;
}

// World 3, the toy workshop: cutting mat, ruler rims, conveyor belts, buttons and tools.
import { PHYS } from './config.js';
import { isPressed } from './physics.js';
import { paintTee } from './scenery.js';

const TAU = Math.PI * 2;

function disc(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
}

function box(c, x, y, w, h, r = 0) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function place(c, d, draw) {
  c.save();
  c.translate(d.x, d.y);
  c.rotate(((d.angle ?? 0) * TAU) / 360);
  c.scale(d.scale ?? 1, d.scale ?? 1);
  draw();
  c.restore();
}

/** Light from the lamp across a round or boxy metal part of radius r. */
function shine(c, light, r, strength = 1) {
  const g = c.createLinearGradient(light.x * r, light.y * r, -light.x * r, -light.y * r);
  g.addColorStop(0, `rgba(255,252,235,${0.6 * strength})`);
  g.addColorStop(0.5, 'rgba(255,252,235,0)');
  g.addColorStop(1, `rgba(20,20,40,${0.4 * strength})`);
  c.fillStyle = g;
  c.fill();
}

// ---- painted on the mat ---------------------------------------------------

export function paintWorkshopMarkings(c, level, turn) {
  // Cutting-mat grid.
  for (const [gap, alpha, width] of [[30, 0.13, 1], [150, 0.34, 1.8]]) {
    c.strokeStyle = `rgba(214,255,244,${alpha})`;
    c.lineWidth = width;
    c.beginPath();
    for (let x = 0; x <= 960; x += gap) { c.moveTo(x, 0); c.lineTo(x, 540); }
    for (let y = 0; y <= 540; y += gap) { c.moveTo(0, y); c.lineTo(960, y); }
    c.stroke();
  }
  // Cutting guide around the cup.
  const { x, y } = level.cup;
  c.fillStyle = 'rgba(255,214,92,0.2)';
  disc(c, x, y, 62);
  c.fill();
  c.strokeStyle = 'rgba(255,222,120,0.9)';
  c.lineWidth = 3;
  c.setLineDash([11, 8.500]);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    c.moveTo(x + Math.cos(a) * 52, y + Math.sin(a) * 52);
    c.lineTo(x + Math.cos(a) * 72, y + Math.sin(a) * 72);
  }
  c.stroke();
  // Each button's wire runs to the door it opens.
  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const o of level.obstacles) {
    if (!o.wire) continue;
    for (const [colour, width] of [['rgba(8,34,40,0.6)', 9], [o.colour, 4.500]]) {
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(o.x, o.y);
      for (const [px, py] of o.wire) c.lineTo(px, py);
      c.stroke();
    }
  }
  for (const o of level.obstacles) if (o.type === 'belt') paintBelt(c, o);
  paintTee(c, level, turn);
}

/** The belt's bed: dark rubber between two steel rails. The arrows move, so they are drawn live. */
function paintBelt(c, o) {
  const along = o.heading % 180 === 0;
  c.fillStyle = '#2b2f3a';
  c.fillRect(o.x, o.y, o.w, o.h);
  c.fillStyle = 'rgba(255,255,255,0.045)';
  if (along) for (let x = o.x; x < o.x + o.w; x += 12) c.fillRect(x, o.y, 5, o.h);
  else for (let y = o.y; y < o.y + o.h; y += 12) c.fillRect(o.x, y, o.w, 5);
  for (const far of [0, 1]) {
    const [x, y, w, h] = along ? [o.x, o.y + far * (o.h - 5), o.w, 5] : [o.x + far * (o.w - 5), o.y, 5, o.h];
    c.fillStyle = '#aeb6c2';
    c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(255,255,255,0.45)';
    if (along) c.fillRect(x, y, w, 1.500); else c.fillRect(x, y, 1.500, h);
  }
  // Rollers at both ends.
  for (const far of [0, 1]) {
    const [x, y, w, h] = along ? [o.x + far * (o.w - 9), o.y, 9, o.h] : [o.x, o.y + far * (o.h - 9), o.w, 9];
    const g = along ? c.createLinearGradient(x, 0, x + w, 0) : c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#6d7683');
    g.addColorStop(0.4, '#e4e9ef');
    g.addColorStop(1, '#6d7683');
    c.fillStyle = g;
    c.fillRect(x, y, w, h);
  }
}

/** Tick marks along the rim, so it reads as a folding ruler. Call with the rim as the only thing drawn. */
export function paintRulerTicks(c, islands) {
  c.strokeStyle = 'rgba(66,36,6,0.75)';
  c.lineCap = 'butt';
  for (const points of islands) {
    let left = 0;
    let n = 0;
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (!len) return;
      const ux = (q.x - p.x) / len;
      const uy = (q.y - p.y) / len;
      for (; left < len; left += 10, n++) {
        const reach = n % 10 === 0 ? 21 : n % 5 === 0 ? 15 : 9;
        const x = p.x + ux * left;
        const y = p.y + uy * left;
        c.lineWidth = n % 5 === 0 ? 2 : 1.300;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + uy * reach, y - ux * reach);
        c.stroke();
      }
      left -= len;
    });
  }
}

// ---- moving parts ---------------------------------------------------------

/** Arrows riding each belt at exactly the speed the ball is carried. */
export function drawBelts(c, belts, clock) {
  const GAP = 46;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const o of belts) {
    const turned = o.heading % 180 !== 0;
    const length = turned ? o.h : o.w;
    const across = turned ? o.w : o.h;
    c.save();
    c.beginPath();
    c.rect(o.x + (turned ? 5 : 9), o.y + (turned ? 9 : 5), o.w - (turned ? 10 : 18), o.h - (turned ? 18 : 10));
    c.clip();
    c.translate(o.x + o.w / 2, o.y + o.h / 2);
    c.rotate((o.heading * TAU) / 360);
    c.strokeStyle = 'rgba(255,205,84,0.85)';
    c.lineWidth = 6;
    const rows = Math.max(1, Math.round(across / 75));
    c.beginPath();
    for (let row = 0; row < rows; row++) {
      const y = ((row + 0.5) / rows - 0.5) * across;
      for (let x = -length / 2 - GAP + ((clock * o.speed) % GAP); x < length / 2 + GAP; x += GAP) {
        c.moveTo(x - 7, y - 13);
        c.lineTo(x + 6, y);
        c.lineTo(x - 7, y + 13);
      }
    }
    c.stroke();
    c.restore();
  }
}

/** Big arcade buttons that sink into their collar once pressed. */
export function drawButtons(c, sim, clock, { shadow, noShadow, light }) {
  for (const o of sim.buttons) {
    const down = isPressed(sim, o);
    c.save();
    c.translate(o.x, o.y);
    if (!down) {
      c.strokeStyle = o.colour;
      c.lineWidth = 3;
      c.globalAlpha = 0.75 * (1 - ((clock * 0.8) % 1));
      disc(c, 0, 0, 25 + ((clock * 0.8) % 1) * 13);
      c.stroke();
      c.globalAlpha = 1;
    }
    shadow(c, 3, 0.45, 4);
    c.fillStyle = '#c9cfd8';
    disc(c, 0, 0, 24);
    c.fill();
    noShadow(c);
    shine(c, light, 24);
    c.fillStyle = '#20242d';
    disc(c, 0, 0, 18.500);
    c.fill();
    if (!down) shadow(c, 5, 0.55, 4);
    c.fillStyle = o.colour;
    disc(c, 0, 0, down ? 14.500 : 17);
    c.fill();
    noShadow(c);
    if (down) {
      c.fillStyle = 'rgba(20,10,30,0.4)';
      c.fill();
      c.strokeStyle = '#fff';
      c.lineWidth = 3.500;
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(-6, 0);
      c.lineTo(-1.500, 5);
      c.lineTo(7, -5);
      c.stroke();
    } else shine(c, light, 17);
    c.restore();
  }
}

/** Fills the current door shape with warning stripes in its button's colour. */
export function paintDoor(c, x, y, w, h, colour) {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(255,248,232,0.9)';
  const reach = Math.min(w, h);
  c.beginPath();
  if (w > h) {
    for (let u = x - reach; u < x + w; u += 26) { c.moveTo(u, y + h); c.lineTo(u + reach, y); c.lineTo(u + reach + 11, y); c.lineTo(u + 11, y + h); }
  } else {
    for (let u = y - reach; u < y + h; u += 26) { c.moveTo(x, u + reach); c.lineTo(x + w, u); c.lineTo(x + w, u + 11); c.lineTo(x, u + reach + 11); }
  }
  c.fill();
}

// ---- standing and lying about ---------------------------------------------

function screw(c, d, { shadow, noShadow, light }) {
  place(c, d, () => {
    shadow(c, 5, 0.5, 6);
    c.fillStyle = '#b9c0ca';
    c.beginPath();
    c.moveTo(0, -6);
    for (let x = 0; x < 44; x += 6) { c.lineTo(x + 2, -7); c.lineTo(x + 5, -4.500); }
    c.lineTo(54, 0);
    for (let x = 42; x >= 0; x -= 6) { c.lineTo(x + 5, 4.500); c.lineTo(x + 2, 7); }
    c.lineTo(0, 6);
    c.fill();
    box(c, -9, -13, 11, 26, 4);
    c.fill();
    noShadow(c);
    shine(c, light, 13);
    c.strokeStyle = 'rgba(40,46,60,0.45)';
    c.lineWidth = 1.500;
    c.beginPath();
    for (let x = 4; x < 44; x += 6) { c.moveTo(x, -6); c.lineTo(x + 3, 6); }
    c.stroke();
  });
}

function nut(c, d, { shadow, noShadow, light }) {
  place(c, d, () => {
    const r = d.r ?? 18;
    c.beginPath();
    for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i / 6) * TAU) * r, Math.sin((i / 6) * TAU) * r);
    c.closePath();
    c.moveTo(r * 0.5, 0);
    c.arc(0, 0, r * 0.5, 0, TAU, true);
    shadow(c, 5, 0.5, 6);
    c.fillStyle = d.colour ?? '#c3a25a';
    c.fill();
    noShadow(c);
    shine(c, light, r);
    c.strokeStyle = 'rgba(40,30,20,0.4)';
    c.lineWidth = 1.500;
    c.stroke();
  });
}

function wrench(c, d, { shadow, noShadow, light }) {
  place(c, d, () => {
    shadow(c, 6, 0.5, 8);
    c.fillStyle = '#b4bcc8';
    c.beginPath();
    c.moveTo(-62, -8);
    c.lineTo(48, -8);
    c.arc(66, 0, 21, Math.PI + 0.4, TAU - 0.35);
    c.lineTo(68, -7);
    c.lineTo(68, 7);
    c.lineTo(86, 8);
    c.arc(66, 0, 21, 0.35, Math.PI - 0.4);
    c.lineTo(-62, 8);
    c.arc(-66, 0, 17, 0.45, TAU - 0.45);
    c.closePath();
    c.moveTo(-58, 0);
    c.arc(-66, 0, 8, 0, TAU, true);
    c.fill();
    noShadow(c);
    shine(c, light, 40, 0.8);
    c.fillStyle = 'rgba(40,46,60,0.25)';
    box(c, -40, -3, 80, 6, 3);
    c.fill();
  });
}

/** Open tin of paint. */
function paint(c, d, { shadow, noShadow, light }) {
  place(c, d, () => {
    const r = d.r ?? 34;
    shadow(c, 14, 0.55, 13);
    c.fillStyle = '#c6ccd6';
    disc(c, 0, 0, r);
    c.fill();
    noShadow(c);
    shine(c, light, r);
    c.fillStyle = 'rgba(20,20,30,0.55)';
    disc(c, 0, 0, r * 0.84);
    c.fill();
    c.fillStyle = d.colour;
    disc(c, -light.x * 2, -light.y * 2, r * 0.78);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.beginPath();
    c.ellipse(light.x * r * 0.4, light.y * r * 0.4, r * 0.24, r * 0.11, Math.atan2(light.y, light.x) + 1.57, 0, TAU);
    c.fill();
    c.fillStyle = d.colour; // a drip over the lip
    c.beginPath();
    c.ellipse(r * 0.82, r * 0.3, r * 0.2, r * 0.13, 0.35, 0, TAU);
    c.fill();
  });
}

function brush(c, d, { shadow, noShadow }) {
  place(c, d, () => {
    shadow(c, 5, 0.5, 6);
    c.fillStyle = '#c9803f';
    c.beginPath();
    c.moveTo(-58, -3);
    c.quadraticCurveTo(-10, -9, 18, -5);
    c.lineTo(18, 5);
    c.quadraticCurveTo(-10, 9, -58, 3);
    c.fill();
    c.fillStyle = '#c9cfd8';
    c.fillRect(17, -7, 15, 14);
    c.fillStyle = d.colour;
    c.beginPath();
    c.moveTo(32, -7);
    c.quadraticCurveTo(48, -8, 60, 0);
    c.quadraticCurveTo(48, 8, 32, 7);
    c.fill();
    noShadow(c);
    c.fillStyle = 'rgba(255,255,255,0.3)';
    c.fillRect(-50, -3, 66, 2.500);
  });
}

/** Half-built toy car: painted body, two wheels on, two still to go. */
function toycar(c, d, { shadow, noShadow, light }) {
  place(c, d, () => {
    const wheel = (x, y) => {
      shadow(c, 4, 0.5, 4);
      c.fillStyle = '#262a33';
      box(c, x - 12, y - 6, 24, 12, 4);
      c.fill();
      noShadow(c);
    };
    c.fillStyle = '#9aa3b0';
    for (const x of [-26, 28]) c.fillRect(x - 2, -31, 4, 62); // bare axles
    wheel(-26, -29);
    wheel(28, 29);
    shadow(c, 9, 0.5, 9);
    c.fillStyle = d.colour;
    box(c, -50, -23, 100, 46, 15);
    c.fill();
    noShadow(c);
    shine(c, light, 40, 0.8);
    c.fillStyle = '#cdeef5';
    box(c, 6, -17, 15, 34, 5);
    c.fill();
    box(c, -36, -15, 9, 30, 4);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(-24, -4, 28, 8);
    c.fillStyle = '#ffe39a';
    for (const y of [-14, 14]) { disc(c, 45, y, 4); c.fill(); }
  });
}

function spring(c, d, { shadow, noShadow }) {
  place(c, d, () => {
    c.lineCap = 'round';
    shadow(c, 5, 0.5, 5);
    c.strokeStyle = '#d5dbe3';
    c.lineWidth = 3.500;
    c.beginPath();
    for (let i = 0; i <= 84; i++) c.lineTo(-36 + i * 0.86, Math.sin(i * 0.75) * 12);
    c.stroke();
    noShadow(c);
  });
}

export const WORKSHOP_PIECES = { screw, nut, wrench, paint, brush, toycar, spring };

// World 2, the space playroom: glow stars, planets, portals and bedroom toys.
import { PHYS } from './config.js';
import { paintTee } from './scenery.js';

const TAU = Math.PI * 2;

function disc(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
}

function starPath(c, x, y, r, angle = 0, points = 5, inner = 0.5) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = angle - TAU / 4 + (i / (points * 2)) * TAU;
    const k = i % 2 ? r * inner : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
}

// ---- painted on the felt --------------------------------------------------

export function paintSpaceMarkings(c, level, turn) {
  // Soft nebula clouds.
  for (const [x, y, r, colour] of [[150, 130, 260, '150,90,220'], [820, 420, 320, '60,130,235'], [640, 90, 230, '220,90,170']]) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${colour},0.34)`);
    g.addColorStop(1, `rgba(${colour},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Stitched stars, scattered evenly but never in rows.
  for (let i = 0; i < 95; i++) {
    const x = (i * 0.754877 % 1) * 960;
    const y = (i * 0.569840 % 1) * 540;
    c.fillStyle = `rgba(255,250,214,${0.25 + (i % 5) * 0.12})`;
    if (i % 9 === 0) { starPath(c, x, y, 6.5, i, 4, 0.32); c.fill(); } else { disc(c, x, y, 0.9 + (i % 3) * 0.5); c.fill(); }
  }
  // Orbit rings show how far each planet's pull reaches.
  c.lineWidth = 2;
  for (const p of level.obstacles) {
    if (p.type !== 'planet') continue;
    const g = c.createRadialGradient(p.x, p.y, p.r, p.x, p.y, p.reach);
    g.addColorStop(0, 'rgba(255,190,110,0.38)');
    g.addColorStop(1, 'rgba(255,190,110,0.03)');
    c.fillStyle = g;
    disc(c, p.x, p.y, p.reach);
    c.fill();
    c.setLineDash([3, 9]);
    c.strokeStyle = 'rgba(255,222,170,0.6)';
    c.stroke();
    c.setLineDash([]);
  }
  // Landing pad around the cup.
  const { x, y } = level.cup;
  c.fillStyle = 'rgba(120,240,215,0.16)';
  disc(c, x, y, 66);
  c.fill();
  c.strokeStyle = 'rgba(150,250,226,0.8)';
  c.lineWidth = 3;
  c.setLineDash([17.3, 17.3]);
  c.stroke();
  c.setLineDash([]);
  paintTee(c, level, turn);
}

// ---- moving parts ---------------------------------------------------------

/** Rings that shrink towards each planet, so the pull can be read at a glance. */
export function drawPlanetPull(c, planets, clock) {
  c.lineWidth = 2;
  for (const p of planets) {
    for (let i = 0; i < 2; i++) {
      const u = (clock * 0.3 + i / 2) % 1;
      c.strokeStyle = `rgba(255,222,170,${0.4 * Math.sin(u * Math.PI)})`;
      disc(c, p.x, p.y, p.reach + (p.r - p.reach) * u);
      c.stroke();
    }
  }
}

/** A toy hoop with a glowing whirl inside. Chevrons show the way in and the way out. */
export function drawPortals(c, portals, clock, { shadow, noShadow, light }) {
  const R = PHYS.portal.ring;
  for (const [index, pair] of portals.entries()) {
    for (const [end, side] of [[pair.a, -1], [pair.b, 1]]) {
      c.save();
      c.translate(end.x, end.y);
      const halo = c.createRadialGradient(0, 0, R * 0.8, 0, 0, R * 2);
      halo.addColorStop(0, pair.colour);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = 0.34 + Math.sin(clock * 3) * 0.07;
      c.fillStyle = halo;
      disc(c, 0, 0, R * 2);
      c.fill();
      c.globalAlpha = 1;

      c.fillStyle = '#120b38';
      disc(c, 0, 0, R);
      c.fill();
      c.strokeStyle = pair.colour;
      c.lineCap = 'round';
      for (let arm = 0; arm < 3; arm++) {
        c.beginPath();
        for (let k = 0; k <= 12; k++) {
          const a = (arm / 3) * TAU + k * 0.24 - clock * 2.6 * side;
          const r = (k / 12) * (R - 5);
          c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.lineWidth = 3;
        c.stroke();
      }

      // A shape per pair, so matching rings never depends on telling colours apart.
      c.fillStyle = '#fff';
      c.beginPath();
      if (index % 3 === 0) c.arc(0, 0, 5, 0, TAU);
      else if (index % 3 === 1) { c.moveTo(0, -7); c.lineTo(6.5, 5); c.lineTo(-6.5, 5); }
      else c.rect(-5, -5, 10, 10);
      c.fill();

      shadow(c, 4, 0.5, 5);
      c.strokeStyle = pair.colour;
      c.lineWidth = 7;
      disc(c, 0, 0, R);
      c.stroke();
      noShadow(c);
      const shine = c.createLinearGradient(light.x * R, light.y * R, -light.x * R, -light.y * R);
      shine.addColorStop(0, 'rgba(255,255,255,0.75)');
      shine.addColorStop(0.5, 'rgba(255,255,255,0)');
      shine.addColorStop(1, 'rgba(20,0,50,0.4)');
      c.strokeStyle = shine;
      c.stroke();

      c.rotate((end.heading * TAU) / 360);
      const drift = (clock * 0.8) % 1;
      c.strokeStyle = '#fff';
      c.lineWidth = 4;
      for (let i = 0; i < 2; i++) {
        const x = side * (R + 17 + i * 13);
        c.globalAlpha = 0.35 + 0.6 * Math.max(0, Math.cos((drift - (side < 0 ? 1 - i : i) / 2) * TAU));
        c.beginPath();
        c.moveTo(x - 4, -8);
        c.lineTo(x + 4, 0);
        c.lineTo(x - 4, 8);
        c.stroke();
      }
      c.restore();
    }
  }
}

// ---- standing pieces ------------------------------------------------------

function planet(c, p, { shadow, noShadow, light }) {
  c.save();
  c.translate(p.x, p.y);
  shadow(c, 14, 0.6, 14);
  c.fillStyle = p.colour;
  disc(c, 0, 0, p.r);
  c.fill();
  noShadow(c);
  c.save();
  c.clip();
  c.rotate(-0.35);
  for (const [y, h, colour] of [[-0.62, 0.2, 'rgba(255,240,200,0.45)'], [-0.2, 0.34, 'rgba(150,50,40,0.35)'], [0.4, 0.16, 'rgba(255,240,200,0.4)']]) {
    c.fillStyle = colour;
    c.beginPath();
    for (let x = -p.r; x <= p.r; x += 4) c.lineTo(x, y * p.r + Math.sin(x * 0.16) * 2.5);
    for (let x = p.r; x >= -p.r; x -= 4) c.lineTo(x, (y + h) * p.r + Math.sin(x * 0.13 + 1) * 2.5);
    c.fill();
  }
  c.restore();
  const g = c.createRadialGradient(light.x * p.r * 0.45, light.y * p.r * 0.45, p.r * 0.1, 0, 0, p.r);
  g.addColorStop(0, 'rgba(255,255,240,0.6)');
  g.addColorStop(0.45, 'rgba(255,255,240,0)');
  g.addColorStop(1, 'rgba(50,5,50,0.5)');
  c.fillStyle = g;
  disc(c, 0, 0, p.r);
  c.fill();
  c.restore();
}

/** Glow-in-the-dark plastic star. */
function star(c, d) {
  const glow = c.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r * 2.6);
  glow.addColorStop(0, 'rgba(214,255,140,0.5)');
  glow.addColorStop(1, 'rgba(214,255,140,0)');
  c.fillStyle = glow;
  disc(c, d.x, d.y, d.r * 2.6);
  c.fill();
  c.lineJoin = 'round';
  c.fillStyle = c.strokeStyle = '#e4ffa6';
  c.lineWidth = d.r * 0.3;
  starPath(c, d.x, d.y, d.r, d.angle ?? 0);
  c.fill();
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.6)';
  starPath(c, d.x, d.y, d.r * 0.5, d.angle ?? 0);
  c.fill();
}

/** Cardboard rocket lying on the floor, nose towards its angle. */
function rocket(c, d, { shadow, noShadow }) {
  c.save();
  c.translate(d.x, d.y);
  c.rotate(((d.angle ?? 0) * TAU) / 360);
  c.scale(d.scale ?? 1, d.scale ?? 1);
  c.lineJoin = 'round';
  shadow(c, 7, 0.5, 9);
  for (const [colour, reach, half] of [['#ff8b3d', 36, 13], ['#ffd65c', 21, 8]]) {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(-half, 58);
    c.quadraticCurveTo(-half, 58 + reach * 0.6, 0, 58 + reach);
    c.quadraticCurveTo(half, 58 + reach * 0.6, half, 58);
    c.fill();
  }
  c.fillStyle = '#ff6f7f';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 18, 12);
    c.quadraticCurveTo(s * 44, 30, s * 40, 66);
    c.lineTo(s * 16, 50);
    c.fill();
  }
  c.fillStyle = '#f7f1e3';
  c.beginPath();
  c.moveTo(0, -80);
  c.bezierCurveTo(34, -44, 30, 20, 18, 58);
  c.lineTo(-18, 58);
  c.bezierCurveTo(-30, 20, -34, -44, 0, -80);
  c.fill();
  noShadow(c);
  c.save();
  c.clip();
  c.fillStyle = '#ff6f7f';
  c.fillRect(-40, -84, 80, 38);
  c.fillStyle = '#5b7be0';
  c.fillRect(-40, 34, 80, 9);
  c.fillStyle = 'rgba(40,20,70,0.16)';
  c.fillRect(8, -90, 40, 160);
  c.restore();
  c.fillStyle = '#5b7be0';
  disc(c, 0, -14, 13);
  c.fill();
  c.fillStyle = '#c9f0ff';
  disc(c, 0, -14, 8.5);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.8)';
  disc(c, -3, -17, 2.6);
  c.fill();
  c.restore();
}

/** Crescent night light. */
function moon(c, d, { shadow, noShadow }) {
  const glow = c.createRadialGradient(d.x, d.y, d.r * 0.5, d.x, d.y, d.r * 4);
  glow.addColorStop(0, 'rgba(255,214,130,0.5)');
  glow.addColorStop(1, 'rgba(255,214,130,0)');
  c.fillStyle = glow;
  disc(c, d.x, d.y, d.r * 4);
  c.fill();
  shadow(c, 6, 0.4, 8);
  c.fillStyle = '#ffe3a0';
  c.beginPath();
  c.arc(d.x, d.y, d.r, 0.6, 5.0);
  c.arc(d.x + d.r * 0.5, d.y - d.r * 0.16, d.r * 0.82, 4.6, 1.02, true);
  c.closePath();
  c.fill();
  noShadow(c);
}

/** Wooden alphabet block. */
function block(c, d, { shadow, noShadow }) {
  c.save();
  c.translate(d.x, d.y);
  c.rotate(((d.angle ?? 0) * TAU) / 360);
  shadow(c, 9, 0.5, 9);
  c.fillStyle = d.colour;
  c.fillRect(-22, -22, 44, 44);
  noShadow(c);
  c.fillStyle = '#f7ecd6';
  c.fillRect(-16, -16, 32, 32);
  c.fillStyle = d.colour;
  c.font = '800 26px ui-rounded, "Trebuchet MS", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(d.letter, 0, 2);
  c.restore();
}

/** Tin flying saucer. */
function ufo(c, d, { shadow, noShadow, light }) {
  c.save();
  c.translate(d.x, d.y);
  c.scale(d.scale ?? 1, d.scale ?? 1);
  shadow(c, 16, 0.5, 14);
  c.fillStyle = '#b9c3df';
  disc(c, 0, 0, 46);
  c.fill();
  noShadow(c);
  const g = c.createLinearGradient(light.x * 46, light.y * 46, -light.x * 46, -light.y * 46);
  g.addColorStop(0, 'rgba(255,255,255,0.8)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(40,20,90,0.45)');
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = 'rgba(60,50,110,0.35)';
  c.lineWidth = 1.5;
  disc(c, 0, 0, 27);
  c.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    c.fillStyle = ['#ffd257', '#ff7ac2', '#57e6d0'][i % 3];
    disc(c, Math.cos(a) * 36, Math.sin(a) * 36, 4.5);
    c.fill();
  }
  shadow(c, 5, 0.4, 6);
  c.fillStyle = '#7fe0c0';
  disc(c, 0, 0, 20);
  c.fill();
  noShadow(c);
  c.fillStyle = 'rgba(255,255,255,0.7)';
  c.beginPath();
  c.ellipse(light.x * 9, light.y * 9, 7, 4, Math.atan2(light.y, light.x) + 1.57, 0, TAU);
  c.fill();
  c.restore();
}

/** Toy planet with a ring, for the table only: it never pulls. */
function saturn(c, d, kit) {
  const ring = (from, to) => {
    c.lineWidth = d.r * 0.24;
    c.strokeStyle = '#ffe6ad';
    c.beginPath();
    c.ellipse(d.x, d.y, d.r * 1.65, d.r * 0.55, -0.4, from, to);
    c.stroke();
  };
  kit.shadow(c, 8, 0.4, 9);
  ring(0, TAU);
  planet(c, d, kit);
  kit.noShadow(c);
  ring(0.15, Math.PI - 0.15);
}

/** Wind-up robot lying on its back. */
function robot(c, d, { shadow, noShadow }) {
  c.save();
  c.translate(d.x, d.y);
  c.rotate(-0.14);
  shadow(c, 9, 0.5, 10);
  c.fillStyle = '#8f9bd0';
  for (const s of [-1, 1]) { c.fillRect(s * 38 - 6, -12, 12, 40); c.fillRect(s * 15 - 8, 38, 16, 26); }
  c.fillStyle = '#5b7be0';
  c.fillRect(-30, -18, 60, 58);
  c.fillStyle = '#ff6f7f';
  c.fillRect(-24, -62, 48, 38);
  noShadow(c);
  c.fillStyle = 'rgba(255,255,255,0.28)';
  c.fillRect(-30, -18, 60, 7);
  c.fillRect(-24, -62, 48, 6);
  c.fillStyle = '#fff6df';
  for (const x of [-11, 11]) { disc(c, x, -45, 7.5); c.fill(); }
  c.fillStyle = '#2b2358';
  for (const x of [-10, 12]) { disc(c, x, -44, 3.5); c.fill(); }
  c.fillRect(-10, -32, 20, 3);
  c.fillStyle = '#f7f1e3';
  c.fillRect(-20, -3, 40, 24);
  ['#ffd257', '#57e6d0', '#ff7ac2'].forEach((colour, i) => { c.fillStyle = colour; disc(c, -11 + i * 11, 9, 4); c.fill(); });
  c.strokeStyle = '#d9deef';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, -62);
  c.lineTo(0, -74);
  c.stroke();
  c.fillStyle = '#ffd257';
  disc(c, 0, -77, 5);
  c.fill();
  c.restore();
}

function crayon(c, d, { shadow, noShadow }) {
  c.save();
  c.translate(d.x, d.y);
  c.rotate((d.angle * TAU) / 360);
  shadow(c, 5, 0.5, 6);
  c.fillStyle = d.colour;
  c.fillRect(-48, -8, 82, 16);
  c.beginPath();
  c.moveTo(34, -5);
  c.lineTo(52, -2);
  c.lineTo(52, 2);
  c.lineTo(34, 5);
  c.fill();
  noShadow(c);
  c.fillStyle = 'rgba(30,15,60,0.45)';
  c.fillRect(-36, -8, 3, 16);
  c.fillRect(22, -8, 3, 16);
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.fillRect(-48, -7, 82, 4);
  c.restore();
}

/** Launch pad under the finale's rocket. */
function pad(c, d, { shadow, noShadow }) {
  shadow(c, 6, 0.5, 9);
  c.fillStyle = '#8089b8';
  disc(c, d.x, d.y, 104);
  c.fill();
  noShadow(c);
  c.fillStyle = '#5a6296';
  disc(c, d.x, d.y, 90);
  c.fill();
  c.lineWidth = 9;
  c.strokeStyle = '#ffd257';
  c.setLineDash([24.7, 24.7]);
  disc(c, d.x, d.y, 97);
  c.stroke();
  c.setLineDash([]);
  c.strokeStyle = 'rgba(255,255,255,0.4)';
  c.lineWidth = 3;
  disc(c, d.x, d.y, 66);
  c.stroke();
}

export const SPACE_PIECES = { planet, star, rocket, moon, block, ufo, saturn, robot, crayon, pad };

// The miniature world around the holes: toy trees, the windmill, painted felt
// markings and the things lying on the table. Purely visual. Levels list their
// pieces under `decor`, and each world can bring its own set.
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

// ---- painted on the felt --------------------------------------------------

/** Tee box with the level number, shared by every world. */
export function paintTee(c, level, turn) {
  for (const d of level.decor) {
    if (d.type !== 'tee') continue;
    c.save();
    c.translate(d.x, d.y);
    c.strokeStyle = 'rgba(255,253,238,0.75)';
    c.lineWidth = 3;
    box(c, -48, -48, 96, 96, 14);
    c.stroke();
    c.rotate(turn);
    c.fillStyle = 'rgba(255,253,238,0.75)';
    c.font = '800 21px ui-rounded, "Trebuchet MS", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(level.label.split('-')[1], 32, -31);
    c.restore();
  }
}

export function paintMarkings(c, level, turn) {
  // Mown stripes.
  c.save();
  c.rotate(-0.5);
  c.fillStyle = 'rgba(215,255,150,0.13)';
  for (let x = -600; x < 1300; x += 116) c.fillRect(x, -200, 58, 1400);
  c.restore();

  // Putting green around the cup.
  const { x, y } = level.cup;
  c.fillStyle = 'rgba(196,246,132,0.3)';
  disc(c, x, y, 74);
  c.fill();
  c.strokeStyle = 'rgba(255,253,238,0.6)';
  c.lineWidth = 3;
  c.stroke();
  paintTee(c, level, turn);
}

// ---- standing pieces ------------------------------------------------------

/** A leafy outline: a circle with soft lobes. */
function leaves(c, x, y, r, lobes, twist) {
  c.beginPath();
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * TAU;
    const k = r * (0.86 + 0.14 * Math.abs(Math.sin(((a + twist) * lobes) / 2)));
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
}

/** A painted toy tree seen from above: three leafy tiers, each lit from the lamp. */
function tree(c, d, { shadow, noShadow, light }) {
  const lobes = d.r > 22 ? 11 : 8;
  [1, 0.7, 0.4].forEach((k, i) => {
    const r = d.r * k;
    const x = d.x + light.x * i * d.r * 0.1;
    const y = d.y + light.y * i * d.r * 0.1;
    shadow(c, i ? 3 : 7 + d.r * 0.3, i ? 0.45 : 0.5, i ? 4 : 10);
    c.fillStyle = d.colour;
    leaves(c, x, y, r, lobes - i * 2, i * 0.5 + d.x);
    c.fill();
    noShadow(c);
    const g = c.createLinearGradient(x + light.x * r, y + light.y * r, x - light.x * r, y - light.y * r);
    g.addColorStop(0, `rgba(255,252,215,${0.32 + i * 0.1})`);
    g.addColorStop(0.55, 'rgba(255,250,225,0.03)');
    g.addColorStop(1, 'rgba(10,24,10,0.35)');
    c.fillStyle = g;
    c.fill();
  });
}

const MILL_R = 47;

/** Octagonal tower and roof. The sails are drawn every frame on top. */
function windmill(c, d, { shadow, noShadow, light }) {
  const corner = (i, r) => [d.x + Math.cos(((i + 0.5) / 8) * TAU) * r, d.y + Math.sin(((i + 0.5) / 8) * TAU) * r];
  const octagon = (r) => {
    c.beginPath();
    for (let i = 0; i < 8; i++) c.lineTo(...corner(i, r));
    c.closePath();
  };
  shadow(c, 20, 0.55, 18);
  c.fillStyle = '#f3e4c4';
  octagon(MILL_R + 7);
  c.fill();
  noShadow(c);
  c.strokeStyle = 'rgba(90,50,20,0.5)';
  c.lineWidth = 1.5;
  c.stroke();
  for (let i = 0; i < 8; i++) {
    const mid = ((i + 1) / 8) * TAU;
    const lit = Math.cos(mid) * light.x + Math.sin(mid) * light.y;
    c.fillStyle = `hsl(7 62% ${47 + lit * 15}%)`;
    c.beginPath();
    c.moveTo(d.x, d.y);
    c.lineTo(...corner(i, MILL_R));
    c.lineTo(...corner(i + 1, MILL_R));
    c.closePath();
    c.fill();
  }
}

function sails(c, d, clock, { shadow, noShadow }) {
  c.save();
  c.translate(d.x, d.y);
  c.rotate(clock * 1.1);
  for (let i = 0; i < 4; i++) {
    c.rotate(TAU / 4);
    shadow(c, 9, 0.35, 5);
    c.fillStyle = '#fff6e0';
    box(c, 16, 1, 55, 17, 2);
    c.fill();
    noShadow(c);
    c.strokeStyle = 'rgba(150,100,50,0.55)';
    c.lineWidth = 1.2;
    c.beginPath();
    for (let x = 25; x < 70; x += 9) { c.moveTo(x, 2); c.lineTo(x, 17); }
    c.moveTo(17, 9.5);
    c.lineTo(70, 9.5);
    c.stroke();
    c.strokeStyle = '#8a5a2e';
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(71, 0);
    c.stroke();
  }
  c.fillStyle = '#f4b93a';
  disc(c, 0, 0, 8);
  c.fill();
  c.strokeStyle = 'rgba(90,50,10,0.6)';
  c.lineWidth = 1.5;
  c.stroke();
  c.restore();
}

/** Meshed brass gears, turned by the same clock as the gates. */
function gears(c, d, clock, { shadow, noShadow, light }) {
  const wheels = [[0, 0, 40, 12, 1], [d.flip ? -39 : 39, 43, 21, 6.0, -2]];
  for (const [x, y, r, teeth, speed] of wheels) {
    c.save();
    c.translate(d.x + x, d.y + y);
    c.rotate(clock * 0.7 * speed);
    c.beginPath();
    for (let i = 0; i < teeth * 4; i++) {
      const a = (i / (teeth * 4)) * TAU;
      const k = i % 4 < 2 ? r : r - 7;
      c.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    }
    c.closePath();
    shadow(c, 7, 0.45, 8);
    c.fillStyle = speed > 0 ? '#d9a13a' : '#c07f3c';
    c.fill();
    noShadow(c);
    c.strokeStyle = 'rgba(80,40,5,0.45)';
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = 'rgba(70,34,8,0.55)';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      disc(c, Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.15);
      c.fill();
    }
    c.rotate(-clock * 0.7 * speed);
    const shine = c.createLinearGradient(light.x * r, light.y * r, -light.x * r, -light.y * r);
    shine.addColorStop(0, 'rgba(255,250,215,0.5)');
    shine.addColorStop(0.5, 'rgba(255,250,215,0)');
    shine.addColorStop(1, 'rgba(60,24,0,0.3)');
    c.fillStyle = shine;
    disc(c, 0, 0, r - 7);
    c.fill();
    c.fillStyle = '#f6e3b8';
    disc(c, 0, 0, r * 0.13);
    c.fill();
    c.restore();
  }
}

const MOVING = { windmill: sails, gears };

/** Scenery with moving parts, redrawn every frame. */
export function drawMovingDecor(c, level, clock, kit) {
  for (const d of level.decor) MOVING[d.type]?.(c, d, clock, kit);
}

/** Toy house from above: a pitched roof with a chimney. */
function house(c, d, { shadow, noShadow, light }) {
  const { w = 92, h = 64, colour = '#d8503f' } = d;
  c.save();
  c.translate(d.x, d.y);
  shadow(c, 15, 0.5, 14);
  c.fillStyle = '#f3e4c4';
  box(c, -w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 3);
  c.fill();
  c.fillStyle = colour;
  box(c, -w / 2, -h / 2, w, h, 3);
  c.fill();
  noShadow(c);
  const topLit = light.y < 0;
  c.fillStyle = topLit ? 'rgba(255,244,214,0.24)' : 'rgba(50,10,0,0.25)';
  c.fillRect(-w / 2, -h / 2, w, h / 2);
  c.fillStyle = topLit ? 'rgba(50,10,0,0.25)' : 'rgba(255,244,214,0.24)';
  c.fillRect(-w / 2, 0, w, h / 2);
  c.strokeStyle = 'rgba(60,14,4,0.28)';
  c.lineWidth = 1.2;
  c.beginPath();
  for (let y = -h / 2 + 8; y < h / 2; y += 8) { c.moveTo(-w / 2, y); c.lineTo(w / 2, y); }
  c.stroke();
  c.strokeStyle = '#fbeccb';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-w / 2 + 2, 0);
  c.lineTo(w / 2 - 2, 0);
  c.stroke();
  shadow(c, 7, 0.5, 4);
  c.fillStyle = '#f3e4c4';
  box(c, w * 0.2, -h * 0.34, 15, 15, 2);
  c.fill();
  noShadow(c);
  c.fillStyle = '#4b2a1a';
  c.fillRect(w * 0.2 + 4, -h * 0.34 + 4, 7, 7);
  c.restore();
}

/** A glossy resin pond, with a toy sailing boat if asked for. */
function pond(c, d, { shadow, noShadow, light, turn }) {
  const { rx, ry } = d;
  const blob = (k) => {
    c.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * TAU;
      const wobble = 1 + 0.05 * Math.sin(a * 3 + d.x) + 0.04 * Math.sin(a * 2);
      c.lineTo(d.x + Math.cos(a) * (rx + k) * wobble, d.y + Math.sin(a) * (ry + k) * wobble);
    }
    c.closePath();
  };
  shadow(c, 3, 0.45, 5);
  c.fillStyle = '#e7d3a1';
  blob(8);
  c.fill();
  noShadow(c);
  const water = c.createLinearGradient(d.x + light.x * rx, d.y + light.y * ry, d.x - light.x * rx, d.y - light.y * ry);
  water.addColorStop(0, '#2f7fae');
  water.addColorStop(1, '#69bfd6');
  c.fillStyle = water;
  blob(0);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.5)';
  c.lineWidth = 2;
  c.lineCap = 'round';
  for (const [u, v] of [[-0.45, -0.35], [0.4, 0.45], [-0.3, 0.5], [0.45, -0.4]]) {
    c.beginPath();
    c.arc(d.x + u * rx, d.y + v * ry, 9, 3.5, 5.9);
    c.stroke();
  }
  if (!d.boat) return;
  c.save();
  c.translate(d.x, d.y);
  c.rotate(turn - 0.25);
  shadow(c, 5, 0.4, 5);
  c.fillStyle = '#a8602e';
  c.beginPath();
  c.moveTo(-28, -10);
  c.quadraticCurveTo(12, -17, 32, 0);
  c.quadraticCurveTo(12, 17, -28, 10);
  c.closePath();
  c.fill();
  noShadow(c);
  c.fillStyle = '#e4b878';
  c.beginPath();
  c.moveTo(-23, -6);
  c.quadraticCurveTo(10, -11, 23, 0);
  c.quadraticCurveTo(10, 11, -23, 6);
  c.closePath();
  c.fill();
  shadow(c, 9, 0.35, 6);
  c.fillStyle = '#fff8e8';
  c.beginPath();
  c.moveTo(5, 0);
  c.quadraticCurveTo(-6, -20, -21, -25);
  c.quadraticCurveTo(-14, -8, 5, 0);
  c.fill();
  noShadow(c);
  c.fillStyle = '#5b3417';
  disc(c, 5, 0, 3);
  c.fill();
  c.restore();
}

/** Wooden train on a track, running along x for `length`. */
function train(c, d, { shadow, noShadow, light }) {
  c.save();
  c.translate(d.x, d.y);
  c.fillStyle = '#8f5c30';
  for (let x = 6; x < d.length; x += 19) { box(c, x, -21, 8, 42, 2); c.fill(); }
  c.fillStyle = '#e2bd86';
  shadow(c, 2, 0.4, 2);
  c.fillRect(0, -15, d.length, 5);
  c.fillRect(0, 10, d.length, 5);
  noShadow(c);
  const cars = [['#2f6ea8', 74], ['#e9b93f', 74], ['#3d8f4a', 74], ['#d8503f', 96]];
  let x = d.start ?? 40;
  cars.forEach(([colour, w], i) => {
    const engine = i === cars.length - 1;
    if (i) { c.fillStyle = '#3a2b22'; c.fillRect(x - 13, -2.5, 15, 5); }
    c.fillStyle = '#33261e';
    for (const wx of [12, w - 24]) for (const wy of [-24, 18]) { box(c, x + wx, wy, 14, 6, 2); c.fill(); }
    shadow(c, 9, 0.45, 8);
    c.fillStyle = colour;
    box(c, x, -20, w, 40, 7);
    c.fill();
    noShadow(c);
    const shine = c.createLinearGradient(0, light.y * 20, 0, -light.y * 20);
    shine.addColorStop(0, 'rgba(255,250,225,0.45)');
    shine.addColorStop(0.5, 'rgba(255,250,225,0)');
    shine.addColorStop(1, 'rgba(40,12,0,0.3)');
    c.fillStyle = shine;
    c.fill();
    if (engine) {
      shadow(c, 6, 0.4, 4);
      c.fillStyle = '#fbeccb';
      box(c, x + 6, -16, 32, 32, 4);
      c.fill();
      c.fillStyle = '#f4b93a';
      disc(c, x + 74, 0, 9);
      c.fill();
      noShadow(c);
      c.fillStyle = '#4b2a1a';
      disc(c, x + 74, 0, 5);
      c.fill();
    } else {
      c.fillStyle = 'rgba(50,22,6,0.4)';
      box(c, x + 7, -13, w - 14, 26, 4);
      c.fill();
      for (let k = 0; k < 3; k++) {
        c.fillStyle = ['#e4b878', '#fff3d8', '#d99a55'][(k + i) % 3];
        disc(c, x + 18 + k * 19, 0, 8.5);
        c.fill();
      }
    }
    x += w + 11;
  });
  c.restore();
}

function round(c, x, y, r, colour, light) {
  c.fillStyle = colour;
  disc(c, x, y, r);
  c.fill();
  const g = c.createLinearGradient(x + light.x * r, y + light.y * r, x - light.x * r, y - light.y * r);
  g.addColorStop(0, 'rgba(255,252,232,0.5)');
  g.addColorStop(0.5, 'rgba(255,252,232,0)');
  g.addColorStop(1, 'rgba(70,34,8,0.32)');
  c.fillStyle = g;
  c.fill();
}

/** Battlements: a ring of blocks around a round tower top. */
function battlements(c, x, y, r, colour, light, count) {
  round(c, x, y, r, colour, light);
  c.fillStyle = 'rgba(70,40,16,0.38)';
  disc(c, x, y, r * 0.7);
  c.fill();
  for (let i = 0; i < count; i++) {
    c.save();
    c.translate(x, y);
    c.rotate((i / count) * TAU);
    c.fillStyle = 'rgba(70,40,16,0.3)';
    c.fillRect(r * 0.7, -r * 0.09, r * 0.3, r * 0.18);
    c.restore();
  }
}

/** Castle gate tower with a pointed roof. */
function tower(c, d, { shadow, noShadow, light }) {
  shadow(c, 18, 0.55, 16);
  c.fillStyle = '#d8c9ac';
  disc(c, d.x, d.y, d.r);
  c.fill();
  noShadow(c);
  battlements(c, d.x, d.y, d.r, '#d8c9ac', light, 10);
  shadow(c, 9, 0.45, 8);
  c.fillStyle = d.colour;
  disc(c, d.x, d.y, d.r * 0.62);
  c.fill();
  noShadow(c);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const lit = Math.cos(a + 0.26) * light.x + Math.sin(a + 0.26) * light.y;
    c.fillStyle = lit > 0 ? `rgba(255,248,224,${lit * 0.4})` : `rgba(30,8,0,${-lit * 0.32})`;
    c.beginPath();
    c.moveTo(d.x, d.y);
    c.arc(d.x, d.y, d.r * 0.62, a, a + TAU / 12);
    c.fill();
  }
  c.fillStyle = '#f4b93a';
  disc(c, d.x, d.y, 5);
  c.fill();
}

/** Sandcastle, drawn over a solid block of the same size. */
function sandcastle(c, d, { shadow, noShadow, light }) {
  const h = d.size / 2;
  c.save();
  c.translate(d.x, d.y);
  shadow(c, 10, 0.45, 9);
  c.fillStyle = '#dcb873';
  box(c, -h, -h, d.size, d.size, 6);
  c.fill();
  noShadow(c);
  c.strokeStyle = 'rgba(120,76,24,0.5)';
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = 'rgba(120,76,24,0.32)';
  box(c, -h + 15, -h + 15, d.size - 30, d.size - 30, 3);
  c.fill();
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    shadow(c, 5, 0.4, 5);
    c.fillStyle = '#e6c583';
    disc(c, x * (h - 15), y * (h - 15), 15);
    c.fill();
    noShadow(c);
    battlements(c, x * (h - 15), y * (h - 15), 15, '#e6c583', light, 7);
  }
  shadow(c, 8, 0.45, 7);
  c.fillStyle = '#efd193';
  disc(c, 0, 0, 17);
  c.fill();
  noShadow(c);
  battlements(c, 0, 0, 17, '#efd193', light, 8);
  c.fillStyle = '#d8503f';
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(24, -9);
  c.lineTo(21, 7);
  c.fill();
  c.restore();
}

// ---- lying on the table ---------------------------------------------------

function scorecard(c, d, { shadow, noShadow }) {
  c.save();
  c.translate(d.x, d.y);
  c.rotate((d.angle * Math.PI) / 180);
  shadow(c, 4, 0.45, 7);
  c.fillStyle = '#fbf2dc';
  box(c, -62, -40, 124, 80, 4);
  c.fill();
  noShadow(c);
  c.fillStyle = '#2f8049';
  box(c, -62, -40, 124, 19, 4);
  c.fill();
  c.fillStyle = '#fbf2dc';
  c.font = '800 11px ui-rounded, "Trebuchet MS", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('PORTAL PAR', 0, -30);
  c.strokeStyle = 'rgba(80,50,30,0.35)';
  c.lineWidth = 1;
  c.beginPath();
  for (let y = -5; y < 38; y += 15) { c.moveTo(-54, y); c.lineTo(54, y); }
  for (let x = -54; x <= 54; x += 13.5) { c.moveTo(x, -20); c.lineTo(x, 25); }
  c.stroke();
  c.fillStyle = '#4a4f63';
  c.font = '600 10px "Bradley Hand", "Comic Sans MS", cursive';
  [2, 1, 3, 2, 1, 2, 4].forEach((n, i) => c.fillText(n, -47 + i * 13.5, 3));
  c.restore();
}

function pencil(c, d, { shadow, noShadow }) {
  c.save();
  c.translate(d.x, d.y);
  c.rotate((d.angle * Math.PI) / 180);
  shadow(c, 5, 0.45, 5);
  c.fillStyle = '#f0b433';
  c.fillRect(-46, -5, 80, 10);
  noShadow(c);
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.fillRect(-46, -5, 80, 3.3);
  c.fillStyle = 'rgba(90,45,0,0.25)';
  c.fillRect(-46, 2, 80, 3);
  c.fillStyle = '#c9ccd0';
  c.fillRect(-54, -5, 8, 10);
  c.fillStyle = '#e58d86';
  box(c, -64, -5, 11, 10, 3);
  c.fill();
  c.fillStyle = '#efd3a2';
  c.beginPath();
  c.moveTo(34, -5);
  c.lineTo(52, 0);
  c.lineTo(34, 5);
  c.fill();
  c.fillStyle = '#33303a';
  c.beginPath();
  c.moveTo(47, -1.5);
  c.lineTo(53, 0);
  c.lineTo(47, 1.5);
  c.fill();
  c.restore();
}

function mug(c, d, { shadow, noShadow, light }) {
  c.save();
  c.translate(d.x, d.y);
  shadow(c, 18, 0.55, 18);
  c.strokeStyle = '#2f6ea8';
  c.lineWidth = 13;
  c.beginPath();
  c.arc(-6, 56, 23, 0, TAU);
  c.stroke();
  c.fillStyle = '#2f6ea8';
  disc(c, 0, 0, 54);
  c.fill();
  noShadow(c);
  const rim = c.createLinearGradient(light.x * 54, light.y * 54, -light.x * 54, -light.y * 54);
  rim.addColorStop(0, '#8fbbe0');
  rim.addColorStop(1, '#22527f');
  c.fillStyle = rim;
  disc(c, 0, 0, 53);
  c.fill();
  c.fillStyle = '#1d3f61';
  disc(c, 0, 0, 45);
  c.fill();
  const coffee = c.createRadialGradient(light.x * 14, light.y * 14, 4, 0, 0, 44);
  coffee.addColorStop(0, '#8a5428');
  coffee.addColorStop(1, '#3d1f0d');
  c.fillStyle = coffee;
  disc(c, -light.x * 3, -light.y * 3, 41);
  c.fill();
  c.restore();
}

function balls(c, d, { shadow, noShadow, light }) {
  for (const [x, y, colour] of [[0, 0, '#fffaf0'], [27, 17, '#f0705d'], [-2, 33, '#f4c553']]) {
    shadow(c, 6, 0.5, 7);
    c.fillStyle = colour;
    disc(c, d.x + x, d.y + y, 14);
    c.fill();
    noShadow(c);
    const g = c.createRadialGradient(d.x + x + light.x * 6, d.y + y + light.y * 6, 1, d.x + x, d.y + y, 14);
    g.addColorStop(0, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(60,30,10,0.35)');
    c.fillStyle = g;
    c.fill();
  }
}

function cookies(c, d, { shadow, noShadow, light }) {
  shadow(c, 8, 0.5, 12);
  c.fillStyle = '#f7efe0';
  disc(c, d.x, d.y, 56);
  c.fill();
  noShadow(c);
  round(c, d.x, d.y, 56, '#f7efe0', light);
  c.strokeStyle = '#7fb0cf';
  c.lineWidth = 3;
  disc(c, d.x, d.y, 48);
  c.stroke();
  for (const [x, y] of [[-15, -13], [18, -3], [-6, 19]]) {
    shadow(c, 4, 0.45, 5);
    c.fillStyle = '#c98b45';
    disc(c, d.x + x, d.y + y, 20);
    c.fill();
    noShadow(c);
    round(c, d.x + x, d.y + y, 20, '#c98b45', light);
    c.fillStyle = '#4d2813';
    for (const [u, v] of [[-8, -6], [6, -9], [1, 3], [10, 5], [-7, 9]]) { disc(c, d.x + x + u, d.y + y + v, 2.8); c.fill(); }
  }
}

const PIECES = { tree, windmill, house, pond, train, tower, sandcastle, scorecard, pencil, mug, balls, cookies };

export function paintDecor(c, pieces, kit, extra = {}) {
  for (const d of pieces) (PIECES[d.type] ?? extra[d.type])?.(c, d, kit);
}

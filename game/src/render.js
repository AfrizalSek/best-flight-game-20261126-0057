// Everything the eye sees: sky, sun, drifting clouds, mountain ridges, the
// perspective ground (rendered small, then scaled up), the Kestrel jet in
// chase view, golden rings, storm cells, particles, and the menu screens.

import {
  FIELD,
  FOCAL,
  GROUND_BUFFER,
  HORIZON_Y,
  PALETTE,
  FONT,
  VALLEY_HALF_WIDTH,
} from './config.js';
import { groundKind, hillHeight, ridgeHeight, riverCentre, roadCentre, terrainHeight, GROUND_CELL } from './terrain.js';

const W = FIELD.width;
const H = FIELD.height;
const GB = GROUND_BUFFER;
const HORIZON_B = Math.round((HORIZON_Y / H) * GB.height);
const FOCAL_B = FOCAL * (GB.width / W);

const groundCanvas = document.createElement('canvas');
groundCanvas.width = GB.width;
groundCanvas.height = GB.height;
const groundCtx = groundCanvas.getContext('2d');

const GROUND_COLORS = {
  field0: '#6da24f',
  field1: '#8aa854',
  field2: '#b8a75e',
  forest: '#3e7a3a',
  town: '#9a938a',
  river: '#3f8fd2',
  road: '#6b6f75',
  runway: '#3c4148',
  runwayLine: '#f5f0dc',
};

function hexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

/** Precomputed RGB for each ground colour, so the ground loop never parses. */
const GROUND_RGB = {};
for (const [key, hex] of Object.entries(GROUND_COLORS)) {
  GROUND_RGB[key] = hexToRgb(hex);
}
const SAND_RGB = [201, 180, 137];
const ROOF_RGB = [146, 96, 70];
const LINE_RGB = [216, 216, 208];

/** Cheap 0..1 hash noise for ground texture, decorrelated from groundKind. */
function noise2(d, x) {
  const n = Math.sin(d * 0.127 + x * 0.311) * 43758.5453;
  return n - Math.floor(n);
}

function blendRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Apply a brightness shade, then fog toward the horizon colour. */
function finalize(rgb, shade, fogF, hr, hg, hb) {
  const r = Math.max(0, Math.min(255, rgb[0] * shade));
  const g = Math.max(0, Math.min(255, rgb[1] * shade));
  const b = Math.max(0, Math.min(255, rgb[2] * shade));
  return `rgb(${Math.round(r + (hr - r) * fogF)},${Math.round(g + (hg - g) * fogF)},${Math.round(b + (hb - b) * fogF)})`;
}

function fogged(hex, z) {
  const f = Math.min(0.85, z / 4200);
  if (f <= 0) return hex;
  const [r, g, b] = hexToRgb(hex);
  const [hr, hg, hb] = hexToRgb(PALETTE.skyHorizon);
  const mix = (a, c) => Math.round(a + (c - a) * f);
  return `rgb(${mix(r, hr)},${mix(g, hg)},${mix(b, hb)})`;
}

let groundFrame = 0;
let groundPainted = false;
/** Paint the perspective ground into the small buffer (every other frame). */
export function renderGround(plane, mission) {
  groundFrame += 1;
  if (groundPainted && groundFrame % 2 === 1) return;
  groundPainted = true;
  const ctx = groundCtx;
  const clearance = Math.max(6, plane.altitude - terrainHeight(plane.distance, plane.lateral, mission));
  const [hr, hg, hb] = hexToRgb(PALETTE.skyHorizon);
  ctx.clearRect(0, 0, GB.width, GB.height);
  for (let row = HORIZON_B + 1; row < GB.height; row += 1) {
    const below = row - HORIZON_B;
    const z = Math.max(8, Math.min(8000, (FOCAL_B * clearance) / below));
    const d = plane.distance + z;
    const metresPerPixel = z / FOCAL_B;
    const fogF = Math.min(0.85, z / 4200);
    // Sun-side hill shading for this row: ground rising toward the viewer
    // catches the light, ground falling away drops into shade.
    const slope = (hillHeight(d + 60) - hillHeight(d)) / 60;
    const hillShade = 1 + Math.max(-0.22, Math.min(0.22, slope * 2.2));
    const riverX = riverCentre(d);
    const roadX = roadCentre(d);
    let prevCellX = null;
    for (let col = 0; col < GB.width; col += 4) {
      const x = plane.lateral + (col + 2 - GB.width / 2) * metresPerPixel;
      const kind = groundKind(d, x, mission);
      let rgb = GROUND_RGB[kind] || GROUND_RGB.field0;
      let shade = hillShade;
      // Fine-grained texture so no field is one flat colour.
      const n = noise2(d, x);
      shade *= 0.9 + n * 0.2;
      // Valley walls fall into shadow as they rise.
      const over = Math.abs(x) - VALLEY_HALF_WIDTH;
      if (over > 0) shade *= 1 - Math.min(0.3, over / 600);
      // Field boundaries: a darker seam where the patch changes.
      const cellX = Math.floor(x / GROUND_CELL);
      if (prevCellX !== null && cellX !== prevCellX && kind.startsWith('field')) shade *= 0.78;
      prevCellX = cellX;
      // Sandy bank just outside the water.
      const riverDist = Math.abs(x - riverX);
      if (kind !== 'river' && riverDist < 34) {
        rgb = blendRgb(rgb, SAND_RGB, ((34 - riverDist) / 8) * 0.55);
      }
      // Tree dots in the forest, rooftops in the town.
      if (kind === 'forest' && n < 0.15) shade *= 0.5;
      if (kind === 'town' && n > 0.85) rgb = blendRgb(rgb, ROOF_RGB, 0.7);
      // Runway centreline dashes and the road's dashed centre line.
      if (kind === 'runway' && Math.abs(x) < 2 && Math.floor(d / 46) % 2 === 0) {
        rgb = GROUND_RGB.runwayLine;
      } else if (kind === 'road' && Math.abs(x - roadX) < 1.2 && Math.floor(d / 14) % 2 === 0) {
        rgb = LINE_RGB;
      }
      ctx.fillStyle = finalize(rgb, shade, fogF, hr, hg, hb);
      ctx.fillRect(col, row, 4, 1);
    }
  }
}

function drawSky(ctx, heading, time) {
  const gradient = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 40);
  gradient.addColorStop(0, PALETTE.skyTop);
  gradient.addColorStop(0.55, PALETTE.skyMid);
  gradient.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, HORIZON_Y + 40);
  // Sun, drifting with heading so turning moves it across the sky.
  const sunX = W * 0.8 - heading * 2.2;
  const sunY = 96;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 120);
  glow.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
  glow.addColorStop(0.25, 'rgba(255, 243, 196, 0.45)');
  glow.addColorStop(1, 'rgba(255, 243, 196, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();
  void time;
}

function drawClouds(ctx, clouds, heading, time) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  for (const cloud of clouds) {
    let x = ((cloud.u * (W + 480) - heading * 7 * cloud.depth - time * 6 * cloud.depth) % (W + 480));
    if (x < 0) x += W + 480;
    x -= 240;
    const y = cloud.y;
    const s = cloud.s;
    ctx.beginPath();
    ctx.ellipse(x, y, 64 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 38 * s, y + 8 * s, 40 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 42 * s, y + 9 * s, 44 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRidges(ctx, heading) {
  for (const layer of [1, 2]) {
    const color = layer === 1 ? PALETTE.mountainFar : PALETTE.mountainNear;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, HORIZON_Y + 2);
    for (let x = 0; x <= W; x += 16) {
      const u = x / W;
      ctx.lineTo(x, HORIZON_Y - ridgeHeight(u, layer, heading));
    }
    ctx.lineTo(W, HORIZON_Y + 2);
    ctx.closePath();
    ctx.fill();
  }
}

/** Project a world point (lateral x, altitude, distance ahead) to the screen. */
export function project(plane, x, alt, d) {
  const z = d - plane.distance;
  if (z < 24 || z > 3200) return null;
  const scale = FOCAL / z;
  return {
    x: W / 2 + (x - plane.lateral) * scale,
    y: HORIZON_Y - (alt - plane.altitude) * scale,
    scale,
    z,
  };
}

function drawRings(ctx, plane, course, time) {
  const sorted = course.rings
    .filter((ring) => !ring.got && ring.d > plane.distance && ring.d < plane.distance + 3000)
    .sort((a, b) => b.d - a.d);
  for (const ring of sorted) {
    const p = project(plane, ring.x, ring.alt, ring.d);
    if (!p) continue;
    const radius = 30 * p.scale;
    if (radius < 3) continue;
    const pulse = 1 + 0.06 * Math.sin(time * 3 + ring.d);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.shadowColor = PALETTE.ringGlow;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = PALETTE.ring;
    ctx.lineWidth = Math.max(2, radius * 0.16);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * pulse, radius * 0.94 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = Math.max(1, radius * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.82 * pulse, radius * 0.78 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawStorms(ctx, plane, course, time) {
  for (const storm of course.storms) {
    if (storm.hit) continue;
    const p = project(plane, storm.x, storm.alt, storm.d);
    if (!p) continue;
    const radius = storm.radius * p.scale;
    if (radius < 4) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(52, 48, 74, 0.92)';
    for (const [ox, oy, s] of [[-0.5, 0.1, 0.62], [0, -0.28, 0.8], [0.5, 0.12, 0.66], [-0.1, 0.28, 0.7], [0.28, -0.05, 0.55]]) {
      ctx.beginPath();
      ctx.arc(ox * radius, oy * radius, s * radius, 0, Math.PI * 2);
      ctx.fill();
    }
    // Lightning flicker.
    if (Math.sin(time * 7 + storm.d) > 0.86) {
      ctx.strokeStyle = '#ffe95e';
      ctx.lineWidth = Math.max(1.5, radius * 0.06);
      ctx.beginPath();
      ctx.moveTo(0, radius * 0.2);
      ctx.lineTo(-radius * 0.14, radius * 0.75);
      ctx.lineTo(radius * 0.08, radius * 1.05);
      ctx.lineTo(-radius * 0.06, radius * 1.6);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPlane(ctx, plane, time) {
  const cx = W / 2;
  const cy = 478 + Math.sin(time * 1.8) * 3 - plane.pitch * 1.2;
  const throttleGlow = plane.throttle;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((plane.roll * Math.PI) / 180 * 0.55);
  const s = 1;
  // Afterburner glow.
  if (throttleGlow > 0.25 && !plane.crashed) {
    const glow = ctx.createRadialGradient(0, 52 * s, 2, 0, 52 * s, 46 * s);
    glow.addColorStop(0, `rgba(255, 170, 60, ${0.25 + throttleGlow * 0.5})`);
    glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 52 * s, 46 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Main wings, swept back.
  ctx.fillStyle = '#c9d4dd';
  ctx.beginPath();
  ctx.moveTo(-14 * s, -6 * s);
  ctx.lineTo(-138 * s, 34 * s);
  ctx.lineTo(-128 * s, 48 * s);
  ctx.lineTo(-10 * s, 22 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14 * s, -6 * s);
  ctx.lineTo(138 * s, 34 * s);
  ctx.lineTo(128 * s, 48 * s);
  ctx.lineTo(10 * s, 22 * s);
  ctx.closePath();
  ctx.fill();
  // Red wingtip stripes.
  ctx.fillStyle = PALETTE.planeAccent;
  ctx.fillRect(-138 * s, 32 * s, 12 * s, 12 * s);
  ctx.fillRect(126 * s, 32 * s, 12 * s, 12 * s);
  // Tail fins.
  ctx.fillStyle = '#b7c3cd';
  ctx.beginPath();
  ctx.moveTo(-12 * s, 34 * s);
  ctx.lineTo(-34 * s, 66 * s);
  ctx.lineTo(-16 * s, 68 * s);
  ctx.lineTo(-2 * s, 40 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(12 * s, 34 * s);
  ctx.lineTo(34 * s, 66 * s);
  ctx.lineTo(16 * s, 68 * s);
  ctx.lineTo(2 * s, 40 * s);
  ctx.closePath();
  ctx.fill();
  // Fuselage, tapering toward the nose (away from the viewer).
  const body = ctx.createLinearGradient(-16, -70, 16, 70);
  body.addColorStop(0, '#f4f7fa');
  body.addColorStop(0.6, PALETTE.planeBody);
  body.addColorStop(1, '#9fb0bd');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-7 * s, -78 * s);
  ctx.lineTo(7 * s, -78 * s);
  ctx.lineTo(17 * s, 30 * s);
  ctx.lineTo(13 * s, 62 * s);
  ctx.lineTo(-13 * s, 62 * s);
  ctx.lineTo(-17 * s, 30 * s);
  ctx.closePath();
  ctx.fill();
  // Canopy.
  ctx.fillStyle = PALETTE.planeCanopy;
  ctx.beginPath();
  ctx.ellipse(0, -52 * s, 7 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-2 * s, -58 * s, 2.5 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Red cheatline and nose number.
  ctx.fillStyle = PALETTE.planeAccent;
  ctx.fillRect(-16 * s, 8 * s, 32 * s, 5 * s);
  ctx.fillStyle = '#22303c';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('07', 0, 34 * s);
  // Navigation lights.
  ctx.fillStyle = '#37e08a';
  ctx.beginPath();
  ctx.arc(-136 * s, 40 * s, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff5a4e';
  ctx.beginPath();
  ctx.arc(136 * s, 40 * s, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const particle of particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSpeedStreaks(ctx, plane) {
  if (plane.speed < 92 || plane.crashed) return;
  const strength = Math.min(1, (plane.speed - 92) / 40);
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 * strength})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i += 1) {
    const angle = (i / 14) * Math.PI * 2 + 0.35;
    const inner = 300 + (i % 3) * 40;
    const len = 26 + ((i * 37) % 40);
    const x1 = W / 2 + Math.cos(angle) * inner;
    const y1 = 420 + Math.sin(angle) * inner * 0.62;
    const x2 = W / 2 + Math.cos(angle) * (inner + len);
    const y2 = 420 + Math.sin(angle) * (inner + len) * 0.62;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
}

/** The world view: sky, ridges, ground, rings, storms, plane, particles. */
export function drawWorld(ctx, game) {
  const plane = game.plane;
  const shakeX = plane.shake ? (Math.random() - 0.5) * plane.shake * 14 : 0;
  const shakeY = plane.shake ? (Math.random() - 0.5) * plane.shake * 10 : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawSky(ctx, plane.heading, game.time);
  drawClouds(ctx, game.clouds, plane.heading, game.time);
  drawRidges(ctx, plane.heading);
  renderGround(plane, game.mission);
  ctx.drawImage(groundCanvas, 0, 0, GB.width, GB.height, 0, HORIZON_Y - HORIZON_B * (H / GB.height), W, H);
  drawStorms(ctx, plane, game.course, game.time);
  drawRings(ctx, plane, game.course, game.time);
  if (!plane.crashed) drawPlane(ctx, plane, game.time);
  drawParticles(ctx, game.particles);
  drawSpeedStreaks(ctx, plane);
  ctx.restore();
}

// ---- Menu screens: each returns the buttons it drew, [{ id, x, y, w, h }]. ----

function drawButton(ctx, id, x, y, w, h, text, primary = false) {
  ctx.fillStyle = primary ? '#ffc93c' : 'rgba(20, 34, 48, 0.85)';
  ctx.strokeStyle = primary ? '#ff9d00' : PALETTE.panelBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = primary ? '#241a00' : PALETTE.text;
  ctx.font = `700 ${primary ? 21 : 18}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  return { id, x, y, w, h };
}

function dimBackground(ctx) {
  ctx.fillStyle = 'rgba(6, 16, 28, 0.55)';
  ctx.fillRect(0, 0, W, H);
}

function centredPanel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 24, 40, 0.88)';
  ctx.strokeStyle = PALETTE.panelBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

export function drawTitle(ctx, game) {
  dimBackground(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText('K E S T R E L   R U N', W / 2, 128);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 84px ${FONT}`;
  ctx.shadowColor = 'rgba(255, 201, 60, 0.55)';
  ctx.shadowBlur = 26;
  ctx.fillText('MERIDIAN SKIES', W / 2, 214);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 19px ${FONT}`;
  ctx.fillText('Three sorties over the Meridian Valley — thread the rings, mind the fuel, bring her home.', W / 2, 252);
  const buttons = [];
  buttons.push(drawButton(ctx, 'start', W / 2 - 150, 292, 300, 62, '▶  START FLYING', true));
  buttons.push(drawButton(ctx, 'howto', W / 2 - 150, 368, 300, 52, 'HOW TO FLY'));
  centredPanel(ctx, W / 2 - 330, 448, 660, 128);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `600 14px ${FONT}`;
  ctx.fillText('THE SORTIES', W / 2, 476);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 16px ${FONT}`;
  ctx.fillText('1 · Ring Run — 10 rings through the valley', W / 2, 504);
  ctx.fillText('2 · River Dash — 12 rings, low and fast, storm cells ahead', W / 2, 530);
  ctx.fillText('3 · Valley Landing — 6 rings, then land on the valley strip', W / 2, 556);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 17px ui-monospace, Menlo, monospace`;
  ctx.fillText(`BEST SCORE  ${game.best}`, W / 2, 616);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 13px ${FONT}`;
  ctx.fillText('Arrows / WASD to fly · Shift throttle · drag to steer · an original game, fully offline', W / 2, 648);
  return buttons;
}

export function drawHowTo(ctx) {
  dimBackground(ctx);
  centredPanel(ctx, W / 2 - 360, 96, 720, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText('HOW TO FLY', W / 2, 152);
  const lines = [
    ['← →  or  A / D', 'Bank and turn — heading follows the bank'],
    ['↑ ↓  or  W / S', 'Pitch up to climb, down to dive'],
    ['Shift / Ctrl', 'Throttle up and down — climbing bleeds speed'],
    ['Mouse / finger drag', 'Steer: drag sideways to bank, up/down to pitch'],
    ['Golden rings', '+100 points and +5% fuel — thread the centre'],
    ['Storm cells', 'Dark clouds deal damage — fly around them'],
    ['Fuel', 'Empty tanks mean a dead engine: glide or land'],
    ['Landing (Sortie 3)', 'Slow under 260 km/h, gentle descent, stay on the strip'],
    ['P pause · M mute · R restart', ''],
  ];
  ctx.font = `400 17px ${FONT}`;
  let y = 196;
  for (const [keys, desc] of lines) {
    ctx.fillStyle = PALETTE.hud;
    ctx.textAlign = 'right';
    ctx.fillText(keys, W / 2 - 16, y);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.fillText(desc, W / 2 + 8, y);
    y += 36;
  }
  const buttons = [drawButton(ctx, 'back', W / 2 - 120, 516, 240, 52, 'BACK', true)];
  return buttons;
}

export function drawPaused(ctx) {
  dimBackground(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 54px ${FONT}`;
  ctx.fillText('PAUSED', W / 2, 250);
  const buttons = [];
  buttons.push(drawButton(ctx, 'resume', W / 2 - 150, 300, 300, 56, 'RESUME', true));
  buttons.push(drawButton(ctx, 'restart', W / 2 - 150, 370, 300, 52, 'RESTART SORTIE'));
  buttons.push(drawButton(ctx, 'title', W / 2 - 150, 434, 300, 52, 'QUIT TO TITLE'));
  return buttons;
}

export function drawComplete(ctx, game) {
  dimBackground(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ee787';
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText(game.finishKind === 'landed' ? 'SORTIE COMPLETE' : 'ALL RINGS THREADED', W / 2, 210);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 20px ${FONT}`;
  ctx.fillText(
    game.finishKind === 'landed'
      ? 'Kestrel is down safe on the valley strip. The valley is yours.'
      : 'Every ring threaded — fine flying. The next sortie waits.',
    W / 2,
    252,
  );
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 26px ui-monospace, Menlo, monospace`;
  ctx.fillText(`SCORE  ${game.plane.score}    ·    RINGS  ${game.plane.ringsGot}/${game.mission.rings}`, W / 2, 306);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 16px ${FONT}`;
  ctx.fillText(`Fuel left ${Math.round(game.plane.fuel)}%  ·  Damage ${Math.round(game.plane.damage)}%`, W / 2, 338);
  const buttons = [];
  if (game.missionIndex < 2) {
    buttons.push(drawButton(ctx, 'next', W / 2 - 150, 380, 300, 58, 'NEXT SORTIE ▶', true));
  } else {
    buttons.push(drawButton(ctx, 'victory', W / 2 - 150, 380, 300, 58, 'SEE RESULTS', true));
  }
  buttons.push(drawButton(ctx, 'restart', W / 2 - 150, 452, 300, 52, 'FLY IT AGAIN'));
  buttons.push(drawButton(ctx, 'title', W / 2 - 150, 516, 300, 52, 'QUIT TO TITLE'));
  return buttons;
}

export function drawCrashed(ctx, game) {
  dimBackground(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudRed;
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText('CRASHED', W / 2, 210);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 20px ${FONT}`;
  ctx.fillText(game.plane.crashReason || 'The valley wins this time.', W / 2, 252);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 26px ui-monospace, Menlo, monospace`;
  ctx.fillText(`SCORE  ${game.plane.score}    ·    RINGS  ${game.plane.ringsGot}/${game.mission.rings}`, W / 2, 306);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 16px ${FONT}`;
  ctx.fillText(`Best score ${game.best}  ·  Distance flown ${Math.round(game.plane.distance)} m`, W / 2, 338);
  const buttons = [];
  buttons.push(drawButton(ctx, 'restart', W / 2 - 150, 380, 300, 58, 'FLY AGAIN', true));
  buttons.push(drawButton(ctx, 'title', W / 2 - 150, 452, 300, 52, 'QUIT TO TITLE'));
  return buttons;
}

export function drawVictory(ctx, game) {
  dimBackground(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = `800 52px ${FONT}`;
  ctx.shadowColor = 'rgba(255, 201, 60, 0.5)';
  ctx.shadowBlur = 22;
  ctx.fillText('VALLEY CONQUERED', W / 2, 210);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 20px ${FONT}`;
  ctx.fillText('All three sorties flown. Kestrel 07 is a valley legend now.', W / 2, 252);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 30px ui-monospace, Menlo, monospace`;
  ctx.fillText(`TOTAL SCORE  ${game.totalScore}`, W / 2, 312);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 16px ${FONT}`;
  ctx.fillText(`Best score ${game.best}`, W / 2, 344);
  const buttons = [];
  buttons.push(drawButton(ctx, 'restart', W / 2 - 150, 388, 300, 58, 'FLY AGAIN', true));
  buttons.push(drawButton(ctx, 'title', W / 2 - 150, 460, 300, 52, 'QUIT TO TITLE'));
  return buttons;
}

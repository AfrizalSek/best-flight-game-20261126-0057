// The cockpit instruments, drawn lit on the canvas: altitude and speed
// tapes, heading, fuel and damage gauges, an artificial horizon, a compass
// strip, the score and the mission objective.

import { FIELD, PALETTE, FONT } from './config.js';

const W = FIELD.width;
const H = FIELD.height;

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, color = PALETTE.hudDim) {
  ctx.fillStyle = color;
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function digits(ctx, text, x, y, size = 34, color = PALETTE.hud) {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px ui-monospace, "SF Mono", Menlo, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

function compassLabel(heading) {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round((((heading % 360) + 360) % 360) / 45) % 8;
  return names[index];
}

function drawArtificialHorizon(ctx, plane, cx, cy, radius) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-plane.roll * Math.PI) / 180);
  const pitchShift = (plane.pitch / 30) * radius;
  ctx.translate(0, pitchShift);
  ctx.fillStyle = '#5fa8dd';
  ctx.fillRect(-radius, -radius * 2, radius * 2, radius * 2);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-radius, 0, radius * 2, radius * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-radius, 0);
  ctx.lineTo(radius, 0);
  ctx.stroke();
  for (const offset of [-0.5, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(-radius * 0.45, offset * radius);
    ctx.lineTo(radius * 0.45, offset * radius);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.hud;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy);
  ctx.lineTo(cx - 6, cy);
  ctx.moveTo(cx + 6, cy);
  ctx.lineTo(cx + 26, cy);
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy + 7);
  ctx.stroke();
  // Bank pointer at the top.
  const bankAngle = (-plane.roll * Math.PI) / 180;
  const px = cx + Math.sin(bankAngle) * (radius - 4);
  const py = cy - Math.cos(bankAngle) * (radius - 4);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(px, py, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawCompass(ctx, heading) {
  const cx = W / 2;
  const y = H - 26;
  const width = 460;
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(cx - width / 2, y - 18, width, 34, 8);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - width / 2, y - 18, width, 34);
  ctx.clip();
  const normalised = ((heading % 360) + 360) % 360;
  for (let deg = -180; deg <= 180; deg += 15) {
    const h = ((Math.round(normalised) + deg) % 360 + 360) % 360;
    const x = cx + deg * 3.4;
    const major = h % 45 === 0;
    ctx.strokeStyle = major ? PALETTE.hud : PALETTE.hudDim;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y + 2);
    ctx.lineTo(x, y - (major ? 12 : 4));
    ctx.stroke();
    if (major) {
      ctx.fillStyle = PALETTE.hud;
      ctx.font = `600 12px ${FONT}`;
      ctx.textAlign = 'center';
      const name = h % 90 === 0 ? compassLabel(h) : String(h).padStart(3, '0');
      ctx.fillText(name, x, y + 14);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(cx, y - 18);
  ctx.lineTo(cx - 7, y - 30);
  ctx.lineTo(cx + 7, y - 30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 15px ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(
    `${String(Math.round(normalised)).padStart(3, '0')}° ${compassLabel(normalised)}`,
    cx,
    y - 34,
  );
}

/** Draw all instruments over the world view. `game` carries the live state. */
export function drawHud(ctx, game) {
  const plane = game.plane;
  const altFt = Math.max(0, Math.round(plane.altitude * 3.28084));
  const speedKt = Math.round(plane.speed * 1.94384);

  // Altitude and speed tapes, top left.
  panel(ctx, 20, 18, 196, 78);
  label(ctx, 'ALTITUDE', 34, 42);
  digits(ctx, String(altFt).padStart(4, '0'), 34, 80, 34);
  label(ctx, 'FT', 168, 80, 13, PALETTE.muted);
  panel(ctx, 20, 104, 196, 78);
  label(ctx, 'AIRSPEED', 34, 128);
  digits(ctx, String(speedKt).padStart(3, '0'), 34, 166, 34);
  label(ctx, 'KT', 168, 166, 13, PALETTE.muted);

  // Throttle, fuel and damage, right edge.
  panel(ctx, W - 216, 18, 196, 78);
  label(ctx, 'THROTTLE', W - 202, 42);
  const thrW = 168 * plane.throttle;
  ctx.fillStyle = '#1c2f22';
  ctx.fillRect(W - 202, 54, 168, 16);
  ctx.fillStyle = plane.throttle > 0.85 ? PALETTE.hudAmber : PALETTE.hud;
  ctx.fillRect(W - 202, 54, thrW, 16);
  label(ctx, `${Math.round(plane.throttle * 100)}%`, W - 202, 90, 13, PALETTE.text);

  panel(ctx, W - 216, 104, 196, 78);
  label(ctx, 'FUEL', W - 202, 128, 13, plane.fuel < 25 ? PALETTE.hudRed : PALETTE.hudDim);
  ctx.fillStyle = '#1c2f22';
  ctx.fillRect(W - 202, 140, 168, 16);
  ctx.fillStyle = plane.fuel < 25 ? PALETTE.hudRed : plane.fuel < 50 ? PALETTE.hudAmber : PALETTE.hud;
  ctx.fillRect(W - 202, 140, 168 * (plane.fuel / 100), 16);
  label(ctx, `${Math.round(plane.fuel)}%`, W - 202, 176, 13, PALETTE.text);

  panel(ctx, W - 216, 190, 196, 56);
  label(ctx, 'DAMAGE', W - 202, 212);
  ctx.fillStyle = '#2a1512';
  ctx.fillRect(W - 202, 220, 168, 12);
  ctx.fillStyle = plane.damage > 60 ? PALETTE.hudRed : PALETTE.hudAmber;
  ctx.fillRect(W - 202, 220, 168 * Math.min(1, plane.damage / 100), 12);

  // Mission and score, top centre, on their own panel so clouds never
  // wash the text out.
  panel(ctx, W / 2 - 300, 12, 600, 108);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText(game.mission.name, W / 2, 40);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 13px ${FONT}`;
  ctx.fillText(game.mission.brief, W / 2, 60);
  const ringsText = `RINGS ${plane.ringsGot}/${game.mission.rings}`;
  const scoreText = `SCORE ${plane.score}`;
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 16px ui-monospace, Menlo, monospace`;
  ctx.shadowColor = PALETTE.hud;
  ctx.shadowBlur = 8;
  ctx.fillText(`${ringsText}    ${scoreText}`, W / 2, 86);
  ctx.shadowBlur = 0;
  // Ring pips.
  for (let i = 0; i < game.mission.rings; i += 1) {
    const x = W / 2 - (game.mission.rings * 22) / 2 + i * 22 + 11;
    ctx.beginPath();
    ctx.arc(x, 104, 7, 0, Math.PI * 2);
    ctx.fillStyle = i < plane.ringsGot ? PALETTE.ring : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.ring;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Artificial horizon, bottom left; compass strip, bottom centre.
  drawArtificialHorizon(ctx, plane, 96, H - 92, 62);
  label(ctx, 'ATTITUDE', 52, H - 12, 12);
  drawCompass(ctx, plane.heading);

  // Next ring distance, bottom right.
  const next = game.nextRing;
  if (next && !plane.crashed && !plane.landed) {
    const dist = Math.max(0, Math.round(next.d - plane.distance));
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('NEXT RING', W - 24, H - 64);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = `700 26px ui-monospace, Menlo, monospace`;
    ctx.fillText(`${dist} m`, W - 24, H - 32);
  }

  // Warnings.
  if (plane.fuel < 25 && !plane.crashed && Math.floor(game.time * 2.4) % 2 === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudRed;
    ctx.font = `700 26px ${FONT}`;
    ctx.shadowColor = PALETTE.hudRed;
    ctx.shadowBlur = 12;
    ctx.fillText('LOW FUEL — FLY THROUGH A RING', W / 2, 150);
    ctx.shadowBlur = 0;
  }
  if (plane.damage > 60 && !plane.crashed && Math.floor(game.time * 2.4) % 2 === 1) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudRed;
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText('HEAVY DAMAGE', W / 2, 150);
  }

  // Flash message in the centre.
  if (game.message && game.messageAge < 2.2) {
    const alpha = Math.max(0, 1 - game.messageAge / 2.2);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = game.messageColor || '#ffd94d';
    ctx.font = `700 30px ${FONT}`;
    ctx.shadowColor = game.messageColor || '#ffd94d';
    ctx.shadowBlur = 14;
    ctx.fillText(game.message, W / 2, 210);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  // Control hints, faint, bottom right corner.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(238, 246, 234, 0.55)';
  ctx.font = `400 12px ${FONT}`;
  ctx.fillText('Arrows / WASD fly · Shift throttle · Drag to steer · P pause · M mute', W - 24, H - 8);
}

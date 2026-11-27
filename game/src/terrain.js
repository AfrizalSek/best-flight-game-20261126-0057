// The valley floor: rolling hills, a winding river, a road, fields, forest
// patches, a town, and (on the landing sortie) the runway strip. Everything
// here is a pure function of distance along the track (d, metres) and lateral
// offset (x, metres), so the ground renderer, the physics and the screenshots
// all agree about the world.

import { VALLEY_HALF_WIDTH } from './config.js';

/** Size of one ground patch (field / forest / town cell), metres. */
export const GROUND_CELL = 160;

/** Rolling hill height of the valley floor at distance d, metres. */
export function hillHeight(d) {
  return (
    34 +
    26 * Math.sin(d * 0.0011 + 1.7) +
    14 * Math.sin(d * 0.0029 + 0.4) +
    7 * Math.sin(d * 0.0073 + 2.9)
  );
}

/** The valley walls rise steeply past the flat floor. */
export function wallHeight(x) {
  const over = Math.abs(x) - VALLEY_HALF_WIDTH;
  if (over <= 0) return 0;
  return over * over * 0.004 + over * 0.12;
}

/** Terrain height (metres above sea level) at distance d, lateral x. */
export function terrainHeight(d, x, mission) {
  // The landing sortie's strip sits on levelled ground: the hills blend
  // down to the runway's height for 900 m either side of it.
  let base = hillHeight(d);
  if (mission && mission.runwayAt) {
    const flat = hillHeight(mission.runwayAt);
    const span = 900;
    const dist = Math.min(Math.abs(d - mission.runwayAt), span) / span;
    const k = dist * dist * (3 - 2 * dist);
    base = flat + (base - flat) * k;
  }
  return base + wallHeight(x);
}

/** Where the river meanders across the valley at distance d, metres. */
export function riverCentre(d) {
  return 120 * Math.sin(d * 0.00042 + 0.8) + 40 * Math.sin(d * 0.0013 + 2.1);
}

/** Where the road runs at distance d, metres (opposite side from the river). */
export function roadCentre(d) {
  return -150 - 90 * Math.sin(d * 0.00053 + 3.4);
}

/** The runway strip, when the mission has one: { at, length } or null. */
export function runwayStrip(mission) {
  if (!mission.runwayAt) return null;
  return { at: mission.runwayAt, length: 900, halfWidth: 16 };
}

function hashCell(d, x) {
  const n = Math.sin(d * 12.9898 + x * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * What the ground looks like at (d, x): 'river', 'road', 'runway', 'town',
 * 'forest', or 'field' with a shade 0..2. The runway wins over everything
 * inside its strip; the river and road are ribbons across the valley.
 */
export function groundKind(d, x, mission) {
  const strip = runwayStrip(mission);
  if (strip && d >= strip.at && d <= strip.at + strip.length && Math.abs(x) < strip.halfWidth) {
    return 'runway';
  }
  if (Math.abs(x - riverCentre(d)) < 26) return 'river';
  if (Math.abs(x - roadCentre(d)) < 7) return 'road';
  const cellD = Math.floor(d / GROUND_CELL);
  const cellX = Math.floor(x / GROUND_CELL);
  const h = hashCell(cellD * 7.13, cellX * 3.71);
  if (h < 0.1) return 'town';
  if (h < 0.26) return 'forest';
  return `field${Math.floor(hashCell(cellD * 1.7, cellX * 9.3) * 3)}`;
}

/**
 * Ridge silhouette height (pixels, in sky space) for the far and near
 * mountain layers at a horizontal screen fraction u (0..1) and a heading
 * offset that scrolls them sideways.
 */
export function ridgeHeight(u, layer, heading) {
  const drift = heading * 0.004 * layer;
  const a = u * 6.283 + drift;
  if (layer === 1) {
    return 46 + 30 * Math.sin(a * 1.3 + 0.7) + 18 * Math.sin(a * 3.1 + 2.2);
  }
  return 78 + 44 * Math.sin(a * 0.9 + 2.4) + 26 * Math.sin(a * 2.3 + 0.5) + 12 * Math.sin(a * 5.7 + 4.1);
}

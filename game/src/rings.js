// The sortie's course: golden rings to thread and storm cells to avoid,
// laid out along the track when the mission starts, from a seed.

import { makeRandom, range } from './random.js';
import { terrainHeight } from './terrain.js';
import { RING } from './config.js';

/** Build the ring and storm layout for a mission from a seed.
 * Rev 6 (Ahmad, 27 Nov 00:43 WIB): consecutive rings may move sideways at
 * most ~40% of the arena width (arena 2 x 320 m = 640 m, so 256 m), and the
 * rings sit farther apart, so 10/10 rings are reachable at full speed
 * measured by lateral transfer time ring-to-ring, not bank angle. */
export function buildCourse(mission, seed) {
  const random = makeRandom(seed);
  const rings = [];
  const spacing = (mission.length - 800) / mission.rings;
  const MAX_LATERAL_STEP = 256;
  let prevX = 0;
  for (let i = 0; i < mission.rings; i += 1) {
    const d = 500 + spacing * i + range(random, -60, 60);
    const rawX = range(random, -190, 190);
    const x = Math.max(prevX - MAX_LATERAL_STEP, Math.min(prevX + MAX_LATERAL_STEP, rawX));
    prevX = x;
    rings.push({
      d,
      x,
      alt: range(random, mission.ringAltMin, mission.ringAltMax),
      got: false,
      passed: false,
    });
  }
  const storms = [];
  for (let i = 0; i < mission.storms; i += 1) {
    storms.push({
      d: range(random, 1200, mission.length - 400),
      x: range(random, -220, 220),
      alt: range(random, 90, 260),
      radius: range(random, 30, 46),
      hit: false,
    });
  }
  return { rings, storms };
}

/** The next ring the plane has not reached yet, or null. */
export function nextRing(course, distance) {
  for (const ring of course.rings) {
    if (!ring.got && !ring.passed && ring.d > distance - 30) return ring;
  }
  return null;
}

/** The autopilot's current target: next ring, or the runway threshold. */
export function autopilotTarget(course, mission, plane) {
  const ring = nextRing(course, plane.distance);
  if (ring) return { d: ring.d, x: ring.x, alt: ring.alt };
  if (mission.runwayAt) {
    // Hold above the ground until lined up on the centreline over the
    // threshold, then settle onto the strip, tracking the ground ahead so
    // the first dip under the wheels is the touchdown.
    const ahead = terrainHeight(plane.distance + 150, 0, mission);
    const linedUp =
      plane.distance >= mission.runwayAt - 100 && Math.abs(plane.lateral) < 12;
    if (!linedUp) {
      return { d: mission.runwayAt + 300, x: 0, alt: ahead + 25 };
    }
    return { d: mission.runwayAt + 300, x: 0, alt: ahead - 2 };
  }
  return { d: plane.distance + 400, x: 0, alt: 150 };
}

/**
 * Check ring passes and storm hits for the plane's new position.
 * Returns { rings: n, storm: boolean } for this step.
 */
export function checkCourse(plane, course) {
  const out = { rings: 0, storm: false };
  for (const ring of course.rings) {
    if (ring.got || ring.passed) continue;
    if (ring.d < plane.distance - 40) {
      ring.passed = true;
      continue;
    }
    if (Math.abs(ring.d - plane.distance) < RING.radius) {
      const dx = plane.lateral - ring.x;
      const dy = plane.altitude - ring.alt;
      if (dx * dx + dy * dy < RING.radius * RING.radius) {
        ring.got = true;
        out.rings += 1;
      }
    }
  }
  for (const storm of course.storms) {
    if (storm.hit) continue;
    const dz = storm.d - plane.distance;
    if (Math.abs(dz) < 30) {
      const dx = plane.lateral - storm.x;
      const dy = plane.altitude - storm.alt;
      if (dx * dx + dy * dy < storm.radius * storm.radius) {
        storm.hit = true;
        out.storm = true;
      }
    }
  }
  return out;
}

/** How many rings are left in this sortie. */
export function ringsLeft(course) {
  return course.rings.filter((ring) => !ring.got).length;
}

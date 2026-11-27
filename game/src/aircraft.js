// The aircraft: position, speed, attitude and fuel, plus the arcade flight
// model — bank to turn, pitch to climb and sink, throttle to speed up — and
// the autopilot the screenshot scenes fly with.

import { PLANE, RING, STEP } from './config.js';
import { terrainHeight } from './terrain.js';

/** Fresh aircraft state at the start of a sortie. */
export function createAircraft(mission) {
  return {
    distance: 0,
    lateral: 0,
    altitude: 150,
    speed: mission.baseSpeed,
    throttle: 0.62,
    heading: 0,
    pitch: 0,
    roll: 0,
    verticalSpeed: 0,
    fuel: 100,
    damage: 0,
    ringsGot: 0,
    score: 0,
    crashed: false,
    landed: false,
    crashReason: '',
    shake: 0,
  };
}

/**
 * One fixed step of flight. `control` is { pitch: -1..1, roll: -1..1,
 * throttle: -1..1 } where pitch +1 is nose up. Returns an event string:
 * 'crash-terrain', 'crash-storm', 'landed' or ''.
 */
export function stepAircraft(plane, control, mission, dt = STEP) {
  if (plane.crashed || plane.landed) return '';

  // Throttle aims the speed; climbing bleeds speed, sinking gains it.
  plane.throttle = Math.max(0, Math.min(1, plane.throttle + control.throttle * dt * 0.9));
  const targetSpeed =
    PLANE.minSpeed + (PLANE.maxSpeed - PLANE.minSpeed) * plane.throttle;
  let speed = plane.speed + (targetSpeed - plane.speed) * dt * 0.55;
  // Climbing bleeds speed, sinking gains it: gravity along the flight path.
  speed -= 9.81 * Math.sin((plane.pitch * Math.PI) / 180) * dt;
  plane.speed = Math.max(18, Math.min(PLANE.maxSpeed + 12, speed));

  // Bank rolls the plane; the heading follows the bank at the coordinated
  // turn rate (g * tan(bank) / speed), so a steep bank at low speed turns
  // fastest and the nose never whips around. The roll builds at a
  // deliberate pace — a heavy jet, not a twitchy drone — so the pilot
  // plans the turn early. But the moment the stick is released, or the
  // pilot reverses the turn, the jet snaps through level fast: no
  // drifting on after the turn ("mbandang"), and counter-steering is
  // never a slow grind across the whole bank range.
  const targetRoll = control.roll * PLANE.maxBank;
  const towardZero =
    targetRoll === 0 ||
    (plane.roll !== 0 && Math.sign(targetRoll) !== Math.sign(plane.roll)) ||
    Math.abs(targetRoll) < Math.abs(plane.roll);
  const rollRate = towardZero ? 8.0 : 6.0;
  plane.roll += (targetRoll - plane.roll) * dt * rollRate;
  const turnRate =
    (9.81 * Math.tan((plane.roll * Math.PI) / 180) / Math.max(30, plane.speed)) *
    (180 / Math.PI);
  plane.heading += turnRate * dt;
  // Mbandang, part 2: levelling the wings alone does not stop the drift —
  // the heading stays stuck at the turned value, so the jet keeps sliding
  // sideways down the valley. Once the wings are level and the stick is
  // free, the jet weathervanes back to the centreline instead.
  if (control.roll === 0 && Math.abs(plane.roll) < 8) {
    plane.heading += (0 - plane.heading) * dt * 3.0;
  }
  plane.lateral += Math.sin((plane.heading * Math.PI) / 180) * plane.speed * dt;
  plane.lateral = Math.max(-460, Math.min(460, plane.lateral));

  // Pitch sets the vertical speed; the nose follows with a lag.
  const targetPitch = control.pitch * 14;
  plane.pitch += (targetPitch - plane.pitch) * dt * 2.6;
  plane.verticalSpeed =
    Math.sin((plane.pitch * Math.PI) / 180) * plane.speed * 0.9;
  plane.altitude += plane.verticalSpeed * dt;
  plane.distance += plane.speed * dt;

  // Fuel burns with throttle; empty tanks mean a dead engine.
  if (plane.throttle > 0.02) {
    plane.fuel -= PLANE.fuelBurn * plane.throttle * dt;
  }
  if (plane.fuel <= 0) {
    plane.fuel = 0;
    plane.throttle = 0;
  }

  // Terrain: a graze on the walls hurts, a hit on the floor ends the flight.
  const ground = terrainHeight(plane.distance, plane.lateral, mission);
  const clearance = plane.altitude - ground;
  if (clearance <= 0) {
    if (plane.speed < 72 && Math.abs(plane.verticalSpeed) < 7 && mission.runwayAt) {
      const strip = plane.distance - mission.runwayAt;
      if (strip >= 0 && strip <= 900 && Math.abs(plane.lateral) < 16) {
        plane.landed = true;
        plane.altitude = ground;
        plane.score += 500 + Math.round(plane.fuel) * 2;
        return 'landed';
      }
    }
    plane.crashed = true;
    plane.altitude = ground;
    plane.crashReason =
      Math.abs(plane.lateral) > 320 ? 'Clipped the valley wall' : 'Flew into the ground';
    return 'crash-terrain';
  }
  if (clearance < 12 && plane.speed > 60) {
    plane.damage += PLANE.grazeDamage * dt;
    plane.shake = Math.max(plane.shake, 0.5);
    if (plane.damage >= 100) {
      plane.crashed = true;
      plane.crashReason = 'Airframe gave out after the graze';
      return 'crash-terrain';
    }
  }

  if (plane.shake > 0) plane.shake = Math.max(0, plane.shake - dt * 1.4);
  return '';
}

/** Score for passing through a ring. */
export function collectRing(plane) {
  plane.ringsGot += 1;
  plane.score += RING.points;
  plane.fuel = Math.min(100, plane.fuel + PLANE.ringFuel);
}

/** Damage from flying through a storm cell. */
export function hitStorm(plane) {
  plane.damage += PLANE.stormDamage;
  plane.shake = 1;
  if (plane.damage >= 100) {
    plane.crashed = true;
    plane.crashReason = 'Torn apart in the storm cell';
    return true;
  }
  return false;
}

/**
 * Autopilot for the screenshot scenes: steers toward the next ring (or the
 * runway centreline on final), holds a sensible altitude and throttle.
 * `lookAhead` scales how early it reacts; a small value flies sloppily.
 */
export function autopilot(plane, nextTarget, mission, lookAhead = 1) {
  const control = { pitch: 0, roll: 0, throttle: 0 };
  if (!nextTarget) return control;
  const dx = nextTarget.x - plane.lateral;
  const dz = Math.max(40, nextTarget.d - plane.distance);
  const wantHeading = (Math.atan2(dx, dz) * 180) / Math.PI;
  let headingError = wantHeading - plane.heading;
  while (headingError > 180) headingError -= 360;
  while (headingError < -180) headingError += 360;
  control.roll = Math.max(-1, Math.min(1, headingError / 7)) * lookAhead;
  const wantAlt = clearedAltitude(plane, nextTarget, mission);
  const altError = wantAlt - plane.altitude;
  control.pitch = Math.max(-1, Math.min(1, altError / 30)) * lookAhead;
  // On final approach, slow down for the landing.
  const onFinal = mission.runwayAt && plane.distance > mission.runwayAt - 1500;
  const wantSpeed = onFinal ? 55 : mission.baseSpeed + 8;
  control.throttle = Math.max(-1, Math.min(1, (wantSpeed - plane.speed) / 25));
  return control;
}

/**
 * Keep the autopilot off the hills: raise its altitude target so the
 * descent to a ring or the runway never cuts through a crest. `nextTarget`
 * is the raw target; the returned altitude clears the terrain ahead.
 */
export function clearedAltitude(plane, nextTarget, mission) {
  const nearStrip =
    mission.runwayAt &&
    plane.distance > mission.runwayAt - 100 &&
    Math.abs(plane.lateral) < 12;
  if (nearStrip) return nextTarget.alt;
  const ahead = terrainHeight(plane.distance + 220, plane.lateral, mission);
  return Math.max(nextTarget.alt, ahead + 28);
}

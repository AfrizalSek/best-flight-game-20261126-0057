// The screenshot scenes behind ?shot=start|play|land|end. Each one plays the
// real rules forward from a fresh sortie for a fixed stretch, steered by the
// autopilot, so the frame is what a real game looks like and the same seed
// always gives the same frame. The play pilot looks well ahead and flies
// cleanly; the end pilot reacts late and is caught out by the valley.

import { MISSIONS, STEP } from './config.js';
import { autopilot, collectRing, createAircraft, hitStorm, stepAircraft } from './aircraft.js';
import { autopilotTarget, buildCourse, checkCourse, nextRing } from './rings.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

/** Run the simulation forward, steered by the autopilot, until `stop` says so. */
function runSim(game, missionIndex, lookAhead, stop) {
  game.missionIndex = missionIndex;
  game.mission = MISSIONS[missionIndex];
  game.plane = createAircraft(game.mission);
  game.course = buildCourse(game.mission, game.seed + missionIndex * 7919);
  game.particles = [];
  game.time = 0;
  const limit = END_LIMIT_SECONDS / STEP;
  for (let i = 0; i < limit; i += 1) {
    const plane = game.plane;
    game.time += STEP;
    const control = autopilot(plane, autopilotTarget(game.course, game.mission, plane), game.mission, lookAhead);
    const event = stepAircraft(plane, control, game.mission, STEP);
    const hits = checkCourse(plane, game.course);
    for (let n = 0; n < hits.rings; n += 1) collectRing(plane);
    if (hits.storm) hitStorm(plane);
    game.nextRing = nextRing(game.course, plane.distance);
    if (event === 'crash-terrain' || event === 'landed') break;
    if (!game.mission.runwayAt && game.course.rings.every((ring) => ring.got || ring.passed)) break;
    if (stop && stop(game)) break;
    if (plane.distance > game.mission.length + 600) {
      plane.crashed = true;
      plane.crashReason = 'Flew past the valley with rings still unflown';
      break;
    }
  }
  return game;
}

/**
 * Set `game` to the named scene and return the screen to draw over it and
 * the best score to show. Any other name is the title scene.
 */
export function stageShot(name, game, seed) {
  game.seed = seed;
  if (name === 'play') {
    runSim(game, 0, 1, (g) => g.time >= PLAY_SECONDS);
    return { screen: 'play', best: Math.max(game.plane.score, 0) };
  }
  if (name === 'land') {
    runSim(game, 2, 1, (g) => g.plane.distance >= g.mission.runwayAt - 380);
    return { screen: 'play', best: Math.max(game.plane.score, 0) };
  }
  if (name === 'end') {
    // A hurried pilot: sluggish on the stick, nose drifting down, throttle
    // half-hearted — the valley catches it, as it catches hurried players.
    const reckless = (g) => {
      const control = autopilot(g.plane, autopilotTarget(g.course, g.mission, g.plane), g.mission, 0.35);
      control.pitch = -0.6;
      control.throttle = -0.4;
      return control;
    };
    game.missionIndex = 0;
    game.mission = MISSIONS[0];
    game.plane = createAircraft(game.mission);
    game.course = buildCourse(game.mission, game.seed);
    game.particles = [];
    game.time = 0;
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      const plane = game.plane;
      game.time += STEP;
      const event = stepAircraft(plane, reckless(game), game.mission, STEP);
      const hits = checkCourse(plane, game.course);
      for (let n = 0; n < hits.rings; n += 1) collectRing(plane);
      if (hits.storm) hitStorm(plane);
      game.nextRing = nextRing(game.course, plane.distance);
      if (event === 'crash-terrain' || event === 'landed') break;
    }
    return { screen: game.plane.crashed ? 'crashed' : 'play', best: Math.max(game.plane.score, 0) };
  }
  runSim(game, 0, 1, (g) => g.time >= START_SECONDS);
  return { screen: 'title', best: 0 };
}

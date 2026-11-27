// Meridian Skies — the game loop, screens and scoring. One canvas, one loop:
// a fixed-step simulation at 60 Hz, rendered every animation frame, with
// the world, the instruments and the menu screens drawn on top.

import { BEST_KEY, FIELD, MISSIONS, STEP } from './config.js';
import { makeRandom, range } from './random.js';
import { autopilot, collectRing, createAircraft, hitStorm, stepAircraft } from './aircraft.js';
import { autopilotTarget, buildCourse, checkCourse, nextRing } from './rings.js';
import { playCrash, playLand, playRing, playWarning, toggleMute, unlockAudio, updateEngine } from './audio.js';
import { createInput, readControl, takeClicks } from './input.js';
import { drawHud } from './hud.js';
import {
  drawComplete,
  drawCrashed,
  drawHowTo,
  drawPaused,
  drawTitle,
  drawVictory,
  drawWorld,
  project,
} from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

/** Keep the 16:9 playfield undistorted on any window, phone included. */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - FIELD.width * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - FIELD.height * scale) / 2)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 20261126);

function loadBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Private mode: the best score just does not persist.
  }
}

function makeClouds(random) {
  const clouds = [];
  for (let i = 0; i < 14; i += 1) {
    clouds.push({
      u: random(),
      y: range(random, 36, 250),
      s: range(random, 0.5, 1.5),
      depth: range(random, 0.35, 1),
    });
  }
  return clouds;
}

const game = {
  screen: 'title',
  missionIndex: 0,
  mission: MISSIONS[0],
  plane: null,
  course: null,
  particles: [],
  clouds: makeClouds(makeRandom(seed)),
  time: 0,
  message: '',
  messageAge: 99,
  messageColor: '#ffd94d',
  best: loadBest(),
  totalScore: 0,
  finishKind: '',
  nextRing: null,
  muted: false,
  buttons: [],
};

function startMission(index) {
  game.missionIndex = index;
  game.mission = MISSIONS[index];
  game.plane = createAircraft(game.mission);
  game.course = buildCourse(game.mission, seed + index * 7919);
  game.particles = [];
  game.screen = 'play';
  game.message = game.missionIndex === 2 ? 'FIND THE STRIP — THEN LAND' : 'THREAD THE RINGS';
  game.messageAge = 0;
  game.messageColor = '#ffd94d';
  game.time = 0;
  announce(`${game.mission.name}. ${game.mission.brief}`);
}

function showMessage(text, color = '#ffd94d') {
  game.message = text;
  game.messageAge = 0;
  game.messageColor = color;
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function burstAtRing(ring) {
  const p = project(game.plane, ring.x, ring.alt, ring.d);
  if (!p) return;
  for (let i = 0; i < 26; i += 1) {
    const angle = (i / 26) * Math.PI * 2;
    game.particles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(angle) * (60 + (i % 5) * 30),
      vy: Math.sin(angle) * (60 + (i % 5) * 30),
      life: 0.7,
      maxLife: 0.7,
      size: 3 + (i % 3),
      color: i % 3 === 0 ? '#fff3c4' : '#ffc93c',
    });
  }
}

function crashSmoke() {
  for (let i = 0; i < 40; i += 1) {
    game.particles.push({
      x: FIELD.width / 2 + (Math.random() - 0.5) * 120,
      y: 470 + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 40,
      vy: -30 - Math.random() * 50,
      life: 1.4,
      maxLife: 1.4,
      size: 6 + Math.random() * 10,
      color: i % 2 === 0 ? '#55565c' : '#2c2c30',
    });
  }
}

function finishMission(kind) {
  game.finishKind = kind;
  game.totalScore += game.plane.score;
  if (game.plane.score > game.best) {
    game.best = game.plane.score;
    saveBest(game.best);
  }
  if (kind === 'landed') {
    playLand();
    game.screen = 'complete';
    announce(`Sortie complete. Landed. Score ${game.plane.score}.`);
  } else {
    game.plane.score += 250;
    game.totalScore += 250;
    playLand();
    game.screen = 'complete';
    announce(`Sortie complete. All rings threaded. Score ${game.plane.score}.`);
  }
}

function crashFlight() {
  playCrash();
  crashSmoke();
  game.screen = 'crashed';
  if (game.plane.score > game.best) {
    game.best = game.plane.score;
    saveBest(game.best);
  }
  announce(`Crashed. ${game.plane.crashReason}. Score ${game.plane.score}.`);
}

function step(dt) {
  game.time += dt;
  game.messageAge += dt;
  const plane = game.plane;
  if (game.screen !== 'play' || !plane) return;

  const control = readControl(input);
  const event = stepAircraft(plane, control, game.mission, dt);
  const hits = checkCourse(plane, game.course);
  for (let i = 0; i < hits.rings; i += 1) {
    const ring = game.course.rings.find((item) => item.got && !item.celebrated);
    if (ring) {
      ring.celebrated = true;
      burstAtRing(ring);
    }
    collectRing(plane);
    playRing();
    showMessage(`RING +100  ·  FUEL +5%`, '#7ee787');
  }
  if (hits.storm) {
    const destroyed = hitStorm(plane);
    showMessage('STORM HIT — DAMAGE!', '#ff5a4e');
    playWarning();
    if (destroyed) {
      crashFlight();
      return;
    }
  }
  if (event === 'landed') {
    finishMission('landed');
    return;
  }
  if (event === 'crash-terrain') {
    crashFlight();
    return;
  }
  // Sorties 1 and 2 are decided the moment the last ring is resolved:
  // every ring threaded is a pass, any missed ring fails on the spot
  // instead of flying on to the end of the course.
  if (!game.mission.runwayAt && game.course.rings.every((ring) => ring.got || ring.passed)) {
    if (game.plane.ringsGot === game.mission.rings) {
      finishMission('rings');
    } else {
      const missed = game.course.rings.filter((ring) => ring.passed).length;
      plane.crashed = true;
      plane.crashReason = `Missed ${missed} ring${missed > 1 ? 's' : ''} — sortie failed`;
      crashFlight();
    }
    return;
  }
  // Flying past the end of the course without the rings fails the sortie;
  // on the landing sortie the strip itself is the end of the course.
  const courseEnd = game.mission.runwayAt
    ? game.mission.runwayAt + 1100
    : game.mission.length + 600;
  if (plane.distance > courseEnd) {
    plane.crashed = true;
    plane.crashReason = 'Flew past the valley with rings still unflown';
    crashFlight();
    return;
  }
  if (plane.fuel < 25 && Math.floor(game.time) !== Math.floor(game.time - dt)) {
    playWarning();
  }
  game.nextRing = nextRing(game.course, plane.distance);
  updateEngine(plane.speed, plane.throttle, true);
  for (const particle of game.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);
}

function draw() {
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  if (!game.plane) {
    game.plane = createAircraft(game.mission);
    game.course = buildCourse(game.mission, seed);
  }
  drawWorld(ctx, game);
  if (game.screen === 'play' || game.screen === 'paused') {
    drawHud(ctx, game);
  }
  game.buttons = [];
  if (game.screen === 'title') game.buttons = drawTitle(ctx, game);
  if (game.screen === 'howto') game.buttons = drawHowTo(ctx);
  if (game.screen === 'paused') game.buttons = drawPaused(ctx);
  if (game.screen === 'complete') game.buttons = drawComplete(ctx, game);
  if (game.screen === 'crashed') game.buttons = drawCrashed(ctx, game);
  if (game.screen === 'victory') game.buttons = drawVictory(ctx, game);
}

function hitButton(point) {
  for (const button of game.buttons) {
    if (
      point.x >= button.x &&
      point.x <= button.x + button.w &&
      point.y >= button.y &&
      point.y <= button.y + button.h
    ) {
      return button.id;
    }
  }
  return null;
}

function handleButton(id) {
  unlockAudio();
  if (id === 'start' || id === 'restart') {
    startMission(id === 'start' ? 0 : game.missionIndex);
  } else if (id === 'howto') {
    game.screen = 'howto';
  } else if (id === 'back' || id === 'resume') {
    game.screen = id === 'back' ? 'title' : 'play';
  } else if (id === 'title') {
    game.screen = 'title';
    game.totalScore = 0;
  } else if (id === 'next') {
    startMission(game.missionIndex + 1);
  } else if (id === 'victory') {
    game.screen = 'victory';
  }
}

const input = createInput(canvas, {
  confirm() {
    unlockAudio();
    if (game.screen === 'title') startMission(0);
    else if (game.screen === 'complete') {
      if (game.missionIndex < 2) startMission(game.missionIndex + 1);
      else game.screen = 'victory';
    } else if (game.screen === 'crashed' || game.screen === 'victory') {
      startMission(0);
    } else if (game.screen === 'howto') game.screen = 'title';
  },
  pause() {
    if (game.screen === 'play') game.screen = 'paused';
    else if (game.screen === 'paused') game.screen = 'play';
  },
  mute() {
    game.muted = toggleMute();
    showMessage(game.muted ? 'SOUND OFF' : 'SOUND ON');
  },
  restart() {
    if (game.screen === 'play' || game.screen === 'paused' || game.screen === 'crashed') {
      startMission(game.missionIndex);
    }
  },
  help() {
    if (game.screen === 'play') game.screen = 'paused';
    else if (game.screen === 'title') game.screen = 'howto';
  },
});

function handleClicks() {
  for (const click of takeClicks(input)) {
    unlockAudio();
    const id = hitButton(click);
    if (id) handleButton(id);
  }
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  accumulator += elapsed;
  while (accumulator >= STEP) {
    step(STEP);
    accumulator -= STEP;
  }
  handleClicks();
  draw();
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot scenes: play the real rules forward deterministically, then
  // draw one frame and stop, so the shot is the same every time.
  const staged = stageShot(shotName, game, seed);
  game.screen = staged.screen;
  game.best = staged.best;
  draw();
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}

// A read-only handle for automated play-testing; the game never reads it.
window.__game = game;

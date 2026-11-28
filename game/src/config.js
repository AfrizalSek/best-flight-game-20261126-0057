// Meridian Skies — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Metres the plane travels forward each second at 1 m/s of speed. */
export const METRES_PER_SECOND = 1;

/** Where the horizon sits on the 720-high screen. */
export const HORIZON_Y = 300;

/** Camera focal length for the perspective projection, in pixels. */
export const FOCAL = 420;

/** The valley the sorties fly through: |x| past this is rising mountain wall. */
export const VALLEY_HALF_WIDTH = 320;

/** Ground rendered to this small buffer, then scaled up: cheap and soft. */
export const GROUND_BUFFER = { width: 640, height: 360 };

export const PLANE = {
  /** Cruise speed the throttle aims for, m/s. */
  minSpeed: 38,
  maxSpeed: 132,
  /** Climb and sink rates at full pitch, m/s. */
  climbRate: 26,
  sinkRate: 30,
  /** Bank angle at full roll, degrees; heading follows the bank. Rev 7: 52 -> 60, sharper turns (Ahmad: turn not sharp enough, 9/10). */
  maxBank: 60,
  /** Lateral speed at full bank, m/s. */
  lateralSpeed: 95,
  /** Fuel burnt per second at full throttle, percent. */
  fuelBurn: 1.15,
  /** Fuel a ring gives back, percent. */
  ringFuel: 5,
  /** Damage a storm cloud deals, percent. */
  stormDamage: 16,
  /** Damage a hard ground graze deals. */
  grazeDamage: 34,
};

export const RING = {
  /** Ring radius, metres: the plane must pass within this of the centre. */
  radius: 30,
  points: 100,
};

/** Rev 8 (Ahmad, 28 Nov 02:19 WIB): ring placement only — lengths +25%
 * (sortie 1: 8800 -> 10800, spacing 800 -> 1000 m; sortie 2: 7500 -> 9200;
 * sortie 3: 5200 -> 6300, runwayAt follows length). MAX_LATERAL_STEP stays
 * 256 in rings.js; no steering/bank number changed. */
export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'SORTIE 1 — RING RUN',
    brief: 'Fly the valley and thread all 10 golden rings.',
    rings: 10,
    length: 10800,
    baseSpeed: 62,
    storms: 2,
    ringAltMin: 110,
    ringAltMax: 250,
  },
  {
    id: 'river-dash',
    name: 'SORTIE 2 — RIVER DASH',
    brief: 'Low and fast along the river. 12 rings, storm cells ahead.',
    rings: 12,
    length: 9200,
    baseSpeed: 78,
    storms: 6,
    ringAltMin: 70,
    ringAltMax: 200,
  },
  {
    id: 'valley-landing',
    name: 'SORTIE 3 — VALLEY LANDING',
    brief: 'Thread 6 rings, then put Kestrel down on the valley strip.',
    rings: 6,
    length: 6300,
    baseSpeed: 68,
    storms: 3,
    ringAltMin: 90,
    ringAltMax: 220,
    runwayAt: 6300,
  },
];

export const PALETTE = {
  skyTop: '#2f6db3',
  skyMid: '#7fb2dd',
  skyHorizon: '#cfe4f2',
  sun: '#fff3c4',
  mountainFar: '#7d9cc4',
  mountainNear: '#4f7396',
  fieldA: '#6da24f',
  fieldB: '#8aa854',
  fieldC: '#b8a75e',
  forest: '#3e7a3a',
  town: '#9a938a',
  river: '#3f8fd2',
  road: '#6b6f75',
  runway: '#3c4148',
  runwayLine: '#f5f0dc',
  ring: '#ffc93c',
  ringGlow: '#ff9d00',
  planeBody: '#e8edf2',
  planeAccent: '#d8402e',
  planeCanopy: '#1d3a5f',
  hud: '#d9f7c4',
  hudDim: '#9fc98a',
  hudAmber: '#ffb347',
  hudRed: '#ff5a4e',
  panel: 'rgba(8, 24, 40, 0.72)',
  panelBorder: 'rgba(217, 247, 196, 0.35)',
  text: '#eef6ea',
  muted: '#a8bfa5',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'meridian-skies.best';

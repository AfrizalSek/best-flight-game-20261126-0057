// Playwright driver: takes the 4 entry screenshots and play-tests the game
// with real input (click START, fly with keys, pause, restart), reporting
// console errors and the live game state. Run: node tools/shoot.mjs
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const BASE = 'http://localhost:8080';
const EXE = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`;

const shots = [
  { name: '1-cover.jpg', query: '?shot=play&seed=20261126', viewport: { width: 1280, height: 720 } },
  { name: '2-start.jpg', query: '?shot=start&seed=20261126', viewport: { width: 1280, height: 720 } },
  { name: '3-land.jpg', query: '?shot=land&seed=20261126', viewport: { width: 1280, height: 720 } },
  { name: '4-phone.jpg', query: '?shot=play&seed=20261126', viewport: { width: 480, height: 854 } },
];

const browser = await chromium.launch({ executablePath: EXE });
const errors = [];
const results = { shots: [], playtest: {} };

for (const shot of shots) {
  const page = await browser.newPage({ viewport: shot.viewport });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${shot.name}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`${shot.name}: ${err.message}`));
  await page.goto(`${BASE}/${shot.query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${ROOT}screenshots/${shot.name}`, type: 'jpeg', quality: 82 });
  const state = await page.evaluate(() => ({
    screen: window.__game.screen,
    score: window.__game.plane?.score,
    rings: window.__game.plane?.ringsGot,
    distance: Math.round(window.__game.plane?.distance ?? 0),
    altitude: Math.round(window.__game.plane?.altitude ?? 0),
  }));
  results.shots.push({ ...shot, state });
  console.log(`shot ${shot.name}:`, JSON.stringify(state));
  await page.close();
}

// Interactive play-test: no ?shot, real clicks and keys.
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`playtest: ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`playtest: ${err.message}`));
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 15000 });
await page.waitForTimeout(600);
const before = await page.evaluate(() => ({ screen: window.__game.screen }));
await page.mouse.click(640, 323); // START FLYING button (logical coords = screen coords here)
await page.waitForTimeout(300);
await page.keyboard.down('ArrowUp');
await page.keyboard.down('ArrowRight');
await page.waitForTimeout(2500);
await page.keyboard.up('ArrowRight');
await page.keyboard.down('ArrowLeft');
await page.waitForTimeout(2000);
await page.keyboard.up('ArrowLeft');
await page.keyboard.up('ArrowUp');
const mid = await page.evaluate(() => ({
  screen: window.__game.screen,
  score: window.__game.plane.score,
  rings: window.__game.plane.ringsGot,
  distance: Math.round(window.__game.plane.distance),
  altitude: Math.round(window.__game.plane.altitude),
  speed: Math.round(window.__game.plane.speed),
  fuel: Math.round(window.__game.plane.fuel),
}));
await page.screenshot({ path: '/tmp/playtest-mid.jpg', type: 'jpeg', quality: 82 });
await page.keyboard.press('p');
await page.waitForTimeout(300);
const paused = await page.evaluate(() => window.__game.screen);
await page.keyboard.press('p');
await page.waitForTimeout(300);
await page.keyboard.press('r');
await page.waitForTimeout(300);
const restarted = await page.evaluate(() => ({
  screen: window.__game.screen,
  distance: Math.round(window.__game.plane.distance),
  score: window.__game.plane.score,
}));
results.playtest = { before, mid, paused, restarted };
console.log('playtest:', JSON.stringify(results.playtest, null, 2));
console.log('console errors:', errors.length ? errors : 'none');
await browser.close();

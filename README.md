# Meridian Skies — Kestrel Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/AfrizalSek/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/AfrizalSek/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

An original flight game for the make.fun best-flight-game-20261126-0057
bounty. Fly the Kestrel 07 jet through the Meridian Valley in three
sorties: thread golden rings, dodge storm cells, mind the fuel, and put
her down on the valley strip.

## Play

Serve `game/` with any static server and open `index.html`, or run:

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no network request: every file the game loads lives under
`game/`, and all art and sound are drawn and synthesised in code.

## Controls

- **Arrow keys / WASD** — bank and pitch
- **Shift / Ctrl** — throttle up and down
- **Mouse / finger drag** — steer
- **P** pause · **M** mute · **R** restart · **Enter** confirm

## The sorties

1. **Ring Run** — thread all 10 golden rings through the valley.
2. **River Dash** — 12 rings, low and fast along the river, storm cells ahead.
3. **Valley Landing** — 6 rings, then land on the valley strip: slow under
   260 km/h, gentle descent, stay on the centreline.

Rings give +100 points and +5% fuel. A landing pays +500 plus a fuel
bonus. Best score is kept in the browser.

## Layout

- `game/index.html` — the page; `game/src/` holds the game, one job per file:
  `config.js` (tuning), `terrain.js` (valley, river, runway),
  `aircraft.js` (flight model and autopilot), `rings.js` (course),
  `audio.js` (synthesised sound), `input.js` (keyboard, mouse, touch),
  `hud.js` (instruments), `render.js` (world and screens), `main.js`
  (loop and scoring), `shots.js` (deterministic screenshot scenes).
- `main.ts` — the entry program (Node 22): copies `game/` and
  `screenshots/` to `/output` and writes `/output/dossier.json`.
- `screenshots/` — real renders of the game in a browser; the first by
  name is the cover. Regenerate with `node tools/shoot.mjs`
  (Playwright + Chromium) while `node serve.ts` runs.

## License

MIT. See `LICENSE`.

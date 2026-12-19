# Gale Courier — Rings of the Ember Archipelago

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261219-1200/pasukangaming/best-flight-game-20261219/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261219-1200/pasukangaming/best-flight-game-20261219/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

![Gale Courier mid-flight](screenshots/1-flight.jpg)

You are the Ember Post's last sky courier. Thread the glowing rings of the
Ember Archipelago in order, dodge sky-mines, lighthouse towers and island
peaks, ride the crosswind — and dive through the golden delivery beacon
before the storm clock runs out. Clear all three courses to become
Postmaster of the Ember Isles.

A complete, original browser flight game: pseudo-3D chase camera rendered on
a 2D canvas, zero dependencies, zero external requests, works fully offline
from `game/index.html`.

## Courses

| Course | Rings | Character |
|---|---|---|
| 🏮 Lantern Shoals | 8 | A gentle dawn run over fishing lanterns and low islets |
| 👑 The Broken Crown | 12 | Jagged peaks, lighthouse towers, a crosswind with opinions |
| ⛈️ Stormgate Run | 16 | Tight rings, thick minefields, wind that shoves back |

Three difficulties (Cadet / Pilot / Ace) scale the storm clock, hull, wind,
ring size and score multiplier. Courses are seeded, so every run of a course
is the same fair fight.

## How to fly

- **Pitch & roll** — `W`/`S` or `↑`/`↓` climb and dive; `A`/`D` or `←`/`→`
  bank into turns. The mouse steers too; hold the mouse button to boost.
- **Throttle** — `Shift`/`+` faster, `Ctrl`/`−` slower. Climbing bleeds
  speed; dive to regain it. Too slow while nose-up and you **stall**.
- **Boost** — `Space` burns the boost tank. Threading a ring dead-centre
  refills it, builds your combo multiplier and buys storm-clock seconds.
- **Objective** — rings in order (gold is next, with a marker and radar),
  then the beacon. Green canisters refuel, orange crates are bonus cargo,
  wrenches patch the hull, purple cells refill boost.
- **Hazards** — sky-mines, towers and peaks chew your hull; crosswind
  pushes you sideways; fuel and the clock are always ticking.
- `P`/`Esc` pause · `M` mute · `R` restart · `Enter` confirm.

## What's inside

- Full flight HUD: compass tape, airspeed and altitude tapes, throttle /
  boost / hull / fuel gauges, storm clock, score + combo, delivery-route
  pips, wind readout, heading-up radar with sweep, objective marker with
  distance, stall / fuel / hull / crosswind warnings.
- Living world: sunset sea with sun-glitter and a moving grid, faceted
  islands with palms and snow caps, blinking lighthouses with rotating
  beams, bobbing mines, drifting clouds, bird flocks, particles, damage
  vignette and boost speed-lines.
- All sound synthesised with WebAudio — engine and propeller that follow
  your throttle, ring chimes that climb with your combo, stall horn,
  fanfare. No audio files.
- Title screen with course + difficulty select and how-to-play, pause,
  course-clear and campaign-win screens with star rating, crash screen
  with the cause of loss, persistent best score (`localStorage`).

## Run it

Open `game/index.html` in any desktop browser, or serve it:

```sh
node serve.ts        # http://localhost:8137/
```

Build the make.fun dossier:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/flight-out node main.ts
```

Screenshot staging for reviewers: `game/index.html?shot=play` (also
`title`, `win`, `loss`).

## Layout

- `game/index.html`, `game/style.css` — page and menu styling
- `game/src/world.js` — seeded course generation (rings, islands, hazards)
- `game/src/render.js` — pseudo-3D renderer and HUD
- `game/src/game.js` — flight model, input, screens, scoring
- `game/src/audio.js` — WebAudio synthesis
- `main.ts` / `serve.ts` — dossier build and local server
- `vendor/makefun-game.ts` — make.fun kit library (byte-identical copy)

## License

MIT — see [LICENSE](LICENSE).

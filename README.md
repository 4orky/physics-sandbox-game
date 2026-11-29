# Scrapyard Tumble — Junkyard Physics Sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/4orky/physics-sandbox-game/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/4orky/physics-sandbox-game/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A complete, original physics sandbox game for the [make.fun physics sandbox bounty](https://make.fun/c/best-physics-sandbox-game-20261129-0300). Build with beams, ropes, balls, wheels and crates on a hand-written Verlet physics engine — then swing the wrecking ball, drive the cart, and knock every starred crate off its perch.

## How to play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit http://localhost:8080). No build step, no network requests — every script and sound is a file under `game/` or synthesised in code.

- **Build** — pick a tool from the left toolbar (`1`–`7`, or click):
  - **Beam** — drag between two points; ends snap onto nearby joints so structures hold together. Over-stressed beams glow red, then snap.
  - **Ball / Wheel / Crate** — click to drop one. Wheels roll; crates are stiff little boxes that hold their shape until they break.
  - **Rope** — drag between two points; pulls only, never pushes. Hang a swing from the crane rail.
  - **Pin** — click a joint to pin it to the sky (click again to free it).
  - **Eraser** — click a part to remove it.
- **Move things** — right-drag (or Shift-drag) any joint to grab and pull it while the world runs.
- **Drive** — `A` / `D` drive the cart's wheels. Build it a bridge and it will cross.
- **Break things** — `W` swings the wrecking ball, `Q` shakes the yard with a quake, `G` flips gravity, `Space` pauses, `C` clears, `R` resets, `L` changes level, `M` mutes.
- **The challenge** — three levels: **Star Tower** (knock all 6 starred crates off the platform, +100 each), **Gap Crossing** (bridge the gap, drive the cart to the flag, +250), **Pyramid Panic** (flatten the pyramid, every crate off its perch scores). Clearing a level pays a +250 bonus.

Every sound is synthesised with the Web Audio API (thuds, snaps, booms, a little win fanfare). Nothing is copied from any commercial game: the idea, art, sounds and names are original.

## Layout

- `game/` — the playable game as static files (`index.html` plus `src/`: `config.js` tuning, `random.js` seeded RNG, `physics.js` the Verlet engine, `parts.js` part factories, levels and scoring, `world.js` the game state and juice, `render.js` all drawing, `input.js` mouse and keyboard, `audio.js` synthesised sound, `shots.js` staged screenshot scenes, `main.js` boot and loop)
- `screenshots/` — 4 real renders of the game's own code: parts in motion, the tower mid-collapse, the build toolbar with a half-built bridge, and the toppled result
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library
- `serve.ts` — a tiny static server for local play-testing
- `shots.json` — the four screenshot scenes and their URLs
- `vendor/makefun-game.ts` — the kit's library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=farrisblake-55155&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>

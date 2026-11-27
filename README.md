# Pirate Battle

Top-down naval shooter made with React, TypeScript and PixiJS for the Jungle Gaming front-end challenge.
Sail between islands, sink enemy ships and climb the ranking before the time runs out.

**Live demo:** [https://pirate-battle-beta-ten.vercel.app/](https://pirate-battle-beta-ten.vercel.app/)

## Stack

| Responsibility                              | Technology               |
| ------------------------------------------- | ------------------------ |
| Menus, forms, HUD, dialogs                  | React 19                 |
| Language                                    | TypeScript (strict mode) |
| Game rendering                              | PixiJS 8                 |
| Ranking and history state                   | TanStack Query 5         |
| HTTP client                                 | Axios                    |
| API mocks (dev, tests and production build) | MSW 3                    |
| E2E and visual regression tests             | Playwright               |
| Build                                       | Vite                     |

## Setup

Requirements: Node.js 20.19 or newer and npm.

```bash
npm ci
npm run dev          # http://localhost:5173
```

The ranking and history APIs are mocked by MSW in every environment, including the published build, so no backend or private service is needed.

### Environment variables

Copy `.env.example` to `.env` only if you want to change the defaults.

| Variable            | Default | Description                                                                    |
| ------------------- | ------- | ------------------------------------------------------------------------------ |
| `VITE_API_BASE_URL` | `/api`  | Base URL of the ranking and history API. The MSW handlers listen on this path. |
| `VITE_ENABLE_MOCKS` | `true`  | Set to `false` to turn MSW off (only useful with a real backend).              |

## Commands

| Command                   | What it does                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`             | Development server with hot reload                                                    |
| `npm run build`           | Type check and production build in `dist/`                                            |
| `npm run preview`         | Serves the production build on http://localhost:4173                                  |
| `npm run lint`            | Lints with oxlint                                                                     |
| `npm run typecheck`       | TypeScript check without building                                                     |
| `npm run test:e2e`        | Builds, starts the preview server and runs every Playwright test (desktop and mobile) |
| `npm run test:e2e:update` | Same, rewriting the visual baselines                                                  |
| `npm run test:e2e:report` | Opens the last HTML report                                                            |
| `npm run profile`         | Performance and memory report (see `docs/PROFILING.md`)                               |

Before the first Playwright run: `npx playwright install chromium`.

Visual baselines are stored per operating system (for example `menu-desktop-linux.png`). On a new OS, run `npm run test:e2e:update` once and commit the new images.

## Controls

| Action                           | Keyboard       | Touch                     |
| -------------------------------- | -------------- | ------------------------- |
| Sail forward                     | W or ↑         | ⬆ button                  |
| Turn left / right                | A / D or ← / → | ↶ / ↷ buttons             |
| Front cannon                     | Space          | center fire button        |
| Left / right broadside (3 balls) | Q / E          | left / right fire buttons |
| Pause                            | Esc or P       | pause button (top right)  |

Moving and firing work at the same time, with keys or with several fingers.
Game keys are only captured during an active, unpaused match.
On phones the game is played in landscape; in portrait the match pauses and asks you to rotate.

## Gameplay configuration

Every gameplay value lives in [`src/game/config.ts`](src/game/config.ts) (`DEFAULT_CONFIG`): session time, spawn interval and weights, maximum enemies alive, minimum spawn distance, health, speeds, rotation speeds, collision radii, damage, projectile speed, range and cooldown of each weapon, Shooter attack range and Chaser ram damage. Balancing never requires changing the systems.

The Options screen changes two of them, with these limits:

| Option            | Default | Min   | Max   | Step  |
| ----------------- | ------- | ----- | ----- | ----- |
| Game session time | 120 s   | 60 s  | 180 s | 10 s  |
| Enemy spawn time  | 3 s     | 0.5 s | 10 s  | 0.5 s |

Options are saved in `localStorage`. Each match takes a copy of the config when it starts, so changes only affect the next match.

## Network scenarios

The MSW handlers can simulate different API conditions. Pick one in either way:

- **In the app:** Main menu → _Network scenarios_ → choose from the list. The same dialog has **Reset mock data**, which clears the mock database, pending records, the last result and the selected scenario.
- **In the URL:** add `?scenario=<id>`, for example `https://YOUR-PROJECT.vercel.app/?scenario=slow`.

The choice is saved in `localStorage`, so it survives a refresh.

| Id                 | Behavior                                                                  |
| ------------------ | ------------------------------------------------------------------------- |
| `normal`           | Small latency, everything works (default)                                 |
| `empty`            | Ranking and history return no entries                                     |
| `many-pages`       | 40 extra fixture players (10 ranking pages)                               |
| `slow`             | Every response takes about 3 s                                            |
| `variable-latency` | 0.1 to 3 s per request, answers may arrive out of order                   |
| `out-of-order`     | Page 1 answers last                                                       |
| `timeout`          | Requests never answer (the client gives up after 6 s)                     |
| `network-error`    | Every request fails at network level                                      |
| `server-error`     | HTTP 500 on every request                                                 |
| `client-error`     | HTTP 400 on reads, HTTP 422 on register                                   |
| `ranking-error`    | Only the ranking fails (HTTP 503)                                         |
| `history-error`    | Only the match history fails (HTTP 500)                                   |
| `register-timeout` | The match is saved, but the first answer arrives after the client timeout |
| `register-offline` | Registering fails until you switch to another scenario                    |

### Reproducing failures

- **Ranking error and retry:** choose `server-error`, open _Ranking_, wait for the error, switch back to `normal` and click _Try again_.
- **Timeout:** choose `timeout` and open _Match History_. After 6 s the message "The server took too long to answer" appears.
- **Pending record after a refresh:** choose `register-offline`, play a match until it ends (leaving through the pause menu abandons it, so it is never sent). The result says "Not saved yet". Refresh the page: the result is still there and the menu shows "1 battle waiting to be saved". Choose `normal`: the record is sent and appears once in both tabs.
- **No duplicates after a timeout:** choose `register-timeout`, finish a match, wait for "Not saved yet", click _Try saving again_. The server already had the record and returns it; the history shows one entry.
- **Late answers:** choose `variable-latency`, open _Ranking_ and change pages quickly. The table always shows the page you selected last.

## Tests

`npm run test:e2e` runs the suite against the production build: 38 tests in Chromium desktop (1280×720), and the main flows (tests tagged `@mobile`) again on a Pixel 7 in landscape with touch.

Tests use `?test=1&clock=manual&seed=N`: the match starts with the real clock stopped and a fixed random seed. The test hook `window.__pirate` reads the state and advances time in exact 1/60 s steps. Moves and shots always go through the real keys or touch buttons, and the real rules, collisions and rendering run on every step.

The HTML report is written to `playwright-report/` (traces are kept for failed tests).

## Project structure

```
src/
  game/      rules only: config, arena, collisions, simulation, seeded RNG (no PixiJS, no React)
  render/    PixiJS: texture loading and the renderer that mirrors the simulation
  input/     keyboard and touch input
  engine/    GameController: owns one match (Pixi app, simulation, renderer, input, loop)
  ui/        React screens, HUD, dialogs and touch controls
  api/       contracts, Axios client, TanStack Query hooks, pending-record queue
  mocks/     MSW handlers, fixtures, mock database and network scenarios
  lib/       small helpers (store, localStorage, formatting)
tests/       Playwright tests and visual baselines
scripts/     profiling script
docs/        profiling report
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the design decisions.

## Known limitations

- Sound effects are not implemented. The files are in `public/assets/sounds`.
- Retina textures are not used; the default PNGs are drawn at up to 2× device pixel ratio.
- Enemy navigation is simple: when the coast is ahead they keep turning to one side. They never cross islands, but they can take a long way around.
- The player name is "You" for every local player.
- Each match creates its own PixiJS `Application`. DOM nodes and listeners stay constant between matches, but the JS heap grows about 0.15 MB per match (see `docs/PROFILING.md`).

## Assets

Images and sounds are from the challenge repository, unchanged (see `public/assets/ASSETS.md`).

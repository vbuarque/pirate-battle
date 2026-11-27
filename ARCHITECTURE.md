# Architecture

## Overview

```
React (ui/)                    engine/GameController                 game/ (pure rules)
 menus, options, HUD   ──────▶  owns one match:          ──step()──▶  GameSimulation
 dialogs, touch buttons         Pixi Application,                      player, enemies,
       ▲                        ticker loop, input,                    projectiles, score,
       │ useSyncExternalStore   renderer                               timer, events
       │                              │ sync()
  Store<MatchSnapshot>  ◀── publish   ▼
  (changes ~1×/s)                render/GameRenderer (PixiJS, read-only view)
```

Four layers with one direction of dependency:

| Layer | Folder | Knows about |
| --- | --- | --- |
| Rules | `src/game` | nothing else: no PixiJS, no React, no DOM |
| Rendering | `src/render` | reads the simulation state |
| Input | `src/input` | DOM events, produces a `PlayerInput` |
| Interface | `src/ui` | React; talks to the match only through `GameController` |

The continuous state of a match (positions, health, cooldowns, projectiles) lives only in `GameSimulation`. React never holds it.

## React and PixiJS

`GameScreen` loads the textures first (`useGameTextures`), then mounts `CombatView`, which creates a `GameController` in a `useEffect`:

- `GameController.create()` is async because `Application.init()` is async. The effect keeps a `disposed` flag: if React unmounts before `init` finishes (React Strict Mode does this on purpose in development), the controller is destroyed as soon as it is created. No double canvas, no orphan ticker.
- The cleanup calls `controller.destroy()`, which removes the ticker callback, the resize listener, `visibilitychange` and `blur` listeners, keyboard listeners, the end-of-match timer, every display object and the Pixi application with its canvas.
- **Restart** and **Play Again** change the React `key` of `CombatView`. React unmounts the old match (full cleanup) and mounts a new one with a fresh config snapshot, seed and `matchId`.
- Leaving the screen or refreshing the page destroys the match. Abandoned matches are never registered.

### HUD without re-rendering every frame

The controller publishes a `MatchSnapshot` (status, score, hp, whole seconds left, end reason) to a tiny external store (`src/lib/store.ts`). The store ignores values equal to the current one, so React (`useSyncExternalStore`) re-renders about once per second and on score/health changes, never at 60 Hz.

The HUD is real HTML (meter with `aria-valuenow`, text counters, an `aria-live="polite"` region for score and pause/end), so screen readers can read it. Time is not announced, to avoid noise.

## Simulation loop

`GameController.tick` runs on the Pixi ticker:

1. The frame time is clamped to 0.25 s, so a long frame (or a tab coming back) never teleports ships.
2. It is added to an accumulator, and the simulation advances in **fixed steps of 1/60 s** while the accumulator has enough time. Movement, cooldowns, projectile lifetime, spawns and the match timer all use the same `dt`, so the game behaves the same at 30, 60 or 144 FPS.
3. The renderer syncs sprites with the simulation and plays effects using the simulated time of the frame (zero while paused, so effects freeze too).
4. The snapshot is published to the HUD store.

`GameSimulation.step(dt, input)` order: player (rotate, move, fire), enemies (steer, ram, fire), projectiles (move, expire, hit), spawner, removal of destroyed enemies, end check.

### Pause

Pausing (button, Esc/P, window `blur`, `visibilitychange` to hidden, or portrait orientation on touch devices) sets the simulation to `paused`, disables input capture, clears pressed keys and touch buttons and resets the accumulator. Because cooldowns and the timer only change inside `step()`, they are frozen. Resume only happens through the *Resume* button; keys pressed before the pause are forgotten, so nothing "carries over".

### End of match

When time is up or player health reaches zero the simulation becomes `ended` and `step()` does nothing: no movement, shots, damage, spawns or points. The controller calls `onEnd` once (after 1.2 s to show the explosion, immediately in test mode).

## Collisions

All shapes are simple:

- Ships are circles (`radius` in the config).
- Islands are axis-aligned rectangles (`ISLANDS` in `src/game/arena.ts`), a few pixels inside the sand tiles.
- Projectiles are small circles (5 px).

`moveWithCollisions` tries the full move; if the circle would touch an island or leave the arena, it tries the X and Y components alone, so ships slide along coasts instead of sticking. Projectiles are removed when they leave the arena, expire (`range / projectileSpeed`), hit an island or hit a ship of the other team. A projectile is removed in the same step it applies damage, so it can never hit twice. Overlapping enemies are pushed apart a little each step.

### Enemies

- **Chaser:** turns towards the player at its rotation speed and moves forward. If an island is right ahead (a probe in front of the bow), it keeps turning to the same side until the way is clear. Touching the player deals `ramDamage`, destroys the Chaser and gives no point.
- **Shooter:** same steering until it is inside `attackRange`, then it stops and keeps aiming. It fires its cannon when it is facing the player (±0.3 rad) and the cooldown is over.
- **Spawner:** every `spawnIntervalSeconds`, if fewer than `maxAlive` enemies exist, it picks a random point (seeded RNG) that is free of islands and at least `minDistanceFromPlayer` away. After 40 failed attempts it skips that spawn. The first two spawns are one Chaser and one Shooter, so both types appear in every standard match; then `chaserWeight`/`shooterWeight` decide.

## Rendering and resources

- **Textures** are loaded once with `Assets.load` (with progress). They stay in the Pixi `Assets` cache and are reused by every later match and restart. If a file fails, the load rejects, the failed aliases are unloaded (otherwise the next attempt would get the cached failure) and the UI shows *Retry*.
- **Arena:** a `TilingSprite` of water plus sand and shallow-water tiles drawn with 3×3 patterns. The layer never changes, so it is rendered once with `cacheAsTexture`.
- **Ships:** one container per ship (hull sprite, fire sprite) plus a health bar (frame sprite from the UI pack and a `Graphics` fill, redrawn only when health changes). The hull texture changes with health (`ship_N` rows: intact, damaged, badly damaged, sunk). A destroyed ship becomes a sinking wreck that fades out.
- **Projectiles** use a sprite pool, so firing does not allocate new sprites every shot.
- **Scaling:** the arena has a fixed logical size (1920×1088). `layout()` scales it to fit the screen below the HUD strip, keeping its proportions; the canvas follows the container (`resizeTo`) and the device pixel ratio (capped at 2, `autoDensity`). Input does not depend on screen coordinates (keys and HTML touch buttons), so resizing never changes the rules.
- **Destroy:** `renderer.destroy()` destroys display objects only; shared textures stay cached.

## Local persistence

All `localStorage` access goes through `src/lib/storage.ts`, which survives blocked or full storage.

| Key | Content |
| --- | --- |
| `pirate-battle:options` | session time and spawn interval (validated on load) |
| `pirate-battle:last-result` | last finished match (shown on the result screen after a refresh and on the menu) |
| `pirate-battle:pending-matches` | records not yet confirmed by the server |
| `pirate-battle:player` | local player id (random UUID) and name |
| `pirate-battle:network-scenario` | selected MSW scenario |
| `pirate-battle:mock-db` | records confirmed by the mock server |

`sessionStorage` remembers if the last screen was the result, so a refresh on that screen shows it again. A refresh anywhere else goes back to the menu, which abandons a running match.

## Ranking and match history

### Contracts (`src/api/types.ts`)

```ts
MatchRecord { matchId, playerId, playerName, playedAt, score, durationSeconds, endReason, config: { sessionSeconds, spawnIntervalSeconds } }
RankingEntry = MatchRecord & { rank }
Page<T> { items, page, pageSize, totalItems, totalPages }
```

| Endpoint | Purpose |
| --- | --- |
| `GET /api/ranking?page&pageSize&sessionSeconds&spawnIntervalSeconds` | ranking for one configuration |
| `GET /api/players/:playerId/matches?page&pageSize` | history of the local player, newest first |
| `PUT /api/matches/:matchId` | register a finished match (idempotent) |

The ranking only compares matches with the same session time and spawn interval (the current options). Order: higher score, then shorter duration, then earlier date, then `matchId`, so ties are always resolved the same way.

### Queries (`src/api/queries.ts`)

- Query keys include every parameter: `['ranking', sessionSeconds, spawnInterval, page]` and `['history', playerId, page]`. A late answer can only fill the cache entry of its own key, so it never replaces what is on screen for another page.
- `queryFn` passes TanStack's `AbortSignal` to Axios: when a key is no longer needed or a refetch replaces a running request, the old request is cancelled.
- `placeholderData: keepPreviousData` keeps the table on screen while the next page loads.
- `staleTime: 15 s`, `refetchOnMount: 'always'` and `refetchOnWindowFocus`: opening a tab again shows the cached data at once and refreshes it in the background ("Updating…").
- Retries: up to 2 with exponential delay, except 4xx errors.
- The UI handles the four states: loading (spinner, `role=status`), error without data (`role=alert` with the message and *Try again*), empty, and data. If a background refresh fails while data is shown, the data stays and a note offers a retry.

### Registering matches (`src/api/MatchSyncProvider.tsx`)

1. When a match ends, the app builds the `MatchRecord` (the `matchId` was created when the match started) and calls `submit(record)`.
2. `submit` saves it in the pending queue (`localStorage`) **before** sending, then runs the TanStack mutation (`useMutation`, `PUT /matches/:matchId`).
3. Success: the record is marked saved, removed from the persisted queue, and both `['ranking']` and `['history']` are invalidated, so both tabs refresh.
4. Error: it stays in the queue as `failed`, with the message. The result screen shows *Try saving again*.
5. Pending records are sent again on startup, when the browser fires `online`, when the network scenario changes and from the *Retry now* banner.

Duplicates are impossible at two levels: the client ignores `submit` while a record is sending or already saved (repeated clicks), and the server treats `PUT` with an existing `matchId` as "return the existing record" (`200`, `created: false`). This covers the hardest case, `register-timeout`: the server saved the match but the client never saw the answer; the retry gets the same record back.

The provider sits above the screens, so a request keeps going when the player starts another match. API failures never block the game, the options or a running match.

## MSW

`src/mocks/handlers.ts` implements the three endpoints. The same handlers, fixtures and scenarios run in development, in the Playwright tests and in the published build (`main.tsx` starts the worker before rendering, unless `VITE_ENABLE_MOCKS=false`; `public/mockServiceWorker.js` is deployed with the site).

- Fixtures (`fixtures.ts`) are generated deterministically for other players and several configurations.
- Confirmed records go to the mock database in `localStorage`, so they survive a refresh and are visible in both tabs.
- Latency uses a seeded RNG; in test mode it is fixed (30 ms), and `variable-latency` alternates 1.5 s / 0.1 s per page, so out-of-order answers are reproducible.
- `?apiTimeout=<ms>` shortens the Axios timeout in tests.

## Testing hooks

Only with `?test=1`:

- `window.__pirate.state()` returns the snapshot, player, enemies, projectile count and config.
- `?clock=manual` starts the match with the real clock stopped; `controller.advance(seconds)` runs exact 1/60 s steps with the current input.
- `?seed=N` fixes the random seed.
- `?invincible=1` is used only by the profiling script, so its match lasts the full 3 minutes.

Everything else (keys, touch buttons, rules, collisions, rendering) runs exactly as in a normal match.

## Balancing decisions

Values were tuned by running the simulation headless in Node with a simple bot that aims at the nearest enemy but never dodges:

- **Player:** 100 HP, 190 px/s, 2.6 rad/s. Fast enough to escape a Chaser (150 px/s) in a straight line, but not while turning.
- **Front cannon:** 15 damage, 0.35 s cooldown. Two hits sink any enemy (30 HP), which rewards aiming.
- **Broadside:** 3 × 15 damage, 1.2 s cooldown, shorter range (420 px). One good broadside sinks an enemy, but you must sail alongside it.
- **Chaser:** 10 ram damage. Dangerous in groups, never a one-shot.
- **Shooter:** stops at 380 px and fires every 2.5 s for 4 damage; slow balls (420 px/s) can be dodged by moving.
- **Spawns:** every 3 s, at most 5 alive, at least 480 px from the player. With the defaults the bot lasts about 90 s on average and sinks 15 ships; standing still sinks you in about 30 s. A player who dodges does better, so finishing the 2 minutes is a real goal.

## Limitations

- No sound.
- Enemy obstacle avoidance is a simple turn-to-one-side rule.
- One `Application` per match keeps the lifecycle simple and easy to clean, but the heap grows about 0.15 MB per match, mostly V8 compiled code plus one PixiJS `EventEmitter` and one `BindGroup` (see `docs/PROFILING.md`). Reusing one application for the whole session would remove it.
- Retina textures are not used.

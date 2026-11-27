# Performance profiling

## How it is measured

`npm run profile` (see `scripts/profile.mjs`) runs against the **production build**:

1. In one terminal: `npm run build && npm run preview`
2. In another: `npm run profile` (or `npm run profile -- --headed` to use the visible browser and the real GPU)

The script:

- plays a full **3-minute match** (session 180 s, spawn every 3 s, seed 1) with the **real clock**, sailing in circles and firing every cannon non-stop, so the arena is as busy as the rules allow. The `invincible` test flag keeps the player alive for the whole 3 minutes; every other rule is unchanged;
- records every frame time (ring buffer in `src/engine/FrameStats.ts`) and the highest number of entities on screen (ships + projectiles);
- then runs **5 cycles** of *Play → sail for 8 s → pause → Main Menu*, forcing a garbage collection after each one and reading the JS heap through the Chrome DevTools Protocol;
- writes everything to `docs/profiling-results.json`.

Target: 60 FPS in the reference environment below.

## Reference environment

> Fill this section with the machine used for the official numbers (run the script with `--headed` on your computer).

| Item | Value |
| --- | --- |
| Hardware | AMD Ryzen 5 5500, Radeon RX 570 4GB, 16GB RAM |
| OS | Windows 11 (Build 26300) |
| Browser | Chromium 159.0.8154.6 (headed) |
| Resolution | 1920×1080 viewport |
| Match config | 180 s, spawn 3 s, seed 1, max 5 enemies alive |

## Results

| Metric | Reference machine | Cloud container (no GPU) |
| --- | --- | --- |
| Average FPS | 165 | 10 |
| p95 frame time | 6.1 ms | 100 ms |
| Max entities on screen | 16 | 17 |
| Heap after start → 5 cycles | 3.5 → 7.1 → 7.4 → 7.6 → 7.7 → 7.9 MB | 3.8 → 6.7 → 6.9 → 7.1 → 7.2 → 7.4 MB |

The cloud column was measured in a 2-core Linux container with headless Chromium and **software** WebGL (SwiftShader, no GPU). It is only a lower bound and shows that the game keeps running and stays correct under heavy load, because the fixed time step keeps the rules independent from the frame rate.

## Memory investigation

- The first match raises the heap from about 4 MB to about 6.7 MB: textures metadata, the PixiJS renderer code paths and the TanStack Query cache are created once and reused.
- After that the heap grows about **0.15–0.2 MB per cycle**. In a 12-cycle run, DOM nodes stayed at 80 and event listeners at 188 after every cycle, so no canvas, listener or React tree is left behind.
- Comparing two heap snapshots (after cycle 3 and after cycle 11), most of the growth was V8 compiled code (`code`), which the engine keeps and later discards on its own. The only app-level objects that grew one per match were one PixiJS `EventEmitter` and one `BindGroup` (unminified build).
- **Likely cause and possible fix:** every match creates a new PixiJS `Application`, while the textures are shared through the `Assets` cache. PixiJS keeps a small per-renderer object linked to the shared resources. Reusing a single `Application` for the whole session (and only clearing the stage between matches) should remove it. It was left as is because the growth is small and the per-match lifecycle is simpler to reason about.

## Limitations observed

- Without a GPU the frame rate drops to about 10 FPS. The game logic stays correct (fixed time step, frame time clamped to 0.25 s), but it is not playable; this is expected for software rendering.
- The script measures with the player invincible and always firing, which is heavier than a normal match (more projectiles at the same time).

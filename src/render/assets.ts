import { Assets, type Texture } from 'pixi.js';
import type { ShipKind } from '../game/types';

const BASE = `${import.meta.env.BASE_URL}assets/png/default`;

/** Ship sprites come in rows: intact, damaged, badly damaged, sunk. */
const SHIP_COLUMN: Record<ShipKind, number> = { player: 5, chaser: 2, shooter: 3 };
export const DAMAGE_STAGES = 4;

const TILE_IDS = [73, 1, 2, 3, 17, 18, 19, 33, 34, 35, 10, 11, 12, 26, 27, 28, 42, 43, 44, 50, 71];

function buildManifest(): Record<string, string> {
  const manifest: Record<string, string> = {};

  for (const id of TILE_IDS) manifest[`tile_${id}`] = `${BASE}/tiles/tile_${id}.png`;

  for (const column of Object.values(SHIP_COLUMN)) {
    for (let stage = 0; stage < DAMAGE_STAGES; stage++) {
      const n = column + stage * 6;
      manifest[`ship_${n}`] = `${BASE}/ships/ship_${n}.png`;
    }
  }

  manifest.cannon_ball = `${BASE}/ship_parts/cannon_ball.png`;
  manifest.explosion_1 = `${BASE}/effects/explosion_1.png`;
  manifest.explosion_2 = `${BASE}/effects/explosion_2.png`;
  manifest.explosion_3 = `${BASE}/effects/explosion_3.png`;
  manifest.fire_1 = `${BASE}/effects/fire_1.png`;
  manifest.fire_2 = `${BASE}/effects/fire_2.png`;
  manifest.enemy_health_frame = `${BASE}/ui/hud/enemy_health_frame.png`;
  manifest.health_frame = `${BASE}/ui/hud/health_frame.png`;

  return manifest;
}

const MANIFEST = buildManifest();
let registered = false;

export type GameTextures = Record<string, Texture>;

/**
 * Loads every texture used in combat. Pixi's Assets cache keeps them, so the
 * second match (or a restart) reuses the same textures without downloading.
 * If any file fails, the promise rejects and the UI offers a retry.
 */
export async function loadGameTextures(onProgress: (progress: number) => void): Promise<GameTextures> {
  if (!registered) {
    for (const [alias, src] of Object.entries(MANIFEST)) Assets.add({ alias, src });
    registered = true;
  }

  const aliases = Object.keys(MANIFEST);
  try {
    return await Assets.load<Texture>(aliases, { onProgress, strategy: 'throw' });
  } catch (error) {
    // Forget the failed attempt, otherwise the next retry would get the cached failure.
    await Promise.allSettled(aliases.map((alias) => Assets.unload(alias)));
    throw error;
  }
}

export function shipTexture(textures: GameTextures, kind: ShipKind, stage: number): Texture {
  const n = SHIP_COLUMN[kind] + Math.min(stage, DAMAGE_STAGES - 1) * 6;
  return textures[`ship_${n}`]!;
}
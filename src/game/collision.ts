import { ARENA_HEIGHT, ARENA_WIDTH, ISLANDS, type Rect } from './arena';

export function circleIntersectsRect(x: number, y: number, radius: number, rect: Rect): boolean {
  const nearestX = Math.max(rect.x, Math.min(x, rect.x + rect.width));
  const nearestY = Math.max(rect.y, Math.min(y, rect.y + rect.height));
  const dx = x - nearestX;
  const dy = y - nearestY;
  return dx * dx + dy * dy < radius * radius;
}

export function circlesOverlap(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const r = ar + br;
  return dx * dx + dy * dy < r * r;
}

export function hitsIsland(x: number, y: number, radius: number): boolean {
  return ISLANDS.some((island) => circleIntersectsRect(x, y, radius, island.bounds));
}

export function insideArena(x: number, y: number, radius: number): boolean {
  return x - radius >= 0 && y - radius >= 0 && x + radius <= ARENA_WIDTH && y + radius <= ARENA_HEIGHT;
}

/** True when a ship of this radius can stand at (x, y). */
export function isFreeSpot(x: number, y: number, radius: number): boolean {
  return insideArena(x, y, radius) && !hitsIsland(x, y, radius);
}

/**
 * Moves a circle by (dx, dy) without entering islands or leaving the arena.
 * If the full move is blocked it tries each axis alone, so ships slide along
 * the coast instead of sticking to it.
 * Returns the new position and whether the move was blocked.
 */
export function moveWithCollisions(
  x: number,
  y: number,
  radius: number,
  dx: number,
  dy: number,
): { x: number; y: number; blocked: boolean } {
  if (isFreeSpot(x + dx, y + dy, radius)) return { x: x + dx, y: y + dy, blocked: false };
  if (dx !== 0 && isFreeSpot(x + dx, y, radius)) return { x: x + dx, y, blocked: true };
  if (dy !== 0 && isFreeSpot(x, y + dy, radius)) return { x, y: y + dy, blocked: true };
  return { x, y, blocked: true };
}

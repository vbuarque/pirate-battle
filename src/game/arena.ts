/**
 * Arena layout in logical pixels. The renderer scales this to the screen,
 * but the simulation always works in these units.
 */
export const TILE_SIZE = 64;
export const ARENA_COLS = 30;
export const ARENA_ROWS = 17;
export const ARENA_WIDTH = ARENA_COLS * TILE_SIZE; // 1920
export const ARENA_HEIGHT = ARENA_ROWS * TILE_SIZE; // 1088

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Island {
  /** Position and size in tiles, used by the renderer. */
  tiles: { col: number; row: number; cols: number; rows: number };
  /** Collision box in arena pixels (slightly smaller than the tiles). */
  bounds: Rect;
  /** Decorations drawn on top of the sand, in tile coordinates. */
  props: { col: number; row: number; kind: 'palm' | 'rock' }[];
}

/** The sand edge starts a few pixels inside the tile border. */
const SAND_INSET = 10;

function island(
  col: number,
  row: number,
  cols: number,
  rows: number,
  props: Island['props'],
): Island {
  return {
    tiles: { col, row, cols, rows },
    bounds: {
      x: col * TILE_SIZE + SAND_INSET,
      y: row * TILE_SIZE + SAND_INSET,
      width: cols * TILE_SIZE - SAND_INSET * 2,
      height: rows * TILE_SIZE - SAND_INSET * 2,
    },
    props,
  };
}

export const ISLANDS: Island[] = [
  island(4, 3, 5, 4, [
    { col: 5, row: 4, kind: 'palm' },
    { col: 7, row: 5, kind: 'rock' },
  ]),
  island(21, 2, 4, 3, [{ col: 22, row: 3, kind: 'palm' }]),
  island(6, 11, 4, 3, [{ col: 7, row: 12, kind: 'rock' }]),
  island(19, 11, 6, 3, [
    { col: 20, row: 12, kind: 'palm' },
    { col: 23, row: 12, kind: 'palm' },
  ]),
];

export const PLAYER_SPAWN = { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, angle: -Math.PI / 2 };

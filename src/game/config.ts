/**
 * Every gameplay number lives here. Systems read from a GameConfig object,
 * so balancing the game never requires touching the simulation code.
 */

export interface WeaponConfig {
  /** Damage applied once per projectile hit. */
  damage: number;
  /** Projectile speed in arena pixels per second. */
  projectileSpeed: number;
  /** Maximum travel distance in arena pixels (lifetime = range / speed). */
  range: number;
  /** Minimum time between two shots, in seconds. */
  cooldown: number;
}

export interface ShipStats {
  maxHp: number;
  /** Forward speed in arena pixels per second. */
  moveSpeed: number;
  /** Turn speed in radians per second. */
  rotationSpeed: number;
  /** Collision radius in arena pixels. */
  radius: number;
}

export interface GameConfig {
  /** Active play time of a match, in seconds (60 to 180). */
  sessionSeconds: number;
  /** Time between two enemy spawns, in seconds. */
  spawnIntervalSeconds: number;
  spawn: {
    /** Relative chance of a Chaser spawn. */
    chaserWeight: number;
    /** Relative chance of a Shooter spawn. */
    shooterWeight: number;
    /** Spawn points closer than this to the player are rejected. */
    minDistanceFromPlayer: number;
    /** No new spawns while this many enemies are alive. */
    maxAlive: number;
  };
  player: ShipStats;
  chaser: ShipStats & {
    /** Damage dealt to the player when the Chaser rams it. */
    ramDamage: number;
  };
  shooter: ShipStats & {
    /** The Shooter stops approaching and fires inside this distance. */
    attackRange: number;
    cannon: WeaponConfig;
  };
  weapons: {
    front: WeaponConfig;
    side: WeaponConfig & {
      /** Distance between the three parallel side projectiles. */
      spacing: number;
    };
  };
}

export const DEFAULT_CONFIG: GameConfig = {
  sessionSeconds: 120,
  spawnIntervalSeconds: 3,
  spawn: {
    chaserWeight: 1,
    shooterWeight: 1,
    minDistanceFromPlayer: 480,
    maxAlive: 5,
  },
  player: { maxHp: 100, moveSpeed: 190, rotationSpeed: 2.6, radius: 30 },
  chaser: { maxHp: 30, moveSpeed: 150, rotationSpeed: 2.0, radius: 28, ramDamage: 10 },
  shooter: {
    maxHp: 30,
    moveSpeed: 110,
    rotationSpeed: 1.6,
    radius: 30,
    attackRange: 380,
    cannon: { damage: 4, projectileSpeed: 420, range: 480, cooldown: 2.5 },
  },
  weapons: {
    front: { damage: 15, projectileSpeed: 560, range: 640, cooldown: 0.35 },
    side: { damage: 15, projectileSpeed: 480, range: 420, cooldown: 1.2, spacing: 26 },
  },
};

/** Limits enforced by the Options screen (documented in the README). */
export const OPTION_LIMITS = {
  sessionSeconds: { min: 60, max: 180, step: 10 },
  spawnIntervalSeconds: { min: 0.5, max: 10, step: 0.5 },
} as const;

/** The two values the player can change in the Options screen. */
export interface PlayerOptions {
  sessionSeconds: number;
  spawnIntervalSeconds: number;
}

export const DEFAULT_OPTIONS: PlayerOptions = {
  sessionSeconds: DEFAULT_CONFIG.sessionSeconds,
  spawnIntervalSeconds: DEFAULT_CONFIG.spawnIntervalSeconds,
};

export type OptionErrors = Partial<Record<keyof PlayerOptions, string>>;

export function validateOptions(options: PlayerOptions): OptionErrors {
  const errors: OptionErrors = {};
  const { sessionSeconds: s, spawnIntervalSeconds: sp } = OPTION_LIMITS;

  if (!Number.isFinite(options.sessionSeconds) || !Number.isInteger(options.sessionSeconds)) {
    errors.sessionSeconds = 'Enter a whole number of seconds.';
  } else if (options.sessionSeconds < s.min || options.sessionSeconds > s.max) {
    errors.sessionSeconds = `Choose a value between ${s.min} and ${s.max} seconds.`;
  }

  if (!Number.isFinite(options.spawnIntervalSeconds)) {
    errors.spawnIntervalSeconds = 'Enter a number of seconds.';
  } else if (options.spawnIntervalSeconds < sp.min || options.spawnIntervalSeconds > sp.max) {
    errors.spawnIntervalSeconds = `Choose a value between ${sp.min} and ${sp.max} seconds.`;
  }

  return errors;
}

/**
 * Builds the config used by one match. The result is a deep copy, so changing
 * the options later never affects a match that is already running.
 */
export function createMatchConfig(options: PlayerOptions): GameConfig {
  return {
    ...structuredClone(DEFAULT_CONFIG),
    sessionSeconds: options.sessionSeconds,
    spawnIntervalSeconds: options.spawnIntervalSeconds,
  };
}

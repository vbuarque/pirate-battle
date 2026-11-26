import { ARENA_HEIGHT, ARENA_WIDTH, PLAYER_SPAWN } from "./arena";
import {
  circlesOverlap,
  hitsIsland,
  insideArena,
  isFreeSpot,
  moveWithCollisions,
} from "./collision";
import type { GameConfig, ShipStats, WeaponConfig } from "./config";
import { distance, rotateTowards, wrapAngle } from "./math";
import { createRng, type Rng } from "./rng";
import type {
  EndReason,
  GameEvent,
  MatchSnapshot,
  MatchStatus,
  PlayerInput,
  Projectile,
  Ship,
  ShipKind,
  Team,
} from "./types";

/** The simulation always advances in steps of this size (seconds). */
export const FIXED_STEP = 1 / 60;

const PROJECTILE_RADIUS = 5;

/**
 * Pure game rules: no PixiJS, no React, no DOM.
 * The controller calls `step()` with a fixed time step, and the renderer
 * only reads `ships`, `projectiles` and the drained events.
 */
export class GameSimulation {
  readonly config: GameConfig;
  readonly seed: number;

  status: MatchStatus = "running";
  endReason: EndReason | null = null;
  score = 0;
  elapsed = 0;

  player: Ship;
  enemies: Ship[] = [];
  projectiles: Projectile[] = [];

  private events: GameEvent[] = [];
  private rng: Rng;
  private nextId = 1;
  private spawnTimer = 0;
  private spawnCount = 0;

  /** Debug only (profiling): the player takes no damage, so a match always lasts its full time. */
  invinciblePlayer = false;

  constructor(config: GameConfig, seed: number) {
    this.config = config;
    this.seed = seed;
    this.rng = createRng(seed);
    this.player = this.createShip(
      "player",
      PLAYER_SPAWN.x,
      PLAYER_SPAWN.y,
      PLAYER_SPAWN.angle,
    );
  }

  get secondsLeft(): number {
    return Math.max(0, this.config.sessionSeconds - this.elapsed);
  }

  /** Advances the match by `dt` seconds of active play. */
  step(dt: number, input: PlayerInput): void {
    if (this.status !== "running") return;

    this.elapsed += dt;
    this.updatePlayer(dt, input);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateSpawner(dt);
    this.removeDeadEnemies();
    this.checkEnd();
  }

  pause(): void {
    if (this.status === "running") this.status = "paused";
  }

  resume(): void {
    if (this.status === "paused") this.status = "running";
  }

  /** Returns and clears the events produced since the last call. */
  drainEvents(): GameEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  snapshot(): MatchSnapshot {
    return {
      status: this.status,
      score: this.score,
      hp: Math.max(0, Math.ceil(this.player.hp)),
      maxHp: this.player.maxHp,
      secondsLeft: Math.ceil(this.secondsLeft - 1e-9),
      elapsed: this.elapsed,
      endReason: this.endReason,
    };
  }

  // ---------------------------------------------------------------- player

  private updatePlayer(dt: number, input: PlayerInput): void {
    const ship = this.player;
    const stats = this.config.player;

    if (input.turnLeft) ship.angle -= stats.rotationSpeed * dt;
    if (input.turnRight) ship.angle += stats.rotationSpeed * dt;
    ship.angle = wrapAngle(ship.angle);

    if (input.forward) {
      const moved = moveWithCollisions(
        ship.x,
        ship.y,
        ship.radius,
        Math.cos(ship.angle) * stats.moveSpeed * dt,
        Math.sin(ship.angle) * stats.moveSpeed * dt,
      );
      ship.x = moved.x;
      ship.y = moved.y;
    }

    this.tickCooldowns(ship, dt);
    const { front, side } = this.config.weapons;

    if (input.fireFront && ship.cooldowns.front <= 0) {
      ship.cooldowns.front = front.cooldown;
      this.fire(ship, "player", ship.angle, front, 0);
    }
    if (input.fireLeft && ship.cooldowns.left <= 0) {
      ship.cooldowns.left = side.cooldown;
      this.fireBroadside(ship, ship.angle - Math.PI / 2, side.spacing);
    }
    if (input.fireRight && ship.cooldowns.right <= 0) {
      ship.cooldowns.right = side.cooldown;
      this.fireBroadside(ship, ship.angle + Math.PI / 2, side.spacing);
    }
  }

  /** Three parallel projectiles leaving one side of the ship. */
  private fireBroadside(ship: Ship, direction: number, spacing: number): void {
    for (const offset of [-spacing, 0, spacing]) {
      this.fire(ship, "player", direction, this.config.weapons.side, offset);
    }
  }

  // --------------------------------------------------------------- enemies

  private updateEnemies(dt: number): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      this.tickCooldowns(enemy, dt);
      if (enemy.kind === "chaser") this.updateChaser(enemy, dt);
      else this.updateShooter(enemy, dt);
    }
    this.separateEnemies();
  }

  private updateChaser(enemy: Ship, dt: number): void {
    const stats = this.config.chaser;
    this.steerTowardsPlayer(enemy, stats, dt, true);

    if (
      circlesOverlap(
        enemy.x,
        enemy.y,
        enemy.radius,
        this.player.x,
        this.player.y,
        this.player.radius,
      )
    ) {
      // Ramming: the Chaser explodes and does not give points.
      this.damagePlayer(stats.ramDamage, enemy.x, enemy.y);
      this.destroyShip(enemy);
    }
  }

  private updateShooter(enemy: Ship, dt: number): void {
    const stats = this.config.shooter;
    const dist = distance(enemy.x, enemy.y, this.player.x, this.player.y);
    const inRange = dist <= stats.attackRange;

    // Approach until inside the attack range, then hold position and aim.
    this.steerTowardsPlayer(enemy, stats, dt, !inRange);

    if (inRange && enemy.cooldowns.front <= 0) {
      const toPlayer = Math.atan2(
        this.player.y - enemy.y,
        this.player.x - enemy.x,
      );
      if (Math.abs(wrapAngle(toPlayer - enemy.angle)) < 0.3) {
        enemy.cooldowns.front = stats.cannon.cooldown;
        this.fire(enemy, "enemy", enemy.angle, stats.cannon, 0);
      }
    }
  }

  /**
   * Turns towards the player and optionally moves forward.
   * When the coast blocks the way, it keeps turning to go around it.
   */
  private steerTowardsPlayer(
    enemy: Ship,
    stats: ShipStats,
    dt: number,
    move: boolean,
  ): void {
    const target = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
    const lookAhead = enemy.radius + 50;
    const aheadX = enemy.x + Math.cos(enemy.angle) * lookAhead;
    const aheadY = enemy.y + Math.sin(enemy.angle) * lookAhead;

    if (move && hitsIsland(aheadX, aheadY, enemy.radius * 0.6)) {
      // Obstacle ahead: turn away from it (always to the same side, so it does not jitter).
      enemy.angle = wrapAngle(enemy.angle + stats.rotationSpeed * dt);
    } else {
      enemy.angle = wrapAngle(
        rotateTowards(enemy.angle, target, stats.rotationSpeed * dt),
      );
    }

    if (!move) return;
    const moved = moveWithCollisions(
      enemy.x,
      enemy.y,
      enemy.radius,
      Math.cos(enemy.angle) * stats.moveSpeed * dt,
      Math.sin(enemy.angle) * stats.moveSpeed * dt,
    );
    enemy.x = moved.x;
    enemy.y = moved.y;
  }

  /** Pushes overlapping enemies apart so they do not stack on one spot. */
  private separateEnemies(): void {
    const alive = this.enemies.filter((e) => e.alive);
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i]!;
        const b = alive[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const overlap = a.radius + b.radius - dist;
        if (overlap <= 0) continue;
        const push = overlap / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        const movedA = moveWithCollisions(
          a.x,
          a.y,
          a.radius,
          -nx * push,
          -ny * push,
        );
        const movedB = moveWithCollisions(
          b.x,
          b.y,
          b.radius,
          nx * push,
          ny * push,
        );
        a.x = movedA.x;
        a.y = movedA.y;
        b.x = movedB.x;
        b.y = movedB.y;
      }
    }
  }

  // ----------------------------------------------------------- projectiles

  private fire(
    ship: Ship,
    team: Team,
    direction: number,
    weapon: WeaponConfig,
    offset: number,
  ): void {
    // Start at the hull edge; `offset` shifts the shot along the ship's length.
    const startX =
      ship.x +
      Math.cos(direction) * ship.radius +
      Math.cos(ship.angle) * offset;
    const startY =
      ship.y +
      Math.sin(direction) * ship.radius +
      Math.sin(ship.angle) * offset;

    this.projectiles.push({
      id: this.nextId++,
      team,
      x: startX,
      y: startY,
      vx: Math.cos(direction) * weapon.projectileSpeed,
      vy: Math.sin(direction) * weapon.projectileSpeed,
      damage: weapon.damage,
      life: weapon.range / weapon.projectileSpeed,
    });
    this.events.push({
      type: "shot",
      x: startX,
      y: startY,
      angle: direction,
      team,
    });
  }

  private updateProjectiles(dt: number): void {
    const remaining: Projectile[] = [];

    for (const p of this.projectiles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      if (p.life <= 0) {
        this.events.push({ type: "splash", x: p.x, y: p.y });
        continue;
      }
      if (!insideArena(p.x, p.y, 0)) continue;
      if (hitsIsland(p.x, p.y, PROJECTILE_RADIUS)) {
        this.events.push({ type: "hit", x: p.x, y: p.y });
        continue;
      }
      if (this.resolveProjectileHit(p)) continue;

      remaining.push(p);
    }

    this.projectiles = remaining;
  }

  /** Applies damage once and returns true if the projectile hit a ship. */
  private resolveProjectileHit(p: Projectile): boolean {
    if (p.team === "enemy") {
      const player = this.player;
      if (
        !circlesOverlap(
          p.x,
          p.y,
          PROJECTILE_RADIUS,
          player.x,
          player.y,
          player.radius,
        )
      )
        return false;
      this.damagePlayer(p.damage, p.x, p.y);
      return true;
    }

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (
        !circlesOverlap(
          p.x,
          p.y,
          PROJECTILE_RADIUS,
          enemy.x,
          enemy.y,
          enemy.radius,
        )
      )
        continue;
      enemy.hp -= p.damage;
      this.events.push({ type: "hit", x: p.x, y: p.y });
      if (enemy.hp <= 0) {
        this.destroyShip(enemy);
        this.score += 1;
      }
      return true;
    }
    return false;
  }

  private damagePlayer(amount: number, x: number, y: number): void {
    this.events.push({ type: "hit", x, y });
    if (this.invinciblePlayer) return;
    this.player.hp = Math.max(0, this.player.hp - amount);
  }

  private destroyShip(ship: Ship): void {
    ship.alive = false;
    ship.hp = 0;
    this.events.push({
      type: "destroyed",
      x: ship.x,
      y: ship.y,
      shipId: ship.id,
    });
  }

  private removeDeadEnemies(): void {
    if (this.enemies.some((e) => !e.alive)) {
      this.enemies = this.enemies.filter((e) => e.alive);
    }
  }

  // --------------------------------------------------------------- spawner

  private updateSpawner(dt: number): void {
    this.spawnTimer += dt;
    while (this.spawnTimer >= this.config.spawnIntervalSeconds) {
      this.spawnTimer -= this.config.spawnIntervalSeconds;
      if (this.enemies.length < this.config.spawn.maxAlive) this.spawnEnemy();
    }
  }

  private spawnEnemy(): void {
    const kind = this.pickEnemyKind();
    const stats = kind === "chaser" ? this.config.chaser : this.config.shooter;
    const margin = stats.radius + 16;

    for (let attempt = 0; attempt < 40; attempt++) {
      const x = margin + this.rng() * (ARENA_WIDTH - margin * 2);
      const y = margin + this.rng() * (ARENA_HEIGHT - margin * 2);
      if (!isFreeSpot(x, y, stats.radius + 12)) continue;
      if (
        distance(x, y, this.player.x, this.player.y) <
        this.config.spawn.minDistanceFromPlayer
      )
        continue;

      const angle = Math.atan2(this.player.y - y, this.player.x - x);
      this.enemies.push(this.createShip(kind, x, y, angle));
      this.spawnCount += 1;
      return;
    }
    // No free spot this time: skip the spawn instead of risking an unfair one.
  }

  /** The first two spawns are one of each type, then the configured weights decide. */
  private pickEnemyKind(): ShipKind {
    if (this.spawnCount === 0) return "chaser";
    if (this.spawnCount === 1) return "shooter";
    const { chaserWeight, shooterWeight } = this.config.spawn;
    return this.rng() * (chaserWeight + shooterWeight) < chaserWeight
      ? "chaser"
      : "shooter";
  }

  // ----------------------------------------------------------------- utils

  private createShip(
    kind: ShipKind,
    x: number,
    y: number,
    angle: number,
  ): Ship {
    const stats =
      kind === "player"
        ? this.config.player
        : kind === "chaser"
          ? this.config.chaser
          : this.config.shooter;
    return {
      id: this.nextId++,
      kind,
      x,
      y,
      angle,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      radius: stats.radius,
      alive: true,
      cooldowns: { front: 0, left: 0, right: 0 },
    };
  }

  private tickCooldowns(ship: Ship, dt: number): void {
    ship.cooldowns.front = Math.max(0, ship.cooldowns.front - dt);
    ship.cooldowns.left = Math.max(0, ship.cooldowns.left - dt);
    ship.cooldowns.right = Math.max(0, ship.cooldowns.right - dt);
  }

  private checkEnd(): void {
    if (this.player.hp <= 0) this.end("destroyed");
    else if (this.elapsed >= this.config.sessionSeconds) this.end("time_up");
  }

  private end(reason: EndReason): void {
    this.status = "ended";
    this.endReason = reason;
    this.elapsed = Math.min(this.elapsed, this.config.sessionSeconds);
    this.events.push({ type: "ended", reason });
  }
}

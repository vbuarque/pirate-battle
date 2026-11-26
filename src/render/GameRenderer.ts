import { Container, Graphics, Sprite, TilingSprite, type Application, type Texture } from 'pixi.js';
import { ARENA_COLS, ARENA_HEIGHT, ARENA_ROWS, ARENA_WIDTH, ISLANDS, TILE_SIZE } from '../game/arena';
import type { GameSimulation } from '../game/simulation';
import type { GameEvent, Ship } from '../game/types';
import { shipTexture, type GameTextures } from './assets';

/** 3x3 tile patterns: corners, edges and center. */
const SAND = { tl: 1, t: 2, tr: 3, l: 17, c: 18, r: 19, bl: 33, b: 34, br: 35 };
const SHALLOW = { tl: 10, t: 11, tr: 12, l: 26, c: 27, r: 28, bl: 42, b: 43, br: 44 };

interface ShipView {
  root: Container;
  hull: Sprite;
  fire: Sprite;
  bar: Container;
  barFill: Graphics;
  barWidth: number;
  barHeight: number;
  barOffsetX: number;
  barOffsetY: number;
  lastHp: number;
  lastStage: number;
  kind: Ship['kind'];
}

interface Effect {
  sprite: Sprite;
  age: number;
  duration: number;
  fromScale: number;
  toScale: number;
}

/**
 * Draws the simulation with PixiJS. It never changes game state: each frame
 * it reads the simulation and updates sprites to match.
 */
export class GameRenderer {
  readonly world = new Container();
  private readonly arenaLayer = new Container();
  private readonly wreckLayer = new Container();
  private readonly shipLayer = new Container();
  private readonly projectileLayer = new Container();
  private readonly effectLayer = new Container();
  private readonly barLayer = new Container();

  private readonly shipViews = new Map<number, ShipView>();
  private readonly projectileSprites = new Map<number, Sprite>();
  private readonly projectilePool: Sprite[] = [];
  private effects: Effect[] = [];

  private readonly textures: GameTextures;

  constructor(app: Application, textures: GameTextures) {
    this.textures = textures;
    this.world.addChild(
      this.arenaLayer,
      this.wreckLayer,
      this.shipLayer,
      this.projectileLayer,
      this.effectLayer,
      this.barLayer,
    );
    this.buildArena();
    app.stage.addChild(this.world);
  }

  /**
   * Fits the whole arena in the screen, keeping its proportions (letterbox).
   * The top strip is left free for the HUD.
   */
  layout(screenWidth: number, screenHeight: number): void {
    const hudInset = screenHeight > 500 ? 68 : 52;
    const available = screenHeight - hudInset;
    const scale = Math.min(screenWidth / ARENA_WIDTH, available / ARENA_HEIGHT);
    this.world.scale.set(scale);
    this.world.position.set(
      (screenWidth - ARENA_WIDTH * scale) / 2,
      hudInset + (available - ARENA_HEIGHT * scale) / 2,
    );
  }

  /**
   * Updates every sprite from the simulation.
   * `simSeconds` is how much game time passed this frame (0 while paused),
   * so effects freeze together with the game.
   */
  sync(sim: GameSimulation, simSeconds: number): void {
    this.syncShips(sim);
    this.syncProjectiles(sim);
    for (const event of sim.drainEvents()) this.handleEvent(event);
    this.updateEffects(simSeconds);
  }

  destroy(): void {
    // Textures are shared through the Assets cache and reused by the next match,
    // so only the display objects are destroyed here.
    this.world.destroy({ children: true });
    for (const sprite of this.projectilePool) sprite.destroy();
    this.projectilePool.length = 0;
    this.shipViews.clear();
    this.projectileSprites.clear();
    this.effects = [];
  }

  // ----------------------------------------------------------------- arena

  private buildArena(): void {
    const water = new TilingSprite({
      texture: this.tex('tile_73'),
      width: ARENA_WIDTH,
      height: ARENA_HEIGHT,
    });
    this.arenaLayer.addChild(water);

    for (const island of ISLANDS) {
      const { col, row, cols, rows } = island.tiles;
      // Light shallow-water ring one tile around the sand.
      this.addTileRect(SHALLOW, col - 1, row - 1, cols + 2, rows + 2);
      this.addTileRect(SAND, col, row, cols, rows);
      for (const prop of island.props) {
        const sprite = new Sprite(this.tex(prop.kind === 'palm' ? 'tile_71' : 'tile_50'));
        sprite.position.set(prop.col * TILE_SIZE, prop.row * TILE_SIZE);
        this.arenaLayer.addChild(sprite);
      }
    }

    // A thin frame marks the arena limits.
    const border = new Graphics()
      .rect(0, 0, ARENA_COLS * TILE_SIZE, ARENA_ROWS * TILE_SIZE)
      .stroke({ width: 6, color: 0x0b3a5b, alpha: 0.6 });
    this.arenaLayer.addChild(border);

    // The arena never changes, so it is rendered once into a texture.
    this.arenaLayer.cacheAsTexture(true);
  }

  private addTileRect(pattern: typeof SAND, col: number, row: number, cols: number, rows: number): void {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const top = y === 0;
        const bottom = y === rows - 1;
        const left = x === 0;
        const right = x === cols - 1;
        const id = top
          ? left ? pattern.tl : right ? pattern.tr : pattern.t
          : bottom
            ? left ? pattern.bl : right ? pattern.br : pattern.b
            : left ? pattern.l : right ? pattern.r : pattern.c;
        const sprite = new Sprite(this.tex(`tile_${id}`));
        sprite.position.set((col + x) * TILE_SIZE, (row + y) * TILE_SIZE);
        this.arenaLayer.addChild(sprite);
      }
    }
  }

  // ----------------------------------------------------------------- ships

  private syncShips(sim: GameSimulation): void {
    const seen = new Set<number>();
    const ships = [sim.player, ...sim.enemies];

    for (const ship of ships) {
      seen.add(ship.id);
      let view = this.shipViews.get(ship.id);
      if (!view) {
        view = this.createShipView(ship);
        this.shipViews.set(ship.id, view);
      }
      this.updateShipView(view, ship);
    }

    // Ships that left the simulation were destroyed: leave a sinking wreck.
    for (const [id, view] of this.shipViews) {
      if (seen.has(id)) continue;
      this.shipViews.delete(id);
      this.sinkShip(view);
    }
  }

  private createShipView(ship: Ship): ShipView {
    const root = new Container();
    const hull = new Sprite(shipTexture(this.textures, ship.kind, 0));
    hull.anchor.set(0.5);
    const fire = new Sprite(this.tex('fire_1'));
    fire.anchor.set(0.5, 1);
    fire.visible = false;
    root.addChild(hull, fire);
    this.shipLayer.addChild(root);

    // Health bar: the frame comes from the UI pack, the fill is a Graphics rect
    // placed inside the frame's fill area (see ui_sheet.json "fill_rect").
    const isPlayer = ship.kind === 'player';
    const frame = new Sprite(this.tex(isPlayer ? 'health_frame' : 'enemy_health_frame'));
    const scale = isPlayer ? 0.36 : 0.45;
    const fillRect = isPlayer ? { x: 30, y: 15, w: 196, h: 20 } : { x: 24, y: 12, w: 112, h: 15 };
    frame.scale.set(scale);
    const barFill = new Graphics();
    const bar = new Container();
    bar.addChild(frame, barFill); // ui_sheet.json draw_order: frame, then fill
    bar.label = `bar-${ship.id}`;
    this.barLayer.addChild(bar);

    const view: ShipView = {
      root,
      hull,
      fire,
      bar,
      barFill,
      barWidth: fillRect.w * scale,
      barHeight: fillRect.h * scale,
      barOffsetX: fillRect.x * scale,
      barOffsetY: fillRect.y * scale,
      lastHp: -1,
      lastStage: 0,
      kind: ship.kind,
    };
    frame.position.set(-(frame.width / 2), 0);
    barFill.position.set(-(frame.width / 2), 0);
    return view;
  }

  private updateShipView(view: ShipView, ship: Ship): void {
    view.root.position.set(ship.x, ship.y);
    // The ship images point down, while angle 0 points right.
    view.hull.rotation = ship.angle - Math.PI / 2;

    view.bar.position.set(ship.x, ship.y - ship.radius - 34);

    if (view.lastHp !== ship.hp) {
      view.lastHp = ship.hp;
      const ratio = Math.max(0, ship.hp / ship.maxHp);
      const color = ratio > 0.5 ? 0x4caf50 : ratio > 0.25 ? 0xf5a623 : 0xe53935;
      view.barFill
        .clear()
        .rect(view.barOffsetX, view.barOffsetY, view.barWidth * ratio, view.barHeight)
        .fill(color);

      // Visual damage: switch to a more damaged sprite as health goes down.
      const stage = ratio <= 0 ? 3 : ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;
      if (stage !== view.lastStage) {
        view.lastStage = stage;
        view.hull.texture = shipTexture(this.textures, ship.kind, stage);
        view.fire.visible = stage === 2;
      }
    }
  }

  private sinkShip(view: ShipView): void {
    view.bar.destroy({ children: true });

    const wreck = new Sprite(shipTexture(this.textures, view.kind, 3));
    wreck.anchor.set(0.5);
    wreck.position.copyFrom(view.root.position);
    wreck.rotation = view.hull.rotation;
    view.root.destroy({ children: true });
    this.wreckLayer.addChild(wreck);
    this.effects.push({ sprite: wreck, age: 0, duration: 1.6, fromScale: 1, toScale: 0.85 });
  }

  // ----------------------------------------------------------- projectiles

  private syncProjectiles(sim: GameSimulation): void {
    const seen = new Set<number>();
    for (const p of sim.projectiles) {
      seen.add(p.id);
      let sprite = this.projectileSprites.get(p.id);
      if (!sprite) {
        sprite = this.projectilePool.pop() ?? this.createProjectileSprite();
        sprite.visible = true;
        this.projectileLayer.addChild(sprite);
        this.projectileSprites.set(p.id, sprite);
      }
      sprite.tint = p.team === 'player' ? 0xffffff : 0xffd2d2;
      sprite.position.set(p.x, p.y);
    }

    for (const [id, sprite] of this.projectileSprites) {
      if (seen.has(id)) continue;
      this.projectileSprites.delete(id);
      sprite.visible = false;
      this.projectileLayer.removeChild(sprite);
      this.projectilePool.push(sprite);
    }
  }

  private createProjectileSprite(): Sprite {
    const sprite = new Sprite(this.tex('cannon_ball'));
    sprite.anchor.set(0.5);
    sprite.scale.set(1.4);
    return sprite;
  }

  // --------------------------------------------------------------- effects

  private handleEvent(event: GameEvent): void {
    switch (event.type) {
      case 'shot':
        this.spawnEffect('explosion_3', event.x, event.y, 0.12, 0.3, 0.55);
        break;
      case 'hit':
        this.spawnEffect('explosion_2', event.x, event.y, 0.3, 0.4, 0.9);
        break;
      case 'splash':
        this.spawnEffect('explosion_3', event.x, event.y, 0.25, 0.2, 0.5, 0x9fe3ff);
        break;
      case 'destroyed':
        this.spawnEffect('explosion_1', event.x, event.y, 0.6, 0.6, 1.5);
        break;
      case 'ended':
        break;
    }
  }

  private spawnEffect(
    texture: string,
    x: number,
    y: number,
    duration: number,
    fromScale: number,
    toScale: number,
    tint = 0xffffff,
  ): void {
    const sprite = new Sprite(this.tex(texture));
    sprite.anchor.set(0.5);
    sprite.position.set(x, y);
    sprite.tint = tint;
    sprite.scale.set(fromScale);
    this.effectLayer.addChild(sprite);
    this.effects.push({ sprite, age: 0, duration, fromScale, toScale });
  }

  private updateEffects(seconds: number): void {
    if (seconds <= 0 || this.effects.length === 0) return;
    const alive: Effect[] = [];
    for (const effect of this.effects) {
      effect.age += seconds;
      const t = Math.min(1, effect.age / effect.duration);
      if (t >= 1) {
        effect.sprite.destroy();
        continue;
      }
      effect.sprite.scale.set(effect.fromScale + (effect.toScale - effect.fromScale) * t);
      effect.sprite.alpha = 1 - t;
      alive.push(effect);
    }
    this.effects = alive;
  }

  private tex(name: string): Texture {
    const texture = this.textures[name];
    if (!texture) throw new Error(`Missing texture "${name}"`);
    return texture;
  }
}

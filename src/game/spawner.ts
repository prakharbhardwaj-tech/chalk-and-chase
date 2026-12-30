import * as THREE from 'three';
import {
  LANE_X,
  PLAYER_Z,
  RAMP_LENGTH,
  RAMP_TRUCK_DECK_LENGTH,
  RAMP_TRUCK_HEIGHT,
} from './constants.ts';
import { createBonusBellMesh, createBoostPadMesh, createCarMesh, createClimbableRampTruck, createCoinMesh, createHighBarrierMesh, createLowBarrierMesh, createOncomingBikeMesh, createPuddleMesh, createSolidTruckMesh } from './models.ts';
import { SeededRng } from './rng.ts';
import type { GameTextures } from './textures.ts';

export type ObstacleKind =
  | 'car'
  | 'bike'
  | 'solidTruck'
  | 'rampTruck'
  | 'lowBarrier'
  | 'highBarrier'
  | 'boostPad'
  | 'puddle';

export interface ActiveObstacle {
  id: number;
  kind: ObstacleKind;
  lane: 0 | 1 | 2;
  mesh: THREE.Object3D;
  wheels: THREE.Object3D[];
  halfWidth: number;
  halfLength: number;
  height: number;
  clearanceBottom: number; // >0 for overhead slide-under barriers
  worldDist: number; // deterministic distance from start where obstacle aligns with PLAYER_Z (ignoring extraRatio)
  activateDist: number; // distance at which oncoming motion begins smoothly at the fog horizon
  extraRatio: number; // oncoming motion as a pure ratio of road distance traveled since activateDist
  triggered: boolean;
}

export interface ActiveCollectible {
  id: number;
  kind: 'coin' | 'bell';
  mesh: THREE.Object3D;
  baseY: number;
  worldDist: number;
  collected: boolean;
  phase: number;
}

const SPAWN_AHEAD_DIST = 185;
const DESPAWN_BEHIND_Z = 28;
const INITIAL_CHUNK_DIST = 48;

/**
 * Pure distance-locked deterministic road spawner.
 * Every chunk, lane, obstacle, oncoming speed offset, and collectible position
 * is a mathematical function of `(seed, worldDistance)` — ZERO frame-rate drift
 * or desync between multiplayer devices even at different FPS or network lag!
 */
export class RoadSpawner {
  readonly group = new THREE.Group();
  obstacles: ActiveObstacle[] = [];
  collectibles: ActiveCollectible[] = [];

  private textures: GameTextures;
  private rng = new SeededRng(Date.now());
  private currentSeed = 1;
  private nextId = 1;
  private nextSpawnWorldDist = INITIAL_CHUNK_DIST;
  private chunkCount = 0;
  private lastSyncDist = 0;

  constructor(textures: GameTextures) {
    this.textures = textures;
  }

  reset(seed?: number): void {
    for (const o of this.obstacles) this.group.remove(o.mesh);
    for (const c of this.collectibles) this.group.remove(c.mesh);
    this.obstacles = [];
    this.collectibles = [];
    this.nextId = 1;
    this.nextSpawnWorldDist = INITIAL_CHUNK_DIST;
    this.chunkCount = 0;
    this.lastSyncDist = 0;
    this.currentSeed = seed ?? (Date.now() & 0x7fffffff);
    this.rng.reseed(this.currentSeed);
    // Pre-populate opening horizon right at distance = 0 so frames 1+ are ready immediately
    this.syncToDistance(0, 0);
  }

  /**
   * Aligns every obstacle, wheel, and collectible to the exact `distance` along the road.
   * Safe to call repeatedly with smoothly advancing or snapped network distances.
   */
  syncToDistance(distance: number, dt: number): void {
    const safeDist = Math.max(0, distance);

    // If a network correction jumps backwards significantly, rebuild deterministically to guarantee identical layout
    if (safeDist < this.lastSyncDist - 8) {
      for (const o of this.obstacles) this.group.remove(o.mesh);
      for (const c of this.collectibles) this.group.remove(c.mesh);
      this.obstacles = [];
      this.collectibles = [];
      this.nextId = 1;
      this.nextSpawnWorldDist = INITIAL_CHUNK_DIST;
      this.chunkCount = 0;
      this.rng.reseed(this.currentSeed);
    }
    this.lastSyncDist = safeDist;

    // Spawn upcoming chunks strictly from `nextSpawnWorldDist` (never live frame distance!)
    while (this.nextSpawnWorldDist < safeDist + SPAWN_AHEAD_DIST) {
      const spacing = this.spawnChunk(this.nextSpawnWorldDist);
      this.nextSpawnWorldDist += spacing;
      this.chunkCount += 1;
    }

    // Position every active obstacle deterministically from safeDist
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      const traveled = Math.max(0, safeDist - o.activateDist);
      const z = PLAYER_Z - (o.worldDist - safeDist) + o.extraRatio * traveled;
      o.mesh.position.z = z;

      if (o.wheels.length > 0) {
        const rot = traveled * (1 + o.extraRatio) * 1.8;
        for (const w of o.wheels) {
          w.rotation.x = rot;
        }
      }

      if (z > DESPAWN_BEHIND_Z) {
        this.group.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    // Position and animate collectibles deterministically
    const now = performance.now() * 0.004;
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const c = this.collectibles[i];
      const z = PLAYER_Z - (c.worldDist - safeDist);
      c.mesh.position.z = z;

      if (!c.collected) {
        if (c.kind === 'coin') {
          c.mesh.rotation.y += dt * 3.4;
          c.mesh.position.y = c.baseY + Math.sin(now + c.phase) * 0.14;
        } else {
          c.mesh.rotation.y = Math.sin(now * 0.7 + c.phase) * 0.35;
          c.mesh.position.y = c.baseY + Math.sin(now * 1.2 + c.phase) * 0.18;
        }
      }

      if (c.collected || z > 20) {
        this.group.remove(c.mesh);
        this.collectibles.splice(i, 1);
      }
    }
  }

  /**
   * Used on Guest client in shared-character modes so coins vanish visually
   * when the authoritative student rides through them (zero extra network bytes).
   */
  hideCollectiblesNear(x: number, y: number, z: number): void {
    for (const c of this.collectibles) {
      if (c.collected) continue;
      if (
        Math.abs(c.mesh.position.x - x) < (c.kind === 'bell' ? 1.55 : 1.15) &&
        Math.abs(c.mesh.position.z - z) < 1.35 &&
        Math.abs(c.mesh.position.y - (y + 1.0)) < 1.45
      ) {
        c.collected = true;
        c.mesh.visible = false;
      }
    }
  }

  private randomLane(): 0 | 1 | 2 {
    return Math.floor(this.rng.next() * 3) as 0 | 1 | 2;
  }

  private otherLanes(lane: 0 | 1 | 2): (0 | 1 | 2)[] {
    return ([0, 1, 2] as const).filter((l) => l !== lane);
  }

  private addObstacle(
    kind: ObstacleKind,
    lane: 0 | 1 | 2,
    worldDist: number,
  ): ActiveObstacle {
    let mesh: THREE.Object3D;
    let wheels: THREE.Object3D[] = [];
    let halfWidth = 1.0;
    let halfLength = 2.0;
    let height = 1.5;
    let clearanceBottom = 0;
    let extraRatio = 0;

    switch (kind) {
      case 'car': {
        const res = createCarMesh(Math.floor(this.rng.next() * 4));
        mesh = res.group;
        wheels = res.wheels;
        halfWidth = 1.0;
        halfLength = 2.05;
        height = 1.72;
        extraRatio = 0.08;
        break;
      }
      case 'bike': {
        const bikeColors = [0x0ea5e9, 0xef4444, 0x10b981, 0xf97316];
        const res = createOncomingBikeMesh(bikeColors[Math.floor(this.rng.next() * bikeColors.length)]);
        mesh = res.group;
        wheels = res.wheels;
        halfWidth = 0.56;
        halfLength = 1.05;
        height = 1.82;
        extraRatio = 0.11;
        break;
      }
      case 'solidTruck': {
        const res = createSolidTruckMesh(this.textures);
        mesh = res.group;
        wheels = res.wheels;
        halfWidth = 1.15;
        halfLength = 3.65;
        height = 3.55;
        extraRatio = 0.04;
        break;
      }
      case 'rampTruck': {
        mesh = createClimbableRampTruck(this.textures);
        halfWidth = 1.25;
        halfLength = RAMP_TRUCK_DECK_LENGTH / 2;
        height = RAMP_TRUCK_HEIGHT;
        extraRatio = 0;
        break;
      }
      case 'lowBarrier': {
        mesh = createLowBarrierMesh(this.textures);
        halfWidth = 1.18;
        halfLength = 0.38;
        height = 1.15;
        break;
      }
      case 'highBarrier': {
        mesh = createHighBarrierMesh(this.textures);
        halfWidth = 1.25;
        halfLength = 0.42;
        height = 2.65;
        clearanceBottom = 1.32;
        break;
      }
      case 'boostPad': {
        mesh = createBoostPadMesh(this.textures);
        halfWidth = 1.12;
        halfLength = 2.35;
        height = 0.12;
        break;
      }
      case 'puddle': {
        mesh = createPuddleMesh();
        halfWidth = 1.1;
        halfLength = 1.5;
        height = 0.08;
        break;
      }
    }

    const activateDist = Math.max(0, worldDist - SPAWN_AHEAD_DIST);
    mesh.position.set(LANE_X[lane], 0, PLAYER_Z - (worldDist - this.lastSyncDist));
    this.group.add(mesh);

    const obs: ActiveObstacle = {
      id: this.nextId++,
      kind,
      lane,
      mesh,
      wheels,
      halfWidth,
      halfLength,
      height,
      clearanceBottom,
      worldDist,
      activateDist,
      extraRatio,
      triggered: false,
    };
    this.obstacles.push(obs);
    return obs;
  }

  private addCoin(lane: 0 | 1 | 2, y: number, worldDist: number): void {
    const mesh = createCoinMesh();
    mesh.position.set(LANE_X[lane], y, PLAYER_Z - (worldDist - this.lastSyncDist));
    this.group.add(mesh);
    this.collectibles.push({
      id: this.nextId++,
      kind: 'coin',
      mesh,
      baseY: y,
      worldDist,
      collected: false,
      phase: -worldDist * 0.2 + lane * 0.7,
    });
  }

  private addCoinLine(lane: 0 | 1 | 2, distStart: number, count: number, gap = 2.6, y = 1.05): void {
    for (let i = 0; i < count; i++) {
      this.addCoin(lane, y, distStart + i * gap);
    }
  }

  private addCoinArc(lane: 0 | 1 | 2, distCenter: number, peakY = 2.55): void {
    const offsets = [-3.6, -1.8, 0, 1.8, 3.6];
    for (const off of offsets) {
      const t = off / 3.6;
      const y = 1.1 + (1 - t * t) * (peakY - 1.1);
      this.addCoin(lane, y, distCenter + off);
    }
  }

  private addBonusBell(lane: 0 | 1 | 2, y: number, worldDist: number): void {
    const mesh = createBonusBellMesh();
    mesh.position.set(LANE_X[lane], y, PLAYER_Z - (worldDist - this.lastSyncDist));
    this.group.add(mesh);
    this.collectibles.push({
      id: this.nextId++,
      kind: 'bell',
      mesh,
      baseY: y,
      worldDist,
      collected: false,
      phase: -worldDist * 0.15,
    });
  }

  /**
   * Returns deterministic longitudinal spacing until the next chunk.
   * Uses `chunkDist` (NOT live frame distance) so chunk layout never diverges between devices!
   */
  private spawnChunk(chunkDist: number): number {
    if (this.chunkCount === 0) {
      this.addCoinLine(1, chunkDist - 6, 6, 2.5);
      this.addObstacle('lowBarrier', 1, chunkDist + 12);
      this.addCoinArc(1, chunkDist + 12, 2.45);
      return 30;
    }
    if (this.chunkCount === 1) {
      this.addObstacle('car', 0, chunkDist + 4);
      this.addObstacle('rampTruck', 1, chunkDist + 10);
      this.addCoinLine(1, chunkDist + 3, 5, 2.6, RAMP_TRUCK_HEIGHT + 1.05);
      this.addBonusBell(1, RAMP_TRUCK_HEIGHT + 1.6, chunkDist + 16);
      this.addObstacle('puddle', 2, chunkDist + 8);
      return 38;
    }

    const difficulty = Math.min(1, chunkDist / 900);
    const roll = this.rng.next();

    if (roll < 0.22) {
      const rampLane = this.randomLane();
      const [otherA, otherB] = this.otherLanes(rampLane);
      this.addObstacle('rampTruck', rampLane, chunkDist + 8);
      this.addCoinLine(rampLane, chunkDist + 2, 5, 2.5, RAMP_TRUCK_HEIGHT + 1.05);
      if (this.rng.next() < 0.55) {
        this.addBonusBell(rampLane, RAMP_TRUCK_HEIGHT + 1.65, chunkDist + 14.5);
      }
      this.addObstacle(this.rng.next() < 0.5 ? 'solidTruck' : 'car', otherA, chunkDist + 9);
      if (this.rng.next() < 0.45 + difficulty * 0.35) {
        this.addObstacle('lowBarrier', otherB, chunkDist + 6);
        this.addCoinArc(otherB, chunkDist + 6, 2.45);
      } else {
        this.addCoinLine(otherB, chunkDist + 2, 4, 2.6, 1.05);
      }
      return 38;
    }

    if (roll < 0.38) {
      const l1 = this.rng.next() < 0.5 ? 0 : 1;
      const l2 = (l1 + 1) as 0 | 1 | 2;
      const blocked = ([0, 1, 2] as const).find((l) => l !== l1 && l !== l2)!;
      this.addObstacle('rampTruck', l1, chunkDist + 8);
      this.addObstacle('rampTruck', l2, chunkDist + 14);
      this.addCoinLine(l1, chunkDist + 3, 3, 2.6, RAMP_TRUCK_HEIGHT + 1.05);
      this.addCoinLine(l2, chunkDist + 11, 3, 2.6, RAMP_TRUCK_HEIGHT + 1.05);
      this.addObstacle('solidTruck', blocked, chunkDist + 10);
      return 44;
    }

    if (roll < 0.56) {
      const openLane = this.randomLane();
      const [a, b] = this.otherLanes(openLane);
      this.addObstacle('lowBarrier', a, chunkDist + 4);
      this.addCoinArc(a, chunkDist + 4, 2.5);
      this.addObstacle('highBarrier', b, chunkDist + 4);
      this.addCoinLine(b, chunkDist + 1, 3, 2.2, 0.72);
      if (this.rng.next() < 0.55) {
        this.addObstacle('boostPad', openLane, chunkDist + 4);
        this.addCoinLine(openLane, chunkDist + 10, 5, 2.6, 1.05);
      } else {
        this.addCoinLine(openLane, chunkDist - 1, 4, 2.6, 1.05);
      }
      return 28 - difficulty * 3.5;
    }

    if (roll < 0.74) {
      const safeLane = this.randomLane();
      const [a, b] = this.otherLanes(safeLane);
      this.addObstacle('car', a, chunkDist + 6);
      this.addObstacle(this.rng.next() < 0.6 ? 'bike' : 'car', b, chunkDist + 2);
      if (this.rng.next() < 0.45) {
        this.addObstacle('puddle', safeLane, chunkDist + 5);
        this.addBonusBell(safeLane, 2.55, chunkDist + 5);
      } else {
        this.addCoinLine(safeLane, chunkDist - 2, 5, 2.5, 1.05);
      }
      return 30 - difficulty * 4;
    }

    if (roll < 0.88) {
      const slideLane = this.randomLane();
      const [a, b] = this.otherLanes(slideLane);
      this.addObstacle('highBarrier', slideLane, chunkDist + 2);
      this.addCoinLine(slideLane, chunkDist - 1, 3, 2.2, 0.7);
      this.addObstacle('solidTruck', a, chunkDist + 6);
      this.addObstacle('bike', b, chunkDist + 10);
      this.addCoinLine(slideLane, chunkDist + 12, 4, 2.5, 1.05);
      return 32 - difficulty * 3;
    }

    const boostLane = this.randomLane();
    const [a, b] = this.otherLanes(boostLane);
    this.addObstacle('boostPad', boostLane, chunkDist + 2);
    this.addCoinLine(boostLane, chunkDist + 8, 6, 2.4, 1.05);
    this.addObstacle('car', a, chunkDist + 8);
    this.addObstacle('lowBarrier', b, chunkDist + 6);
    this.addObstacle('puddle', b, chunkDist + 14);
    return 32;
  }

  /**
   * Computes ground height under the player at `(x, z)` so riding up ramps and
   * cruising across truck roofs works seamlessly!
   */
  getGroundHeightAt(x: number, z: number, currentY: number): {
    groundY: number;
    onRampTruck: boolean;
  } {
    let bestY = 0;
    let onRamp = false;

    for (const o of this.obstacles) {
      if (o.kind !== 'rampTruck') continue;
      if (Math.abs(x - o.mesh.position.x) > o.halfWidth + 0.16) continue;

      const localZ = z - o.mesh.position.z;
      const deckHalf = RAMP_TRUCK_DECK_LENGTH / 2;

      if (localZ >= deckHalf && localZ <= deckHalf + RAMP_LENGTH + 0.45) {
        const t = THREE.MathUtils.clamp(
          (deckHalf + RAMP_LENGTH - localZ) / RAMP_LENGTH,
          0,
          1,
        );
        const rampY = t * RAMP_TRUCK_HEIGHT;
        if (currentY >= rampY - 0.95 && rampY > bestY) {
          bestY = rampY;
          onRamp = true;
        }
      } else if (localZ >= -deckHalf - 0.4 && localZ < deckHalf) {
        if (currentY >= RAMP_TRUCK_HEIGHT - 0.95 && RAMP_TRUCK_HEIGHT > bestY) {
          bestY = RAMP_TRUCK_HEIGHT;
          onRamp = true;
        }
      }
    }

    return { groundY: bestY, onRampTruck: onRamp };
  }
}

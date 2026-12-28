import * as THREE from 'three';
import {
  LANE_X,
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
  extraSpeed: number; // relative oncoming motion toward player (+Z)
  triggered: boolean;
}

export interface ActiveCollectible {
  id: number;
  kind: 'coin' | 'bell';
  mesh: THREE.Object3D;
  baseY: number;
  collected: boolean;
  phase: number;
}

export class RoadSpawner {
  readonly group = new THREE.Group();
  obstacles: ActiveObstacle[] = [];
  collectibles: ActiveCollectible[] = [];

  private textures: GameTextures;
  private rng = new SeededRng(Date.now());
  private nextId = 1;
  private nextSpawnZ = -48;
  private chunkCount = 0;

  constructor(textures: GameTextures) {
    this.textures = textures;
  }

  reset(seed?: number): void {
    for (const o of this.obstacles) this.group.remove(o.mesh);
    for (const c of this.collectibles) this.group.remove(c.mesh);
    this.obstacles = [];
    this.collectibles = [];
    this.nextSpawnZ = -48;
    this.chunkCount = 0;
    this.rng.reseed(seed ?? (Date.now() & 0x7fffffff));
  }

  /**
   * Keeps the upcoming road populated with fair, guaranteed-passable chunks
   * out to z = -185 ahead of the player.
   */
  update(worldSpeed: number, distance: number, dt: number): void {
    // Move all active obstacles and collectibles toward +Z (past the player)
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      const dz = (worldSpeed + o.extraSpeed) * dt;
      o.mesh.position.z += dz;
      for (const w of o.wheels) {
        w.rotation.x += dz * 1.8;
      }
      if (o.mesh.position.z > 28) {
        this.group.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    const now = performance.now() * 0.004;
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const c = this.collectibles[i];
      c.mesh.position.z += worldSpeed * dt;
      if (!c.collected) {
        if (c.kind === 'coin') {
          c.mesh.rotation.y += dt * 3.4;
          c.mesh.position.y = c.baseY + Math.sin(now + c.phase) * 0.14;
        } else {
          c.mesh.rotation.y = Math.sin(now * 0.7 + c.phase) * 0.35;
          c.mesh.position.y = c.baseY + Math.sin(now * 1.2 + c.phase) * 0.18;
        }
      }
      if (c.collected || c.mesh.position.z > 20) {
        this.group.remove(c.mesh);
        this.collectibles.splice(i, 1);
      }
    }

    // Track how far our furthest spawned chunk has scrolled forward
    this.nextSpawnZ += worldSpeed * dt;
    while (this.nextSpawnZ > -185) {
      const spacing = this.spawnChunk(this.nextSpawnZ, distance);
      this.nextSpawnZ -= spacing;
      this.chunkCount++;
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
    z: number,
  ): ActiveObstacle {
    let mesh: THREE.Object3D;
    let wheels: THREE.Object3D[] = [];
    let halfWidth = 1.0;
    let halfLength = 2.0;
    let height = 1.5;
    let clearanceBottom = 0;
    let extraSpeed = 0;

    switch (kind) {
      case 'car': {
        const res = createCarMesh(Math.floor(this.rng.next() * 4));
        mesh = res.group;
        wheels = res.wheels;
        halfWidth = 1.0;
        halfLength = 2.05;
        height = 1.72;
        extraSpeed = 2.4;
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
        extraSpeed = 3.2;
        break;
      }
      case 'solidTruck': {
        const res = createSolidTruckMesh(this.textures);
        mesh = res.group;
        wheels = res.wheels;
        halfWidth = 1.15;
        halfLength = 3.65;
        height = 3.55;
        extraSpeed = 1.0;
        break;
      }
      case 'rampTruck': {
        mesh = createClimbableRampTruck(this.textures);
        halfWidth = 1.25;
        halfLength = RAMP_TRUCK_DECK_LENGTH / 2;
        height = RAMP_TRUCK_HEIGHT;
        extraSpeed = 0; // stationary / slow lane-matched convoy feel for clean jumps!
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

    mesh.position.set(LANE_X[lane], 0, z);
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
      extraSpeed,
      triggered: false,
    };
    this.obstacles.push(obs);
    return obs;
  }

  private addCoin(lane: 0 | 1 | 2, y: number, z: number): void {
    const mesh = createCoinMesh();
    mesh.position.set(LANE_X[lane], y, z);
    this.group.add(mesh);
    this.collectibles.push({
      id: this.nextId++,
      kind: 'coin',
      mesh,
      baseY: y,
      collected: false,
      phase: z * 0.2 + lane * 0.7,
    });
  }

  private addCoinLine(lane: 0 | 1 | 2, zStart: number, count: number, gap = 2.6, y = 1.05): void {
    for (let i = 0; i < count; i++) {
      this.addCoin(lane, y, zStart - i * gap);
    }
  }

  private addCoinArc(lane: 0 | 1 | 2, zCenter: number, peakY = 2.55): void {
    const offsets = [-3.6, -1.8, 0, 1.8, 3.6];
    for (const off of offsets) {
      const t = off / 3.6;
      const y = 1.1 + (1 - t * t) * (peakY - 1.1);
      this.addCoin(lane, y, zCenter + off);
    }
  }

  private addBonusBell(lane: 0 | 1 | 2, y: number, z: number): void {
    const mesh = createBonusBellMesh();
    mesh.position.set(LANE_X[lane], y, z);
    this.group.add(mesh);
    this.collectibles.push({
      id: this.nextId++,
      kind: 'bell',
      mesh,
      baseY: y,
      collected: false,
      phase: z * 0.15,
    });
  }

  /**
   * Returns the longitudinal spacing until the next chunk.
   * Early chunks are gentler so the school-gate exit feels welcoming!
   */
  private spawnChunk(z: number, distance: number): number {
    // Opening warm-up chunks: inviting coins, first low barrier, then first climbable ramp truck!
    if (this.chunkCount === 0) {
      this.addCoinLine(1, z + 6, 6, 2.5);
      this.addObstacle('lowBarrier', 1, z - 12);
      this.addCoinArc(1, z - 12, 2.45);
      return 30;
    }
    if (this.chunkCount === 1) {
      this.addObstacle('car', 0, z - 4);
      this.addObstacle('rampTruck', 1, z - 10);
      this.addCoinLine(1, z - 3, 5, 2.6, RAMP_TRUCK_HEIGHT + 1.05);
      this.addBonusBell(1, RAMP_TRUCK_HEIGHT + 1.6, z - 16);
      this.addObstacle('puddle', 2, z - 8);
      return 38;
    }

    const difficulty = Math.min(1, distance / 900);
    const roll = this.rng.next();

    if (roll < 0.22) {
      // Pattern 1: Climbable Ramp Truck + side traffic + rich roof coins
      const rampLane = this.randomLane();
      const [otherA, otherB] = this.otherLanes(rampLane);
      this.addObstacle('rampTruck', rampLane, z - 8);
      this.addCoinLine(
        rampLane,
        z - 2,
        5,
        2.5,
        RAMP_TRUCK_HEIGHT + 1.05,
      );
      if (this.rng.next() < 0.55) {
        this.addBonusBell(rampLane, RAMP_TRUCK_HEIGHT + 1.65, z - 14.5);
      }
      // Block one side lane with solid truck/car; keep other side open or puddle
      this.addObstacle(this.rng.next() < 0.5 ? 'solidTruck' : 'car', otherA, z - 9);
      if (this.rng.next() < 0.45 + difficulty * 0.35) {
        this.addObstacle('lowBarrier', otherB, z - 6);
        this.addCoinArc(otherB, z - 6, 2.45);
      } else {
        this.addCoinLine(otherB, z - 2, 4, 2.6, 1.05);
      }
      return 38;
    }

    if (roll < 0.38) {
      // Pattern 2: Parallel Climbable Ramp Trucks (Roof-to-roof lane hop!)
      const l1 = this.rng.next() < 0.5 ? 0 : 1;
      const l2 = (l1 + 1) as 0 | 1 | 2;
      const blocked = ([0, 1, 2] as const).find((l) => l !== l1 && l !== l2)!;
      this.addObstacle('rampTruck', l1, z - 8);
      this.addObstacle('rampTruck', l2, z - 14);
      this.addCoinLine(l1, z - 3, 3, 2.6, RAMP_TRUCK_HEIGHT + 1.05);
      this.addCoinLine(l2, z - 11, 3, 2.6, RAMP_TRUCK_HEIGHT + 1.05);
      this.addObstacle('solidTruck', blocked, z - 10);
      return 44;
    }

    if (roll < 0.56) {
      // Pattern 3: Barrier Mix (Low jump + High slide + Open reward lane)
      const openLane = this.randomLane();
      const [a, b] = this.otherLanes(openLane);
      this.addObstacle('lowBarrier', a, z - 4);
      this.addCoinArc(a, z - 4, 2.5);
      this.addObstacle('highBarrier', b, z - 4);
      this.addCoinLine(b, z - 1, 3, 2.2, 0.72);
      if (this.rng.next() < 0.55) {
        this.addObstacle('boostPad', openLane, z - 4);
        this.addCoinLine(openLane, z - 10, 5, 2.6, 1.05);
      } else {
        this.addCoinLine(openLane, z + 1, 4, 2.6, 1.05);
      }
      return 28 - difficulty * 3.5;
    }

    if (roll < 0.74) {
      // Pattern 4: Oncoming Traffic Wave (Cars + Bike, always 1 clean path or jump!)
      const safeLane = this.randomLane();
      const [a, b] = this.otherLanes(safeLane);
      this.addObstacle('car', a, z - 6);
      this.addObstacle(this.rng.next() < 0.6 ? 'bike' : 'car', b, z - 2);
      if (this.rng.next() < 0.45) {
        this.addObstacle('puddle', safeLane, z - 5);
        this.addBonusBell(safeLane, 2.55, z - 5);
      } else {
        this.addCoinLine(safeLane, z + 2, 5, 2.5, 1.05);
      }
      return 30 - difficulty * 4;
    }

    if (roll < 0.88) {
      // Pattern 5: High Gantry + Staggered Car/Truck Slalom
      const slideLane = this.randomLane();
      const [a, b] = this.otherLanes(slideLane);
      this.addObstacle('highBarrier', slideLane, z - 2);
      this.addCoinLine(slideLane, z + 1, 3, 2.2, 0.7);
      this.addObstacle('solidTruck', a, z - 6);
      this.addObstacle('bike', b, z - 10);
      this.addCoinLine(slideLane, z - 12, 4, 2.5, 1.05);
      return 32 - difficulty * 3;
    }

    // Pattern 6: Speed Boost Sprint Lane + Puddle Dodge
    const boostLane = this.randomLane();
    const [a, b] = this.otherLanes(boostLane);
    this.addObstacle('boostPad', boostLane, z - 2);
    this.addCoinLine(boostLane, z - 8, 6, 2.4, 1.05);
    this.addObstacle('car', a, z - 8);
    this.addObstacle('lowBarrier', b, z - 6);
    this.addObstacle('puddle', b, z - 14);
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

      // Sloped entry ramp zone: [deckHalf .. deckHalf + RAMP_LENGTH]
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
        // Flat rideable roof deck (only snap onto roof if player is already near/above deck!)
        if (currentY >= RAMP_TRUCK_HEIGHT - 0.95 && RAMP_TRUCK_HEIGHT > bestY) {
          bestY = RAMP_TRUCK_HEIGHT;
          onRamp = true;
        }
      }
    }

    return { groundY: bestY, onRampTruck: onRamp };
  }
}

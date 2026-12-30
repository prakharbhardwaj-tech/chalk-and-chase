import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  NUM_ROAD_SEGMENTS,
  PALETTE,
  ROAD_WIDTH,
  SEGMENT_LENGTH,
  SIDEWALK_WIDTH,
} from './constants.ts';
import type { MapThemeDef } from './catalog.ts';
import type { GameTextures } from './textures.ts';

function stdMat(color: number, roughness = 0.78, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export class SkyAndRoadWorld {
  readonly group = new THREE.Group();
  private segments: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];
  private roadMat: THREE.MeshStandardMaterial;
  private skyUniforms!: {
    topColor: { value: THREE.Color };
    midColor: { value: THREE.Color };
    horizonColor: { value: THREE.Color };
    sunDir: { value: THREE.Vector3 };
  };
  private grassMat!: THREE.MeshStandardMaterial;
  private hillMat!: THREE.MeshStandardMaterial;
  private shopFrontMats: THREE.MeshStandardMaterial[] = [];
  private rainGroup = new THREE.Group();
  private rainDrops: THREE.Mesh[] = [];
  private rainActive = false;

  constructor(textures: GameTextures) {
    this.roadMat = new THREE.MeshStandardMaterial({
      map: textures.road,
      bumpMap: textures.roadBump,
      bumpScale: 0.035,
      roughnessMap: textures.roadRough,
      roughness: 0.88,
      metalness: 0.06,
    });

    this.buildSkyDome();
    this.buildGroundBase();
    this.buildClouds();
    this.buildCitySkyline();
    this.buildRainPool();

    for (let i = 0; i < NUM_ROAD_SEGMENTS; i++) {
      const seg = this.createRoadSegment(textures, i);
      seg.position.z = SEGMENT_LENGTH - i * SEGMENT_LENGTH;
      this.group.add(seg);
      this.segments.push(seg);
    }
  }

  private buildRainPool(): void {
    const dropGeo = new THREE.BoxGeometry(0.035, 1.35, 0.035);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xd9f2ff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    for (let i = 0; i < 85; i++) {
      const d = new THREE.Mesh(dropGeo, dropMat);
      d.position.set(
        (Math.random() - 0.5) * 24,
        Math.random() * 14,
        -Math.random() * 38 + 8,
      );
      d.rotation.z = 0.08;
      this.rainGroup.add(d);
      this.rainDrops.push(d);
    }
    this.rainGroup.visible = false;
    this.group.add(this.rainGroup);
  }

  private buildSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(280, 28, 18);
    this.skyUniforms = {
      topColor: { value: new THREE.Color(PALETTE.skyTop) },
      midColor: { value: new THREE.Color(PALETTE.skyMid) },
      horizonColor: { value: new THREE.Color(PALETTE.skyHorizon) },
      sunDir: { value: new THREE.Vector3(0.42, 0.34, -0.84).normalize() },
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 lower = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          vec3 col = mix(lower, topColor, smoothstep(0.16, 0.72, h));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.78, 0.45) * pow(sunDot, 12.0) * 0.42;
          col += vec3(1.0, 0.94, 0.72) * pow(sunDot, 110.0) * 0.65;
          col += vec3(1.0, 0.98, 0.88) * smoothstep(0.9965, 0.9992, sunDot) * 0.9;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.group.add(new THREE.Mesh(skyGeo, skyMat));
  }

  private buildGroundBase(): void {
    this.grassMat = stdMat(0x528844, 0.96, 0);
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), this.grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, -0.06, -90);
    grass.receiveShadow = true;
    this.group.add(grass);
  }

  private buildClouds(): void {
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xfff3dc,
      transparent: true,
      opacity: 0.78,
      fog: false,
    });
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(4 + Math.random() * 2.8, 12, 8),
          cloudMat,
        );
        puff.position.set((j - 1.5) * 4.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 2.2);
        puff.scale.set(1.2, 0.5, 0.9);
        c.add(puff);
      }
      c.position.set(
        (Math.random() - 0.5) * 210,
        36 + Math.random() * 28,
        -45 - Math.random() * 195,
      );
      this.group.add(c);
      this.clouds.push(c);
    }
  }

  /**
   * Layered golden-hour city skyline + soft rounded hills blending cleanly into FogExp2
   */
  private buildCitySkyline(): void {
    this.hillMat = stdMat(0xcbbca0, 0.98, 0);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 15) * Math.PI - Math.PI / 2;
      const dist = 195;
      const r = 26 + (i % 3) * 9;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), this.hillMat);
      hill.scale.set(1.5, 0.5 + (i % 3) * 0.14, 0.85);
      hill.position.set(Math.sin(angle) * dist, -3, -Math.cos(angle) * dist - 42);
      this.group.add(hill);
    }

    const towerMatA = stdMat(0x8e9bab, 0.82, 0.15);
    const towerMatB = stdMat(0xa59a92, 0.85, 0.1);
    const winGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe4a3 });
    for (let i = 0; i < 24; i++) {
      const x = -135 + i * 11.8 + (Math.random() - 0.5) * 4;
      const z = -155 - Math.random() * 38;
      // Keep center road vanishing gap gracefully framed by taller towers on sides
      const h = Math.abs(x) < 18 ? 14 + Math.random() * 12 : 22 + Math.random() * 34;
      const w = 7 + Math.random() * 6;
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, w),
        i % 2 === 0 ? towerMatA : towerMatB,
      );
      tower.position.set(x, h / 2 - 1, z);
      this.group.add(tower);

      if (i % 3 === 0) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.55, 1.2), winGlowMat);
        win.position.set(x, h * 0.68, z + w / 2 + 0.1);
        this.group.add(win);
      }
    }
  }

  private createRoadSegment(textures: GameTextures, index: number): THREE.Group {
    const seg = new THREE.Group();

    // Main bumpy/roughness-mapped asphalt road
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, SEGMENT_LENGTH), this.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    seg.add(road);

    const swMat = new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      bumpMap: textures.sidewalkBump,
      bumpScale: 0.05,
      roughness: 0.9,
      metalness: 0.03,
    });
    const curbY = new THREE.MeshStandardMaterial({
      color: PALETTE.curbYellow,
      roughness: 0.58,
      metalness: 0.08,
    });
    const curbD = stdMat(PALETTE.curbDark, 0.78, 0.08);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.78,
    });
    const lampGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfff8d6,
      emissive: 0xffd573,
      emissiveIntensity: 1.55,
      toneMapped: false,
    });
    const brickMatA = new THREE.MeshStandardMaterial({
      map: textures.brickWallA,
      bumpMap: textures.brickBump,
      bumpScale: 0.08,
      roughness: 0.9,
    });
    const brickMatB = new THREE.MeshStandardMaterial({
      map: textures.brickWallB,
      bumpMap: textures.brickBump,
      bumpScale: 0.08,
      roughness: 0.9,
    });

    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(
        new THREE.BoxGeometry(SIDEWALK_WIDTH, 0.24, SEGMENT_LENGTH),
        swMat,
      );
      sw.position.set(side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), 0.08, 0);
      sw.receiveShadow = true;
      seg.add(sw);

      // Alternating painted rounded curb blocks
      const blocks = 12;
      const blockLen = SEGMENT_LENGTH / blocks;
      const curbGeo = new RoundedBoxGeometry(0.34, 0.28, blockLen - 0.05, 1, 0.05);
      for (let b = 0; b < blocks; b++) {
        const curb = new THREE.Mesh(curbGeo, (b + index) % 2 === 0 ? curbY : curbD);
        curb.position.set(
          side * (ROAD_WIDTH / 2 + 0.12),
          0.11,
          -SEGMENT_LENGTH / 2 + b * blockLen + blockLen / 2,
        );
        curb.receiveShadow = true;
        seg.add(curb);
      }

      // Graffiti brick boundary wall sections between shops for gritty city character!
      if (index % 2 === 1) {
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 2.55, 10.6),
          side < 0 ? brickMatA : brickMatB,
        );
        wall.position.set(side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 0.4), 1.38, 0);
        wall.castShadow = true;
        wall.receiveShadow = true;
        seg.add(wall);
        const cap = new THREE.Mesh(
          new RoundedBoxGeometry(0.75, 0.22, 10.8, 1, 0.04),
          stdMat(0xd6c7b2, 0.85),
        );
        cap.position.set(side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 0.4), 2.74, 0);
        seg.add(cap);
      }

      // Curved metallic swan-neck street lamps with HDR glowing globes
      for (const lz of [-SEGMENT_LENGTH * 0.26, SEGMENT_LENGTH * 0.26]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 6.2, 10), poleMat);
        pole.position.set(side * (ROAD_WIDTH / 2 + 0.9), 3.2, lz);
        pole.castShadow = true;
        seg.add(pole);

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.4, 10), poleMat);
        base.position.set(side * (ROAD_WIDTH / 2 + 0.9), 0.35, lz);
        seg.add(base);

        const arm = new THREE.Mesh(new RoundedBoxGeometry(1.45, 0.1, 0.1, 1, 0.03), poleMat);
        arm.position.set(side * (ROAD_WIDTH / 2 + 0.25), 6.22, lz);
        seg.add(arm);

        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.16, 12), poleMat);
        hood.position.set(side * (ROAD_WIDTH / 2 - 0.38), 6.18, lz);
        seg.add(hood);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), lampGlowMat);
        bulb.position.set(side * (ROAD_WIDTH / 2 - 0.38), 6.08, lz);
        seg.add(bulb);
      }

      // Multi-cluster lush trees
      for (const tz of [-12, 0, 12]) {
        if ((Math.abs(Math.round(tz)) + index + (side > 0 ? 1 : 0)) % 2 === 0) {
          const tree = this.createTree((index + tz) % 3 === 0);
          tree.position.set(side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 0.95), 0, tz);
          seg.add(tree);
        }
      }

      // Detailed glowing Indian neighborhood shops & apartments
      const shopSets = [
        { map: textures.shopFacadeA, emissive: textures.shopEmissiveA },
        { map: textures.shopFacadeB, emissive: textures.shopEmissiveB },
        { map: textures.shopFacadeC, emissive: textures.shopEmissiveC },
      ];
      const buildingSlots = [-11, 1, 12];
      buildingSlots.forEach((bz, bi) => {
        const width = 9.4;
        const height = 8.4 + ((index + bi + (side > 0 ? 1 : 0)) % 3) * 2.8;
        const depth = 7.4;
        const chosen = shopSets[(index + bi + (side > 0 ? 2 : 0)) % shopSets.length];
        const sideWallColor = [0xebd4b4, 0xd8d5c9, 0xead8be][(index + bi) % 3];
        const frontMat = new THREE.MeshStandardMaterial({
          map: chosen.map,
          emissive: 0xffffff,
          emissiveMap: chosen.emissive,
          emissiveIntensity: 0.72,
          roughness: 0.76,
        });
        this.shopFrontMats.push(frontMat);
        const wallMat = stdMat(sideWallColor, 0.9);
        const roofMat = stdMat(0xb8aea0, 0.92);

        const mats =
          side === -1
            ? [frontMat, wallMat, roofMat, wallMat, wallMat, wallMat]
            : [wallMat, frontMat, roofMat, wallMat, wallMat, wallMat];

        const bldg = new THREE.Mesh(new THREE.BoxGeometry(depth, height, width), mats);
        bldg.position.set(side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 5.9), height / 2, bz);
        bldg.castShadow = true;
        bldg.receiveShadow = true;
        seg.add(bldg);

        // Rooftop parapet trim
        const parapet = new THREE.Mesh(
          new THREE.BoxGeometry(depth + 0.3, 0.45, width + 0.3),
          stdMat(0xcbc0ae, 0.88),
        );
        parapet.position.set(side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 5.9), height + 0.15, bz);
        seg.add(parapet);

        if ((index + bi) % 2 === 0) {
          const tank = new THREE.Mesh(
            new THREE.CylinderGeometry(0.7, 0.72, 1.35, 12),
            stdMat(0x1f2937, 0.5),
          );
          tank.position.set(
            side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 5.4),
            height + 0.9,
            bz + side * 1.4,
          );
          seg.add(tank);
        }
      });
    }

    // High overhead festive pennants clear of camera sightline
    if (index % 2 === 0) {
      const wire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, ROAD_WIDTH + 2.4, 6),
        stdMat(0x1e293b),
      );
      wire.rotation.z = Math.PI / 2;
      wire.position.set(0, 7.75, 0);
      seg.add(wire);
      const colors = [0xef4444, 0xfacc15, 0x10b981, 0x3b82f6, 0xf97316];
      for (let f = 0; f < 9; f++) {
        const flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 0.45, 3),
          stdMat(colors[(f + index) % colors.length], 0.65),
        );
        flag.rotation.z = Math.PI;
        flag.position.set(-4.8 + f * 1.2, 7.49, 0);
        seg.add(flag);
      }
    }

    return seg;
  }

  private createTree(tall: boolean): THREE.Group {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.28, tall ? 3.2 : 2.6, 8),
      stdMat(0x633f20, 0.94),
    );
    trunk.position.y = tall ? 1.6 : 1.3;
    trunk.castShadow = true;
    t.add(trunk);

    const leafMatA = stdMat(0x3a7d3e, 0.88);
    const leafMatB = stdMat(0x4d9442, 0.88);
    const leafMatC = stdMat(0x2f6934, 0.88);

    if (tall) {
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.2, 9), leafMatA);
      c1.position.y = 3.8;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.8, 9), leafMatB);
      c2.position.y = 5.1;
      c2.castShadow = true;
      t.add(c1, c2);
    } else {
      const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.45, 10, 8), leafMatB);
      c1.position.y = 3.4;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), leafMatA);
      c2.position.set(0.75, 3.7, 0.35);
      const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), leafMatC);
      c3.position.set(-0.68, 3.55, -0.28);
      t.add(c1, c2, c3);
    }
    return t;
  }

  applyMapTheme(theme: MapThemeDef): void {
    this.skyUniforms.topColor.value.setHex(theme.skyTop);
    this.skyUniforms.midColor.value.setHex(theme.skyMid);
    this.skyUniforms.horizonColor.value.setHex(theme.skyHorizon);
    this.grassMat.color.setHex(theme.grassColor);
    this.hillMat.color.setHex(theme.hillColor);
    this.roadMat.color.setHex(theme.roadTint);
    this.roadMat.roughness = theme.roadRoughness;
    this.roadMat.metalness = theme.rain ? 0.35 : 0.06;
    for (const m of this.shopFrontMats) {
      m.emissiveIntensity = theme.nightGlow;
    }
    this.rainActive = theme.rain;
    this.rainGroup.visible = theme.rain;
  }

  update(speed: number, dt: number): void {
    const totalLength = SEGMENT_LENGTH * NUM_ROAD_SEGMENTS;
    for (const seg of this.segments) {
      seg.position.z += speed * dt;
      if (seg.position.z > SEGMENT_LENGTH * 1.5) {
        seg.position.z -= totalLength;
      }
    }
    this.updateAmbient(speed, dt);
  }

  /**
   * Aligns scrolling road segments purely from world distance so scenery never drifts in co-op.
   */
  syncToDistance(distance: number, speed: number, dt: number): void {
    const totalLength = SEGMENT_LENGTH * NUM_ROAD_SEGMENTS;
    const wrapped = ((distance % totalLength) + totalLength) % totalLength;
    for (let i = 0; i < this.segments.length; i++) {
      let z = SEGMENT_LENGTH - i * SEGMENT_LENGTH + wrapped;
      while (z > SEGMENT_LENGTH * 1.5) z -= totalLength;
      while (z <= SEGMENT_LENGTH * 1.5 - totalLength) z += totalLength;
      this.segments[i].position.z = z;
    }
    this.updateAmbient(speed, dt);
  }

  private updateAmbient(speed: number, dt: number): void {
    for (const c of this.clouds) {
      c.position.x += dt * 1.3;
      if (c.position.x > 120) c.position.x = -120;
    }
    if (this.rainActive) {
      for (const d of this.rainDrops) {
        d.position.y -= 28 * dt;
        d.position.z += speed * 0.45 * dt;
        if (d.position.y < -0.5 || d.position.z > 14) {
          d.position.y = 12 + Math.random() * 5;
          d.position.z = -Math.random() * 36 + 6;
        }
      }
    }
  }

  reset(): void {
    for (let i = 0; i < this.segments.length; i++) {
      this.segments[i].position.z = SEGMENT_LENGTH - i * SEGMENT_LENGTH;
    }
  }
}

interface SpriteParticle {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  scale0: number;
  grow: number;
}

/**
 * Soft Sprite-based pooled particle system (zero runtime allocations / GC stutter!)
 */
export class ParticlePool {
  readonly group = new THREE.Group();
  private active: SpriteParticle[] = [];
  private dustFree: THREE.Sprite[] = [];
  private sparkFree: THREE.Sprite[] = [];
  private dustTex: THREE.CanvasTexture;
  private sparkTex: THREE.CanvasTexture;

  constructor(maxDust = 90, maxSpark = 90, textures?: GameTextures) {
    // Fallback solid canvas if textures omitted
    const fallback = document.createElement('canvas');
    fallback.width = 8;
    fallback.height = 8;
    const fctx = fallback.getContext('2d')!;
    fctx.fillStyle = '#fff';
    fctx.fillRect(0, 0, 8, 8);
    const fbTex = new THREE.CanvasTexture(fallback);

    this.dustTex = textures?.particleDust ?? fbTex;
    this.sparkTex = textures?.particleSpark ?? fbTex;

    for (let i = 0; i < maxDust; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.dustTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      sp.visible = false;
      this.group.add(sp);
      this.dustFree.push(sp);
    }

    for (let i = 0; i < maxSpark; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.sparkTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sp.visible = false;
      this.group.add(sp);
      this.sparkFree.push(sp);
    }
  }

  emitDust(
    pos: THREE.Vector3,
    count: number,
    colorHex: number,
    speed: number,
    life: number,
    scale = 0.65,
    upBias = 1.1,
  ): void {
    this.spawnFrom(this.dustFree, pos, count, colorHex, speed, life, 0.8, scale, 1.35, upBias);
  }

  emitSpark(
    pos: THREE.Vector3,
    count: number,
    colorHex: number,
    speed: number,
    life: number,
    gravity = 6.5,
    scale = 0.55,
    upBias = 2.6,
  ): void {
    this.spawnFrom(this.sparkFree, pos, count, colorHex, speed, life, gravity, scale, -0.4, upBias);
  }

  /** Backward-compatible emit used by classroom cutscene */
  emit(
    pos: THREE.Vector3,
    count: number,
    colorHex: number,
    speed: number,
    life: number,
    gravity = 8,
    scale = 1,
    upBias = 2.0,
  ): void {
    if (colorHex === 0xffffff || colorHex === 0xdedede || colorHex === 0xd6d3d1 || colorHex === 0xede9d8) {
      this.emitDust(pos, count, colorHex, speed * 0.55, life, scale * 0.72, upBias * 0.55);
    } else {
      this.emitSpark(pos, count, colorHex, speed, life, gravity, scale * 0.62, upBias);
    }
  }

  private spawnFrom(
    pool: THREE.Sprite[],
    pos: THREE.Vector3,
    count: number,
    colorHex: number,
    speed: number,
    life: number,
    gravity: number,
    scale: number,
    grow: number,
    upBias: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const sp = pool.pop();
      if (!sp) return;
      sp.visible = true;
      sp.position.copy(pos);
      sp.position.x += (Math.random() - 0.5) * 0.36;
      sp.position.y += (Math.random() - 0.5) * 0.28;
      const s0 = scale * (0.72 + Math.random() * 0.58);
      sp.scale.setScalar(s0);
      sp.material.color.setHex(colorHex);
      sp.material.opacity = 1;

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.active.push({
        sprite: sp,
        vel: new THREE.Vector3(
          Math.cos(angle) * spd,
          upBias + Math.random() * speed * 0.65,
          Math.sin(angle) * spd,
        ),
        life,
        maxLife: life,
        gravity,
        scale0: s0,
        grow,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        if (p.sprite.material.blending === THREE.AdditiveBlending) {
          this.sparkFree.push(p.sprite);
        } else {
          this.dustFree.push(p.sprite);
        }
        this.active.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      const t = p.life / p.maxLife;
      p.sprite.material.opacity = t * (p.sprite.material.blending === THREE.AdditiveBlending ? 1 : 0.68);
      const scale = p.scale0 * (1 + (1 - t) * p.grow);
      p.sprite.scale.setScalar(Math.max(0.05, scale));
    }
  }

  clear(): void {
    for (const p of this.active) {
      p.sprite.visible = false;
      if (p.sprite.material.blending === THREE.AdditiveBlending) {
        this.sparkFree.push(p.sprite);
      } else {
        this.dustFree.push(p.sprite);
      }
    }
    this.active.length = 0;
  }
}

/**
 * Pooled peripheral 3D wind/speed lines that whip past the camera at high speeds & boost!
 */
export class SpeedLinesRig {
  readonly group = new THREE.Group();
  private lines: THREE.Mesh[] = [];

  constructor(count = 18) {
    const geo = new THREE.BoxGeometry(0.045, 0.045, 3.6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff8e1,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat.clone());
      const side = i % 2 === 0 ? -1 : 1;
      m.position.set(
        side * (4.8 + Math.random() * 4.5),
        1.2 + Math.random() * 4.6,
        -Math.random() * 34,
      );
      m.visible = false;
      this.group.add(m);
      this.lines.push(m);
    }
  }

  update(speed: number, intensity: number, dt: number): void {
    const show = intensity > 0.05;
    for (let i = 0; i < this.lines.length; i++) {
      const m = this.lines[i];
      if (!show) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      (m.material as THREE.MeshBasicMaterial).opacity = Math.min(0.45, intensity * 0.42);
      m.position.z += speed * 1.9 * dt;
      if (m.position.z > 13) {
        const side = i % 2 === 0 ? -1 : 1;
        m.position.set(
          side * (4.4 + Math.random() * 5.0),
          1.0 + Math.random() * 5.0,
          -26 - Math.random() * 18,
        );
      }
    }
  }
}

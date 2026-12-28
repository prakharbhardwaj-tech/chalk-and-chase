import * as THREE from 'three';
import { PALETTE, ROAD_WIDTH } from './constants.ts';
import {
  createStudentRig,
  createTeacherRig,
  type StudentRig,
  type TeacherRig,
} from './models.ts';
import type { SoundEngine } from './audio.ts';
import type { GameTextures } from './textures.ts';
import type { ParticlePool } from './world.ts';

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class ClassroomCutscene {
  readonly roomGroup = new THREE.Group();
  readonly gateGroup = new THREE.Group();

  private student: StudentRig;
  private teacher: TeacherRig;
  private doorPivot: THREE.Group;
  private fanBlades: THREE.Group;
  private chalkProjectile: THREE.Mesh;

  private elapsed = 0;
  readonly totalDuration = 10.6;
  private firedDoor = false;
  private firedThrow = false;
  private firedShatter = false;
  private firedWindow = false;
  private firedBell = false;
  private lastChalkPuff = 0;

  // Offset the classroom far off to the side so it never overlaps road buildings
  private readonly roomOrigin = new THREE.Vector3(-85, 0, 0);

  constructor(textures: GameTextures) {
    this.roomGroup.position.copy(this.roomOrigin);
    this.roomGroup.visible = false;
    this.gateGroup.visible = false;

    const wallMat = new THREE.MeshStandardMaterial({
      map: textures.classroomWall,
      roughness: 0.9,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      map: textures.classroomFloor,
      roughness: 0.72,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: PALETTE.wood, roughness: 0.78 });
    const woodDarkMat = new THREE.MeshStandardMaterial({ color: PALETTE.woodDark, roughness: 0.82 });

    // Classroom floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.3, 10.4), floorMat);
    floor.position.set(0, -0.15, 0);
    floor.receiveShadow = true;
    this.roomGroup.add(floor);

    // Back wall (chalkboard wall at z = -4.6)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.6, 5.6, 0.3), wallMat);
    backWall.position.set(0, 2.8, -4.6);
    backWall.receiveShadow = true;
    this.roomGroup.add(backWall);

    // Classroom ceiling so no sky peeks over wall edges
    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(12.0, 0.28, 11.2),
      new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.92 }),
    );
    ceiling.position.set(0, 5.2, 0.1);
    this.roomGroup.add(ceiling);

    // Side wall LEFT (window opening!)
    const leftTop = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.35, 10.4), wallMat);
    leftTop.position.set(-5.65, 4.52, 0);
    const leftBot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.15, 10.4), wallMat);
    leftBot.position.set(-5.65, 0.575, 0);
    const leftBack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.7, 3.6), wallMat);
    leftBack.position.set(-5.65, 2.5, -3.4);
    const leftFront = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.7, 3.6), wallMat);
    leftFront.position.set(-5.65, 2.5, 3.4);
    this.roomGroup.add(leftTop, leftBot, leftBack, leftFront);

    // Window wooden sill & bright sky backdrop right outside the window
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 3.4), woodDarkMat);
    sill.position.set(-5.6, 1.16, 0);
    this.roomGroup.add(sill);
    const skyOutside = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 4.2),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd }),
    );
    skyOutside.rotation.y = Math.PI / 2;
    skyOutside.position.set(-6.9, 2.6, 0);
    this.roomGroup.add(skyOutside);
    const sunShaft = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 1.9, 2.7),
      new THREE.MeshBasicMaterial({
        color: 0xfff5c0,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      }),
    );
    sunShaft.position.set(-3.1, 1.65, 0);
    sunShaft.rotation.z = -0.32;
    this.roomGroup.add(sunShaft);

    // Side wall RIGHT (door opening for Teacher!)
    const rightTop = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.6, 10.4), wallMat);
    rightTop.position.set(5.65, 4.4, 0);
    const rightBack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 3.5), wallMat);
    rightBack.position.set(5.65, 1.8, -3.45);
    const rightFront = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 4.7), wallMat);
    rightFront.position.set(5.65, 1.8, 2.85);
    this.roomGroup.add(rightTop, rightBack, rightFront);

    // Swinging wooden classroom door
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(5.5, 0, -1.65);
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.45, 2.05), woodDarkMat);
    doorMesh.position.set(0, 1.725, 1.02);
    doorMesh.castShadow = true;
    const handle = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.2 }),
    );
    handle.position.set(-0.12, 1.55, 1.78);
    this.doorPivot.add(doorMesh, handle);
    this.roomGroup.add(this.doorPivot);

    // Corridor glow behind door
    const corridor = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, 4.2),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
    );
    corridor.rotation.y = -Math.PI / 2;
    corridor.position.set(7.2, 2.1, -0.6);
    this.roomGroup.add(corridor);

    // Green Chalkboard mounted on back wall with wooden tray & chalk pieces
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(6.3, 2.95, 0.16), woodDarkMat);
    boardFrame.position.set(0, 2.38, -4.42);
    this.roomGroup.add(boardFrame);

    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(5.92, 2.62),
      new THREE.MeshStandardMaterial({
        map: textures.chalkboard,
        bumpMap: textures.chalkboardBump,
        bumpScale: 0.025,
        roughness: 0.85,
      }),
    );
    boardFace.position.set(0, 2.38, -4.32);
    this.roomGroup.add(boardFace);

    const tray = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.1, 0.26), woodMat);
    tray.position.set(0, 0.94, -4.22);
    this.roomGroup.add(tray);

    // Teacher's podium desk near right-front
    const tDesk = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.86, 1.0), woodMat);
    tDesk.position.set(2.35, 0.43, -2.55);
    tDesk.castShadow = true;
    tDesk.receiveShadow = true;
    this.roomGroup.add(tDesk);

    // Student desks in foreground (framing classroom depth!)
    for (const dx of [-2.4, 0.1, 2.6]) {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 0.7), woodMat);
      desk.position.set(dx, 0.36, 1.6);
      desk.castShadow = true;
      desk.receiveShadow = true;
      this.roomGroup.add(desk);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.42), woodDarkMat);
      bench.position.set(dx, 0.21, 2.3);
      bench.castShadow = true;
      this.roomGroup.add(bench);
    }

    // Ceiling fan spinning overhead
    const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    fanHub.position.set(0, 4.65, -0.8);
    this.roomGroup.add(fanHub);
    this.fanBlades = new THREE.Group();
    this.fanBlades.position.set(0, 4.62, -0.8);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.04, 0.24), new THREE.MeshStandardMaterial({ color: 0xf1f5f9 }));
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / 3) * Math.PI * 2;
      blade.position.x = 0.95;
      pivot.add(blade);
      this.fanBlades.add(pivot);
    }
    this.roomGroup.add(this.fanBlades);

    // Balanced warm classroom ceiling light (no washout glare on walls or chalkboard!)
    const roomLight = new THREE.PointLight(0xfff1d0, 7.5, 22, 1.35);
    roomLight.position.set(-1.5, 4.1, -0.4);
    this.roomGroup.add(roomLight);

    // Characters inside classroom
    this.student = createStudentRig();
    this.student.chalk.visible = true;
    this.roomGroup.add(this.student.root);

    this.teacher = createTeacherRig();
    this.roomGroup.add(this.teacher.root);

    // Flying chalk projectile
    this.chalkProjectile = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.24, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    this.chalkProjectile.visible = false;
    this.roomGroup.add(this.chalkProjectile);

    // Build outdoor School Iron Gate spanning right over the main road for Beat 5!
    this.buildSchoolGate(textures);
  }

  private buildSchoolGate(textures: GameTextures): void {
    const pillarMat = new THREE.MeshStandardMaterial({ color: PALETTE.schoolCream, roughness: 0.85 });
    const trimMat = new THREE.MeshStandardMaterial({ color: PALETTE.schoolTerracotta, roughness: 0.72 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });

    for (const side of [-1, 1]) {
      const px = side * (ROAD_WIDTH / 2 + 1.1);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 5.6, 1.7), pillarMat);
      pillar.position.set(px, 2.8, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.gateGroup.add(pillar);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 2.15), trimMat);
      cap.position.set(px, 5.75, 0);
      this.gateGroup.add(cap);

      // Compound wall extending outward from pillars
      const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 2.8, 0.8), pillarMat);
      wall.position.set(side * (ROAD_WIDTH / 2 + 8.8), 1.4, 0);
      this.gateGroup.add(wall);
      const coping = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.28, 1.05), trimMat);
      coping.position.set(side * (ROAD_WIDTH / 2 + 8.8), 2.9, 0);
      this.gateGroup.add(coping);

      // Swung-open iron gate leaf
      const gateLeaf = new THREE.Group();
      gateLeaf.position.set(side * (ROAD_WIDTH / 2 + 0.25), 0, 0);
      gateLeaf.rotation.y = side * -1.18;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.8, 0.12), ironMat);
      frame.position.set(side * -1.7, 1.65, 0);
      frame.visible = false;
      gateLeaf.add(frame);
      for (let b = 0; b < 7; b++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.9, 6), ironMat);
        bar.position.set(side * -(0.3 + b * 0.48), 1.6, 0);
        gateLeaf.add(bar);
      }
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.12), ironMat);
      railTop.position.set(side * -1.7, 2.85, 0);
      const railBot = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.12), ironMat);
      railBot.position.set(side * -1.7, 0.65, 0);
      gateLeaf.add(railTop, railBot);
      this.gateGroup.add(gateLeaf);
    }

    // Overhead arched School Signboard spanning the 3-lane exit
    const archBeam = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_WIDTH + 3.8, 0.55, 1.1),
      trimMat,
    );
    archBeam.position.set(0, 5.25, 0);
    this.gateGroup.add(archBeam);

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_WIDTH + 1.4, 2.4, 0.35),
      new THREE.MeshStandardMaterial({
        map: textures.schoolSign,
        emissive: 0xffffff,
        emissiveMap: textures.schoolSignEmissive,
        emissiveIntensity: 0.65,
        roughness: 0.5,
      }),
    );
    signBoard.position.set(0, 6.65, 0);
    signBoard.castShadow = true;
    this.gateGroup.add(signBoard);
  }

  start(): void {
    this.elapsed = 0;
    this.firedDoor = false;
    this.firedThrow = false;
    this.firedShatter = false;
    this.firedWindow = false;
    this.firedBell = false;
    this.lastChalkPuff = 0;

    this.roomGroup.visible = true;
    this.gateGroup.visible = false;
    this.chalkProjectile.visible = false;
    this.doorPivot.rotation.y = 0;

    // Reset student facing the chalkboard
    this.student.root.visible = true;
    this.student.root.position.set(-0.2, 0, -3.55);
    this.student.root.rotation.set(0, 0, 0);
    this.student.body.rotation.set(0, 0, 0);
    this.student.head.rotation.set(0, 0, 0);
    this.student.leftArm.rotation.set(0.15, 0, -0.1);
    this.student.rightArm.rotation.set(2.2, 0, 0.15);
    this.student.leftLeg.rotation.set(0, 0, 0);
    this.student.rightLeg.rotation.set(0, 0, 0);
    this.student.chalk.visible = true;

    // Reset teacher hidden just outside doorway
    this.teacher.root.visible = true;
    this.teacher.root.position.set(6.4, 0, -0.6);
    this.teacher.root.rotation.set(0, Math.PI / 2, 0);
    this.teacher.body.position.set(0, 0, 0);
    this.teacher.body.rotation.set(0, 0, 0);
    this.teacher.head.rotation.set(0, 0, 0);
    this.teacher.leftArm.rotation.set(0, 0, 0);
    this.teacher.rightArm.rotation.set(0.2, 0, 0);
    this.teacher.leftLeg.rotation.set(0, 0, 0);
    this.teacher.rightLeg.rotation.set(0, 0, 0);
  }

  stop(): void {
    this.roomGroup.visible = false;
    this.gateGroup.visible = false;
    this.chalkProjectile.visible = false;
  }

  update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    studentCycleRoot: THREE.Object3D,
    teacherBikeRoot: THREE.Object3D,
    particles: ParticlePool,
    sound: SoundEngine,
  ): { done: boolean; subtitle: string; progress: number; spinBikeSpeed: number } {
    this.elapsed += dt;
    const t = this.elapsed;
    this.fanBlades.rotation.y += dt * 7.5;

    let subtitle = '';
    let spinBikeSpeed = 0;

    if (t < 2.2) {
      // Beat 1: Student mischievously scribbling on chalkboard
      subtitle = 'क्लास खाली है... और बोर्ड खतरे में!';
      const p = t / 2.2;
      this.student.rightArm.rotation.x = 2.15 + Math.sin(t * 14) * 0.35;
      this.student.rightArm.rotation.z = 0.25 + Math.cos(t * 9) * 0.28;
      this.student.body.rotation.y = Math.sin(t * 4) * 0.08;
      this.student.head.rotation.z = Math.sin(t * 6) * 0.09;

      if (t - this.lastChalkPuff > 0.24) {
        this.lastChalkPuff = t;
        sound.playChalkScratch();
        const puffPos = this.roomOrigin.clone().add(new THREE.Vector3(Math.sin(t * 9) * 0.45, 1.9 + Math.cos(t * 14) * 0.25, -4.1));
        particles.emit(puffPos, 3, 0xffffff, 1.2, 0.55, 0.8, 0.7, 0.2);
      }

      const cx = lerp(-2.4, -0.8, easeInOutCubic(p));
      const cy = lerp(2.25, 2.0, p);
      const cz = lerp(1.8, -0.2, easeInOutCubic(p));
      camera.position.set(this.roomOrigin.x + cx, cy, this.roomOrigin.z + cz);
      camera.lookAt(this.roomOrigin.x + 0.1, 1.9, this.roomOrigin.z - 4.2);
      studentCycleRoot.visible = false;
      teacherBikeRoot.visible = false;
    } else if (t < 3.7) {
      // Beat 2: Door slams open, Teacher marches in pointing ruler!
      subtitle = 'टीचर: "ओए! ये बोर्ड क्या कर दिया?!"';
      if (!this.firedDoor) {
        this.firedDoor = true;
        sound.playDoorSlam();
      }
      const p = (t - 2.2) / 1.5;
      this.doorPivot.rotation.y = lerp(0, -1.9, easeOutCubic(Math.min(1, p * 2.2)));
      this.teacher.root.position.set(lerp(6.4, 3.35, easeOutCubic(Math.min(1, p * 1.4))), 0, -0.8);
      this.teacher.root.rotation.y = Math.PI * 0.55;
      this.teacher.rightArm.rotation.x = 1.45;
      this.teacher.rightArm.rotation.z = Math.sin(t * 16) * 0.16;

      // Student freezes & spins toward teacher in panic
      this.student.root.rotation.y = lerp(0, -Math.PI * 0.55, easeOutCubic(Math.min(1, p * 1.9)));
      this.student.leftArm.rotation.x = 0.8;
      this.student.rightArm.rotation.x = 0.9;

      // Dynamic whip camera showing both teacher in doorway & student!
      camera.position.set(
        this.roomOrigin.x + lerp(-0.8, -1.2, easeInOutCubic(p)),
        1.95,
        this.roomOrigin.z + lerp(-0.2, 3.6, easeInOutCubic(p)),
      );
      camera.lookAt(this.roomOrigin.x + lerp(2.2, 1.5, p), 1.55, this.roomOrigin.z - 1.9);
    } else if (t < 5.4) {
      // Beat 3: Chalk throw & slow-mo Matrix backward lean dodge!
      subtitle = 'टीचर का सिनेमैटिक डोज़! "रुक जा!"';
      const p = (t - 3.7) / 1.7;

      // Wind-up & throw
      if (p < 0.25) {
        const w = p / 0.25;
        this.student.rightArm.rotation.x = lerp(0.9, 2.7, w);
        this.student.body.rotation.x = lerp(0, 0.25, w);
      } else {
        if (!this.firedThrow) {
          this.firedThrow = true;
          sound.playWhoosh();
          this.student.chalk.visible = false;
          this.chalkProjectile.visible = true;
        }
        const fp = Math.min(1, (p - 0.25) / 0.65);
        this.student.rightArm.rotation.x = lerp(2.7, 0.4, Math.min(1, fp * 3));
        this.student.body.rotation.x = -0.15;

        const chalkX = lerp(0.15, 5.2, fp);
        const chalkY = lerp(1.52, 1.78, fp) + Math.sin(fp * Math.PI) * 0.22;
        const chalkZ = lerp(-3.1, -0.7, fp);
        this.chalkProjectile.position.set(chalkX, chalkY, chalkZ);
        this.chalkProjectile.rotation.z += dt * 26;
        this.chalkProjectile.rotation.x += dt * 18;

        // Teacher iconic Matrix backward lean dodge (feet stay cleanly above floor!)
        const dodgeAmount = Math.sin(Math.min(1, Math.max(0, (fp - 0.12) / 0.85)) * Math.PI);
        this.teacher.body.rotation.x = dodgeAmount * 0.86;
        this.teacher.body.position.z = dodgeAmount * 0.22;
        this.teacher.body.position.y = dodgeAmount * 0.18;
        this.teacher.root.position.y = 0;
        this.teacher.leftArm.rotation.x = dodgeAmount * 1.1;
        this.teacher.leftArm.rotation.z = -dodgeAmount * 0.55;
        this.teacher.rightArm.rotation.x = lerp(1.45, 0.55, dodgeAmount);
        this.teacher.rightArm.rotation.z = dodgeAmount * 0.65;
        this.teacher.leftLeg.rotation.x = -dodgeAmount * 0.58;
        this.teacher.rightLeg.rotation.x = -dodgeAmount * 0.58;

        if (fp > 0.88 && !this.firedShatter) {
          this.firedShatter = true;
          this.chalkProjectile.visible = false;
          particles.emit(
            this.roomOrigin.clone().add(new THREE.Vector3(5.1, 1.75, -0.8)),
            16,
            0xffffff,
            4.5,
            0.7,
            7,
            1.1,
            1.5,
          );
        }
      }

      // Camera sweeps dramatically around Teacher's dodge!
      camera.position.set(
        this.roomOrigin.x + lerp(-1.2, 2.0, easeInOutCubic(p)),
        lerp(1.95, 1.45, p),
        this.roomOrigin.z + lerp(3.6, 2.35, easeInOutCubic(p)),
      );
      camera.lookAt(
        this.roomOrigin.x + lerp(1.5, 3.0, p),
        1.42,
        this.roomOrigin.z - 1.25,
      );
    } else if (t < 7.4) {
      // Beat 4: Student sprints & leaps cinematically out the open sunlit window!
      subtitle = 'सीधा खिड़की से छलांग! 💨';
      const p = (t - 5.4) / 2.0;

      // Teacher springs back upright and charges after student
      this.teacher.body.rotation.x = lerp(0.4, -0.35, Math.min(1, p * 2));
      this.teacher.body.position.set(0, 0, 0);
      this.teacher.leftArm.rotation.z = 0;
      this.teacher.rightArm.rotation.z = 0;
      this.teacher.rightArm.rotation.x = 1.45;
      this.teacher.root.position.y = 0;
      this.teacher.root.position.x = lerp(3.35, -1.2, easeInOutCubic(p));
      this.teacher.root.position.z = lerp(-0.8, -0.1, p);
      this.teacher.leftLeg.rotation.x = Math.sin(t * 16) * 0.6;
      this.teacher.rightLeg.rotation.x = -Math.sin(t * 16) * 0.6;

      if (p < 0.45) {
        const sp = p / 0.45;
        this.student.root.position.set(lerp(-0.2, -4.1, sp), 0, lerp(-3.55, 0, sp));
        this.student.root.rotation.y = Math.PI * 0.5 + 0.55;
        this.student.leftLeg.rotation.x = Math.sin(t * 20) * 0.7;
        this.student.rightLeg.rotation.x = -Math.sin(t * 20) * 0.7;
      } else {
        if (!this.firedWindow) {
          this.firedWindow = true;
          sound.playWhoosh();
          particles.emit(
            this.roomOrigin.clone().add(new THREE.Vector3(-5.5, 1.5, 0)),
            14,
            0xfff6cf,
            3.5,
            0.75,
            5,
            0.9,
            1.6,
          );
        }
        const lp = (p - 0.45) / 0.55;
        this.student.root.position.set(
          lerp(-4.1, -8.2, lp),
          1.15 + Math.sin(lp * Math.PI) * 1.45 - lp * 0.8,
          0,
        );
        this.student.root.rotation.y = Math.PI * 0.5;
        this.student.body.rotation.x = lerp(-0.2, -1.15, lp);
        this.student.leftArm.rotation.x = 2.4;
        this.student.rightArm.rotation.x = 2.4;
      }

      camera.position.set(
        this.roomOrigin.x + lerp(2.0, -0.6, easeInOutCubic(p)),
        lerp(1.5, 2.25, p),
        this.roomOrigin.z + lerp(2.35, 4.1, p),
      );
      camera.lookAt(
        this.roomOrigin.x + lerp(-1.2, -5.2, p),
        1.7,
        this.roomOrigin.z - 0.2,
      );
    } else {
      // Beat 5: School Gate Breakout on Cycle vs Teacher roaring out on Motorcycle!
      subtitle = 'साइकिल vs बाइक — भागो!!';
      this.roomGroup.visible = false;
      this.gateGroup.visible = true;
      studentCycleRoot.visible = true;
      teacherBikeRoot.visible = true;

      if (!this.firedBell) {
        this.firedBell = true;
        sound.playCycleBell();
      }

      const p = Math.min(1, (t - 7.4) / 3.2);
      spinBikeSpeed = 20;

      // Gate scrolls behind from -16 to +16 as they roar out onto the endless road!
      this.gateGroup.position.set(0, 0, lerp(-11, 20, easeInOutCubic(p)));

      // Student bursts out through the school gate on bicycle
      studentCycleRoot.position.set(
        lerp(-1.2, 0, easeOutCubic(Math.min(1, p * 1.5))),
        0,
        lerp(1.5, 0, p),
      );
      studentCycleRoot.rotation.set(0, 0, lerp(0.18, 0, Math.min(1, p * 1.8)));

      // Teacher roars out slightly after on motorcycle
      const tp = Math.max(0, (p - 0.14) / 0.86);
      teacherBikeRoot.position.set(
        lerp(0.6, 0, easeOutCubic(tp)),
        0,
        lerp(14, 5.4, easeOutCubic(tp)),
      );
      if (Math.random() < 0.45) {
        particles.emit(
          new THREE.Vector3(teacherBikeRoot.position.x, 0.45, teacherBikeRoot.position.z + 1.2),
          1,
          0xdedede,
          0.9,
          0.45,
          -1.2,
          0.95,
          0.5,
        );
      }

      // Dramatic sweeping hero camera glides behind player into exact chase angle!
      const camX = lerp(-6.2, 0, easeInOutCubic(p));
      const camY = lerp(3.4, 5.65, easeInOutCubic(p));
      const camZ = lerp(-2.5, 11.4, easeInOutCubic(p));
      camera.position.set(camX, camY, camZ);
      camera.lookAt(
        0,
        lerp(1.7, 1.45, p),
        lerp(2.0, -13.0, easeInOutCubic(p)),
      );
    }

    return {
      done: t >= this.totalDuration,
      subtitle,
      progress: Math.min(1, t / this.totalDuration),
      spinBikeSpeed,
    };
  }
}

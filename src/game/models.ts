import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  PALETTE,
  RAMP_LENGTH,
  RAMP_TRUCK_DECK_LENGTH,
  RAMP_TRUCK_HEIGHT,
} from './constants.ts';
import type { GameTextures } from './textures.ts';

// Shared geometry/material cache for 60 FPS pooling safety across mid-range mobile GPUs
const sharedGeoCache = {
  carWheelTire: new THREE.CylinderGeometry(0.36, 0.36, 0.25, 18).rotateZ(Math.PI / 2),
  carWheelRim: new THREE.CylinderGeometry(0.22, 0.22, 0.27, 12).rotateZ(Math.PI / 2),
  carWheelHub: new THREE.CylinderGeometry(0.08, 0.08, 0.29, 8).rotateZ(Math.PI / 2),
  truckWheelTire: new THREE.CylinderGeometry(0.47, 0.47, 0.32, 18).rotateZ(Math.PI / 2),
  truckWheelRim: new THREE.CylinderGeometry(0.27, 0.27, 0.34, 12).rotateZ(Math.PI / 2),
  carLowerBody: new RoundedBoxGeometry(2.04, 0.72, 4.18, 3, 0.14),
  carCabin: new RoundedBoxGeometry(1.76, 0.68, 2.26, 3, 0.16),
  carBumper: new RoundedBoxGeometry(2.1, 0.24, 0.26, 2, 0.06),
  truckCab: new RoundedBoxGeometry(2.26, 2.08, 2.12, 3, 0.16),
  truckCargo: new RoundedBoxGeometry(2.42, 2.86, 5.24, 2, 0.09),
  coinBody: new THREE.CylinderGeometry(0.42, 0.42, 0.11, 22).rotateX(Math.PI / 2),
  coinRim: new THREE.TorusGeometry(0.38, 0.05, 8, 22),
  coinStar: new THREE.CylinderGeometry(0.16, 0.16, 0.135, 6).rotateX(Math.PI / 2),
  bellPoints: [
    new THREE.Vector2(0.02, 0.38),
    new THREE.Vector2(0.16, 0.35),
    new THREE.Vector2(0.24, 0.22),
    new THREE.Vector2(0.29, 0.04),
    new THREE.Vector2(0.41, -0.18),
    new THREE.Vector2(0.46, -0.22),
    new THREE.Vector2(0.02, -0.22),
  ],
};

function stdMat(
  color: number,
  roughness = 0.65,
  metalness = 0.08,
  emissive = 0x000000,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

function paintMat(color: number, roughness = 0.26, metalness = 0.28): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat: 0.92,
    clearcoatRoughness: 0.14,
  });
}

function glassMat(tint = 0x1d354c): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 0.95,
  });
}

function hdrGlowMat(color: number, intensity = 1.65): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.18,
    metalness: 0.05,
    toneMapped: false, // pops cleanly into selective UnrealBloomPass!
  });
}

const sharedMats = {
  tire: stdMat(0x181b20, 0.9, 0.04),
  alloy: stdMat(0xcfd8e3, 0.24, 0.86),
  chrome: stdMat(0xe5ebf2, 0.14, 0.94),
  darkTrim: stdMat(0x1f2630, 0.65, 0.35),
  glass: glassMat(0x1e3852),
  headlight: hdrGlowMat(0xfff3b8, 2.25),
  taillight: hdrGlowMat(0xff2e2e, 2.1),
  amberGlow: hdrGlowMat(0xffb703, 2.15),
  cyanGlow: hdrGlowMat(0x38bdf8, 1.75),
  coinGold: new THREE.MeshStandardMaterial({
    color: 0xf7b91c,
    roughness: 0.22,
    metalness: 0.9,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.05,
  }),
  coinEdge: new THREE.MeshStandardMaterial({
    color: 0xffdf59,
    roughness: 0.2,
    metalness: 0.94,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.5,
  }),
};

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function createSpokedWheel(
  radius: number,
  thickness: number,
  rimColor: number,
  spokes = 8,
): THREE.Group {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(radius, thickness, 12, 28),
    sharedMats.tire,
  );
  tire.rotation.y = Math.PI / 2;
  wheel.add(tire);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.85, thickness * 0.36, 10, 24),
    stdMat(rimColor, 0.22, 0.88),
  );
  rim.rotation.y = Math.PI / 2;
  wheel.add(rim);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, thickness * 1.55, 12),
    sharedMats.chrome,
  );
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  for (let i = 0; i < spokes; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, radius * 1.62, 0.016),
      sharedMats.alloy,
    );
    spoke.rotation.x = (i / spokes) * Math.PI;
    wheel.add(spoke);
  }
  return wheel;
}

export interface StudentRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  tie: THREE.Mesh;
  chalk: THREE.Mesh;
}

export function createStudentRig(): StudentRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = stdMat(0xdc9f70, 0.68, 0.02);
  const hairMat = stdMat(0x1f1916, 0.82, 0.08);
  const shirtMat = stdMat(PALETTE.studentShirt, 0.72, 0.02);
  const shortsMat = stdMat(PALETTE.studentShorts, 0.78, 0.04);
  const tieMat = stdMat(PALETTE.studentTie, 0.52, 0.06);
  const bagMat = paintMat(PALETTE.backpack, 0.48, 0.05);
  const shoeMat = stdMat(0x1f2937, 0.55, 0.12);

  // Rounded school-uniform torso + collar
  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.58, 0.29, 3, 0.07), shirtMat);
  torso.position.y = 1.05;
  torso.userData.skinPart = 'shirt';
  body.add(torso);

  const collar = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.08, 0.26, 2, 0.02), shirtMat);
  collar.position.set(0, 1.33, 0);
  collar.userData.skinPart = 'shirt';
  body.add(collar);

  const tie = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.34, 0.04, 2, 0.01), tieMat);
  tie.position.set(0, 1.12, -0.155);
  tie.userData.skinPart = 'tie';
  body.add(tie);

  // Detailed backpack with rounded front pouch, zipper line & side water bottle!
  const bag = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.46, 0.22, 3, 0.06), bagMat);
  bag.position.set(0, 1.08, 0.21);
  bag.userData.skinPart = 'backpack';
  body.add(bag);
  const bagPocket = new THREE.Mesh(
    new RoundedBoxGeometry(0.31, 0.19, 0.09, 2, 0.03),
    paintMat(0xd97706, 0.5, 0.06),
  );
  bagPocket.position.set(0, 0.96, 0.32);
  bagPocket.userData.skinPart = 'pocket';
  body.add(bagPocket);
  const zipStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.024, 0.02), sharedMats.chrome);
  zipStripe.position.set(0, 1.04, 0.365);
  body.add(zipStripe);
  // Water bottle peeking out of right mesh pocket
  const bottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.22, 10),
    paintMat(0x0ea5e9, 0.25, 0.15),
  );
  bottle.position.set(0.22, 1.0, 0.22);
  body.add(bottle);

  for (const sx of [-0.14, 0.14]) {
    const strap = new THREE.Mesh(
      new RoundedBoxGeometry(0.055, 0.44, 0.045, 2, 0.015),
      stdMat(0xb45309, 0.65),
    );
    strap.position.set(sx, 1.12, -0.145);
    strap.userData.skinPart = 'pocket';
    body.add(strap);
  }

  // Shorts / waist + belt
  const pelvis = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.24, 0.29, 2, 0.05), shortsMat);
  pelvis.position.y = 0.72;
  pelvis.userData.skinPart = 'shorts';
  body.add(pelvis);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.3), sharedMats.darkTrim);
  belt.position.y = 0.8;
  body.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.03), sharedMats.chrome);
  buckle.position.set(0, 0.8, -0.155);
  body.add(buckle);

  // Expressive head + layered sculpted hair + ears
  const head = new THREE.Group();
  head.position.set(0, 1.38, 0);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 18), skinMat);
  skull.position.y = 0.18;
  skull.scale.set(0.95, 1.06, 0.96);
  head.add(skull);

  for (const ex of [-0.195, 0.195]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), skinMat);
    ear.position.set(ex, 0.17, 0);
    head.add(ear);
  }

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.222, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hair.position.set(0, 0.22, 0.02);
  head.add(hair);
  const tuft = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.09, 0.16, 2, 0.03), hairMat);
  tuft.position.set(0, 0.39, -0.11);
  tuft.rotation.x = -0.35;
  head.add(tuft);

  // Subtle school red badge / headband energy
  const eyeMat = stdMat(0x0f172a, 0.22, 0.15);
  for (const ex of [-0.075, 0.075]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), eyeMat);
    eye.position.set(ex, 0.19, -0.19);
    head.add(eye);
  }
  const smile = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.022, 0.02, 1, 0.01), stdMat(0xffffff));
  smile.position.set(0, 0.11, -0.195);
  head.add(smile);

  // Arms
  const makeArm = (x: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.28, 0);
    const sleeve = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.25, 0.14, 2, 0.04), shirtMat);
    sleeve.position.y = -0.1;
    sleeve.userData.skinPart = 'shirt';
    arm.add(sleeve);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.34, 10), skinMat);
    forearm.position.y = -0.33;
    arm.add(forearm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), skinMat);
    hand.position.y = -0.5;
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-0.29);
  const rightArm = makeArm(0.29);
  body.add(leftArm, rightArm);

  const chalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.15, 10),
    stdMat(0xf5f5f0, 0.88, 0),
  );
  chalk.position.set(0, -0.5, -0.06);
  chalk.rotation.x = Math.PI * 0.45;
  chalk.visible = false;
  rightArm.add(chalk);

  // Legs with crisp white sneakers & sole trim
  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.68, 0);
    const thigh = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.28, 0.17, 2, 0.04), shortsMat);
    thigh.position.y = -0.14;
    thigh.userData.skinPart = 'shorts';
    leg.add(thigh);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.34, 10), skinMat);
    calf.position.y = -0.4;
    leg.add(calf);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.058, 0.12, 10), shirtMat);
    sock.position.y = -0.56;
    leg.add(sock);
    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.145, 0.1, 0.25, 2, 0.03), shoeMat);
    shoe.position.set(0, -0.64, -0.05);
    shoe.userData.skinPart = 'shoe';
    leg.add(shoe);
    const sole = new THREE.Mesh(new RoundedBoxGeometry(0.152, 0.03, 0.26, 1, 0.01), stdMat(0xf8fafc));
    sole.position.set(0, -0.685, -0.05);
    leg.add(sole);
    return leg;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);
  body.add(leftLeg, rightLeg);

  enableShadows(root);
  return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, tie, chalk };
}

export interface StudentCycleRig {
  root: THREE.Group;
  leanGroup: THREE.Group;
  bikeGroup: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  steerGroup: THREE.Group;
  crank: THREE.Group;
  student: StudentRig;
}

export function createBicycleMesh(): {
  group: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  steerGroup: THREE.Group;
  crank: THREE.Group;
} {
  const group = new THREE.Group();
  const frameMat = paintMat(PALETTE.cycleRed, 0.22, 0.55);
  const accentMat = paintMat(PALETTE.cycleAccent, 0.24, 0.45);
  const chromeMat = sharedMats.chrome;

  const frontWheel = createSpokedWheel(0.36, 0.052, 0xe2e8f0, 8);
  frontWheel.position.set(0, 0.36, -0.66);
  if (frontWheel.children[1]) frontWheel.children[1].userData.skinPart = 'rim';
  group.add(frontWheel);

  const rearWheel = createSpokedWheel(0.36, 0.054, 0xe2e8f0, 8);
  rearWheel.position.set(0, 0.36, 0.62);
  if (rearWheel.children[1]) rearWheel.children[1].userData.skinPart = 'rim';
  group.add(rearWheel);

  // Curved rear fender + glowing LED red safety reflector
  const rearFender = new THREE.Mesh(
    new THREE.TorusGeometry(0.415, 0.032, 8, 16, Math.PI * 0.68),
    frameMat,
  );
  rearFender.rotation.y = Math.PI / 2;
  rearFender.rotation.x = Math.PI * 0.22;
  rearFender.position.set(0, 0.36, 0.62);
  rearFender.userData.skinPart = 'frame';
  group.add(rearFender);

  const rearLedMat = hdrGlowMat(0xff2e2e, 2.0);
  const rearLed = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.06, 0.05, 1, 0.015), rearLedMat);
  rearLed.position.set(0, 0.78, 0.92);
  rearLed.userData.skinPart = 'led';
  group.add(rearLed);

  const addTube = (p1: THREE.Vector3, p2: THREE.Vector3, r: number, mat: THREE.Material, part?: string) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
    mesh.position.copy(p1).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    if (part) mesh.userData.skinPart = part;
    group.add(mesh);
  };

  const bb = new THREE.Vector3(0, 0.36, 0.06);
  const seatTop = new THREE.Vector3(0, 0.84, 0.26);
  const headTop = new THREE.Vector3(0, 0.88, -0.44);
  const headBot = new THREE.Vector3(0, 0.72, -0.48);
  const frontHub = new THREE.Vector3(0, 0.36, -0.66);
  const rearHub = new THREE.Vector3(0, 0.36, 0.62);

  addTube(bb, seatTop, 0.036, frameMat, 'frame');
  addTube(bb, headBot, 0.038, frameMat, 'frame');
  addTube(seatTop, headTop, 0.032, accentMat, 'accent');
  addTube(headBot, headTop, 0.042, frameMat, 'frame');
  addTube(headBot, frontHub, 0.028, chromeMat);
  addTube(seatTop, rearHub, 0.025, frameMat, 'frame');
  addTube(bb, rearHub, 0.024, frameMat, 'frame');

  // Subtle steerable handlebar assembly
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, 0.9, -0.43);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.2, 10), chromeMat);
  stem.position.set(0, 0.09, 0.02);
  stem.rotation.x = 0.22;
  steerGroup.add(stem);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 10), chromeMat);
  bar.position.set(0, 0.17, 0.03);
  bar.rotation.z = Math.PI / 2;
  steerGroup.add(bar);

  for (const gx of [-0.32, 0.32]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 10), sharedMats.darkTrim);
    grip.position.set(gx, 0.17, 0.03);
    grip.rotation.z = Math.PI / 2;
    steerGroup.add(grip);
  }
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), sharedMats.coinEdge);
  bell.position.set(0.18, 0.22, 0.03);
  steerGroup.add(bell);

  // Glowing front dynamo headlamp
  const lampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.1, 12), chromeMat);
  lampBody.rotation.x = Math.PI / 2;
  lampBody.position.set(0, -0.02, -0.1);
  steerGroup.add(lampBody);
  const lampLens = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), sharedMats.headlight);
  lampLens.rotation.y = Math.PI;
  lampLens.position.set(0, -0.02, -0.155);
  steerGroup.add(lampLens);

  group.add(steerGroup);

  // Sculpted saddle & rear rack
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.085, 0.34, 2, 0.03), sharedMats.darkTrim);
  seat.position.set(0, 0.9, 0.28);
  group.add(seat);

  const carrier = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.04, 0.44, 2, 0.015), chromeMat);
  carrier.position.set(0, 0.78, 0.64);
  group.add(carrier);

  // Crank & chainring
  const crank = new THREE.Group();
  crank.position.copy(bb);
  const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.028, 14), chromeMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.x = 0.08;
  crank.add(chainring);
  const pedalL = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.035, 0.09, 1, 0.01), sharedMats.darkTrim);
  pedalL.position.set(-0.16, 0.14, 0);
  const pedalR = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.035, 0.09, 1, 0.01), sharedMats.darkTrim);
  pedalR.position.set(0.16, -0.14, 0);
  crank.add(pedalL, pedalR);
  group.add(crank);

  enableShadows(group);
  return { group, frontWheel, rearWheel, steerGroup, crank };
}

export function createStudentOnCycle(): StudentCycleRig {
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  const bike = createBicycleMesh();
  leanGroup.add(bike.group);

  const student = createStudentRig();
  student.root.position.set(0, 0.22, 0.22);
  student.body.rotation.x = -0.34;
  student.head.rotation.x = 0.28;
  student.leftArm.rotation.x = 1.05;
  student.leftArm.rotation.z = -0.12;
  student.rightArm.rotation.x = 1.05;
  student.rightArm.rotation.z = 0.12;
  leanGroup.add(student.root);

  enableShadows(root);
  return {
    root,
    leanGroup,
    bikeGroup: bike.group,
    frontWheel: bike.frontWheel,
    rearWheel: bike.rearWheel,
    steerGroup: bike.steerGroup,
    crank: bike.crank,
    student,
  };
}

export interface TeacherRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  ruler: THREE.Mesh;
}

export function createTeacherRig(): TeacherRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = stdMat(0xc98b5f, 0.7, 0.02);
  const hairMat = stdMat(0x2d2a2e, 0.85, 0.06);
  const vestMat = stdMat(PALETTE.teacherVest, 0.74, 0.04);
  const shirtMat = stdMat(PALETTE.teacherShirt, 0.68, 0.03);
  const pantsMat = stdMat(PALETTE.teacherPants, 0.8, 0.04);
  const shoeMat = stdMat(0x3f2a1d, 0.52, 0.1);
  const glassFrameMat = stdMat(0x0f172a, 0.2, 0.9);

  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.7, 0.34, 3, 0.08), vestMat);
  torso.position.y = 1.2;
  torso.userData.skinPart = 'vest';
  body.add(torso);
  const shirtFront = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.42, 0.06, 2, 0.02), shirtMat);
  shirtFront.position.set(0, 1.32, -0.16);
  shirtFront.userData.skinPart = 't_shirt';
  body.add(shirtFront);
  const tie = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.38, 0.05, 2, 0.015), stdMat(0x881337, 0.52));
  tie.position.set(0, 1.26, -0.18);
  tie.userData.skinPart = 't_tie';
  body.add(tie);
  // Vest gold buttons
  for (const by of [1.06, 0.96]) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), sharedMats.coinEdge);
    btn.position.set(0, by, -0.175);
    body.add(btn);
  }

  const pelvis = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.26, 0.33, 2, 0.05), pantsMat);
  pelvis.position.y = 0.8;
  pelvis.userData.skinPart = 'pants';
  body.add(pelvis);

  const head = new THREE.Group();
  head.position.set(0, 1.58, 0);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 20, 18), skinMat);
  skull.position.y = 0.2;
  skull.scale.set(0.95, 1.08, 0.96);
  head.add(skull);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.236, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    hairMat,
  );
  hair.position.set(0, 0.24, 0.02);
  head.add(hair);

  // Classic spectacles with dedicated lens material (supports Cyber Professor glow!)
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x1e3852,
    roughness: 0.12,
    metalness: 0.45,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  for (const sx of [-0.085, 0.085]) {
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 16), glassFrameMat);
    frame.position.set(sx, 0.21, -0.215);
    head.add(frame);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 12), lensMat);
    lens.rotation.y = Math.PI;
    lens.position.set(sx, 0.21, -0.21);
    lens.userData.skinPart = 'lens';
    head.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.016, 0.016), glassFrameMat);
  bridge.position.set(0, 0.21, -0.215);
  head.add(bridge);

  const stache = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.058, 0.058, 2, 0.02), hairMat);
  stache.position.set(0, 0.125, -0.215);
  head.add(stache);

  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.028, 0.032, 1, 0.01), hairMat);
    brow.position.set(side * 0.085, 0.285, -0.21);
    brow.rotation.z = side * 0.22;
    head.add(brow);
  }

  const makeArm = (x: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.46, 0);
    const upper = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.34, 0.16, 2, 0.04), shirtMat);
    upper.position.y = -0.14;
    upper.userData.skinPart = 't_shirt';
    arm.add(upper);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.36, 10), skinMat);
    fore.position.y = -0.4;
    arm.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), skinMat);
    hand.position.y = -0.57;
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-0.35);
  const rightArm = makeArm(0.35);
  body.add(leftArm, rightArm);

  const ruler = new THREE.Mesh(
    new RoundedBoxGeometry(0.052, 0.72, 0.024, 1, 0.008),
    stdMat(0xd4a373, 0.56),
  );
  ruler.position.set(0.02, -0.58, -0.24);
  ruler.rotation.x = Math.PI * 0.45;
  rightArm.add(ruler);

  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.76, 0);
    const pant = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.68, 0.2, 2, 0.04), pantsMat);
    pant.position.y = -0.34;
    pant.userData.skinPart = 'pants';
    leg.add(pant);
    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.12, 0.28, 2, 0.03), shoeMat);
    shoe.position.set(0, -0.7, -0.05);
    leg.add(shoe);
    return leg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  body.add(leftLeg, rightLeg);

  enableShadows(root);
  return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, ruler };
}

export interface TeacherBikeRig {
  root: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  teacher: TeacherRig;
  headlightBeam: THREE.Mesh;
}

export function createTeacherOnBike(): TeacherBikeRig {
  const root = new THREE.Group();
  const bikeMat = paintMat(PALETTE.bikeTeal, 0.24, 0.55);
  const chromeMat = sharedMats.chrome;

  const frontWheel = createSpokedWheel(0.42, 0.09, 0x94a3b8, 6);
  frontWheel.position.set(0, 0.42, -0.92);
  root.add(frontWheel);

  const rearWheel = createSpokedWheel(0.42, 0.1, 0x94a3b8, 6);
  rearWheel.position.set(0, 0.42, 0.88);
  root.add(rearWheel);

  // Cooling-fin engine block
  const engine = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.46, 0.78, 2, 0.08), sharedMats.darkTrim);
  engine.position.set(0, 0.52, -0.05);
  root.add(engine);

  // Chrome crash guard bar
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 8, 16), chromeMat);
  guard.position.set(0, 0.58, -0.44);
  guard.scale.set(1.35, 0.9, 1);
  root.add(guard);

  // Sculpted teardrop fuel tank with dedicated stripe material
  const tank = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.36, 0.84, 3, 0.13), bikeMat);
  tank.position.set(0, 0.94, -0.22);
  tank.userData.skinPart = 'bikeBody';
  root.add(tank);
  const bikeStripeMat = hdrGlowMat(0xfbbf24, 0.35);
  for (const sx of [-0.255, 0.255]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, 0.52), bikeStripeMat);
    stripe.position.set(sx, 0.96, -0.22);
    stripe.userData.skinPart = 'bikeStripe';
    root.add(stripe);
  }

  // Ribbed leather cruiser saddle
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.16, 0.94, 3, 0.06), stdMat(0x2d1d14, 0.82));
  seat.position.set(0, 0.88, 0.48);
  seat.userData.skinPart = 'bikeSeat';
  root.add(seat);

  const rearFender = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.12, 0.64, 2, 0.05), bikeMat);
  rearFender.position.set(0, 0.86, 0.96);
  rearFender.userData.skinPart = 'bikeBody';
  root.add(rearFender);

  // Twin chrome exhausts
  for (const ex of [-0.29, 0.29]) {
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.072, 1.08, 12), chromeMat);
    exhaust.rotation.x = Math.PI / 2 - 0.08;
    exhaust.position.set(ex, 0.38, 0.55);
    root.add(exhaust);
  }

  // Telescopic chrome forks + glowing headlamp + amber blinkers
  for (const fx of [-0.14, 0.14]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.88, 10), chromeMat);
    fork.position.set(fx, 0.78, -0.78);
    fork.rotation.x = 0.28;
    root.add(fork);
    const blinker = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), sharedMats.amberGlow);
    blinker.position.set(fx * 2.1, 1.02, -0.78);
    root.add(blinker);
  }
  const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.19, 16), chromeMat);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 1.06, -0.78);
  root.add(lampHousing);

  const lampGlass = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), hdrGlowMat(0xfff3b8, 2.25));
  lampGlass.rotation.y = Math.PI;
  lampGlass.position.set(0, 1.06, -0.88);
  lampGlass.userData.skinPart = 'bikeLamp';
  root.add(lampGlass);

  // Subtle warm headlight road bounce glow right in front of the motorcycle tire
  const headlightBeam = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 20),
    new THREE.MeshBasicMaterial({
      color: 0xffe896,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  headlightBeam.rotation.x = -Math.PI / 2;
  headlightBeam.scale.set(0.85, 2.0, 1);
  headlightBeam.position.set(0, 0.035, -2.55);
  root.add(headlightBeam);

  // Chrome handlebars + mirrors
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.88, 10), chromeMat);
  bar.position.set(0, 1.24, -0.58);
  bar.rotation.z = Math.PI / 2;
  root.add(bar);
  for (const mx of [-0.42, 0.42]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), chromeMat);
    stalk.position.set(mx, 1.35, -0.56);
    stalk.rotation.z = mx < 0 ? 0.25 : -0.25;
    root.add(stalk);
    const mirror = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.08, 0.03, 1, 0.01), chromeMat);
    mirror.position.set(mx * 1.1, 1.45, -0.56);
    root.add(mirror);
  }

  // Glowing HDR taillight
  const tail = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.1, 0.07, 1, 0.02), sharedMats.taillight);
  tail.position.set(0, 0.9, 1.27);
  root.add(tail);

  const teacher = createTeacherRig();
  teacher.root.position.set(0, 0.36, 0.28);
  teacher.body.rotation.x = -0.22;
  teacher.head.rotation.x = 0.2;
  teacher.leftArm.rotation.x = 0.92;
  teacher.leftArm.rotation.z = -0.2;
  teacher.rightArm.rotation.x = 0.92;
  teacher.rightArm.rotation.z = 0.2;
  teacher.leftLeg.position.set(-0.28, 0.72, -0.05);
  teacher.leftLeg.rotation.x = 0.55;
  teacher.rightLeg.position.set(0.28, 0.72, -0.05);
  teacher.rightLeg.rotation.x = 0.55;
  root.add(teacher.root);

  enableShadows(root);
  return { root, frontWheel, rearWheel, teacher, headlightBeam };
}

export function createCarMesh(variantIndex: number): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const palettes = [
    { body: 0xdc2626, roof: 0xeadbdc }, // Metallic cherry red hatchback
    { body: 0xfacc15, roof: 0x1e293b }, // Iconic Mumbai/Delhi yellow-black taxi
    { body: 0x0284c7, roof: 0xe0f2fe }, // Clearcoat sky sedan
    { body: 0xcfd7e2, roof: 0xbcc9d9 }, // Soft pearl sedan (no daylight blowout)
  ];
  const p = palettes[variantIndex % palettes.length];
  const group = new THREE.Group();

  const bodyMat = paintMat(p.body, 0.24, 0.35);
  const roofMat = paintMat(p.roof, 0.28, 0.25);

  const lower = new THREE.Mesh(sharedGeoCache.carLowerBody, bodyMat);
  lower.position.y = 0.72;
  group.add(lower);

  const cabin = new THREE.Mesh(sharedGeoCache.carCabin, roofMat);
  cabin.position.set(0, 1.38, -0.15);
  group.add(cabin);

  // Sloped clearcoat windshields & side windows
  const frontGlass = new THREE.Mesh(new RoundedBoxGeometry(1.62, 0.52, 0.08, 1, 0.02), sharedMats.glass);
  frontGlass.position.set(0, 1.36, 0.96);
  frontGlass.rotation.x = -0.18;
  group.add(frontGlass);

  const rearGlass = new THREE.Mesh(new RoundedBoxGeometry(1.58, 0.48, 0.08, 1, 0.02), sharedMats.glass);
  rearGlass.position.set(0, 1.36, -1.27);
  rearGlass.rotation.x = 0.14;
  group.add(rearGlass);

  const sideGlass = new THREE.Mesh(new RoundedBoxGeometry(1.79, 0.44, 1.72, 1, 0.02), sharedMats.glass);
  sideGlass.position.set(0, 1.36, -0.15);
  group.add(sideGlass);

  // Side wing mirrors & chrome trim
  for (const sx of [-1.03, 1.03]) {
    const mirror = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.11, 0.14, 1, 0.03), bodyMat);
    mirror.position.set(sx, 1.12, 0.78);
    group.add(mirror);
    const doorStrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 2.2), sharedMats.chrome);
    doorStrip.position.set(sx * 0.99, 0.76, 0);
    group.add(doorStrip);
  }

  // Front chrome grille & rounded bumpers
  const grille = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.24, 0.08, 1, 0.02), sharedMats.darkTrim);
  grille.position.set(0, 0.72, 2.09);
  group.add(grille);
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.09), sharedMats.chrome);
  grilleBar.position.set(0, 0.72, 2.1);
  group.add(grilleBar);

  const fBump = new THREE.Mesh(sharedGeoCache.carBumper, sharedMats.darkTrim);
  fBump.position.set(0, 0.44, 2.06);
  group.add(fBump);
  const rBump = new THREE.Mesh(sharedGeoCache.carBumper, sharedMats.darkTrim);
  rBump.position.set(0, 0.44, -2.06);
  group.add(rBump);

  // Glowing HDR headlights facing player (+Z) & red taillights rear (-Z)
  for (const hx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.19, 0.08, 1, 0.03), sharedMats.headlight);
    hl.position.set(hx, 0.78, 2.09);
    group.add(hl);
    const tl = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.16, 0.08, 1, 0.02), sharedMats.taillight);
    tl.position.set(hx, 0.82, -2.09);
    group.add(tl);
  }

  // Glowing Taxi sign or subtle roof rails
  if (variantIndex % palettes.length === 1) {
    const sign = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.2, 0.24, 2, 0.04), sharedMats.amberGlow);
    sign.position.set(0, 1.81, -0.1);
    group.add(sign);
  } else {
    for (const rx of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.65), sharedMats.chrome);
      rail.position.set(rx, 1.75, -0.18);
      group.add(rail);
    }
  }

  // Multi-part wheels with alloy rims
  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [-0.98, 1.28],
    [0.98, 1.28],
    [-0.98, -1.28],
    [0.98, -1.28],
  ]) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.36, wz);
    wg.add(new THREE.Mesh(sharedGeoCache.carWheelTire, sharedMats.tire));
    wg.add(new THREE.Mesh(sharedGeoCache.carWheelRim, sharedMats.alloy));
    wg.add(new THREE.Mesh(sharedGeoCache.carWheelHub, sharedMats.chrome));
    group.add(wg);
    wheels.push(wg);
  }

  enableShadows(group);
  return { group, wheels };
}

export function createOncomingBikeMesh(colorHex: number): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const group = new THREE.Group();
  const bodyMat = paintMat(colorHex, 0.26, 0.42);

  const fw = createSpokedWheel(0.34, 0.075, 0xcbd5e1, 6);
  fw.position.set(0, 0.34, 0.72);
  group.add(fw);
  const rw = createSpokedWheel(0.34, 0.085, 0xcbd5e1, 6);
  rw.position.set(0, 0.34, -0.72);
  group.add(rw);

  const chassis = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.48, 1.2, 3, 0.1), bodyMat);
  chassis.position.set(0, 0.66, 0);
  group.add(chassis);

  const shield = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.46, 0.18, 2, 0.05), bodyMat);
  shield.position.set(0, 0.94, 0.56);
  group.add(shield);

  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 12), sharedMats.headlight);
  hl.position.set(0, 1.0, 0.69);
  group.add(hl);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.7, 10), sharedMats.chrome);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.26, 0.38, -0.35);
  group.add(exhaust);

  // Commuter rider wearing glossy jacket + reflective helmet
  const riderTorso = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.58, 0.32, 2, 0.08), stdMat(0x283548, 0.65));
  riderTorso.position.set(0, 1.18, -0.1);
  group.add(riderTorso);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.215, 16, 14), paintMat(0xe11d48, 0.2, 0.35));
  helmet.position.set(0, 1.66, -0.06);
  group.add(helmet);
  const visor = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.11, 0.1, 1, 0.03), sharedMats.glass);
  visor.position.set(0, 1.66, 0.14);
  group.add(visor);

  enableShadows(group);
  return { group, wheels: [fw, rw] };
}

export function createSolidTruckMesh(textures: GameTextures): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const group = new THREE.Group();
  const cabMat = paintMat(PALETTE.truckMarigold, 0.3, 0.32);
  const containerMat = new THREE.MeshStandardMaterial({
    map: textures.truckArt,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.04,
    roughness: 0.48,
    metalness: 0.18,
  });

  const cargo = new THREE.Mesh(sharedGeoCache.truckCargo, containerMat);
  cargo.position.set(0, 2.28, -0.8);
  group.add(cargo);

  // Roof vents on cargo container for industrial silhouette
  for (const vz of [-2.1, -0.6, 0.9]) {
    const vent = new THREE.Mesh(
      new RoundedBoxGeometry(0.9, 0.16, 0.55, 1, 0.03),
      stdMat(0x475569, 0.42, 0.68),
    );
    vent.position.set(0, 3.76, vz);
    group.add(vent);
  }

  const cab = new THREE.Mesh(sharedGeoCache.truckCab, cabMat);
  cab.position.set(0, 1.85, 2.8);
  group.add(cab);

  const windshield = new THREE.Mesh(new RoundedBoxGeometry(1.98, 0.78, 0.09, 1, 0.03), sharedMats.glass);
  windshield.position.set(0, 2.26, 3.86);
  group.add(windshield);

  const crown = new THREE.Mesh(
    new RoundedBoxGeometry(2.34, 0.36, 0.6, 2, 0.08),
    paintMat(PALETTE.truckCrimson, 0.34, 0.25),
  );
  crown.position.set(0, 3.04, 3.58);
  group.add(crown);

  // Glowing cab marker lights across top crown
  for (const mx of [-0.85, -0.28, 0.28, 0.85]) {
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), sharedMats.amberGlow);
    marker.position.set(mx, 3.24, 3.84);
    group.add(marker);
  }

  const bumper = new THREE.Mesh(new RoundedBoxGeometry(2.42, 0.34, 0.28, 2, 0.06), sharedMats.darkTrim);
  bumper.position.set(0, 0.62, 3.88);
  group.add(bumper);
  for (const hx of [-0.78, 0.78]) {
    const hl = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.24, 0.09, 1, 0.03), sharedMats.headlight);
    hl.position.set(hx, 1.15, 3.88);
    group.add(hl);
  }

  const chassis = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.4, 7.12, 2, 0.06), sharedMats.darkTrim);
  chassis.position.set(0, 0.68, 0.2);
  group.add(chassis);

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [-1.12, 2.8],
    [1.12, 2.8],
    [-1.12, -0.4],
    [1.12, -0.4],
    [-1.12, -2.2],
    [1.12, -2.2],
  ]) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.47, wz);
    wg.add(new THREE.Mesh(sharedGeoCache.truckWheelTire, sharedMats.tire));
    wg.add(new THREE.Mesh(sharedGeoCache.truckWheelRim, sharedMats.alloy));
    group.add(wg);
    wheels.push(wg);
  }

  enableShadows(group);
  return { group, wheels };
}

export function createClimbableRampTruck(textures: GameTextures): THREE.Group {
  const group = new THREE.Group();
  const deckHalf = RAMP_TRUCK_DECK_LENGTH / 2;

  const sideMat = paintMat(PALETTE.truckTeal, 0.38, 0.32);
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.truckRoofDeck,
    bumpMap: textures.truckRoofBump,
    bumpScale: 0.06,
    roughness: 0.56,
    metalness: 0.42,
  });
  const rampMat = new THREE.MeshStandardMaterial({
    map: textures.rampStripes,
    emissive: 0xfacc15,
    emissiveMap: textures.rampEmissive,
    emissiveIntensity: 1.15,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.04,
    roughness: 0.42,
    metalness: 0.38,
  });

  const body = new THREE.Mesh(
    new RoundedBoxGeometry(2.5, RAMP_TRUCK_HEIGHT - 0.14, RAMP_TRUCK_DECK_LENGTH, 2, 0.08),
    sideMat,
  );
  body.position.set(0, (RAMP_TRUCK_HEIGHT - 0.14) / 2, 0);
  group.add(body);

  // Metallic ribbed rideable top deck
  const deck = new THREE.Mesh(
    new RoundedBoxGeometry(2.58, 0.17, RAMP_TRUCK_DECK_LENGTH + 0.1, 2, 0.03),
    deckMat,
  );
  deck.position.set(0, RAMP_TRUCK_HEIGHT - 0.08, 0);
  group.add(deck);

  // Glowing amber side safety rails
  for (const sx of [-1.24, 1.24]) {
    const rail = new THREE.Mesh(
      new RoundedBoxGeometry(0.13, 0.22, RAMP_TRUCK_DECK_LENGTH, 1, 0.03),
      paintMat(PALETTE.rampYellow, 0.3, 0.35),
    );
    rail.position.set(sx, RAMP_TRUCK_HEIGHT + 0.09, 0);
    group.add(rail);
  }

  // Front cab tucked ahead (-Z) with roof beacon
  const cab = new THREE.Mesh(
    new RoundedBoxGeometry(2.38, 1.85, 2.0, 3, 0.14),
    paintMat(0xf59e0b, 0.3, 0.3),
  );
  cab.position.set(0, 1.2, -deckHalf - 1.0);
  group.add(cab);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.18, 12), sharedMats.amberGlow);
  beacon.position.set(0, 2.2, -deckHalf - 1.0);
  group.add(beacon);

  // Sloped hydraulic wedge ramp facing player (+Z)
  const slopeLen = Math.hypot(RAMP_LENGTH, RAMP_TRUCK_HEIGHT);
  const slopeAngle = Math.atan2(RAMP_TRUCK_HEIGHT, RAMP_LENGTH);
  const rampTop = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.17, slopeLen), rampMat);
  rampTop.position.set(0, RAMP_TRUCK_HEIGHT / 2, deckHalf + RAMP_LENGTH / 2);
  rampTop.rotation.x = slopeAngle;
  group.add(rampTop);

  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(0, 0);
  wedgeShape.lineTo(RAMP_LENGTH, 0);
  wedgeShape.lineTo(0, RAMP_TRUCK_HEIGHT);
  wedgeShape.closePath();
  const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 2.38, bevelEnabled: false });
  wedgeGeo.rotateY(-Math.PI / 2);
  wedgeGeo.translate(1.19, 0, deckHalf);
  group.add(new THREE.Mesh(wedgeGeo, sharedMats.darkTrim));

  for (const wz of [-deckHalf + 1.8, -1.6, 2.4, deckHalf - 1.8]) {
    for (const wx of [-1.18, 1.18]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.46, wz);
      wg.add(new THREE.Mesh(sharedGeoCache.truckWheelTire, sharedMats.tire));
      wg.add(new THREE.Mesh(sharedGeoCache.truckWheelRim, sharedMats.alloy));
      group.add(wg);
    }
  }

  enableShadows(group);
  return group;
}

export function createLowBarrierMesh(textures: GameTextures): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x3b4758,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.03,
    roughnessMap: textures.brushedMetalRough,
    roughness: 0.48,
    metalness: 0.72,
  });

  for (const lx of [-1.08, 1.08]) {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.14, 1.14, 0.14, 1, 0.02), metalMat);
    leg.position.set(lx, 0.57, 0);
    group.add(leg);
    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.12, 0.66, 2, 0.03), sharedMats.darkTrim);
    foot.position.set(lx, 0.06, 0);
    group.add(foot);
    // HDR glowing amber hazard beacons!
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), sharedMats.amberGlow);
    beacon.position.set(lx, 1.22, 0);
    group.add(beacon);
  }
  const plankMat = new THREE.MeshStandardMaterial({
    map: textures.barrierStripes,
    bumpMap: textures.barrierBump,
    bumpScale: 0.04,
    roughness: 0.44,
    metalness: 0.2,
  });
  const plank = new THREE.Mesh(new RoundedBoxGeometry(2.48, 0.56, 0.15, 2, 0.03), plankMat);
  plank.position.set(0, 0.82, 0);
  group.add(plank);

  const lowerPlank = new THREE.Mesh(
    new RoundedBoxGeometry(2.38, 0.24, 0.13, 2, 0.02),
    stdMat(0xdce4ee, 0.48, 0.35),
  );
  lowerPlank.position.set(0, 0.36, 0);
  group.add(lowerPlank);

  enableShadows(group);
  return group;
}

export function createHighBarrierMesh(textures: GameTextures): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.03,
    roughnessMap: textures.brushedMetalRough,
    roughness: 0.45,
    metalness: 0.78,
  });

  for (const px of [-1.32, 1.32]) {
    const post = new THREE.Mesh(new RoundedBoxGeometry(0.22, 3.16, 0.22, 1, 0.03), metalMat);
    post.position.set(px, 1.58, 0);
    group.add(post);
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.16, 0.62, 2, 0.04), stdMat(0x64748b, 0.86, 0.06));
    base.position.set(px, 0.08, 0);
    group.add(base);
    // Corner warning beacon
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), sharedMats.amberGlow);
    tip.position.set(px, 3.22, 0);
    group.add(tip);
  }
  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.gantryBanner,
    emissive: 0xf59e0b,
    emissiveMap: textures.gantryEmissive,
    emissiveIntensity: 0.18,
    roughness: 0.45,
    metalness: 0.18,
  });
  const board = new THREE.Mesh(new RoundedBoxGeometry(2.74, 1.12, 0.25, 2, 0.04), bannerMat);
  board.position.set(0, 1.92, 0);
  group.add(board);

  const capBar = new THREE.Mesh(new RoundedBoxGeometry(2.96, 0.16, 0.32, 2, 0.03), sharedMats.darkTrim);
  capBar.position.set(0, 2.55, 0);
  group.add(capBar);

  enableShadows(group);
  return group;
}

export function createBoostPadMesh(textures: GameTextures): THREE.Group {
  const group = new THREE.Group();
  const frame = new THREE.Mesh(
    new RoundedBoxGeometry(2.44, 0.06, 4.82, 1, 0.02),
    sharedMats.darkTrim,
  );
  frame.position.y = 0.02;
  group.add(frame);

  const mat = new THREE.MeshStandardMaterial({
    map: textures.boostPad,
    emissive: 0x10b981,
    emissiveMap: textures.boostPad,
    emissiveIntensity: 1.35,
    roughness: 0.28,
    toneMapped: false,
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.58), mat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.055;
  group.add(pad);
  return group;
}

export function createPuddleMesh(): THREE.Group {
  const group = new THREE.Group();
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x261d14,
    roughness: 0.06,
    metalness: 0.32,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const main = new THREE.Mesh(new THREE.CircleGeometry(1.12, 22), waterMat);
  main.rotation.x = -Math.PI / 2;
  main.scale.set(1.06, 1.46, 1);
  main.position.y = 0.032;
  group.add(main);

  const splashRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.28, 22),
    stdMat(0x523e2c, 0.92, 0.02),
  );
  splashRing.rotation.x = -Math.PI / 2;
  splashRing.scale.set(1.06, 1.44, 1);
  splashRing.position.y = 0.026;
  group.add(splashRing);
  return group;
}

export function createCoinMesh(): THREE.Group {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(sharedGeoCache.coinBody, sharedMats.coinGold));
  group.add(new THREE.Mesh(sharedGeoCache.coinRim, sharedMats.coinEdge));
  group.add(new THREE.Mesh(sharedGeoCache.coinStar, sharedMats.coinEdge));
  return group;
}

export function createBonusBellMesh(): THREE.Group {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.095, 12, 28), sharedMats.cyanGlow);
  group.add(ring);

  const bellGeo = new THREE.LatheGeometry(sharedGeoCache.bellPoints, 20);
  const bellDome = new THREE.Mesh(bellGeo, sharedMats.coinEdge);
  bellDome.position.y = -0.02;
  group.add(bellDome);

  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), stdMat(0x92400e, 0.35, 0.6));
  clapper.position.y = -0.26;
  group.add(clapper);
  return group;
}

/**
 * Three floating glowing lane crystals used in Guide Your Partner (Easy & Medium)
 * so Player 1 can read which lane they are currently riding on.
 */
export function createGuideCrystalsRig(): THREE.Group {
  const group = new THREE.Group();
  const laneXs = [-3.1, 0, 3.1];
  const crystalGeo = new THREE.OctahedronGeometry(0.46, 0);

  laneXs.forEach((lx, i) => {
    const isCenter = i === 1;
    const mat = hdrGlowMat(isCenter ? 0x38bdf8 : 0xfbbf24, 1.9);
    const crystal = new THREE.Mesh(crystalGeo, mat);
    crystal.position.set(lx, 1.35, -6.2);
    crystal.scale.set(0.85, 1.45, 0.85);
    crystal.name = `guide_crystal_${i}`;
    group.add(crystal);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 20),
      new THREE.MeshBasicMaterial({
        color: isCenter ? 0x38bdf8 : 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(lx, 0.08, -6.2);
    group.add(halo);
  });

  group.visible = false;
  return group;
}

export function applyStudentSkin(
  rig: StudentRig,
  skin: { shirt: number; shorts: number; tie: number; backpack: number; pocket: number; shoe: number },
): void {
  const meshes = rig.body.children;
  // Tagged by userData.skinPart when created OR safely updated via explicit traversal
  rig.body.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.material) return;
    const part = m.userData.skinPart as string | undefined;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (part === 'shirt') mat.color.setHex(skin.shirt);
    else if (part === 'shorts') mat.color.setHex(skin.shorts);
    else if (part === 'tie') mat.color.setHex(skin.tie);
    else if (part === 'backpack') mat.color.setHex(skin.backpack);
    else if (part === 'pocket') mat.color.setHex(skin.pocket);
    else if (part === 'shoe') mat.color.setHex(skin.shoe);
  });
  void meshes;
}

export function applyCycleSkin(
  rig: StudentCycleRig,
  skin: { frame: number; accent: number; rim: number; ledGlow: number },
): void {
  rig.bikeGroup.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.material) return;
    const part = m.userData.skinPart as string | undefined;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (part === 'frame') mat.color.setHex(skin.frame);
    else if (part === 'accent') mat.color.setHex(skin.accent);
    else if (part === 'rim') mat.color.setHex(skin.rim);
    else if (part === 'led') {
      mat.color.setHex(skin.ledGlow);
      mat.emissive.setHex(skin.ledGlow);
    }
  });
}

export function applyTeacherSkin(
  rig: TeacherRig,
  skin: { vest: number; shirt: number; tie: number; pants: number; glassTint: number; glowGlasses: boolean },
): void {
  rig.body.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.material) return;
    const part = m.userData.skinPart as string | undefined;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (part === 'vest') mat.color.setHex(skin.vest);
    else if (part === 't_shirt') mat.color.setHex(skin.shirt);
    else if (part === 't_tie') mat.color.setHex(skin.tie);
    else if (part === 'pants') mat.color.setHex(skin.pants);
    else if (part === 'lens') {
      mat.color.setHex(skin.glassTint);
      mat.emissive.setHex(skin.glowGlasses ? skin.glassTint : 0x000000);
      mat.emissiveIntensity = skin.glowGlasses ? 1.65 : 0;
    }
  });
}

export function applyBikeSkin(
  rig: TeacherBikeRig,
  skin: { body: number; stripe: number; seat: number; headlight: number },
): void {
  rig.root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.material) return;
    const part = m.userData.skinPart as string | undefined;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (part === 'bikeBody') mat.color.setHex(skin.body);
    else if (part === 'bikeStripe') {
      mat.color.setHex(skin.stripe);
      mat.emissive.setHex(skin.stripe);
      mat.emissiveIntensity = skin.stripe === 0xf59e0b || skin.stripe === 0xfde047 ? 1.35 : 0.1;
    } else if (part === 'bikeSeat') mat.color.setHex(skin.seat);
    else if (part === 'bikeLamp') {
      mat.color.setHex(skin.headlight);
      mat.emissive.setHex(skin.headlight);
    }
  });
}


import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
  clamp = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface GameTextures {
  road: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  roadRough: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  brushedMetalRough: THREE.CanvasTexture;
  brickWallA: THREE.CanvasTexture;
  brickWallB: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  chalkboard: THREE.CanvasTexture;
  chalkboardBump: THREE.CanvasTexture;
  schoolSign: THREE.CanvasTexture;
  schoolSignEmissive: THREE.CanvasTexture;
  barrierStripes: THREE.CanvasTexture;
  barrierBump: THREE.CanvasTexture;
  gantryBanner: THREE.CanvasTexture;
  gantryEmissive: THREE.CanvasTexture;
  rampStripes: THREE.CanvasTexture;
  rampEmissive: THREE.CanvasTexture;
  boostPad: THREE.CanvasTexture;
  truckArt: THREE.CanvasTexture;
  truckRoofDeck: THREE.CanvasTexture;
  truckRoofBump: THREE.CanvasTexture;
  classroomFloor: THREE.CanvasTexture;
  classroomWall: THREE.CanvasTexture;
  shopFacadeA: THREE.CanvasTexture;
  shopEmissiveA: THREE.CanvasTexture;
  shopFacadeB: THREE.CanvasTexture;
  shopEmissiveB: THREE.CanvasTexture;
  shopFacadeC: THREE.CanvasTexture;
  shopEmissiveC: THREE.CanvasTexture;
  particleDust: THREE.CanvasTexture;
  particleSpark: THREE.CanvasTexture;
}

export function createGameTextures(): GameTextures {
  const shopA = makeShopFacadeTexture('#f2c89b', '#c64b37', '#ffdd88', 'CHAI & SNACKS');
  const shopB = makeShopFacadeTexture('#cfe1d6', '#0f766e', '#7ef9e0', 'BOOK DEPOT');
  const shopC = makeShopFacadeTexture('#f5dca0', '#c2410c', '#ffe27a', 'CYCLE REPAIR');
  const gantry = makeGantryBannerTexture();
  const ramp = makeRampStripesTexture();
  const school = makeSchoolSignTexture();

  return {
    ...makeRoadTextureSet(),
    ...makeSidewalkTextureSet(),
    ...makeBrushedMetalSet(),
    brickWallA: makeGraffitiBrickTexture('#b55941', 'CHALK CREW', '#fde047', '#38bdf8'),
    brickWallB: makeGraffitiBrickTexture('#a45f48', 'NO HOMEWORK', '#ff7b7b', '#a7f3d0'),
    brickBump: makeBrickBumpTexture(),
    chalkboard: makeChalkboardTexture(),
    chalkboardBump: makeGrainBumpTexture(256, 256, 40),
    schoolSign: school.map,
    schoolSignEmissive: school.emissive,
    barrierStripes: makeBarrierStripesTexture(),
    barrierBump: makeGrainBumpTexture(256, 128, 30),
    gantryBanner: gantry.map,
    gantryEmissive: gantry.emissive,
    rampStripes: ramp.map,
    rampEmissive: ramp.emissive,
    boostPad: makeBoostPadTexture(),
    truckArt: makeTruckArtTexture(),
    ...makeTruckRoofSet(),
    classroomFloor: makeClassroomFloorTexture(),
    classroomWall: makeClassroomWallTexture(),
    shopFacadeA: shopA.map,
    shopEmissiveA: shopA.emissive,
    shopFacadeB: shopB.map,
    shopEmissiveB: shopB.emissive,
    shopFacadeC: shopC.map,
    shopEmissiveC: shopC.emissive,
    particleDust: makeRadialParticleTexture('dust'),
    particleSpark: makeRadialParticleTexture('spark'),
  };
}

function makeGrainBumpTexture(w: number, h: number, amp: number): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(w, h);
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + Math.floor((Math.random() - 0.5) * amp * 2);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, 1, 1, false);
}

function makeRoadTextureSet(): {
  road: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  roadRough: THREE.CanvasTexture;
} {
  const [c, ctx] = createCanvas(512, 512);
  const [bc, bctx] = createCanvas(512, 512);
  const [rc, rctx] = createCanvas(512, 512);

  // Rich sun-warmed asphalt base
  ctx.fillStyle = '#333944';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#7a7a7a';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#d4d4d4'; // matte tarmac
  rctx.fillRect(0, 0, 512, 512);

  // Multi-scale mineral aggregate grain
  for (let i = 0; i < 11000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const sz = Math.random() < 0.78 ? 2 : 3;
    const shade = 38 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    ctx.fillRect(x, y, sz, sz);

    const b = 92 + Math.floor(Math.random() * 88);
    bctx.fillStyle = `rgb(${b},${b},${b})`;
    bctx.fillRect(x, y, sz, sz);
  }

  // Slight weathered tar seams / repair patches
  ctx.strokeStyle = 'rgba(20, 22, 26, 0.45)';
  ctx.lineWidth = 2;
  bctx.strokeStyle = '#363636';
  bctx.lineWidth = 3;
  rctx.strokeStyle = '#686868';
  rctx.lineWidth = 4;
  for (let s = 0; s < 5; s++) {
    let cx = 60 + Math.random() * 392;
    let cy = Math.random() * 512;
    for (const target of [ctx, bctx, rctx]) {
      target.beginPath();
      target.moveTo(cx, cy);
    }
    for (let step = 0; step < 5; step++) {
      cx += (Math.random() - 0.5) * 44;
      cy += 22 + Math.random() * 30;
      for (const target of [ctx, bctx, rctx]) target.lineTo(cx, cy);
    }
    for (const target of [ctx, bctx, rctx]) target.stroke();
  }

  // Tire wear tracks down each of the 3 lanes (slightly darker & glossier roughness!)
  const laneCenters = [115, 256, 397];
  for (const cx of laneCenters) {
    const grad = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
    grad.addColorStop(0, 'rgba(18,21,26,0)');
    grad.addColorStop(0.28, 'rgba(18,21,26,0.28)');
    grad.addColorStop(0.5, 'rgba(18,21,26,0.06)');
    grad.addColorStop(0.72, 'rgba(18,21,26,0.28)');
    grad.addColorStop(1, 'rgba(18,21,26,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 48, 0, 96, 512);

    const rGrad = rctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
    rGrad.addColorStop(0, 'rgba(120,120,120,0)');
    rGrad.addColorStop(0.3, 'rgba(120,120,120,0.45)');
    rGrad.addColorStop(0.7, 'rgba(120,120,120,0.45)');
    rGrad.addColorStop(1, 'rgba(120,120,120,0)');
    rctx.fillStyle = rGrad;
    rctx.fillRect(cx - 48, 0, 96, 512);
  }

  // Subtle shoulder dust wash next to curbs
  for (const side of [0, 466]) {
    const dg = ctx.createLinearGradient(side, 0, side + 46, 0);
    dg.addColorStop(side === 0 ? 0 : 1, 'rgba(180,152,110,0.22)');
    dg.addColorStop(side === 0 ? 1 : 0, 'rgba(180,152,110,0)');
    ctx.fillStyle = dg;
    ctx.fillRect(side, 0, 46, 512);
  }

  // Painted shoulder & lane markings (toned realistically so daylight never blooms!)
  ctx.fillStyle = '#d6d3cb';
  ctx.fillRect(28, 0, 12, 512);
  ctx.fillRect(472, 0, 12, 512);
  rctx.fillStyle = '#a0a0a0';
  rctx.fillRect(28, 0, 12, 512);
  rctx.fillRect(472, 0, 12, 512);
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(28, 0, 12, 512);
  bctx.fillRect(472, 0, 12, 512);

  // Amber inner rumble accent
  ctx.fillStyle = '#e5a422';
  ctx.fillRect(14, 0, 7, 512);
  ctx.fillRect(491, 0, 7, 512);

  // Crisp dashed lane dividers + tiny amber reflective studs
  const divXs = [184, 326];
  for (const dx of divXs) {
    for (let y = 18; y < 512; y += 128) {
      ctx.fillStyle = '#dcd9d0';
      ctx.fillRect(dx - 5, y, 10, 68);
      bctx.fillStyle = '#d0d0d0';
      bctx.fillRect(dx - 5, y, 10, 68);
      rctx.fillStyle = '#9a9a9a';
      rctx.fillRect(dx - 5, y, 10, 68);

      ctx.fillStyle = '#e8b923';
      ctx.fillRect(dx - 4, (y + 92) % 512, 8, 8);
      bctx.fillStyle = '#f0f0f0';
      bctx.fillRect(dx - 4, (y + 92) % 512, 8, 8);
    }
  }

  return {
    road: finalizeTexture(c, 1, 3, true),
    roadBump: finalizeTexture(bc, 1, 3, false),
    roadRough: finalizeTexture(rc, 1, 3, false),
  };
}

function makeSidewalkTextureSet(): {
  sidewalk: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
} {
  const [c, ctx] = createCanvas(256, 256);
  const [bc, bctx] = createCanvas(256, 256);
  ctx.fillStyle = '#cbbda4';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 256, 256);

  // Staggered interlocking concrete pavers with subtle color variation
  const tileW = 64;
  const tileH = 32;
  for (let row = 0; row < 256 / tileH; row++) {
    const offset = row % 2 === 0 ? 0 : tileW / 2;
    for (let col = -1; col <= 256 / tileW; col++) {
      const x = col * tileW + offset;
      const y = row * tileH;
      const v = (row * 7 + col * 13) & 3;
      const shades = ['#d6c8b0', '#cbbca3', '#d0c1a8', '#c3b39a'];
      ctx.fillStyle = shades[v];
      ctx.fillRect(x + 2, y + 2, tileW - 4, tileH - 4);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x + 2, y + 2, tileW - 4, tileH - 4);
    }
  }
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,250,238,0.18)' : 'rgba(85,72,56,0.16)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return {
    sidewalk: finalizeTexture(c, 1, 10, true),
    sidewalkBump: finalizeTexture(bc, 1, 10, false),
  };
}

function makeBrushedMetalSet(): {
  brushedMetalBump: THREE.CanvasTexture;
  brushedMetalRough: THREE.CanvasTexture;
} {
  const [bc, bctx] = createCanvas(256, 256);
  const [rc, rctx] = createCanvas(256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  rctx.fillStyle = '#606060';
  rctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const bv = 100 + Math.floor(Math.random() * 58);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, 256, 1);

    const rv = 68 + Math.floor(Math.random() * 54);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y, 256, 1);
  }
  return {
    brushedMetalBump: finalizeTexture(bc, 2, 2, false),
    brushedMetalRough: finalizeTexture(rc, 2, 2, false),
  };
}

function makeBrickBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, 256, 256);
  const bh = 32;
  const bw = 64;
  for (let r = 0; r < 8; r++) {
    const off = r % 2 === 0 ? 0 : 32;
    for (let col = -1; col <= 4; col++) {
      const shade = 185 + ((r * 11 + col * 7) % 35);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(col * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
    }
  }
  return finalizeTexture(c, 2, 1, false);
}

function makeGraffitiBrickTexture(
  baseHex: string,
  tagText: string,
  accentA: string,
  accentB: string,
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 256);
  ctx.fillStyle = '#73574a';
  ctx.fillRect(0, 0, 512, 256);

  const bh = 32;
  const bw = 64;
  for (let r = 0; r < 8; r++) {
    const off = r % 2 === 0 ? 0 : 32;
    for (let col = -1; col <= 8; col++) {
      const tint = Math.floor((Math.random() - 0.5) * 26);
      ctx.fillStyle = baseHex;
      ctx.fillRect(col * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
      ctx.fillStyle = tint > 0 ? `rgba(255,240,210,${tint / 220})` : `rgba(25,12,8,${-tint / 180})`;
      ctx.fillRect(col * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
    }
  }

  // Painted street-art splash backdrop
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = accentB;
  ctx.beginPath();
  ctx.ellipse(256, 128, 175, 58, -0.04, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 10;
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(tagText, 256, 128);
  ctx.fillStyle = accentA;
  ctx.fillText(tagText, 256, 128);
  ctx.restore();

  return finalizeTexture(c, 1, 1, true, true);
}

function makeChalkboardTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(1024, 512);
  ctx.fillStyle = '#184231';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle green slate vignette
  const vg = ctx.createRadialGradient(512, 256, 120, 512, 256, 560);
  vg.addColorStop(0, 'rgba(42,102,76,0.22)');
  vg.addColorStop(1, 'rgba(8,22,16,0.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 1024, 512);

  // Chalk dust eraser smudges
  for (let i = 0; i < 32; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 512;
    const r = 60 + Math.random() * 120;
    const g = ctx.createRadialGradient(x, y, 8, x, y, r);
    g.addColorStop(0, 'rgba(235, 245, 238, 0.09)');
    g.addColorStop(1, 'rgba(235, 245, 238, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(244, 248, 242, 0.78)';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('Algebra:  2x + 5 = 15', 56, 86);
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillText('Homework: Ch. 4 Q1-Q20', 56, 138);

  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(45, 132);
  ctx.lineTo(430, 118);
  ctx.moveTo(55, 116);
  ctx.lineTo(420, 144);
  ctx.stroke();

  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('NO HOMEWORK!!', 56, 230);

  ctx.fillStyle = '#ff9f9f';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('2 + 2 = 5  :D', 62, 315);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('BACKBENCHERS RULE!', 58, 410);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(760, 235, 96, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(722, 220, 26, 0, Math.PI * 2);
  ctx.arc(798, 220, 26, 0, Math.PI * 2);
  ctx.moveTo(748, 220);
  ctx.lineTo(772, 220);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(722, 220, 6, 0, Math.PI * 2);
  ctx.arc(798, 220, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(695, 275);
  ctx.quadraticCurveTo(730, 248, 760, 272);
  ctx.quadraticCurveTo(790, 248, 825, 275);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(695, 165);
  ctx.lineTo(718, 120);
  ctx.lineTo(742, 150);
  ctx.lineTo(765, 110);
  ctx.lineTo(788, 148);
  ctx.lineTo(816, 120);
  ctx.lineTo(826, 168);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 220, 120, 0.85)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let t = 0; t < Math.PI * 5; t += 0.16) {
    const sx = 540 + t * 14 + Math.cos(t * 2) * 18;
    const sy = 370 + Math.sin(t * 2.5) * 32;
    if (t === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();

  ctx.fillStyle = '#7ee7c6';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('MASTER JI', 680, 395);

  return finalizeTexture(c, 1, 1, true, true);
}

function makeSchoolSignTexture(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const [c, ctx] = createCanvas(1024, 256);
  const [ec, ectx] = createCanvas(1024, 256);
  ctx.fillStyle = '#142d52';
  ctx.fillRect(0, 0, 1024, 256);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 996, 228);
  ectx.strokeStyle = '#f59e0b';
  ectx.lineWidth = 10;
  ectx.strokeRect(14, 14, 996, 228);

  ctx.fillStyle = '#ffe57f';
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHANTI PUBLIC SCHOOL', 512, 108);
  ectx.fillStyle = '#ffd54f';
  ectx.font = 'bold 74px sans-serif';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';
  ectx.fillText('SHANTI PUBLIC SCHOOL', 512, 108);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '600 32px sans-serif';
  ctx.fillText('DISCIPLINE  •  KNOWLEDGE  •  NO RUNNING', 512, 182);

  return {
    map: finalizeTexture(c, 1, 1, true, true),
    emissive: finalizeTexture(ec, 1, 1, true, true),
  };
}

function makeBarrierStripesTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#ea580c';
  for (let x = -128; x < 640; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x - 16, 128);
    ctx.lineTo(x - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle grime edge wear
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.12)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(40,30,20,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, 512, 128);

  // Corner metal bolt dots
  ctx.fillStyle = '#334155';
  for (const bx of [18, 494]) {
    for (const by of [20, 108]) {
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finalizeTexture(c, 1, 1, true, true);
}

function makeGantryBannerTexture(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const [c, ctx] = createCanvas(512, 192);
  const [ec, ectx] = createCanvas(512, 192);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 512, 192);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 192);

  // Hazard border bands
  ctx.fillStyle = '#0f172a';
  for (let x = -64; x < 576; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 8, 38);
    ctx.lineTo(x - 24, 38);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, 154);
    ctx.lineTo(x + 32, 154);
    ctx.lineTo(x + 8, 192);
    ctx.lineTo(x - 24, 192);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 50px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('↓ SLIDE LOW ↓', 256, 98);

  ectx.fillStyle = '#f59e0b';
  ectx.fillRect(0, 42, 512, 108);
  ectx.fillStyle = '#000000';
  ectx.font = 'bold 50px sans-serif';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';
  ectx.fillText('↓ SLIDE LOW ↓', 256, 98);

  return {
    map: finalizeTexture(c, 1, 1, true, true),
    emissive: finalizeTexture(ec, 1, 1, true, true),
  };
}

function makeRampStripesTexture(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const [c, ctx] = createCanvas(256, 512);
  const [ec, ectx] = createCanvas(256, 512);

  ctx.fillStyle = '#2c3542';
  ctx.fillRect(0, 0, 256, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);

  // Textured diamond treads
  ctx.fillStyle = '#3b4656';
  for (let y = 0; y < 512; y += 24) {
    for (let x = 28; x < 228; x += 28) {
      ctx.fillRect(x, y, 14, 8);
    }
  }

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 24, 512);
  ctx.fillRect(232, 0, 24, 512);

  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ectx.strokeStyle = '#fbbf24';
  ectx.lineWidth = 18;
  ectx.lineCap = 'round';
  ectx.lineJoin = 'round';
  for (let y = 78; y < 512; y += 108) {
    for (const target of [ctx, ectx]) {
      target.beginPath();
      target.moveTo(54, y + 36);
      target.lineTo(128, y - 24);
      target.lineTo(202, y + 36);
      target.stroke();
    }
  }
  return {
    map: finalizeTexture(c, 1, 1, true, true),
    emissive: finalizeTexture(ec, 1, 1, true, true),
  };
}

function makeTruckRoofSet(): {
  truckRoofDeck: THREE.CanvasTexture;
  truckRoofBump: THREE.CanvasTexture;
} {
  const [c, ctx] = createCanvas(256, 512);
  const [bc, bctx] = createCanvas(256, 512);

  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 512);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, 256, 512);

  for (let x = 24; x < 232; x += 24) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, 0, 12, 512);
    bctx.fillStyle = '#dcdcdc';
    bctx.fillRect(x + 12, 0, 12, 512);
  }
  // Safety perimeter trim
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 16, 512);
  ctx.fillRect(240, 0, 16, 512);
  ctx.fillRect(16, 0, 224, 18);
  ctx.fillRect(16, 494, 224, 18);

  return {
    truckRoofDeck: finalizeTexture(c, 1, 2, true),
    truckRoofBump: finalizeTexture(bc, 1, 2, false),
  };
}

function makeBoostPadTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 512);
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 256, 512);

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#047857');
  grad.addColorStop(0.5, '#10b981');
  grad.addColorStop(1, '#047857');
  ctx.fillStyle = grad;
  ctx.fillRect(16, 0, 224, 512);

  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 30;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let y = 78; y < 512; y += 120) {
    ctx.beginPath();
    ctx.moveTo(52, y + 40);
    ctx.lineTo(128, y - 28);
    ctx.lineTo(204, y + 40);
    ctx.stroke();
  }
  return finalizeTexture(c, 1, 1, true, true);
}

function makeTruckArtTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 256);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 512, 256);

  // Ornate borders + corrugated slats
  ctx.fillStyle = '#9f1239';
  ctx.fillRect(0, 0, 512, 34);
  ctx.fillRect(0, 222, 512, 34);
  ctx.fillStyle = '#fde047';
  for (let x = 8; x < 512; x += 28) {
    ctx.beginPath();
    ctx.arc(x, 17, 6, 0, Math.PI * 2);
    ctx.arc(x, 239, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#0f766e';
  ctx.fillRect(16, 48, 480, 160);

  for (let x = 32; x < 480; x += 44) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, 48, 8, 160);
  }

  for (let x = 52; x < 480; x += 64) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(x, 128 - 20);
    ctx.lineTo(x + 20, 128);
    ctx.lineTo(x, 128 + 20);
    ctx.lineTo(x - 20, 128);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 7;
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText('HORN  OK  PLEASE', 256, 128);
  ctx.fillStyle = '#fffbeb';
  ctx.fillText('HORN  OK  PLEASE', 256, 128);

  return finalizeTexture(c, 1, 1, true, true);
}

function makeClassroomFloorTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#d9c6a5';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 128) {
    for (let x = 0; x < 512; x += 128) {
      ctx.fillStyle = (x / 128 + y / 128) % 2 === 0 ? '#e3d3b6' : '#cfb892';
      ctx.fillRect(x, y, 128, 128);
      ctx.strokeStyle = '#a89270';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, 128, 128);
    }
  }
  return finalizeTexture(c, 3, 3, true);
}

function makeClassroomWallTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#f8ecd4';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#5e9079';
  ctx.fillRect(0, 310, 512, 202);
  ctx.fillStyle = '#406a58';
  ctx.fillRect(0, 304, 512, 12);
  return finalizeTexture(c, 2, 1, true);
}

function makeShopFacadeTexture(
  wallHex: string,
  awningHex: string,
  glowHex: string,
  signText: string,
): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const [c, ctx] = createCanvas(256, 512);
  const [ec, ectx] = createCanvas(256, 512);

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 256, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);

  // Subtle plaster weathering
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(60,40,25,0.08)';
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 3, 3);
  }

  // Cornice & floor ledges
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 238, 256, 14);
  ctx.fillRect(0, 0, 256, 18);

  // Warm sunlit/lit upper apartment windows (soft selective bloom!)
  for (const wx of [32, 148]) {
    ctx.fillStyle = '#33536d';
    ctx.fillRect(wx, 68, 76, 102);
    // Warm golden inner curtain reflection
    const wg = ctx.createLinearGradient(wx, 68, wx, 170);
    wg.addColorStop(0, '#ffd89b');
    wg.addColorStop(1, '#314b63');
    ctx.fillStyle = wg;
    ctx.fillRect(wx + 4, 72, 68, 94);

    ectx.fillStyle = 'rgba(255, 200, 110, 0.35)';
    ectx.fillRect(wx + 6, 74, 64, 52);

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6;
    ctx.strokeRect(wx, 68, 76, 102);
    ctx.beginPath();
    ctx.moveTo(wx + 38, 68);
    ctx.lineTo(wx + 38, 170);
    ctx.moveTo(wx, 119);
    ctx.lineTo(wx + 76, 119);
    ctx.stroke();

    // Window AC unit / sill planter ledge
    ctx.fillStyle = '#d6d3d1';
    ctx.fillRect(wx - 4, 170, 84, 12);
  }

  // Illuminated shop signboard (glows gently with UnrealBloomPass!)
  ctx.fillStyle = '#111827';
  ctx.fillRect(14, 258, 228, 56);
  ctx.strokeStyle = awningHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 258, 228, 56);

  ctx.fillStyle = glowHex;
  ctx.font = 'bold 23px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(signText, 128, 287);

  ectx.strokeStyle = awningHex;
  ectx.lineWidth = 4;
  ectx.strokeRect(16, 260, 224, 52);
  ectx.fillStyle = glowHex;
  ectx.font = 'bold 23px sans-serif';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';
  ectx.fillText(signText, 128, 287);

  // Striped canvas awning
  for (let x = 14; x < 242; x += 28) {
    ctx.fillStyle = (x / 28) % 2 === 0 ? awningHex : '#e3d9c5';
    ctx.fillRect(x, 316, 28, 28);
  }

  // Corrugated metal rolling shutter
  ctx.fillStyle = '#526071';
  ctx.fillRect(28, 344, 200, 168);
  for (let y = 352; y < 512; y += 14) {
    ctx.fillStyle = '#3d4856';
    ctx.fillRect(28, y, 200, 4);
    ctx.fillStyle = '#6c7a8c';
    ctx.fillRect(28, y + 4, 200, 2);
  }

  return {
    map: finalizeTexture(c, 1, 1, true, true),
    emissive: finalizeTexture(ec, 1, 1, true, true),
  };
}

function makeRadialParticleTexture(kind: 'dust' | 'spark'): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, kind === 'spark' ? 2 : 4, 32, 32, 30);
  if (kind === 'spark') {
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,244,180,0.92)');
    g.addColorStop(0.65, 'rgba(255,200,70,0.3)');
    g.addColorStop(1, 'rgba(255,180,40,0)');
  } else {
    g.addColorStop(0, 'rgba(255,252,240,0.9)');
    g.addColorStop(0.45, 'rgba(235,224,202,0.52)');
    g.addColorStop(1, 'rgba(220,208,185,0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return finalizeTexture(c, 1, 1, true, true);
}

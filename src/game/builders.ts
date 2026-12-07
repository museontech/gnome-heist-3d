import * as THREE from 'three';
import { KnockProp, PlatformBox, SmackToolType, SolidCylinder } from './types';

function m(
  color: number,
  roughness = 0.62,
  metalness = 0.06,
  extra?: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    envMapIntensity: metalness > 0.45 ? 0.85 : 0.36,
    ...extra,
  });
}

function addShadows<T extends THREE.Object3D>(obj: T): T {
  obj.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return obj;
}

function shiftHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.min(255, parseInt(clean.slice(0, 2), 16) + delta));
  const g = Math.max(0, Math.min(255, parseInt(clean.slice(2, 4), 16) + delta));
  const b = Math.max(0, Math.min(255, parseInt(clean.slice(4, 6), 16) + delta));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Procedural Rich Wood Plank Texture + Roughness Map (respects baseHex per surface!)
 */
function createWoodPlankTextures(
  baseHex = '#9a714d',
  darkHex = '#6e4d31',
  plankRows = 8
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = 512;
  rc.height = 512;
  const rctx = rc.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#bcbcbc';
  rctx.fillRect(0, 0, 512, 512);

  const rowH = 512 / plankRows;
  const hues = [
    shiftHex(baseHex, 8),
    shiftHex(baseHex, -2),
    shiftHex(baseHex, -9),
    shiftHex(baseHex, 4),
    shiftHex(baseHex, -6),
    shiftHex(baseHex, 11),
  ];

  for (let row = 0; row < plankRows; row++) {
    const y = row * rowH;
    const offset = (row % 2) * 180 + ((row * 73) % 90);
    const cols = [offset - 512, offset, offset + 256, offset + 512];
    for (let ci = 0; ci < cols.length; ci++) {
      const x = cols[ci];
      ctx.fillStyle = hues[(row * 3 + ci) % hues.length];
      ctx.fillRect(x, y, 256, rowH - 2);

      // Subtle wood grain fibers
      ctx.strokeStyle = 'rgba(110, 68, 30, 0.11)';
      ctx.lineWidth = 1.2;
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        const gy = y + 6 + (g * (rowH - 12)) / 5;
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + 85, gy + ((row + g) % 2 ? 3 : -3), x + 170, gy - 2, x + 256, gy);
        ctx.stroke();
      }
      // Occasional wood knot
      if ((row + ci) % 3 === 0) {
        ctx.fillStyle = 'rgba(92, 54, 22, 0.16)';
        ctx.beginPath();
        ctx.ellipse(x + 90 + ((row * 31) % 80), y + rowH * 0.52, 10, 4.5, 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      // Plank vertical joint
      ctx.fillStyle = darkHex;
      ctx.fillRect(x, y, 2, rowH);
      rctx.fillStyle = '#e5e5e5';
      rctx.fillRect(x, y, 3, rowH);
    }
    // Plank horizontal groove
    ctx.fillStyle = darkHex;
    ctx.fillRect(0, y + rowH - 2, 512, 2.5);
    rctx.fillStyle = '#f0f0f0';
    rctx.fillRect(0, y + rowH - 2, 512, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, roughnessMap };
}

/**
 * Single-Mesh Woven Boho Center Rug Texture (Zero Z-Fighting!)
 */
function createWovenRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  // Muted oatmeal linen base (no overexposed glare!)
  ctx.fillStyle = '#dbd0bc';
  ctx.fillRect(0, 0, 512, 384);

  // Subtle woven fabric threads
  ctx.fillStyle = 'rgba(95, 70, 48, 0.08)';
  for (let y = 0; y < 384; y += 4) ctx.fillRect(0, y, 512, 1);
  for (let x = 0; x < 512; x += 6) ctx.fillRect(x, 0, 1, 384);

  // Dusty terracotta outer border
  ctx.strokeStyle = '#b45c44';
  ctx.lineWidth = 24;
  ctx.strokeRect(22, 22, 468, 340);

  // Deep sage-teal & muted ochre trim lines
  ctx.strokeStyle = '#365d58';
  ctx.lineWidth = 6;
  ctx.strokeRect(46, 46, 420, 292);
  ctx.strokeStyle = '#c49642';
  ctx.lineWidth = 3;
  ctx.strokeRect(58, 58, 396, 268);

  // Center diamond motifs
  const drawDiamond = (cx: number, cy: number, rx: number, ry: number, fill: string, stroke: string) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx + rx, cy);
    ctx.lineTo(cx, cy + ry);
    ctx.lineTo(cx - rx, cy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3;
    ctx.stroke();
  };
  drawDiamond(256, 192, 92, 62, '#e3d5be', '#b45c44');
  drawDiamond(256, 192, 54, 36, '#365d58', '#c49642');
  drawDiamond(256, 192, 22, 15, '#c49642', '#b45c44');
  for (const dx of [-135, 135]) {
    drawDiamond(256 + dx, 192, 34, 24, '#cfb693', '#365d58');
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Office Corkboard with Colorful Sticky Notes Texture
 */
function createCorkboardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c4915b';
  ctx.fillRect(0, 0, 512, 320);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(90,52,20,0.12)' : 'rgba(255,230,190,0.12)';
    ctx.fillRect((i * 83) % 512, (i * 59) % 320, 3, 3);
  }
  const notes = [
    { x: 34, y: 34, w: 120, h: 105, bg: '#fef08a', rot: -0.05, lines: ['BEWARE', 'TINY', 'GNOMES!'] },
    { x: 185, y: 42, w: 130, h: 100, bg: '#fbcfe8', rot: 0.04, lines: ['WHO ATE', 'MY DONUT', 'BOX?!'] },
    { x: 345, y: 30, w: 128, h: 110, bg: '#bae6fd', rot: -0.03, lines: ['Q4 GOALS:', '1. GUARD', 'TOASTER'] },
    { x: 64, y: 170, w: 140, h: 105, bg: '#bbf7d0', rot: 0.06, lines: ['CHECK', 'ROOMBA', 'BATTERY'] },
    { x: 255, y: 175, w: 175, h: 105, bg: '#fed7aa', rot: -0.04, lines: ['BOSS CHAIR', 'COST $5,000', 'DO NOT TOUCH'] },
  ];
  for (const n of notes) {
    ctx.save();
    ctx.translate(n.x + n.w / 2, n.y + n.h / 2);
    ctx.rotate(n.rot);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(-n.w / 2 + 4, -n.h / 2 + 5, n.w, n.h);
    ctx.fillStyle = n.bg;
    ctx.fillRect(-n.w / 2, -n.h / 2, n.w, n.h);
    // Red thumbtack
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, -n.h / 2 + 12, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    n.lines.forEach((ln, idx) => ctx.fillText(ln, 0, -14 + idx * 24));
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Cozy Stylized Wall Art Texture
 */
function createWallArtTexture(variant: 0 | 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  if (variant === 0) {
    const g = ctx.createLinearGradient(0, 0, 0, 320);
    g.addColorStop(0, '#ffd6a5');
    g.addColorStop(0.55, '#ffadad');
    g.addColorStop(1, '#3d5a80');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 320);
    // Golden sun
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(128, 128, 48, 0, Math.PI * 2);
    ctx.fill();
    // Stylized hills
    ctx.fillStyle = '#264653';
    ctx.beginPath();
    ctx.moveTo(0, 240);
    ctx.quadraticCurveTo(80, 175, 165, 225);
    ctx.quadraticCurveTo(215, 250, 256, 200);
    ctx.lineTo(256, 320);
    ctx.lineTo(0, 320);
    ctx.fill();
  } else {
    ctx.fillStyle = '#edf6f9';
    ctx.fillRect(0, 0, 256, 320);
    // Cute botanical monstera poster
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath();
    ctx.ellipse(128, 145, 62, 84, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#edf6f9';
    ctx.lineWidth = 7;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(128, 145 + i * 24);
      ctx.lineTo(128 + (i % 2 ? 60 : -60), 130 + i * 26);
      ctx.stroke();
    }
    ctx.fillStyle = '#e76f51';
    ctx.fillRect(92, 232, 72, 54);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sunlit Window Sky + Fluffy Clouds Texture
 */
function createWindowSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 320);
  g.addColorStop(0, '#5ec5f7');
  g.addColorStop(0.65, '#a8e6ff');
  g.addColorStop(1, '#fff3d6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 320);
  // Warm sun glow
  const sg = ctx.createRadialGradient(390, 75, 10, 390, 75, 110);
  sg.addColorStop(0, 'rgba(255,250,210,0.95)');
  sg.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(260, 0, 252, 220);
  // Fluffy clouds
  const cloud = (cx: number, cy: number, s: number) => {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [ox, oy, r] of [
      [-28, 6, 22],
      [0, -4, 30],
      [30, 6, 22],
      [0, 12, 26],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  cloud(120, 95, 1.15);
  cloud(310, 150, 0.9);
  cloud(435, 220, 0.8);
  // Distant pastel skyline silhouettes
  ctx.fillStyle = 'rgba(130, 175, 200, 0.45)';
  ctx.fillRect(20, 245, 65, 75);
  ctx.fillRect(95, 220, 55, 100);
  ctx.fillRect(165, 260, 75, 60);
  ctx.fillRect(360, 235, 68, 85);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-Detail Stylized Garden Gnome Burglar
 * (Sculpted multi-puff beard, rosy cheeks, cuffs, backpack, curled hat w/ pom-pom)
 */
export function buildGnomeMesh(hatColor = 0xe63946, tunicColor = 0x2a6f97): THREE.Group {
  const g = new THREE.Group();

  // Articulated Hip-Pivoted Trouser Legs + Leather Boots (real striding legs!)
  const makeLeg = (sx: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(sx, 0.28, 0);
    const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.078, 0.16, 12), m(0x283244, 0.72));
    pant.position.y = -0.08;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.088, 0.06, 12), m(0x5c3c24, 0.65));
    cuff.position.y = -0.17;
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.11, 6, 10), m(0x3a2417, 0.6));
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.22, 0.045);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.25), m(0x1f140d, 0.82));
    sole.position.set(0, -0.265, 0.045);
    legPivot.add(pant, cuff, boot, sole);
    return legPivot;
  };
  const leftLegPivot = makeLeg(-0.125);
  const rightLegPivot = makeLeg(0.125);
  g.add(leftLegPivot, rightLegPivot);

  // Chubby Tunic Body + Collar + Hem Trim
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.28, 0.4, 18), m(tunicColor, 0.64));
  body.position.y = 0.44;
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.276, 0.026, 8, 18), m(0xe6dfd3, 0.78));
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.25;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.034, 8, 16), m(0xe6dfd3, 0.75));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.64;
  g.add(body, hem, collar);

  // Leather Belt + Shiny Brass Buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.27, 0.08, 18), m(0x231f20, 0.48));
  belt.position.y = 0.37;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.06), m(0xdca832, 0.25, 0.8));
  buckle.position.set(0, 0.37, 0.255);
  const buckleHole = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.048, 0.068), m(0x231f20, 0.5));
  buckleHole.position.set(0, 0.37, 0.258);
  g.add(belt, buckle, buckleHole);

  // Cute Little Brown Burglar Loot Satchel on Back
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.16), m(0x7c4d2b, 0.72));
  pack.position.set(0, 0.46, -0.25);
  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.09, 0.175), m(0x5e381d, 0.68));
  packFlap.position.set(0, 0.55, -0.25);
  const packClasp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), m(0xdca832, 0.25, 0.8));
  packClasp.position.set(0, 0.51, -0.34);
  g.add(pack, packFlap, packClasp);

  // Articulated Shoulder-Pivoted Arms + Cuffs + Mitten Hands (natural full arm swing!)
  const makeArm = (sx: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(sx, 0.58, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.22, 8, 12), m(tunicColor, 0.64));
    arm.position.y = -0.12;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.045, 12), m(0xe6dfd3, 0.78));
    cuff.position.y = -0.22;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), m(0xebb896, 0.58));
    hand.position.y = -0.27;
    armPivot.add(arm, cuff, hand);
    // Natural gentle outward arm hang
    armPivot.rotation.z = sx > 0 ? 0.12 : -0.12;
    return armPivot;
  };
  const leftArmPivot = makeArm(-0.28);
  const rightArmPivot = makeArm(0.28);
  g.add(leftArmPivot, rightArmPivot);

  // Sculpted Head + Ears + Rosy Cheeks
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.225, 18, 16), m(0xebb896, 0.6));
  head.position.y = 0.78;
  g.add(head);
  for (const sx of [-0.21, 0.21]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m(0xe3ab88, 0.62));
    ear.position.set(sx, 0.78, 0.01);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), m(0xd97589, 0.62));
    cheek.scale.set(1.1, 0.7, 0.45);
    cheek.position.set(sx * 0.62, 0.74, 0.195);
    g.add(ear, cheek);
  }

  // Sculpted Multi-Tuft Fluffy Warm-Ivory Beard + Mustache!
  const beardMat = m(0xe8e2d8, 0.88);
  const beardCore = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.34, 14), beardMat);
  beardCore.rotation.x = Math.PI;
  beardCore.position.set(0, 0.59, 0.13);
  const beardPuffL = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), beardMat);
  beardPuffL.position.set(-0.11, 0.67, 0.16);
  const beardPuffR = beardPuffL.clone();
  beardPuffR.position.x = 0.11;
  const stacheL = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.09, 6, 8), beardMat);
  stacheL.rotation.z = 1.25;
  stacheL.position.set(-0.07, 0.715, 0.22);
  const stacheR = stacheL.clone();
  stacheR.position.x = 0.07;
  stacheR.rotation.z = -1.25;
  g.add(beardCore, beardPuffL, beardPuffR, stacheL, stacheR);

  // Big Shiny Round Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), m(0xde877e, 0.48));
  nose.position.set(0, 0.77, 0.235);
  g.add(nose);

  // Rounded Domino Burglar Mask + Glossy Expressive Eyes
  const mask = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.23, 6, 12), m(0x181a20, 0.52));
  mask.rotation.z = Math.PI / 2;
  mask.position.set(0, 0.835, 0.185);
  g.add(mask);
  for (const ex of [-0.078, 0.078]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), m(0xf4f4f0, 0.2));
    eye.position.set(ex, 0.835, 0.225);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), m(0x0f172a, 0.1));
    pupil.position.set(ex, 0.835, 0.252);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(ex + 0.01, 0.848, 0.264);
    g.add(eye, pupil, glint);
  }

  // Tall Whimsical Pointy Gnome Hat with Rim & Warm Pom-Pom!
  const hatPivot = new THREE.Group();
  hatPivot.position.set(0, 0.92, 0);
  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 10, 20), m(hatColor, 0.65));
  hatBrim.rotation.x = Math.PI / 2;
  const hatLower = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.54, 18), m(hatColor, 0.62));
  hatLower.position.set(0.02, 0.25, -0.02);
  hatLower.rotation.z = 0.09;
  hatLower.rotation.x = -0.07;
  const hatTip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 12), m(hatColor, 0.62));
  hatTip.position.set(-0.04, 0.53, -0.08);
  hatTip.rotation.z = 0.45;
  hatTip.rotation.x = -0.25;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), m(0xeae4da, 0.9));
  pom.position.set(-0.1, 0.6, -0.11);
  hatPivot.add(hatBrim, hatLower, hatTip, pom);
  g.add(hatPivot);

  g.userData = { leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, hatPivot };
  return addShadows(g);
}

/**
 * Giant Human Office & Cozy Living Room (26m x 22m)
 * Returns airtight solidBoxes & solidCylinders to eliminate clipping!
 */
export function buildGiantRoom(scene: THREE.Scene): {
  platforms: PlatformBox[];
  solidBoxes: PlatformBox[];
  solidCylinders: SolidCylinder[];
  knockProps: KnockProp[];
  portalPos: THREE.Vector3;
  portalRing: THREE.Mesh;
  portalGlow: THREE.Mesh;
  roomba: THREE.Group;
  roombaBrushes: THREE.Object3D[];
  bouncePads: Array<{ pos: THREE.Vector3; radius: number; power: number; mesh: THREE.Object3D }>;
  fanPos: THREE.Vector3;
  fanBlades: THREE.Group;
  clockMinuteHand: THREE.Object3D;
  clockHourHand: THREE.Object3D;
  monitorPos: THREE.Vector3;
  setMonitorPanic: (panic: boolean) => void;
} {
  const platforms: PlatformBox[] = [];
  const solidBoxes: PlatformBox[] = [];
  const solidCylinders: SolidCylinder[] = [];
  const knockProps: KnockProp[] = [];
  const bouncePads: Array<{ pos: THREE.Vector3; radius: number; power: number; mesh: THREE.Object3D }> = [];
  const room = new THREE.Group();

  // ===== FLOOR: Rich Warm Honey-Oak Planks w/ Roughness Map =====
  const wood = createWoodPlankTextures('#9e744e', '#765234', 8);
  wood.map.repeat.set(5, 5);
  wood.roughnessMap.repeat.set(5, 5);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 24),
    new THREE.MeshStandardMaterial({
      map: wood.map,
      roughnessMap: wood.roughnessMap,
      roughness: 0.78,
      metalness: 0.03,
      envMapIntensity: 0.25,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  // ===== SINGLE-MESH WOVEN BOHO RUG (Zero Z-Fighting!) =====
  const rugTex = createWovenRugTexture();
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 0.04, 7.2),
    new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.18 })
  );
  rug.position.set(0.5, 0.02, 1.5);
  rug.receiveShadow = true;
  room.add(rug);
  // Stitched fringe tassels on left & right ends
  const fringeMat = m(0xd3c4ab, 0.96);
  for (let i = -14; i <= 14; i++) {
    for (const side of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.018, 0.07), fringeMat);
      t.position.set(0.5 + side * 5.42, 0.012, 1.5 + i * 0.24);
      room.add(t);
    }
  }

  // ===== WALLS WITH MUTED SAGE WAINSCOTING, CHAIR RAIL & BASEBOARDS =====
  const upperWallMat = m(0xdcd3c5, 0.92);
  const wainscotMat = m(0xb4c0b5, 0.88);
  const trimMat = m(0xe3dcd0, 0.76);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 12.5, 0.6), upperWallMat);
  backWall.position.set(0, 6.25, -11.8);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12.5, 24), upperWallMat);
  leftWall.position.set(-13.8, 6.25, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12.5, 24), upperWallMat);
  rightWall.position.set(13.8, 6.25, 0);
  room.add(backWall, leftWall, rightWall);

  // Lower wainscoting bands (clearly offset inside wall surface so zero z-fighting)
  const wsBack = new THREE.Mesh(new THREE.BoxGeometry(27.0, 3.2, 0.1), wainscotMat);
  wsBack.position.set(0, 1.6, -11.45);
  const wsLeft = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.2, 23.4), wainscotMat);
  wsLeft.position.set(-13.45, 1.6, 0);
  const wsRight = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.2, 23.4), wainscotMat);
  wsRight.position.set(13.45, 1.6, 0);
  // Chair rails + baseboards
  const railBack = new THREE.Mesh(new THREE.BoxGeometry(27.2, 0.18, 0.22), trimMat);
  railBack.position.set(0, 3.22, -11.4);
  const railLeft = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 23.6), trimMat);
  railLeft.position.set(-13.4, 3.22, 0);
  const railRight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 23.6), trimMat);
  railRight.position.set(13.4, 3.22, 0);

  const bbBack = new THREE.Mesh(new THREE.BoxGeometry(27.2, 0.62, 0.24), trimMat);
  bbBack.position.set(0, 0.31, -11.38);
  const bbLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 23.6), trimMat);
  bbLeft.position.set(-13.38, 0.31, 0);
  const bbRight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 23.6), trimMat);
  bbRight.position.set(13.38, 0.31, 0);
  room.add(wsBack, wsLeft, wsRight, railBack, railLeft, railRight, bbBack, bbLeft, bbRight);

  // ===== GIANT SUNLIT WINDOW + CURTAINS + VOLUMETRIC SUNBEAMS =====
  const winX = 1.6;
  const winY = 6.7;
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(8.6, 5.4, 0.28), trimMat);
  winFrame.position.set(winX, winY, -11.38);
  const winSill = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.24, 0.65), trimMat);
  winSill.position.set(winX, winY - 2.72, -11.18);
  const winSky = new THREE.Mesh(
    new THREE.PlaneGeometry(7.9, 4.7),
    new THREE.MeshBasicMaterial({ map: createWindowSkyTexture() })
  );
  winSky.position.set(winX, winY, -11.21);
  const winCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.9, 0.34), trimMat);
  winCrossV.position.set(winX, winY, -11.28);
  const winCrossH = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.2, 0.34), trimMat);
  winCrossH.position.set(winX, winY, -11.28);

  // Curtain rod + terracotta drapes
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 10.6, 12), m(0x3a2e28, 0.35, 0.6));
  rod.rotation.z = Math.PI / 2;
  rod.position.set(winX, winY + 2.95, -11.02);
  const curtainMat = m(0xe07a5f, 0.88);
  for (const side of [-1, 1]) {
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 6.2, 12), curtainMat);
    drape.scale.set(1.1, 1, 0.45);
    drape.position.set(winX + side * 4.55, winY - 0.15, -11.0);
    room.add(drape);
  }
  room.add(winFrame, winSill, winSky, winCrossV, winCrossH, rod);

  // Subtle translucent golden sunlight shafts angled from window into room
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe8b5,
    transparent: true,
    opacity: 0.045,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (const bx of [-1.2, 2.8]) {
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 12.5), beamMat);
    shaft.position.set(winX + bx, 4.2, -6.2);
    shaft.rotation.set(-0.55, -0.2, 0.08);
    room.add(shaft);
  }

  // ===== WALL DECOR: OFFICE CORKBOARD, FRAMED PAINTINGS & LIVE 3D WALL CLOCK =====
  // Corkboard (Back-Left above desk)
  const corkFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.8, 0.16), m(0x7f4f24, 0.6));
  corkFrame.position.set(-7.6, 6.4, -11.42);
  const corkFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.0, 2.4),
    new THREE.MeshStandardMaterial({ map: createCorkboardTexture(), roughness: 0.9 })
  );
  corkFace.position.set(-7.6, 6.4, -11.32);
  room.add(corkFrame, corkFace);

  // 2 Framed Paintings on Right Wall (above Sofa)
  for (let i = 0; i < 2; i++) {
    const fz = -1.2 + i * 4.2;
    const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.9, 2.3), m(0x5c3d2e, 0.55));
    pFrame.position.set(13.42, 6.1, fz);
    const pCanvas = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 2.55),
      new THREE.MeshStandardMaterial({ map: createWallArtTexture(i as 0 | 1), roughness: 0.75 })
    );
    pCanvas.rotation.y = -Math.PI / 2;
    pCanvas.position.set(13.32, 6.1, fz);
    room.add(pFrame, pCanvas);
  }

  // Live 3D Wall Clock on Left Wall
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-13.38, 6.6, -2.5);
  clockGroup.rotation.y = Math.PI / 2;
  const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.18, 28), m(0x2b2d42, 0.35, 0.5));
  clockRim.rotation.x = Math.PI / 2;
  const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.2, 28), m(0xffffff, 0.4));
  clockFace.rotation.x = Math.PI / 2;
  clockGroup.add(clockRim, clockFace);
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.04), m(0x1e293b, 0.5));
    tick.position.set(Math.sin(a) * 0.74, Math.cos(a) * 0.74, 0.11);
    tick.rotation.z = -a;
    clockGroup.add(tick);
  }
  const clockMinuteHand = new THREE.Group();
  clockMinuteHand.position.z = 0.13;
  const minBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.66, 0.03), m(0xe63946, 0.3));
  minBar.position.y = 0.28;
  clockMinuteHand.add(minBar);

  const clockHourHand = new THREE.Group();
  clockHourHand.position.z = 0.12;
  const hrBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.03), m(0x1e293b, 0.3));
  hrBar.position.y = 0.18;
  clockHourHand.add(hrBar);

  const clockPin = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), m(0xffd166, 0.2, 0.8));
  clockPin.position.z = 0.14;
  clockGroup.add(clockMinuteHand, clockHourHand, clockPin);
  room.add(clockGroup);

  // ===== 1. UPGRADED GIANT COWORKER OFFICE DESK (Back Center-Left) =====
  const deskX = -2.2;
  const deskZ = -7.6;
  const deskW = 10.6;
  const deskD = 4.6;
  const deskTopY = 2.6;

  const deskWood = createWoodPlankTextures('#a9815a', '#7c5938', 4);
  deskWood.map.repeat.set(2, 1);
  const deskTop = new THREE.Mesh(
    new THREE.BoxGeometry(deskW, 0.34, deskD),
    new THREE.MeshStandardMaterial({ map: deskWood.map, roughness: 0.58, metalness: 0.04, envMapIntensity: 0.3 })
  );
  deskTop.position.set(deskX, deskTopY - 0.17, deskZ);
  // Subtle dark trim strip along front bevel
  const deskEdge = new THREE.Mesh(new THREE.BoxGeometry(deskW + 0.04, 0.08, 0.08), m(0x4a3220, 0.5));
  deskEdge.position.set(deskX, deskTopY - 0.32, deskZ + deskD / 2);
  room.add(deskTop, deskEdge);

  // Right-side solid Drawer Pedestal under the desk
  const pedW = 2.1;
  const pedH = deskTopY - 0.36;
  const pedD = 3.8;
  const pedX = deskX + 4.0;
  const pedZ = deskZ - 0.1;
  const ped = new THREE.Mesh(new THREE.BoxGeometry(pedW, pedH, pedD), m(0x2d323e, 0.48, 0.25));
  ped.position.set(pedX, pedH / 2, pedZ);
  room.add(ped);
  for (let di = 0; di < 3; di++) {
    const face = new THREE.Mesh(new THREE.BoxGeometry(pedW - 0.18, 0.62, 0.06), m(0x3a404f, 0.45, 0.25));
    face.position.set(pedX, 0.4 + di * 0.72, pedZ + pedD / 2 + 0.02);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.1), m(0xffd166, 0.25, 0.8));
    pull.position.set(pedX, 0.45 + di * 0.72, pedZ + pedD / 2 + 0.07);
    room.add(face, pull);
  }
  solidBoxes.push({
    minX: pedX - pedW / 2,
    maxX: pedX + pedW / 2,
    minZ: pedZ - pedD / 2,
    maxZ: pedZ + pedD / 2,
    minY: 0,
    topY: pedH,
    solid: true,
    label: 'Desk Drawer Pedestal',
  });

  // Left-side sleek brushed metal A-frame legs (with solid cylinders!)
  for (const lz of [-1.85, 1.85]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, deskTopY - 0.34, 12), m(0x323743, 0.35, 0.65));
    leg.position.set(deskX - 4.7, (deskTopY - 0.34) / 2, deskZ + lz);
    room.add(leg);
    solidCylinders.push({
      x: deskX - 4.7,
      z: deskZ + lz,
      radius: 0.22,
      minY: 0,
      topY: deskTopY - 0.34,
      label: 'Desk Leg',
    });
  }
  // Desk mat + gaming mouse (decorative flat on desk)
  const deskMat = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.025, 2.3), m(0x1f2430, 0.9));
  deskMat.position.set(deskX - 1.3, deskTopY + 0.013, deskZ + 0.55);
  const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.24, 6, 12), m(0x2b2f3a, 0.35, 0.2));
  mouse.rotation.x = Math.PI / 2;
  mouse.position.set(deskX + 0.85, deskTopY + 0.1, deskZ + 0.85);
  room.add(deskMat, mouse);

  platforms.push({
    minX: deskX - deskW / 2,
    maxX: deskX + deskW / 2,
    minZ: deskZ - deskD / 2,
    maxZ: deskZ + deskD / 2,
    minY: deskTopY - 0.35,
    topY: deskTopY,
    label: 'Coworker Desk',
  });

  // Giant Ultrawide Monitor on Desk + Sticky Notes + Solid Collision Box
  const monCanvas = document.createElement('canvas');
  monCanvas.width = 512;
  monCanvas.height = 256;
  const mctx = monCanvas.getContext('2d')!;
  const monTex = new THREE.CanvasTexture(monCanvas);
  monTex.colorSpace = THREE.SRGBColorSpace;

  const drawMonitorScreen = (panic: boolean) => {
    if (!panic) {
      mctx.fillStyle = '#1e293b';
      mctx.fillRect(0, 0, 512, 256);
      mctx.fillStyle = '#38bdf8';
      mctx.fillRect(0, 0, 512, 34);
      mctx.fillStyle = '#0f172a';
      mctx.font = 'bold 18px sans-serif';
      mctx.fillText('Q4_DEFINITELY_NOT_BEING_ROBBED.XLSX', 16, 23);
      for (let r = 0; r < 6; r++) {
        mctx.fillStyle = r % 2 === 0 ? '#334155' : '#263345';
        mctx.fillRect(18, 48 + r * 30, 476, 22);
        mctx.fillStyle = '#4ade80';
        mctx.fillRect(28, 53 + r * 30, 60 + ((r * 47) % 140), 12);
      }
    } else {
      mctx.fillStyle = '#7f1d1d';
      mctx.fillRect(0, 0, 512, 256);
      mctx.fillStyle = '#ef4444';
      mctx.fillRect(0, 0, 512, 48);
      mctx.fillStyle = '#fef08a';
      mctx.font = '900 28px sans-serif';
      mctx.textAlign = 'center';
      mctx.fillText('BOSS ALERT!! 2X CASH FRENZY!!', 256, 34);
      mctx.fillStyle = '#ffffff';
      mctx.font = '900 34px sans-serif';
      mctx.fillText('WHO STOLE MY TOASTER?!', 256, 130);
      mctx.fillStyle = '#fde047';
      mctx.font = 'bold 22px sans-serif';
      mctx.fillText('YEET EVERYTHING INTO THE GNOME HOLE!', 256, 195);
      mctx.textAlign = 'left';
    }
    monTex.needsUpdate = true;
  };
  drawMonitorScreen(false);

  const monitorPos = new THREE.Vector3(deskX - 1.5, deskTopY + 1.8, deskZ - 1.25);
  const monStand = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.0), m(0x2d3138, 0.35, 0.6));
  monStand.position.set(deskX - 1.5, deskTopY + 0.07, deskZ - 1.35);
  const monNeck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.24), m(0x2d3138, 0.35, 0.6));
  monNeck.position.set(deskX - 1.5, deskTopY + 0.65, deskZ - 1.48);
  const monFrame = new THREE.Mesh(new THREE.BoxGeometry(4.7, 2.55, 0.22), m(0x181b22, 0.3, 0.5));
  monFrame.position.set(deskX - 1.5, deskTopY + 2.02, deskZ - 1.38);
  const monScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(4.36, 2.22),
    new THREE.MeshBasicMaterial({ map: monTex })
  );
  monScreen.position.set(deskX - 1.5, deskTopY + 2.02, deskZ - 1.25);
  // Cute yellow sticky note stuck to bottom-right corner of monitor bezel
  const monSticky = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.02), m(0xfef08a, 0.85));
  monSticky.position.set(deskX + 0.65, deskTopY + 0.92, deskZ - 1.24);
  monSticky.rotation.z = 0.08;
  room.add(monStand, monNeck, monFrame, monScreen, monSticky);
  solidBoxes.push({
    minX: deskX - 3.85,
    maxX: deskX + 0.85,
    minZ: deskZ - 1.65,
    maxZ: deskZ - 1.05,
    minY: deskTopY,
    topY: deskTopY + 3.35,
    solid: true,
    label: 'Boss Monitor',
  });

  // Articulated Warm Desk Lamp w/ Emissive Bulb
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 0.16, 18), m(0xffb703, 0.25, 0.55));
  lampBase.position.set(deskX + 3.9, deskTopY + 0.08, deskZ - 1.2);
  const lampLower = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.45, 10), m(0x334155, 0.35, 0.6));
  lampLower.position.set(deskX + 4.05, deskTopY + 0.78, deskZ - 1.2);
  lampLower.rotation.z = -0.18;
  const lampJoint = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), m(0xffb703, 0.25, 0.65));
  lampJoint.position.set(deskX + 4.18, deskTopY + 1.48, deskZ - 1.2);
  const lampUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.35, 10), m(0x334155, 0.35, 0.6));
  lampUpper.position.set(deskX + 3.72, deskTopY + 1.98, deskZ - 1.2);
  lampUpper.rotation.z = 0.68;
  const lampHead = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.78, 18), m(0xfb8500, 0.3, 0.35));
  lampHead.position.set(deskX + 3.22, deskTopY + 2.34, deskZ - 1.2);
  lampHead.rotation.z = 0.58;
  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
  );
  lampBulb.position.set(deskX + 3.06, deskTopY + 2.15, deskZ - 1.2);
  room.add(lampBase, lampLower, lampJoint, lampUpper, lampHead, lampBulb);
  solidCylinders.push({
    x: deskX + 3.9,
    z: deskZ - 1.2,
    radius: 0.65,
    minY: deskTopY,
    topY: deskTopY + 2.4,
    label: 'Desk Lamp',
  });

  // ===== ZERO-OVERLAP CLIMBABLE GIANT BOOK STAIRCASE =====
  // Strictly separated Z intervals so NO faces overlap or z-fight!
  const stepSpecs = [
    { x: deskX + 1.6, z: -2.4, w: 2.3, d: 1.45, h: 0.72, col: 0x3b637d, spine: 0xcfa44a },
    { x: deskX + 1.6, z: -3.9, w: 2.25, d: 1.45, h: 1.44, col: 0xa63a3a, spine: 0xd9c27a },
    { x: deskX + 1.6, z: -5.4, w: 2.2, d: 1.4, h: 2.08, col: 0x2f756b, spine: 0xcfa44a },
  ];
  for (const s of stepSpecs) {
    // Build stack of distinct non-overlapping vintage hardcover books!
    const count = Math.max(2, Math.round(s.h / 0.36));
    const bh = s.h / count;
    const palette = [s.col, 0x3a526e, 0xb35b42, 0x2f6d63, 0x624d6e];
    for (let bi = 0; bi < count; bi++) {
      const bc = bi === count - 1 ? s.col : palette[(bi + Math.round(s.h * 3)) % palette.length];
      const by = bi * bh + bh / 2;
      const bw = s.w - (bi % 2) * 0.08;
      const bd = s.d - (bi % 2) * 0.06;
      const cover = new THREE.Mesh(new THREE.BoxGeometry(bw, bh - 0.012, bd), m(bc, 0.76));
      cover.position.set(s.x, by, s.z);
      // Cream page block slightly inset on right/front, cleanly outside cover depth
      const pages = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.16, bh - 0.07, bd + 0.015), m(0xe3d7be, 0.92));
      pages.position.set(s.x + 0.06, by, s.z);
      // Gold embossed spine band on left side
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.05, bh * 0.55, bd * 0.72), m(s.spine, 0.25, 0.75));
      band.position.set(s.x - bw / 2 - 0.01, by, s.z);
      room.add(cover, pages, band);
    }
    const box: PlatformBox = {
      minX: s.x - s.w / 2,
      maxX: s.x + s.w / 2,
      minZ: s.z - s.d / 2,
      maxZ: s.z + s.d / 2,
      minY: 0,
      topY: s.h,
      solid: true,
      label: 'Book Step',
    };
    platforms.push(box);
    solidBoxes.push(box);
  }

  // ===== 2. UPGRADED OVERSIZED COFFEE TABLE (Center of Rug) =====
  const ctX = 0.8;
  const ctZ = 1.6;
  const ctTopY = 1.35;
  const ctWood = createWoodPlankTextures('#744b2b', '#4f311a', 3);
  const ctTop = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 0.24, 3.1),
    new THREE.MeshStandardMaterial({ map: ctWood.map, roughness: 0.54, metalness: 0.05, envMapIntensity: 0.32 })
  );
  ctTop.position.set(ctX, ctTopY - 0.12, ctZ);
  // Lower slatted shelf bar connecting table legs
  const ctApron = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.12, 2.6), m(0x6f421d, 0.55));
  ctApron.position.set(ctX, ctTopY - 0.28, ctZ);
  room.add(ctTop, ctApron);
  for (const lx of [-2.2, 2.2]) {
    for (const lz of [-1.2, 1.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.1, ctTopY - 0.24, 12), m(0x6b3e19, 0.5));
      leg.position.set(ctX + lx, (ctTopY - 0.24) / 2, ctZ + lz);
      const footCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.105, 0.16, 12), m(0xffd166, 0.25, 0.8));
      footCap.position.set(ctX + lx, 0.08, ctZ + lz);
      room.add(leg, footCap);
      solidCylinders.push({
        x: ctX + lx,
        z: ctZ + lz,
        radius: 0.18,
        minY: 0,
        topY: ctTopY - 0.24,
        label: 'Coffee Table Leg',
      });
    }
  }
  platforms.push({
    minX: ctX - 2.6,
    maxX: ctX + 2.6,
    minZ: ctZ - 1.55,
    maxZ: ctZ + 1.55,
    minY: ctTopY - 0.26,
    topY: ctTopY,
    label: 'Coffee Table',
  });

  // Detailed Tufted Wooden Footstool next to Coffee Table
  const stoolX = ctX - 3.35;
  const stoolZ = ctZ;
  const stoolBase = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.42, 20), m(0xb38249, 0.68));
  stoolBase.position.set(stoolX, 0.24, stoolZ);
  const stoolCushion = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.86, 0.28, 20), m(0xcba04b, 0.88));
  stoolCushion.position.set(stoolX, 0.56, stoolZ);
  const stoolButton = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), m(0xa6651d, 0.65));
  stoolButton.scale.set(1, 0.45, 1);
  stoolButton.position.set(stoolX, 0.71, stoolZ);
  room.add(stoolBase, stoolCushion, stoolButton);
  platforms.push({
    minX: stoolX - 0.88,
    maxX: stoolX + 0.88,
    minZ: stoolZ - 0.88,
    maxZ: stoolZ + 0.88,
    minY: 0,
    topY: 0.7,
    label: 'Footstool',
  });
  solidCylinders.push({ x: stoolX, z: stoolZ, radius: 0.88, minY: 0, topY: 0.68, label: 'Footstool' });

  // ===== 3. UPGRADED PLUSH OVERSIZED SOFA (Right Side) =====
  const sofaX = 9.4;
  const sofaZ = 1.2;
  const sofaFrame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.76, 8.2), m(0x2f4868, 0.82));
  sofaFrame.position.set(sofaX, 0.52, sofaZ);
  // 3 distinct tufted seat cushions
  for (let ci = -1; ci <= 1; ci++) {
    const sc = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.52, 2.38), m(0x3f608a, 0.88));
    sc.position.set(sofaX - 0.2, 1.16, sofaZ + ci * 2.48);
    room.add(sc);
  }
  // Tall padded backrest + armrests + walnut feet
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.75, 8.2), m(0x28364a, 0.85));
  sofaBack.position.set(sofaX + 1.42, 2.0, sofaZ);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.65, 0.68), m(0x2f4868, 0.85));
    arm.position.set(sofaX, 1.12, sofaZ + side * 4.02);
    const armRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 3.8, 14), m(0x3f608a, 0.85));
    armRoll.rotation.z = Math.PI / 2;
    armRoll.position.set(sofaX, 1.95, sofaZ + side * 4.02);
    room.add(arm, armRoll);
    for (const fx of [-1.5, 1.5]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.09, 0.22, 10), m(0x4a2e1b, 0.55));
      foot.position.set(sofaX + fx, 0.11, sofaZ + side * 3.8);
      room.add(foot);
    }
  }
  // Cozy throw blanket draped on one end + plump cushions
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 1.6), m(0xc47a46, 0.94));
  blanket.position.set(sofaX - 0.85, 1.45, sofaZ - 2.6);
  const blanketDrop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 1.55), m(0xc47a46, 0.94));
  blanketDrop.position.set(sofaX - 1.88, 1.0, sofaZ - 2.6);
  const cushion1 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), m(0xbe5b42, 0.9));
  cushion1.scale.set(0.42, 0.68, 0.96);
  cushion1.position.set(sofaX + 0.55, 1.72, sofaZ - 2.35);
  cushion1.rotation.z = 0.24;
  const cushion2 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), m(0xcba34a, 0.9));
  cushion2.scale.set(0.42, 0.68, 0.96);
  cushion2.position.set(sofaX + 0.55, 1.72, sofaZ + 2.35);
  cushion2.rotation.z = 0.24;
  room.add(sofaFrame, sofaBack, blanket, blanketDrop, cushion1, cushion2);

  const sofaSeatBox: PlatformBox = {
    minX: sofaX - 1.9,
    maxX: sofaX + 1.9,
    minZ: sofaZ - 4.35,
    maxZ: sofaZ + 4.35,
    minY: 0,
    topY: 1.44,
    solid: true,
    label: 'Giant Sofa',
  };
  platforms.push(sofaSeatBox);
  solidBoxes.push(sofaSeatBox);
  // Solid backrest wall so gnomes standing on sofa don't clip through backrest!
  solidBoxes.push({
    minX: sofaX + 0.82,
    maxX: sofaX + 2.05,
    minZ: sofaZ - 4.35,
    maxZ: sofaZ + 4.35,
    minY: 1.35,
    topY: 3.4,
    solid: true,
    label: 'Sofa Backrest',
  });

  // ===== 4. DETAILED GIANT CARDBOARD BOXES (Left Side) =====
  const box1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 2.8), m(0xa67a52, 0.9));
  box1.position.set(-9.4, 0.8, 3.6);
  const tape1 = new THREE.Mesh(new THREE.BoxGeometry(2.83, 0.04, 0.36), m(0xc8b48c, 0.62));
  tape1.position.set(-9.4, 1.61, 3.6);
  const label1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.6, 0.95), m(0xe3dcd0, 0.88));
  label1.position.set(-7.99, 1.05, 3.6);
  const box2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 2.1), m(0x986d46, 0.9));
  box2.position.set(-9.2, 0.425, 6.2);
  const tape2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 2.12), m(0xc8b48c, 0.62));
  tape2.position.set(-9.2, 0.86, 6.2);
  room.add(box1, tape1, label1, box2, tape2);

  const b1Box: PlatformBox = { minX: -10.8, maxX: -8.0, minZ: 2.2, maxZ: 5.0, minY: 0, topY: 1.6, solid: true, label: 'Cardboard Box' };
  const b2Box: PlatformBox = { minX: -10.25, maxX: -8.15, minZ: 5.15, maxZ: 7.25, minY: 0, topY: 0.85, solid: true, label: 'Small Box' };
  platforms.push(b1Box, b2Box);
  solidBoxes.push(b1Box, b2Box);

  // ===== BACK-RIGHT WOODEN BOOKSHELF (Fills empty back corner richly!) =====
  const shelfX = 6.2;
  const shelfZ = -10.2;
  const shelfW = 3.8;
  const shelfH = 5.2;
  const shelfD = 1.4;
  const shelfWood = m(0x8d5b34, 0.6);
  const sBack = new THREE.Mesh(new THREE.BoxGeometry(shelfW, shelfH, 0.14), m(0x6e4424, 0.7));
  sBack.position.set(shelfX, shelfH / 2, shelfZ - shelfD / 2 + 0.07);
  room.add(sBack);
  for (const sx of [-shelfW / 2 + 0.1, shelfW / 2 - 0.1]) {
    const sideP = new THREE.Mesh(new THREE.BoxGeometry(0.2, shelfH, shelfD), shelfWood);
    sideP.position.set(shelfX + sx, shelfH / 2, shelfZ);
    room.add(sideP);
  }
  const bookPalette = [0xa83c3c, 0x3b637d, 0x2f756b, 0xc29648, 0x674978, 0xb86646];
  for (let row = 0; row < 4; row++) {
    const sy = 0.25 + row * 1.25;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 0.16, shelfD), shelfWood);
    plank.position.set(shelfX, sy, shelfZ);
    room.add(plank);
    if (row < 3) {
      for (let bi = 0; bi < 7; bi++) {
        const bh = 0.65 + ((row * 5 + bi) % 3) * 0.14;
        const bk = new THREE.Mesh(new THREE.BoxGeometry(0.32, bh, 0.9), m(bookPalette[(row * 3 + bi) % bookPalette.length], 0.7));
        bk.position.set(shelfX - 1.35 + bi * 0.44, sy + 0.08 + bh / 2, shelfZ + 0.05);
        if (bi === 6 && row === 1) bk.rotation.z = 0.22;
        room.add(bk);
      }
    }
  }
  const sTop = new THREE.Mesh(new THREE.BoxGeometry(shelfW + 0.16, 0.18, shelfD + 0.12), shelfWood);
  sTop.position.set(shelfX, shelfH, shelfZ);
  room.add(sTop);
  solidBoxes.push({
    minX: shelfX - shelfW / 2,
    maxX: shelfX + shelfW / 2,
    minZ: shelfZ - shelfD / 2,
    maxZ: shelfZ + shelfD / 2,
    minY: 0,
    topY: shelfH,
    solid: true,
    label: 'Bookshelf',
  });

  // ===== GIANT POTTED MONSTERA PLANT (Back Right Corner w/ Solid Cylinder) =====
  const potX = 10.6;
  const potZ = -8.6;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 0.8, 1.55, 18), m(0xd97254, 0.72));
  pot.position.set(potX, 0.775, potZ);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.12, 10, 22), m(0xc45d3f, 0.7));
  potRim.rotation.x = Math.PI / 2;
  potRim.position.set(potX, 1.52, potZ);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.08, 16), m(0x3e2723, 0.95));
  soil.position.set(potX, 1.48, potZ);
  room.add(pot, potRim, soil);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.2 + (i % 3) * 0.35, 8), m(0x1b4332, 0.7));
    stem.position.set(potX + Math.cos(a) * 0.45, 2.05 + (i % 2) * 0.25, potZ + Math.sin(a) * 0.45);
    stem.rotation.z = -Math.cos(a) * 0.35;
    stem.rotation.x = Math.sin(a) * 0.35;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.92, 12, 10), m(i % 2 ? 0x2d6a4f : 0x40916c, 0.55));
    leaf.scale.set(1.25, 0.16, 0.8);
    leaf.position.set(potX + Math.cos(a) * 1.1, 2.55 + (i % 3) * 0.45, potZ + Math.sin(a) * 1.1);
    leaf.rotation.y = -a;
    leaf.rotation.z = 0.32;
    room.add(stem, leaf);
  }
  solidCylinders.push({ x: potX, z: potZ, radius: 1.12, minY: 0, topY: 3.1, label: 'Monstera Pot' });

  // ===== 5. GLOWING GREEN ESCAPE GNOME-HOLE PORTAL (Flush on Left Wall!) =====
  const portalPos = new THREE.Vector3(-12.2, 0, -2.5);
  const portalGroup = new THREE.Group();
  portalGroup.position.set(-13.26, 0, -2.5);

  const archFrame = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.24, 12, 28, Math.PI), m(0x7f4f24, 0.65));
  archFrame.rotation.y = Math.PI / 2;
  archFrame.position.y = 0.08;
  portalGroup.add(archFrame);

  // Inner warm fairy-light bulbs around arch
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 8, 8),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xfef08a : 0x52ff9a })
    );
    bulb.position.set(0.18, 0.08 + Math.sin(a) * 1.5, Math.cos(a) * 1.5);
    portalGroup.add(bulb);
  }

  const portalGlow = new THREE.Mesh(
    new THREE.CircleGeometry(1.38, 28, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x2ec4b6, side: THREE.DoubleSide })
  );
  portalGlow.rotation.y = Math.PI / 2;
  portalGlow.position.set(0.08, 0.08, 0);
  portalGroup.add(portalGlow);

  const portalRing = new THREE.Mesh(
    new THREE.RingGeometry(1.55, 2.08, 36),
    new THREE.MeshBasicMaterial({ color: 0x52ff9a, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  portalRing.rotation.x = -Math.PI / 2;
  portalRing.position.set(portalPos.x + 0.55, 0.055, portalPos.z);
  room.add(portalRing);

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 96;
  const sctx = signCanvas.getContext('2d')!;
  sctx.fillStyle = '#16a34a';
  sctx.fillRect(0, 0, 256, 96);
  sctx.strokeStyle = '#fef08a';
  sctx.lineWidth = 8;
  sctx.strokeRect(6, 6, 244, 84);
  sctx.fillStyle = '#ffffff';
  sctx.font = '900 32px sans-serif';
  sctx.textAlign = 'center';
  sctx.fillText('LOOT EXIT', 128, 44);
  sctx.fillStyle = '#fef08a';
  sctx.font = 'bold 20px sans-serif';
  sctx.fillText('DROP LOOT HERE!', 128, 75);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 2.5), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0.16, 2.32, 0);
  portalGroup.add(sign);
  room.add(portalGroup);

  // ===== 6. UPGRADED ANGRY SECURITY ROOMBA PATROL BOT =====
  const roomba = new THREE.Group();
  const roombaBrushes: THREE.Object3D[] = [];
  const rBumper = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.15, 0.2, 28), m(0x111827, 0.45, 0.3));
  rBumper.position.y = 0.12;
  const rBody = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.09, 0.3, 28), m(0x232936, 0.22, 0.65));
  rBody.position.y = 0.24;
  const rTopRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.055, 10, 28),
    m(0xff2a55, 0.2, 0.3, { emissive: 0xff1e42, emissiveIntensity: 0.7 })
  );
  rTopRing.rotation.x = Math.PI / 2;
  rTopRing.position.y = 0.4;
  const rDome = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 18), m(0x0f172a, 0.15, 0.8));
  rDome.position.y = 0.44;
  const rEye = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2a55 })
  );
  rEye.position.set(0, 0.35, 0.88);
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.065, 0.08), m(0xffffff, 0.25));
  browL.position.set(-0.22, 0.5, 0.76);
  browL.rotation.z = -0.38;
  const browR = browL.clone();
  browR.position.x = 0.22;
  browR.rotation.z = 0.38;
  roomba.add(rBumper, rBody, rTopRing, rDome, rEye, browL, browR);
  // Dual spinning side sweeper brushes!
  for (const bx of [-0.82, 0.82]) {
    const bPivot = new THREE.Group();
    bPivot.position.set(bx, 0.05, 0.75);
    for (let j = 0; j < 3; j++) {
      const bristle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.025, 0.05), m(0x38bdf8, 0.5));
      bristle.rotation.y = (j * Math.PI) / 3;
      bPivot.add(bristle);
    }
    roomba.add(bPivot);
    roombaBrushes.push(bPivot);
  }
  roomba.position.set(2.5, 0, -4.0);
  addShadows(roomba);
  scene.add(roomba);

  // ===== 7. UPGRADED KNOCKABLE PHYSICS PROPS (Non-Clipping Detailed Clutter!) =====
  const clutterSpecs = [
    { kind: 'cup', x: -5.5, z: -2.0, col: 0xff595e },
    { kind: 'cup', x: -4.6, z: -1.4, col: 0x1982c4 },
    { kind: 'cup', x: 3.8, z: 4.5, col: 0xffca3a },
    { kind: 'cup', x: 4.4, z: 4.9, col: 0x8ac926 },
    { kind: 'book', x: -6.8, z: 1.5, col: 0x6a4c93 },
    { kind: 'book', x: -6.4, z: 2.3, col: 0xff924c },
    { kind: 'book', x: 5.2, z: -5.2, col: 0x1982c4 },
    { kind: 'book', x: 5.9, z: -4.6, col: 0xe63946 },
    { kind: 'bin', x: 3.8, z: -6.5, col: 0x64748b },
    { kind: 'bin', x: -8.2, z: -6.0, col: 0x475569 },
    { kind: 'chair', x: -6.8, z: -4.1, col: 0x2b2d42 },
    { kind: 'chair', x: 5.2, z: 6.2, col: 0x3d5a80 },
  ];

  for (const sp of clutterSpecs) {
    let mesh: THREE.Object3D;
    let radius = 0.45;
    let halfH = 0.4;
    let tiltRestY = 0.35;
    if (sp.kind === 'cup') {
      const cup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.56, 16), m(sp.col, 0.35));
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.2, 0.22, 16), m(0xd4a373, 0.85));
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.08, 16), m(0xffffff, 0.3));
      lid.position.y = 0.31;
      cup.add(body, sleeve, lid);
      mesh = cup;
      radius = 0.28;
      halfH = 0.28;
      tiltRestY = 0.24;
    } else if (sp.kind === 'book') {
      const bk = new THREE.Group();
      const cov = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.66), m(sp.col, 0.62));
      const pgs = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.68), m(0xfaf0d7, 0.9));
      pgs.position.x = 0.03;
      bk.add(cov, pgs);
      mesh = bk;
      radius = 0.5;
      halfH = 0.11;
      tiltRestY = 0.22;
    } else if (sp.kind === 'bin') {
      const bin = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.4, 1.02, 16), m(sp.col, 0.45, 0.4));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.045, 8, 18), m(0x334155, 0.4, 0.5));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.5;
      bin.add(body, rim);
      mesh = bin;
      radius = 0.55;
      halfH = 0.51;
      tiltRestY = 0.48;
    } else {
      // Rolling Office Chair centered around its mass so it NEVER sinks into floor when tipped!
      const ch = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.2, 1.24), m(sp.col, 0.65));
      seat.position.y = 0.05;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.15, 0.18), m(sp.col, 0.65));
      back.position.set(0, 0.68, -0.54);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.72, 12), m(0xcbd5e1, 0.2, 0.8));
      stem.position.y = -0.38;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.62), m(0x1f2937, 0.4, 0.5));
        spoke.position.set(Math.sin(a) * 0.28, -0.7, Math.cos(a) * 0.28);
        spoke.rotation.y = a;
        ch.add(spoke);
      }
      ch.add(seat, back, stem);
      mesh = ch;
      radius = 0.75;
      halfH = 0.78;
      tiltRestY = 0.66;
    }
    mesh.position.set(sp.x, halfH, sp.z);
    addShadows(mesh);
    scene.add(mesh);
    knockProps.push({
      mesh,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      radius,
      halfH,
      restY: halfH,
      tiltRestY,
      fallen: false,
    });
  }

  // ===== 8. BOUNCY TRAMPOLINE PADS + TURBO GNOME LAUNCH FAN =====
  const makeBouncePad = (x: number, y: number, z: number, col: number, power: number) => {
    const pad = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.16, 0.26, 24), m(col, 0.48));
    base.position.y = 0.13;
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.94, 0.1, 24), m(0xe5ddd0, 0.65));
    cushion.position.y = 0.28;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.08, 10, 24),
      m(0xdcb43e, 0.35, 0.18, { emissive: 0xb88f1e, emissiveIntensity: 0.28 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.3;
    pad.add(base, cushion, ring);
    pad.position.set(x, y, z);
    room.add(pad);
    bouncePads.push({ pos: new THREE.Vector3(x, y, z), radius: 1.2, power, mesh: pad });
  };
  makeBouncePad(-4.8, 0, -3.5, 0xc74762, 14.2);
  makeBouncePad(6.2, 0, 1.4, 0xc46e26, 13.4);

  // Giant Spinning Floor Air-Cannon Fan
  const fanPos = new THREE.Vector3(3.6, 0, -1.6);
  const fanBase = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.36, 0.2, 24), m(0x334155, 0.35, 0.65));
  fanBase.position.set(fanPos.x, 0.1, fanPos.z);
  const fanGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.26, 28),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  fanGlow.rotation.x = -Math.PI / 2;
  fanGlow.position.set(fanPos.x, 0.22, fanPos.z);
  const fanBlades = new THREE.Group();
  fanBlades.position.set(fanPos.x, 0.23, fanPos.z);
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 14), m(0x0f172a, 0.3, 0.7));
  fanBlades.add(fanHub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.045, 0.28), m(0x00f5d4, 0.22, 0.55));
    blade.rotation.y = (i * Math.PI) / 4;
    fanBlades.add(blade);
  }
  room.add(fanBase, fanGlow, fanBlades);

  addShadows(room);
  scene.add(room);
  return {
    platforms,
    solidBoxes,
    solidCylinders,
    knockProps,
    portalPos,
    portalRing,
    portalGlow,
    roomba,
    roombaBrushes,
    bouncePads,
    fanPos,
    fanBlades,
    clockMinuteHand,
    clockHourHand,
    monitorPos,
    setMonitorPanic: drawMonitorScreen,
  };
}

/**
 * 10 High-Detail Built-in Oversized Absurd Heist Loot Meshes
 */
export function buildBuiltinLootMesh(kind: string): { mesh: THREE.Group; radius: number; height: number } {
  const g = new THREE.Group();
  let radius = 0.65;
  let height = 0.9;

  if (kind === 'toaster') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.72, 0.76), m(0xe2e8f0, 0.15, 0.9));
    body.position.y = 0.4;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.82), m(0x1e293b, 0.45, 0.4));
    base.position.y = 0.05;
    const slot1 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.04, 0.14), m(0x0f172a, 0.9));
    slot1.position.set(0, 0.76, -0.15);
    const slot2 = slot1.clone();
    slot2.position.z = 0.15;
    const toast1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.46, 0.11), m(0xd98a3c, 0.78));
    toast1.position.set(0, 0.9, -0.15);
    const butter = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.13), m(0xfef08a, 0.3));
    butter.position.set(0.05, 0.95, -0.15);
    const toast2 = toast1.clone();
    toast2.position.z = 0.15;
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), m(0xe63946, 0.3));
    lever.position.set(0.64, 0.44, 0);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14), m(0x334155, 0.3, 0.6));
    dial.rotation.z = Math.PI / 2;
    dial.position.set(0.6, 0.24, 0.2);
    g.add(body, base, slot1, slot2, toast1, butter, toast2, lever, dial);
    radius = 0.68;
    height = 1.12;
  } else if (kind === 'keyboard') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.18, 0.74), m(0x1f2235, 0.38, 0.45));
    board.position.y = 0.12;
    const rgbStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.84, 0.05, 0.78),
      m(0x00f5d4, 0.2, 0.2, { emissive: 0x00f5d4, emissiveIntensity: 0.75 })
    );
    rgbStrip.position.y = 0.04;
    g.add(board, rgbStrip);
    const keyCols = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x9b5de5];
    for (let i = 0; i < 10; i++) {
      for (let r = 0; r < 3; r++) {
        const k = new THREE.Mesh(
          new THREE.BoxGeometry(0.13, 0.11, 0.13),
          m(keyCols[(i + r) % keyCols.length], 0.28, 0.1, {
            emissive: keyCols[(i + r) % keyCols.length],
            emissiveIntensity: 0.18,
          })
        );
        k.position.set(-0.72 + i * 0.16, 0.24, -0.22 + r * 0.2);
        g.add(k);
      }
    }
    radius = 0.88;
    height = 0.36;
  } else if (kind === 'lobster') {
    const shellMat = m(0xc4323e, 0.3, 0.28);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.85, 10, 16), shellMat);
    torso.rotation.z = Math.PI / 2;
    torso.position.y = 0.42;
    const tailFan = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.45, 6), m(0xc1121f, 0.28, 0.3));
    tailFan.rotation.z = -Math.PI / 2;
    tailFan.position.set(-0.72, 0.38, 0);
    const clawL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), m(0xd62828, 0.22, 0.35));
    clawL.scale.set(1.35, 0.68, 0.82);
    clawL.position.set(0.76, 0.46, -0.36);
    const clawR = clawL.clone();
    clawR.position.z = 0.36;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.22, 6), m(0xffd166, 0.18, 0.88));
    crown.position.set(0.32, 0.82, 0);
    for (const az of [-0.14, 0.14]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.72, 6), m(0xffb703, 0.3, 0.5));
      ant.rotation.z = -0.85;
      ant.rotation.y = az * 2;
      ant.position.set(0.78, 0.65, az);
      g.add(ant);
    }
    g.add(torso, tailFan, clawL, clawR, crown);
    radius = 0.82;
    height = 0.98;
  } else if (kind === 'lucky_cat') {
    const porcelain = m(0xede7dc, 0.32, 0.06);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 14), porcelain);
    body.scale.set(1, 1.15, 0.92);
    body.position.y = 0.5;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 18, 14), porcelain);
    head.position.y = 1.06;
    for (const ex of [-0.22, 0.22]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 6), porcelain);
      ear.position.set(ex, 1.38, 0);
      ear.rotation.z = ex > 0 ? -0.25 : 0.25;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 6), m(0xff8fa3, 0.4));
      inner.position.set(ex, 1.37, 0.04);
      inner.rotation.z = ex > 0 ? -0.25 : 0.25;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), m(0x111827, 0.2));
      eye.position.set(ex * 0.62, 1.1, 0.31);
      g.add(ear, inner, eye);
    }
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 10, 18), m(0xe63946, 0.4));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.82;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), m(0xffc940, 0.18, 0.9));
    bell.position.set(0, 0.77, 0.33);
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.06, 16), m(0xffc940, 0.18, 0.88));
    coin.rotation.x = Math.PI / 2;
    coin.position.set(0, 0.5, 0.43);
    const paw = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.3, 8, 10), porcelain);
    paw.position.set(0.42, 1.0, 0.12);
    g.add(body, head, collar, bell, coin, paw);
    radius = 0.6;
    height = 1.48;
  } else if (kind === 'donuts') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.28, 1.15), m(0xdca0b4, 0.68));
    box.position.y = 0.14;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.92), m(0xe3b1c2, 0.68));
    lid.position.set(0, 0.62, -0.58);
    lid.rotation.x = -1.25;
    g.add(box, lid);
    const frostings = [0xcf557d, 0x6b4320, 0x3b8fb8, 0xd4ae35, 0x8854ba, 0x4aa36c];
    for (let i = 0; i < 6; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const d = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.08, 10, 18), m(frostings[i], 0.3));
      d.rotation.x = Math.PI / 2;
      d.position.set(-0.36 + col * 0.36, 0.32, -0.22 + row * 0.44);
      g.add(d);
    }
    radius = 0.7;
    height = 0.95;
  } else if (kind === 'safe') {
    const cube = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.06, 1.06), m(0x3f4752, 0.3, 0.78));
    cube.position.y = 0.53;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 0.06), m(0x4f5866, 0.28, 0.8));
    door.position.set(0, 0.53, 0.53);
    const dial = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 8, 18), m(0xffd166, 0.18, 0.9));
    dial.position.set(0, 0.55, 0.59);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12), m(0xffd166, 0.18, 0.9));
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, 0.55, 0.59);
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.04), m(0xffd166, 0.18, 0.9));
      spoke.position.set(0, 0.55, 0.6);
      spoke.rotation.z = (s * Math.PI) / 3;
      g.add(spoke);
    }
    g.add(cube, door, dial, hub);
    radius = 0.7;
    height = 1.08;
  } else if (kind === 'cactus') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.28, 0.46, 16), m(0xb8644a, 0.76));
    pot.position.y = 0.23;
    const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 8, 18), m(0xa3553d, 0.76));
    potRim.rotation.x = Math.PI / 2;
    potRim.position.y = 0.45;
    const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.66, 10, 14), m(0x478c6c, 0.62));
    stem.position.y = 0.8;
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.26, 8, 10), m(0x478c6c, 0.62));
    arm.position.set(0.29, 0.84, 0);
    arm.rotation.z = -0.62;
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.1), m(0x111827, 0.15, 0.6));
    shades.position.set(0, 0.94, 0.19);
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), m(0xff4d6d, 0.35));
    flower.position.y = 1.28;
    g.add(pot, potRim, stem, arm, shades, flower);
    radius = 0.52;
    height = 1.38;
  } else if (kind === 'console') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.12, 0.22), m(0x7c3aed, 0.35, 0.18));
    body.position.y = 0.56;
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.23), m(0x1e1b4b, 0.3));
    bezel.position.set(0, 0.74, 0);
    const scr = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.4, 0.245),
      m(0xa3e635, 0.2, 0.1, { emissive: 0x65a30d, emissiveIntensity: 0.45 })
    );
    scr.position.set(0, 0.74, 0);
    const dpadH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.25), m(0x111827, 0.4));
    dpadH.position.set(-0.18, 0.31, 0);
    const dpadV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.25), m(0x111827, 0.4));
    dpadV.position.set(-0.18, 0.31, 0);
    const btnA = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.25, 12), m(0xff006e, 0.3));
    btnA.rotation.x = Math.PI / 2;
    btnA.position.set(0.22, 0.35, 0);
    const btnB = btnA.clone();
    btnB.position.set(0.11, 0.26, 0);
    g.add(body, bezel, scr, dpadH, dpadV, btnA, btnB);
    radius = 0.55;
    height = 1.15;
  } else {
    // Boss Mug with coffee foam & gold trim
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.9, 20), m(0x0d9488, 0.22, 0.12));
    body.position.y = 0.45;
    const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 18), m(0x451a03, 0.2));
    coffee.position.y = 0.89;
    const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.455, 0.45, 0.12, 20), m(0xffd166, 0.2, 0.85));
    goldBand.position.y = 0.56;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 10, 18, Math.PI * 1.1), m(0x0d9488, 0.22, 0.12));
    handle.position.set(0.42, 0.45, 0);
    handle.rotation.z = -Math.PI / 2;
    g.add(body, coffee, goldBand, handle);
    radius = 0.56;
    height = 0.94;
  }

  return { mesh: addShadows(g), radius, height };
}

/**
 * 4 COMICAL GIANT HUMAN SMACKER WEAPONS!
 * 1) slipper  2) pan  3) swatter  4) mallet
 */
export function buildGiantSmackerMesh(tool: SmackToolType): THREE.Group {
  const g = new THREE.Group();

  if (tool === 'slipper') {
    const sole = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 4.05), m(0xf8fafc, 0.65));
    sole.position.y = 0.17;
    const toe = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.34, 24), m(0xf8fafc, 0.65));
    toe.position.set(0, 0.17, 2.0);
    const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.34, 24), m(0xf8fafc, 0.65));
    heel.position.set(0, 0.17, -2.0);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(1.13, 1.13, 1.65, 22, 1, false, 0, Math.PI), m(0x2563eb, 0.6));
    strap.rotation.z = Math.PI / 2;
    strap.rotation.y = Math.PI / 2;
    strap.position.set(0, 0.34, 0.45);
    const stripe1 = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 0.32, 22, 1, false, 0, Math.PI), m(0x38bdf8, 0.45));
    stripe1.rotation.z = Math.PI / 2;
    stripe1.rotation.y = Math.PI / 2;
    stripe1.position.set(0, 0.34, 0.1);
    const stripe2 = stripe1.clone();
    stripe2.position.z = 0.8;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.08, 4.45), m(0xef4444, 0.78));
    tread.position.y = 0.01;
    g.add(sole, toe, heel, strap, stripe1, stripe2, tread);
  } else if (tool === 'pan') {
    // Giant Cast-Iron Frying Pan!
    const ironMat = m(0x1f242b, 0.28, 0.85);
    const ironInner = m(0x303742, 0.2, 0.9);
    const panBottom = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 1.9, 0.38, 32), ironMat);
    panBottom.position.y = 0.22;
    const panRim = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.14, 12, 32), ironMat);
    panRim.rotation.x = Math.PI / 2;
    panRim.position.y = 0.42;
    const panFloor = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 1.92, 0.06, 28), ironInner);
    panFloor.position.y = 0.39;
    // Copper bottom badge (visible from below while falling!)
    const copperRing = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.05, 24), m(0xd97706, 0.25, 0.85));
    copperRing.position.y = 0.02;
    // Ergonomic wood handle + brass collar + hanging ring
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 1.2), ironMat);
    neck.position.set(0, 0.34, -2.55);
    const woodHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 2.4, 14), m(0x7c4a26, 0.55));
    woodHandle.rotation.x = Math.PI / 2;
    woodHandle.position.set(0, 0.42, -4.15);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 16), m(0xffd166, 0.2, 0.9));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.42, -5.45);
    g.add(panBottom, panRim, panFloor, copperRing, neck, woodHandle, ring);
  } else if (tool === 'swatter') {
    // Giant Perforated Lattice Fly Swatter (rich rose-berry instead of eye-searing neon!)
    const headMat = m(0xc83d7e, 0.42, 0.12, { emissive: 0x8f1d52, emissiveIntensity: 0.12 });
    const frameH = 0.14;
    // Outer rectangular frame (3.2m x 3.6m)
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, frameH, 0.26), headMat);
    fTop.position.set(0, 0.1, 1.75);
    const fBot = fTop.clone();
    fBot.position.z = -1.75;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(0.26, frameH, 3.6), headMat);
    fLeft.position.set(-1.55, 0.1, 0);
    const fRight = fLeft.clone();
    fRight.position.x = 1.55;
    g.add(fTop, fBot, fLeft, fRight);
    // Crisscross mesh slats
    for (let ix = -1.1; ix <= 1.15; ix += 0.45) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.45), headMat);
      bar.position.set(ix, 0.1, 0);
      g.add(bar);
    }
    for (let iz = -1.3; iz <= 1.35; iz += 0.45) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.08, 0.08), headMat);
      bar.position.set(0, 0.1, iz);
      g.add(bar);
    }
    // Springy chrome wire shaft + cyan ribbed handle
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 12), m(0xe2e8f0, 0.18, 0.92));
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0.12, -3.55);
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.35, 8, 14), m(0x06b6d4, 0.45));
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0, 0.12, -5.75);
    g.add(shaft, grip);
  } else {
    // Giant Carnival Squeaky Toy Mallet (warm crimson & satin brass-gold!)
    const redMat = m(0xc93838, 0.38, 0.12);
    const goldMat = m(0xdcb032, 0.32, 0.32);
    // Vertical striking drum head (so bottom hits floor cleanly!)
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 2.35, 28), redMat);
    barrel.position.y = 1.3;
    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.62, 0.3, 28), goldMat);
    capBot.position.y = 0.15;
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.72, 0.3, 28), goldMat);
    capTop.position.y = 2.48;
    // Accordion squeaker ribs around middle
    for (const ry of [0.65, 1.3, 1.95]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.13, 10, 28), goldMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      g.add(rib);
    }
    // Striped handle sticking out to the side
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.4, 16), goldMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 1.3, -3.45);
    const handleStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.8, 16), redMat);
    handleStripe.rotation.x = Math.PI / 2;
    handleStripe.position.set(0, 1.3, -3.8);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), redMat);
    pommel.position.set(0, 1.3, -5.7);
    g.add(barrel, capBot, capTop, handle, handleStripe, pommel);
  }

  return addShadows(g);
}

/**
 * $5,000 SUPER MEGA CO-OP LOOT: Giant Boss Leather Gaming Chair (Needs 3 Gnomes to Carry!)
 */
export function buildMegaGamingChairLoot(): { mesh: THREE.Group; radius: number; height: number } {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 1.05), m(0x222228, 0.35, 0.65));
    arm.position.set(Math.sin(a) * 0.48, 0.16, Math.cos(a) * 0.48);
    arm.rotation.y = a;
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 12), m(0xffd166, 0.25, 0.8));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(a) * 0.92, 0.11, Math.cos(a) * 0.92);
    g.add(arm, wheel);
  }
  const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.8, 14), m(0xcbd5e1, 0.18, 0.9));
  piston.position.y = 0.56;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.28, 1.55), m(0x18181b, 0.48));
  seat.position.y = 1.04;
  const seatStripe = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 1.35), m(0xe63946, 0.42));
  seatStripe.position.y = 1.08;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.05, 0.32), m(0x18181b, 0.46));
  back.position.set(0, 2.1, -0.68);
  back.rotation.x = -0.1;
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.9, 0.45), m(0xe63946, 0.42));
  sideL.position.set(-0.76, 2.08, -0.58);
  const sideR = sideL.clone();
  sideR.position.x = 0.76;
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.38, 0.26), m(0xffd166, 0.35, 0.4));
  pillow.position.set(0, 2.86, -0.54);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.44, 6), m(0xffc300, 0.18, 0.9));
  crown.position.set(0, 3.36, -0.66);
  for (const ax of [-0.88, 0.88]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.16), m(0x3f3f46, 0.35, 0.6));
    post.position.set(ax, 1.35, -0.05);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.12, 0.92),
      m(0x00f5d4, 0.25, 0.25, { emissive: 0x00f5d4, emissiveIntensity: 0.35 })
    );
    pad.position.set(ax, 1.66, 0.05);
    g.add(post, pad);
  }
  g.add(piston, seat, seatStripe, back, sideL, sideR, pillow, crown);
  return { mesh: addShadows(g), radius: 1.35, height: 3.55 };
}

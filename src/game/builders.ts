import * as THREE from 'three';
import { KnockProp, PlatformBox } from './types';

function m(color: number, roughness = 0.55, metalness = 0.08): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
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

/**
 * Stylized Garden Gnome Burglar with articulated arms (stored in userData)
 */
export function buildGnomeMesh(hatColor = 0xe63946, tunicColor = 0x2a6f97): THREE.Group {
  const g = new THREE.Group();

  // Boots
  const leftFoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.24), m(0x3a2518, 0.7));
  leftFoot.position.set(-0.13, 0.07, 0.03);
  const rightFoot = leftFoot.clone();
  rightFoot.position.x = 0.13;
  g.add(leftFoot, rightFoot);

  // Chubby Tunic Body
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.44, 14), m(tunicColor, 0.65));
  body.position.y = 0.34;
  g.add(body);

  // Belt + gold buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.275, 0.08, 14), m(0x222228, 0.5));
  belt.position.y = 0.27;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.06), m(0xffc940, 0.25, 0.7));
  buckle.position.set(0, 0.27, 0.26);
  g.add(belt, buckle);

  // Articulated Arms (raise overhead when carrying giant loot!)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.27, 0.48, 0);
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.2, 6, 10), m(tunicColor, 0.65));
  leftArm.position.y = -0.1;
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), m(0xffd0b0, 0.55));
  leftHand.position.y = -0.22;
  leftArmPivot.add(leftArm, leftHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.27, 0.48, 0);
  const rightArm = leftArm.clone();
  const rightHand = leftHand.clone();
  rightArmPivot.add(rightArm, rightHand);
  g.add(leftArmPivot, rightArmPivot);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), m(0xffd0b0, 0.55));
  head.position.y = 0.68;
  g.add(head);

  // Fluffy White Beard
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 10), m(0xf8f9fa, 0.85));
  beard.rotation.x = Math.PI;
  beard.position.set(0, 0.52, 0.14);
  g.add(beard);

  // Big Round Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), m(0xf4978e, 0.5));
  nose.position.set(0, 0.68, 0.23);
  g.add(nose);

  // Black Burglar Domino Mask + mischievous eyes
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.12), m(0x16181d, 0.6));
  mask.position.set(0, 0.74, 0.17);
  g.add(mask);
  for (const ex of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), m(0xffffff, 0.2));
    eye.position.set(ex, 0.74, 0.23);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), m(0x111111, 0.2));
    pupil.position.set(ex, 0.74, 0.255);
    g.add(eye, pupil);
  }

  // Tall Iconic Pointy Gnome Hat (slightly tilted for comedy!)
  const hatPivot = new THREE.Group();
  hatPivot.position.set(0, 0.82, 0);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 14), m(hatColor, 0.6));
  hat.position.y = 0.28;
  hat.rotation.z = 0.08;
  hat.rotation.x = -0.06;
  hatPivot.add(hat);
  g.add(hatPivot);

  g.userData = { leftArmPivot, rightArmPivot, leftFoot, rightFoot, hatPivot };
  return addShadows(g);
}

/**
 * Giant Human Office & Cozy Living Room (26m x 22m)
 */
export function buildGiantRoom(scene: THREE.Scene): {
  platforms: PlatformBox[];
  knockProps: KnockProp[];
  portalPos: THREE.Vector3;
  portalRing: THREE.Mesh;
  roomba: THREE.Group;
  bouncePads: Array<{ pos: THREE.Vector3; radius: number; power: number; mesh: THREE.Object3D }>;
  fanPos: THREE.Vector3;
  fanBlades: THREE.Group;
  monitorPos: THREE.Vector3;
  setMonitorPanic: (panic: boolean) => void;
} {
  const platforms: PlatformBox[] = [];
  const knockProps: KnockProp[] = [];
  const bouncePads: Array<{ pos: THREE.Vector3; radius: number; power: number; mesh: THREE.Object3D }> = [];
  const room = new THREE.Group();

  // Warm hardwood plank floor texture via canvas
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fctx = floorCanvas.getContext('2d')!;
  fctx.fillStyle = '#d4a373';
  fctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    fctx.fillStyle = y % 64 === 0 ? '#cc9966' : '#d8aa7a';
    fctx.fillRect(0, y, 512, 30);
    fctx.fillStyle = '#b58354';
    fctx.fillRect(0, y + 30, 512, 2);
  }
  const floorTex = new THREE.CanvasTexture(floorCanvas);
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(6, 6);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 24),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  // Cozy Patterned Center Rug
  const rug = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.04, 7.2), m(0xf4e4c1, 0.95));
  rug.position.set(0.5, 0.02, 1.5);
  rug.receiveShadow = true;
  const rugBorder = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.045, 6.3), m(0xe07a5f, 0.95));
  rugBorder.position.set(0.5, 0.022, 1.5);
  const rugInner = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.05, 5.3), m(0xf8edeb, 0.95));
  rugInner.position.set(0.5, 0.025, 1.5);
  room.add(rug, rugBorder, rugInner);

  // Room Walls (Warm Cream + Pastel Sage Trim + Baseboards)
  const wallMat = m(0xf6f0e4, 0.88);
  const trimMat = m(0xe8dfd0, 0.75);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 12, 0.6), wallMat);
  backWall.position.set(0, 6, -11.8);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12, 24), wallMat);
  leftWall.position.set(-13.8, 6, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12, 24), wallMat);
  rightWall.position.set(13.8, 6, 0);
  room.add(backWall, leftWall, rightWall);

  // Baseboards
  const bbBack = new THREE.Mesh(new THREE.BoxGeometry(28, 0.7, 0.75), trimMat);
  bbBack.position.set(0, 0.35, -11.5);
  const bbLeft = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.7, 24), trimMat);
  bbLeft.position.set(-13.5, 0.35, 0);
  const bbRight = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.7, 24), trimMat);
  bbRight.position.set(13.5, 0.35, 0);
  room.add(bbBack, bbLeft, bbRight);

  // Giant Sunlit Window on Back Wall
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(8.4, 5.4, 0.3), m(0xffffff, 0.5));
  winFrame.position.set(1.5, 6.2, -11.4);
  const winSky = new THREE.Mesh(
    new THREE.PlaneGeometry(7.8, 4.8),
    new THREE.MeshBasicMaterial({ color: 0x90e0ef })
  );
  winSky.position.set(1.5, 6.2, -11.2);
  const winCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.0, 0.35), m(0xffffff, 0.5));
  winCrossV.position.set(1.5, 6.2, -11.3);
  const winCrossH = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.22, 0.35), m(0xffffff, 0.5));
  winCrossH.position.set(1.5, 6.2, -11.3);
  room.add(winFrame, winSky, winCrossV, winCrossH);

  // ===== 1. GIANT COWORKER OFFICE DESK (Back Center-Left) =====
  // Desk top at y = 2.6, climbable via stair-stepped giant books & chair!
  const deskX = -2.2;
  const deskZ = -7.6;
  const deskW = 10.6;
  const deskD = 4.6;
  const deskTopY = 2.6;

  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.35, deskD), m(0xb07d50, 0.55));
  deskTop.position.set(deskX, deskTopY - 0.175, deskZ);
  room.add(deskTop);
  for (const lx of [-4.8, 4.8]) {
    for (const lz of [-1.9, 1.9]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.38, deskTopY - 0.35, 0.38), m(0x3a3f4b, 0.4, 0.5));
      leg.position.set(deskX + lx, (deskTopY - 0.35) / 2, deskZ + lz);
      room.add(leg);
    }
  }
  platforms.push({
    minX: deskX - deskW / 2,
    maxX: deskX + deskW / 2,
    minZ: deskZ - deskD / 2,
    maxZ: deskZ + deskD / 2,
    topY: deskTopY,
    label: 'Coworker Desk',
  });

  // Giant Monitor on Desk (flips to flashing red BOSS ALERT when smacked!)
  const monCanvas = document.createElement('canvas');
  monCanvas.width = 512;
  monCanvas.height = 256;
  const mctx = monCanvas.getContext('2d')!;
  const monTex = new THREE.CanvasTexture(monCanvas);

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

  const monitorPos = new THREE.Vector3(deskX - 1.5, deskTopY + 1.8, deskZ - 1.2);
  const monStand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 1.0), m(0x2d3138, 0.4, 0.5));
  monStand.position.set(deskX - 1.5, deskTopY + 0.08, deskZ - 1.3);
  const monNeck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 0.25), m(0x2d3138, 0.4, 0.5));
  monNeck.position.set(deskX - 1.5, deskTopY + 0.65, deskZ - 1.45);
  const monFrame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.5, 0.22), m(0x1b1e24, 0.35, 0.4));
  monFrame.position.set(deskX - 1.5, deskTopY + 2.0, deskZ - 1.35);
  const monScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(4.3, 2.2),
    new THREE.MeshBasicMaterial({ map: monTex })
  );
  monScreen.position.set(deskX - 1.5, deskTopY + 2.0, deskZ - 1.22);
  room.add(monStand, monNeck, monFrame, monScreen);

  // Giant Desk Lamp
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.18, 16), m(0xffb703, 0.3, 0.4));
  lampBase.position.set(deskX + 3.8, deskTopY + 0.09, deskZ - 1.2);
  const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 10), m(0xffb703, 0.3, 0.4));
  lampArm.position.set(deskX + 3.8, deskTopY + 1.25, deskZ - 1.2);
  lampArm.rotation.z = 0.25;
  const lampHead = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.8, 16), m(0xfb8500, 0.35, 0.3));
  lampHead.position.set(deskX + 3.3, deskTopY + 2.3, deskZ - 1.2);
  lampHead.rotation.z = 0.55;
  room.add(lampBase, lampArm, lampHead);

  // Climbable Giant Book Staircase Leading Up to the Desk!
  const steps = [
    { x: deskX + 2.2, z: deskZ + 4.4, w: 2.3, d: 1.8, h: 0.72, col: 0x457b9d },
    { x: deskX + 2.2, z: deskZ + 3.4, w: 2.2, d: 1.7, h: 1.44, col: 0xe63946 },
    { x: deskX + 2.2, z: deskZ + 2.5, w: 2.1, d: 1.5, h: 2.08, col: 0x2a9d8f },
  ];
  for (const s of steps) {
    const book = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), m(s.col, 0.7));
    book.position.set(s.x, s.h / 2, s.z);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(s.w - 0.16, s.h - 0.12, s.d - 0.08), m(0xfaf3dd, 0.9));
    pages.position.set(s.x + 0.04, s.h / 2, s.z);
    room.add(book, pages);
    platforms.push({
      minX: s.x - s.w / 2,
      maxX: s.x + s.w / 2,
      minZ: s.z - s.d / 2,
      maxZ: s.z + s.d / 2,
      topY: s.h,
      label: 'Book Step',
    });
  }

  // ===== 2. OVERSIZED COFFEE TABLE (Center of Rug) =====
  const ctX = 0.8;
  const ctZ = 1.6;
  const ctTopY = 1.35;
  const ctTop = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 3.1), m(0x8d5524, 0.5));
  ctTop.position.set(ctX, ctTopY - 0.12, ctZ);
  room.add(ctTop);
  for (const lx of [-2.2, 2.2]) {
    for (const lz of [-1.2, 1.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, ctTopY - 0.24, 10), m(0x6b3e19, 0.55));
      leg.position.set(ctX + lx, (ctTopY - 0.24) / 2, ctZ + lz);
      room.add(leg);
    }
  }
  platforms.push({
    minX: ctX - 2.6,
    maxX: ctX + 2.6,
    minZ: ctZ - 1.55,
    maxZ: ctZ + 1.55,
    topY: ctTopY,
    label: 'Coffee Table',
  });

  // Little Wooden Stool step next to Coffee Table
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.7, 14), m(0xe9c46a, 0.65));
  stool.position.set(ctX - 3.3, 0.35, ctZ);
  room.add(stool);
  platforms.push({
    minX: ctX - 4.15,
    maxX: ctX - 2.45,
    minZ: ctZ - 0.85,
    maxZ: ctZ + 0.85,
    topY: 0.7,
    label: 'Footstool',
  });

  // ===== 3. PLUSH OVERSIZED SOFA (Right Side) =====
  const sofaX = 9.4;
  const sofaZ = 1.2;
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.4, 8.2), m(0x3d5a80, 0.85));
  sofaBase.position.set(sofaX, 0.7, sofaZ);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.6, 8.2), m(0x293241, 0.85));
  sofaBack.position.set(sofaX + 1.45, 2.0, sofaZ);
  const cushion1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), m(0xee6c4d, 0.9));
  cushion1.position.set(sofaX + 0.4, 1.85, sofaZ - 2.4);
  cushion1.rotation.z = 0.25;
  const cushion2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), m(0xf4d35e, 0.9));
  cushion2.position.set(sofaX + 0.4, 1.85, sofaZ + 2.4);
  cushion2.rotation.z = 0.25;
  room.add(sofaBase, sofaBack, cushion1, cushion2);
  platforms.push({
    minX: sofaX - 1.9,
    maxX: sofaX + 1.9,
    minZ: sofaZ - 4.1,
    maxZ: sofaZ + 4.1,
    topY: 1.42,
    label: 'Giant Sofa',
  });

  // ===== 4. GIANT CARDBOARD SHIPPING BOXES (Left Side) =====
  const box1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 2.8), m(0xd4a276, 0.85));
  box1.position.set(-9.4, 0.8, 3.6);
  const tape1 = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.12, 0.36), m(0xe9d8a6, 0.6));
  tape1.position.set(-9.4, 1.56, 3.6);
  const box2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 2.1), m(0xc89567, 0.85));
  box2.position.set(-9.2, 0.425, 6.2);
  room.add(box1, tape1, box2);
  platforms.push(
    { minX: -10.8, maxX: -8.0, minZ: 2.2, maxZ: 5.0, topY: 1.6, label: 'Cardboard Box' },
    { minX: -10.25, maxX: -8.15, minZ: 5.15, maxZ: 7.25, topY: 0.85, label: 'Small Box' }
  );

  // Giant Potted Monstera Plant (Back Right Corner)
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.82, 1.5, 16), m(0xd97254, 0.75));
  pot.position.set(10.2, 0.75, -8.5);
  room.add(pot);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), m(0x2d6a4f, 0.65));
    leaf.scale.set(1.2, 0.25, 0.75);
    leaf.position.set(10.2 + Math.cos(a) * 1.1, 2.3 + (i % 2) * 0.5, -8.5 + Math.sin(a) * 1.1);
    leaf.rotation.y = -a;
    leaf.rotation.z = 0.35;
    room.add(leaf);
  }

  // ===== 5. GLOWING GREEN ESCAPE GNOME-HOLE PORTAL (Left Baseboard!) =====
  const portalPos = new THREE.Vector3(-12.2, 0, -2.5);
  const portalGroup = new THREE.Group();
  portalGroup.position.set(-13.1, 0, -2.5);

  // Wooden arch frame
  const archFrame = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.22, 10, 24, Math.PI), m(0x7f4f24, 0.7));
  archFrame.rotation.y = Math.PI / 2;
  archFrame.position.y = 0.1;
  portalGroup.add(archFrame);

  // Swirling green portal interior
  const portalGlow = new THREE.Mesh(
    new THREE.CircleGeometry(1.38, 24, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x2ec4b6, side: THREE.DoubleSide })
  );
  portalGlow.rotation.y = Math.PI / 2;
  portalGlow.position.set(0.05, 0.1, 0);
  portalGroup.add(portalGlow);

  // Neon "DROP LOOT HERE" Floor Zone Ring
  const portalRing = new THREE.Mesh(
    new THREE.RingGeometry(1.55, 2.05, 32),
    new THREE.MeshBasicMaterial({ color: 0x52ff9a, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  portalRing.rotation.x = -Math.PI / 2;
  portalRing.position.set(portalPos.x + 0.5, 0.06, portalPos.z);
  room.add(portalRing);

  // Painted Signboard above Gnome-Hole: "ESCAPE VAN ->"
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 96;
  const sctx = signCanvas.getContext('2d')!;
  sctx.fillStyle = '#22c55e';
  sctx.fillRect(0, 0, 256, 96);
  sctx.strokeStyle = '#ffffff';
  sctx.lineWidth = 8;
  sctx.strokeRect(6, 6, 244, 84);
  sctx.fillStyle = '#052e16';
  sctx.font = '900 32px sans-serif';
  sctx.textAlign = 'center';
  sctx.fillText('LOOT EXIT', 128, 44);
  sctx.font = 'bold 20px sans-serif';
  sctx.fillText('DROP LOOT HERE!', 128, 74);
  const signTex = new THREE.CanvasTexture(signCanvas);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.95, 2.5),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(0.15, 2.25, 0);
  portalGroup.add(sign);
  room.add(portalGroup);

  // ===== 6. ANGRY SECURITY ROOMBA PATROL BOT =====
  const roomba = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.1, 0.34, 24), m(0x1f242d, 0.3, 0.5));
  rBody.position.y = 0.2;
  const rTopRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 24), m(0xe63946, 0.2, 0.4));
  rTopRing.rotation.x = Math.PI / 2;
  rTopRing.position.y = 0.38;
  const rEye = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2a55 })
  );
  rEye.position.set(0, 0.34, 0.85);
  // Angry eyebrows on the Roomba!
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.08), m(0xffffff, 0.3));
  browL.position.set(-0.22, 0.48, 0.72);
  browL.rotation.z = -0.35;
  const browR = browL.clone();
  browR.position.x = 0.22;
  browR.rotation.z = 0.35;
  roomba.add(rBody, rTopRing, rEye, browL, browR);
  roomba.position.set(4.5, 0, -2.5);
  addShadows(roomba);
  scene.add(roomba);

  // ===== 7. 12 KNOCKABLE PHYSICS PROPS (Chaos Clutter!) =====
  const clutterSpecs = [
    // Tippable soda cans / paper cups
    { kind: 'cup', x: -5.5, z: -2.0, col: 0xff595e },
    { kind: 'cup', x: -4.6, z: -1.4, col: 0x1982c4 },
    { kind: 'cup', x: 3.8, z: 4.5, col: 0xffca3a },
    { kind: 'cup', x: 4.4, z: 4.9, col: 0x8ac926 },
    // Tumbling hardcover books
    { kind: 'book', x: -6.8, z: 1.5, col: 0x6a4c93 },
    { kind: 'book', x: -6.5, z: 2.2, col: 0xff924c },
    { kind: 'book', x: 5.5, z: -5.2, col: 0x1982c4 },
    { kind: 'book', x: 6.1, z: -4.8, col: 0xe63946 },
    // Rolling office mini-stools / traffic cones / trash bins
    { kind: 'bin', x: 3.8, z: -6.5, col: 0x6c757d },
    { kind: 'bin', x: -8.2, z: -6.0, col: 0x495057 },
    { kind: 'chair', x: -2.0, z: -3.2, col: 0x2b2d42 },
    { kind: 'chair', x: 5.2, z: 6.2, col: 0x3d5a80 },
  ];

  for (const sp of clutterSpecs) {
    let mesh: THREE.Object3D;
    let radius = 0.45;
    let halfH = 0.4;
    if (sp.kind === 'cup') {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.56, 12), m(sp.col, 0.35));
      radius = 0.28;
      halfH = 0.28;
    } else if (sp.kind === 'book') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.65), m(sp.col, 0.65));
      radius = 0.52;
      halfH = 0.11;
    } else if (sp.kind === 'bin') {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 1.05, 14), m(sp.col, 0.5, 0.3));
      radius = 0.55;
      halfH = 0.52;
    } else {
      // Rolling Office Chair (hilarious to knock over!)
      const ch = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.2, 1.3), m(sp.col, 0.7));
      seat.position.y = 0.85;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, 0.2), m(sp.col, 0.7));
      back.position.set(0, 1.48, -0.56);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 10), m(0xadb5bd, 0.3, 0.7));
      stem.position.y = 0.42;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.1, 6), m(0x212529, 0.4, 0.5));
      base.position.y = 0.08;
      ch.add(seat, back, stem, base);
      mesh = ch;
      radius = 0.75;
      halfH = 0.05;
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
      fallen: false,
    });
  }

  // ===== 8. BOUNCY TRAMPOLINE PADS + TURBO GNOME LAUNCH FAN =====
  const makeBouncePad = (x: number, y: number, z: number, col: number, power: number) => {
    const pad = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.28, 20), m(col, 0.4));
    base.position.y = 0.14;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.08, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xffef62 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.29;
    pad.add(base, ring);
    pad.position.set(x, y, z);
    room.add(pad);
    bouncePads.push({ pos: new THREE.Vector3(x, y, z), radius: 1.2, power, mesh: pad });
  };
  // Bright yellow-red bounce cushion right in front of the Giant Desk -> BOING straight onto the desk!
  makeBouncePad(-4.8, 0, -3.5, 0xff4d6d, 14.2);
  // Bounce cushion next to the Giant Sofa -> BOING onto sofa or across the room!
  makeBouncePad(6.2, 0, 1.4, 0xfb8500, 13.4);

  // Giant Spinning Floor Air-Cannon Fan (blasts gnomes & loot toward the green LOOT EXIT!)
  const fanPos = new THREE.Vector3(3.6, 0, -1.6);
  const fanBase = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.2, 22), m(0x334155, 0.4, 0.6));
  fanBase.position.set(fanPos.x, 0.1, fanPos.z);
  const fanGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.25, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  fanGlow.rotation.x = -Math.PI / 2;
  fanGlow.position.set(fanPos.x, 0.22, fanPos.z);
  const fanBlades = new THREE.Group();
  fanBlades.position.set(fanPos.x, 0.23, fanPos.z);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.28), m(0x00f5d4, 0.25, 0.5));
    blade.rotation.y = (i * Math.PI) / 4;
    fanBlades.add(blade);
  }
  room.add(fanBase, fanGlow, fanBlades);

  addShadows(room);
  scene.add(room);
  return {
    platforms,
    knockProps,
    portalPos,
    portalRing,
    roomba,
    bouncePads,
    fanPos,
    fanBlades,
    monitorPos,
    setMonitorPanic: drawMonitorScreen,
  };
}

/**
 * 10 Built-in Oversized Absurd Heist Loot Meshes
 */
export function buildBuiltinLootMesh(kind: string): { mesh: THREE.Group; radius: number; height: number } {
  const g = new THREE.Group();
  let radius = 0.65;
  let height = 0.9;

  if (kind === 'toaster') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.74), m(0xdbe2ef, 0.2, 0.82));
    body.position.y = 0.38;
    const toast1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 0.1), m(0xd98a3c, 0.8));
    toast1.position.set(0, 0.86, -0.15);
    const toast2 = toast1.clone();
    toast2.position.z = 0.15;
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.18), m(0xe63946, 0.35));
    lever.position.set(0.62, 0.42, 0);
    g.add(body, toast1, toast2, lever);
    radius = 0.68;
    height = 1.05;
  } else if (kind === 'keyboard') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, 0.7), m(0x22223b, 0.45, 0.25));
    board.position.y = 0.1;
    g.add(board);
    const keyCols = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93];
    for (let i = 0; i < 10; i++) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.14), m(keyCols[i % keyCols.length], 0.3));
      k.position.set(-0.7 + i * 0.155, 0.22, -0.16);
      const k2 = k.clone();
      k2.position.z = 0.08;
      g.add(k, k2);
    }
    radius = 0.85;
    height = 0.35;
  } else if (kind === 'lobster') {
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 8, 12), m(0xe63946, 0.3, 0.25));
    torso.rotation.z = Math.PI / 2;
    torso.position.y = 0.42;
    const clawL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), m(0xd62828, 0.3, 0.25));
    clawL.scale.set(1.3, 0.7, 0.8);
    clawL.position.set(0.75, 0.46, -0.35);
    const clawR = clawL.clone();
    clawR.position.z = 0.35;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 5), m(0xffd166, 0.25, 0.75));
    crown.position.set(0.35, 0.82, 0);
    g.add(torso, clawL, clawR, crown);
    radius = 0.8;
    height = 0.95;
  } else if (kind === 'lucky_cat') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), m(0xfffcf2, 0.3));
    body.scale.set(1, 1.15, 0.92);
    body.position.y = 0.5;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), m(0xfffcf2, 0.3));
    head.position.y = 1.05;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 16), m(0xe63946, 0.4));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.82;
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 14), m(0xffc940, 0.2, 0.8));
    coin.rotation.x = Math.PI / 2;
    coin.position.set(0, 0.52, 0.42);
    const paw = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.28, 6, 8), m(0xfffcf2, 0.3));
    paw.position.set(0.42, 0.98, 0.12);
    g.add(body, head, collar, coin, paw);
    radius = 0.6;
    height = 1.38;
  } else if (kind === 'donuts') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 1.15), m(0xffafcc, 0.65));
    box.position.y = 0.14;
    const donut1 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.1, 10, 16), m(0xff5d8f, 0.35));
    donut1.rotation.x = Math.PI / 2;
    donut1.position.set(-0.24, 0.34, -0.18);
    const donut2 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.1, 10, 16), m(0x7f4f24, 0.35));
    donut2.rotation.x = Math.PI / 2;
    donut2.position.set(0.25, 0.34, 0.16);
    g.add(box, donut1, donut2);
    radius = 0.68;
    height = 0.5;
  } else if (kind === 'safe') {
    const cube = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), m(0x495057, 0.35, 0.65));
    cube.position.y = 0.525;
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 16), m(0xffd166, 0.2, 0.8));
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 0.55, 0.54);
    g.add(cube, dial);
    radius = 0.7;
    height = 1.08;
  } else if (kind === 'cactus') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.28, 0.45, 12), m(0xe07a5f, 0.7));
    pot.position.y = 0.225;
    const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.65, 8, 12), m(0x52b788, 0.6));
    stem.position.y = 0.78;
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.26, 6, 10), m(0x52b788, 0.6));
    arm.position.set(0.28, 0.82, 0);
    arm.rotation.z = -0.6;
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), m(0xff4d6d, 0.4));
    flower.position.y = 1.24;
    g.add(pot, stem, arm, flower);
    radius = 0.52;
    height = 1.32;
  } else if (kind === 'console') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.1, 0.22), m(0x8338ec, 0.4, 0.15));
    body.position.y = 0.55;
    const scr = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.24), m(0x9ef01a, 0.25));
    scr.position.set(0, 0.74, 0);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.25, 10), m(0xff006e, 0.35));
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0.18, 0.32, 0);
    g.add(body, scr, btn);
    radius = 0.55;
    height = 1.15;
  } else {
    // Boss Mug fallback
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.4, 0.9, 16), m(0x1f8a8c, 0.25));
    body.position.y = 0.45;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16, Math.PI * 1.1), m(0x1f8a8c, 0.25));
    handle.position.set(0.42, 0.45, 0);
    handle.rotation.z = -Math.PI / 2;
    g.add(body, handle);
    radius = 0.55;
    height = 0.92;
  }

  return { mesh: addShadows(g), radius, height };
}

/**
 * Giant Human House Slipper that slams down from the ceiling!
 */
export function buildGiantSlipperMesh(): THREE.Group {
  const g = new THREE.Group();
  // Thick foam sole (4.0m long x 2.0m wide)
  const sole = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 4.1), m(0xf8fafc, 0.7));
  sole.position.y = 0.17;
  // Rounded heel & toe caps
  const toe = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.34, 20), m(0xf8fafc, 0.7));
  toe.position.set(0, 0.17, 2.0);
  const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.34, 20), m(0xf8fafc, 0.7));
  heel.position.set(0, 0.17, -2.0);
  // Blue-and-white striped top strap
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 1.6, 18, 1, false, 0, Math.PI), m(0x2563eb, 0.65));
  strap.rotation.z = Math.PI / 2;
  strap.rotation.y = Math.PI / 2;
  strap.position.set(0, 0.34, 0.4);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.38, 18, 1, false, 0, Math.PI), m(0x38bdf8, 0.5));
  stripe.rotation.z = Math.PI / 2;
  stripe.rotation.y = Math.PI / 2;
  stripe.position.set(0, 0.34, 0.4);
  // Bright red rubber tread bottom (visible as it descends!)
  const tread = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.08, 4.4), m(0xef4444, 0.8));
  tread.position.y = 0.01;
  g.add(sole, toe, heel, strap, stripe, tread);
  return addShadows(g);
}

/**
 * $5,000 SUPER MEGA CO-OP LOOT: Giant Boss Leather Gaming Chair (Needs 3 Gnomes to Carry!)
 */
export function buildMegaGamingChairLoot(): { mesh: THREE.Group; radius: number; height: number } {
  const g = new THREE.Group();
  // 5-star gold wheel base
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 1.05), m(0x222228, 0.4, 0.6));
    arm.position.set(Math.sin(a) * 0.48, 0.16, Math.cos(a) * 0.48);
    arm.rotation.y = a;
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10), m(0xffd166, 0.3, 0.7));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(a) * 0.92, 0.11, Math.cos(a) * 0.92);
    g.add(arm, wheel);
  }
  const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.8, 12), m(0xadb5bd, 0.25, 0.8));
  piston.position.y = 0.56;
  // Thick gaming seat cushion
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.28, 1.55), m(0x18181b, 0.55));
  seat.position.y = 1.04;
  const seatStripe = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 1.35), m(0xe63946, 0.45));
  seatStripe.position.y = 1.08;
  // Tall racing backrest
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.05, 0.32), m(0x18181b, 0.5));
  back.position.set(0, 2.1, -0.68);
  back.rotation.x = -0.1;
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.9, 0.45), m(0xe63946, 0.45));
  sideL.position.set(-0.76, 2.08, -0.58);
  const sideR = sideL.clone();
  sideR.position.x = 0.76;
  // Gold Boss Headrest Pillow + Crown
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.38, 0.26), m(0xffd166, 0.4, 0.35));
  pillow.position.set(0, 2.86, -0.54);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.5, 5), m(0xffc300, 0.2, 0.85));
  crown.position.set(0, 3.36, -0.66);
  // Armrests
  for (const ax of [-0.88, 0.88]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.16), m(0x3f3f46, 0.4, 0.5));
    post.position.set(ax, 1.35, -0.05);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.92), m(0x00f5d4, 0.3, 0.3));
    pad.position.set(ax, 1.66, 0.05);
    g.add(post, pad);
  }
  g.add(piston, seat, seatStripe, back, sideL, sideR, pillow, crown);
  return { mesh: addShadows(g), radius: 1.35, height: 3.5 };
}


import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import fs from 'node:fs';
import path from 'node:path';

// Minimal FileReader polyfill for GLTFExporter binary mode in Node
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend({ target: this });
        if (this.onload) this.onload({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        if (this.onloadend) this.onloadend({ target: this });
        if (this.onload) this.onload({ target: this });
      });
    }
  };
}

const outDir = path.resolve('public/models');
fs.mkdirSync(outDir, { recursive: true });

function exportGlb(object3D, filename) {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      object3D,
      (result) => {
        const buf = Buffer.from(result);
        const dest = path.join(outDir, filename);
        fs.writeFileSync(dest, buf);
        console.log(`Generated ${filename} (${buf.length} bytes)`);
        resolve(dest);
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

function mat(color, roughness = 0.4, metalness = 0.1) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

// 1. Boss Coffee Mug
function buildBossMug() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.42, 0.95, 20), mat(0x1f8a8c, 0.25, 0.15));
  body.position.y = 0.48;
  g.add(body);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.045, 10, 24), mat(0xf6f3ea, 0.3, 0.05));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.94;
  g.add(rim);

  const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 18), mat(0x4a2914, 0.2, 0.05));
  coffee.position.y = 0.88;
  g.add(coffee);

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.08), mat(0xffc940, 0.3, 0.6));
  badge.position.set(0, 0.5, 0.42);
  g.add(badge);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 10, 18, Math.PI * 1.15), mat(0x1f8a8c, 0.25, 0.15));
  handle.position.set(0.44, 0.5, 0);
  handle.rotation.z = -Math.PI / 2;
  g.add(handle);

  return g;
}

// 2. Golden Chrome Toaster
function buildGoldenToaster() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.72), mat(0x2d3436, 0.6, 0.2));
  base.position.y = 0.06;
  g.add(base);

  const shell = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.66, 0.64), mat(0xf4c430, 0.22, 0.78));
  shell.position.y = 0.42;
  g.add(shell);

  for (const dz of [-0.14, 0.14]) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.11), mat(0x1c1c1e, 0.8, 0.1));
    slot.position.set(0, 0.74, dz);
    g.add(slot);

    const toast = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.08), mat(0xd68c45, 0.8, 0));
    toast.position.set(0, 0.88, dz);
    g.add(toast);
  }

  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.16), mat(0xe63946, 0.35, 0.2));
  lever.position.set(0.56, 0.44, 0);
  g.add(lever);

  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 14), mat(0xeaecef, 0.25, 0.6));
  dial.rotation.z = Math.PI / 2;
  dial.position.set(0.53, 0.24, 0.18);
  g.add(dial);

  return g;
}

// 3. Cyber Duck Trophy
function buildCyberDuckTrophy() {
  const g = new THREE.Group();
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.22, 16), mat(0x2a2438, 0.4, 0.5));
  ped.position.y = 0.11;
  g.add(ped);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), mat(0xffd23f, 0.25, 0.4));
  body.scale.set(1.2, 0.85, 0.95);
  body.position.set(0, 0.52, 0);
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), mat(0xffd23f, 0.25, 0.4));
  head.position.set(0.24, 0.9, 0);
  g.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 10), mat(0xff5a36, 0.35, 0.1));
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.55, 0.86, 0);
  g.add(beak);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.44), mat(0x00f5d4, 0.15, 0.8));
  visor.position.set(0.38, 0.94, 0);
  g.add(visor);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 5), mat(0xff2a85, 0.25, 0.6));
  crown.position.set(0.22, 1.22, 0);
  g.add(crown);

  return g;
}

// 4. Articulated 3-Eyed Alien Suit Burglar (with proper hip & shoulder limb pivots for real walking!)
function buildAlienBurglar() {
  const g = new THREE.Group();
  g.name = 'AlienBurglarRoot';

  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.y = 0.36;
  g.add(hips);

  // Articulated Left & Right Legs with dress shoes!
  const makeLeg = (name, dx) => {
    const legPivot = new THREE.Group();
    legPivot.name = name;
    legPivot.position.set(dx, 0, 0);
    const pant = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.2, 6, 12), mat(0x1f2430, 0.65, 0.1));
    pant.position.y = -0.15;
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.1, 6, 10), mat(0x111318, 0.4, 0.25));
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.3, 0.045);
    legPivot.add(pant, shoe);
    return legPivot;
  };
  hips.add(makeLeg('LeftUpLeg', 0.135));
  hips.add(makeLeg('RightUpLeg', -0.135));

  // Spine / Torso
  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.y = 0.06;
  hips.add(spine);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.44, 16), mat(0x2b3044, 0.55, 0.12));
  torso.position.y = 0.2;
  spine.add(torso);
  const shirtV = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.18, 4), mat(0xe8e4dc, 0.7, 0.05));
  shirtV.rotation.x = Math.PI;
  shirtV.position.set(0, 0.34, 0.19);
  spine.add(shirtV);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.26, 0.04), mat(0xc93545, 0.48, 0.1));
  tie.position.set(0, 0.21, 0.23);
  spine.add(tie);

  // Articulated Left & Right Arms hanging naturally at sides with green alien hands!
  const makeArm = (name, dx) => {
    const armPivot = new THREE.Group();
    armPivot.name = name;
    armPivot.position.set(dx, 0.36, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.22, 6, 10), mat(0x2b3044, 0.55, 0.12));
    sleeve.position.y = -0.13;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.04, 10), mat(0xe8e4dc, 0.7, 0.05));
    cuff.position.y = -0.24;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 10), mat(0x63ba2d, 0.42, 0.08));
    hand.position.y = -0.29;
    armPivot.add(sleeve, cuff, hand);
    armPivot.rotation.z = dx > 0 ? 0.12 : -0.12;
    return armPivot;
  };
  spine.add(makeArm('LeftArm', 0.285));
  spine.add(makeArm('RightArm', -0.285));

  // Articulated Head Pivot
  const headPivot = new THREE.Group();
  headPivot.name = 'Head';
  headPivot.position.y = 0.46;
  spine.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), mat(0x63ba2d, 0.42, 0.08));
  head.scale.set(1.08, 0.92, 0.96);
  head.position.y = 0.19;
  headPivot.add(head);

  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.15), mat(0x14161c, 0.6, 0.1));
  mask.position.set(0, 0.2, 0.19);
  headPivot.add(mask);

  for (const ex of [-0.12, 0, 0.12]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), mat(0xf2d238, 0.15, 0.2));
    eye.position.set(ex, 0.21 + (ex === 0 ? 0.045 : 0), 0.27);
    headPivot.add(eye);
  }
  for (const ax of [-0.13, 0.13]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), mat(0x63ba2d, 0.45, 0.08));
    stalk.position.set(ax, 0.49, 0);
    stalk.rotation.z = ax > 0 ? -0.3 : 0.3;
    headPivot.add(stalk);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), mat(0x28c7b7, 0.25, 0.35));
    orb.position.set(ax * 1.4, 0.61, 0);
    headPivot.add(orb);
  }

  return g;
}

await exportGlb(buildBossMug(), 'boss-coffee-mug.glb');
await exportGlb(buildGoldenToaster(), 'golden-toaster.glb');
await exportGlb(buildCyberDuckTrophy(), 'cyber-duck-trophy.glb');
await exportGlb(buildAlienBurglar(), 'alien-burglar.glb');
console.log('ALL_GLBS_READY');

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

// 4. Alien Suit Burglar (Meshy Character Swap sample!)
function buildAlienBurglar() {
  const g = new THREE.Group();
  // Legs
  for (const dx of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.18, 6, 10), mat(0x1e222b, 0.6, 0.1));
    leg.position.set(dx, 0.16, 0);
    g.add(leg);
  }
  // Suit torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.46, 14), mat(0x2b2d42, 0.5, 0.15));
  torso.position.y = 0.52;
  g.add(torso);
  // Red tie
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.04), mat(0xef233c, 0.4, 0.1));
  tie.position.set(0, 0.52, 0.23);
  g.add(tie);
  // Arms
  for (const dx of [-0.3, 0.3]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.22, 6, 10), mat(0x2b2d42, 0.5, 0.15));
    arm.position.set(dx, 0.54, 0.04);
    arm.rotation.z = dx > 0 ? -0.35 : 0.35;
    g.add(arm);
  }
  // Lime green alien head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), mat(0x70e000, 0.35, 0.1));
  head.scale.set(1.08, 0.92, 0.96);
  head.position.y = 0.96;
  g.add(head);
  // Black burglar mask band
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.13, 0.16), mat(0x111116, 0.6, 0.1));
  mask.position.set(0, 0.97, 0.2);
  g.add(mask);
  // 3 glowing yellow eyes
  for (const ex of [-0.12, 0, 0.12]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat(0xffee32, 0.1, 0.2));
    eye.position.set(ex, 0.98 + (ex === 0 ? 0.05 : 0), 0.28);
    g.add(eye);
  }
  // Twin antennae
  for (const ax of [-0.14, 0.14]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8), mat(0x70e000, 0.4, 0.1));
    stalk.position.set(ax, 1.28, 0);
    stalk.rotation.z = ax > 0 ? -0.3 : 0.3;
    g.add(stalk);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(0x00f5d4, 0.2, 0.4));
    orb.position.set(ax * 1.4, 1.4, 0);
    g.add(orb);
  }

  return g;
}

await exportGlb(buildBossMug(), 'boss-coffee-mug.glb');
await exportGlb(buildGoldenToaster(), 'golden-toaster.glb');
await exportGlb(buildCyberDuckTrophy(), 'cyber-duck-trophy.glb');
await exportGlb(buildAlienBurglar(), 'alien-burglar.glb');
console.log('ALL_GLBS_READY');

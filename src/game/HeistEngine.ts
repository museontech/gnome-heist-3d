import * as THREE from 'three';
import { audio } from './audio';
import { buildBuiltinLootMesh, buildGiantRoom, buildGnomeMesh } from './builders';
import { cloneLoadedAsset, LoadedAsset } from './modelLoader';
import { GnomeAgent, HudSnapshot, KnockProp, LootItem, PlatformBox } from './types';

interface DropBeam {
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

const GNOME_QUIPS_SEEK = [
  'WE GOTTA STEAL THE TOASTER!',
  'ON ME BOYS!!',
  'SHHH... STEALTH MODE!',
  'THAT LOOKS EXPENSIVE!!',
  'GRAB EVERYTHING!',
];

const GNOME_QUIPS_HAUL = [
  'SO HEAVY!! MY TINY BACK!',
  'TO THE GNOME HOLE!!',
  'MOVE! BIG LOOT COMING!',
  'HEHEHE IT IS OURS!!',
  'DO NOT DROP IT!!',
];

const GNOME_QUIPS_MESHY = [
  'NEW MESHY LOOT!! STEAL IT!!',
  'WHOA!! FRESH 3D TARGET!!',
  'DIBS ON THE NEW LOOT!!',
  'BOSS WONT MISS THIS!!',
];

const CREW_NAMES = ['Pip', 'Bramble', 'Crumb', 'Nugget', 'Sprout', 'Gizmo', 'Mochi', 'Pickles'];
const CREW_HATS = [0x3a86ff, 0x2ec4b6, 0x9b5de5, 0xfb8500, 0xff006e, 0x8ac926, 0xffbe0b];
const CREW_TUNICS = [0x1d3557, 0x2d6a4f, 0x5a189a, 0x9c6644, 0x7209b7, 0x386641, 0x3d405b];

export class HeistEngine {
  private container: HTMLElement;
  private bubbleLayer: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;

  private platforms: PlatformBox[] = [];
  private knockProps: KnockProp[] = [];
  private loots: LootItem[] = [];
  private gnomes: GnomeAgent[] = [];
  private dropBeams: DropBeam[] = [];
  private particles: BurstParticle[] = [];

  private portalPos = new THREE.Vector3(-12.2, 0, -2.5);
  private portalRing!: THREE.Mesh;
  private roomba!: THREE.Group;
  private roombaAngle = 0;
  private roombaSpeed = 3.1;

  // Player & game stats
  private cash = 0;
  private stolenCount = 0;
  private chaosScore = 0;
  private noiseLevel = 0;
  private meshyLootCount = 0;
  private activeCharacterName = 'Classic Garden Gnome';
  private customCharacterAsset: LoadedAsset | null = null;
  private customAppliesToCrew = false;

  // Camera orbit & cinematic focus
  private camYaw = 0.35;
  private camPitch = 0.52;
  private camDist = 9.5;
  private isOrbiting = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private cinematicTimer = 0;
  private cinematicFocus = new THREE.Vector3();
  private camShake = 0;
  public viralMode = false;

  // Banner alert
  private alertText = 'GRAB GIANT LOOT [E] · TOSS INTO GREEN LOOT EXIT [F]';
  private alertTimer = 5;

  // Input state
  private keys = new Set<string>();
  private time = 0;
  private lastFrame = 0;
  private hudTimer = 0;
  private rafId = 0;

  // Bubble DOM pool
  private bubbleEls = new Map<string, HTMLDivElement>();

  constructor(
    container: HTMLElement,
    bubbleLayer: HTMLElement,
    onHud: (snap: HudSnapshot) => void
  ) {
    this.container = container;
    this.bubbleLayer = bubbleLayer;
    this.onHud = onHud;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdfeff7);
    this.scene.fog = new THREE.Fog(0xdfeff7, 26, 52);

    this.camera = new THREE.PerspectiveCamera(
      52,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      100
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    this.setupLights();
    const room = buildGiantRoom(this.scene);
    this.platforms = room.platforms;
    this.knockProps = room.knockProps;
    this.portalPos = room.portalPos;
    this.portalRing = room.portalRing;
    this.roomba = room.roomba;

    this.spawnInitialLoot();
    this.spawnInitialCrew();
    this.bindInput();
    this.emitHud();
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight(0xfffdf5, 0xb68d68, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5de, 1.35);
    sun.position.set(8, 16, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 42;
    const d = 16;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x9be7ff, 0.42);
    fill.position.set(-12, 8, -8);
    this.scene.add(fill);
  }

  private spawnInitialLoot() {
    const specs = [
      // On Coworker Desk (y = 2.6)
      { kind: 'toaster', name: 'Chrome Pop-Up Toaster', value: 450, weight: 1.1, x: -4.8, y: 2.6, z: -6.8 },
      { kind: 'keyboard', name: 'RGB Mechanical Keyboard', value: 850, weight: 1.0, x: -1.6, y: 2.6, z: -6.2 },
      { kind: 'mug', name: "Boss's #1 Coffee Mug", value: 600, weight: 0.9, x: 1.1, y: 2.6, z: -6.7 },
      // On Coffee Table (y = 1.35)
      { kind: 'lobster', name: 'Golden Lobster Statue', value: 1200, weight: 1.35, x: 0.5, y: 1.35, z: 1.4 },
      { kind: 'donuts', name: 'Giant Pink Donut Box', value: 350, weight: 0.8, x: 2.1, y: 1.35, z: 1.8 },
      // On Giant Sofa (y = 1.42)
      { kind: 'console', name: 'Retro Pocket Console', value: 500, weight: 0.85, x: 8.8, y: 1.42, z: 0.2 },
      // On Cardboard Box (y = 1.6)
      { kind: 'lucky_cat', name: 'Giant Lucky Cat', value: 950, weight: 1.25, x: -9.4, y: 1.6, z: 3.6 },
      // On Floor (easy immediate grabs!)
      { kind: 'cactus', name: 'Desk Cactus Pot', value: 300, weight: 0.85, x: -4.2, y: 0, z: 4.2 },
      { kind: 'safe', name: 'Heavy Mini Gold Safe', value: 1500, weight: 1.55, x: 5.2, y: 0, z: -4.0 },
    ];

    for (const s of specs) {
      const built = buildBuiltinLootMesh(s.kind);
      this.registerLoot(built.mesh, {
        name: s.name,
        value: s.value,
        weight: s.weight,
        radius: built.radius,
        height: built.height,
        pos: new THREE.Vector3(s.x, s.y, s.z),
        isMeshyCustom: false,
        priority: false,
      });
    }
  }

  private registerLoot(
    mesh: THREE.Object3D,
    opts: {
      name: string;
      value: number;
      weight: number;
      radius: number;
      height: number;
      pos: THREE.Vector3;
      isMeshyCustom: boolean;
      priority: boolean;
    }
  ): LootItem {
    mesh.position.copy(opts.pos);
    this.scene.add(mesh);

    let highlightRing: THREE.Mesh | undefined;
    if (opts.isMeshyCustom) {
      highlightRing = new THREE.Mesh(
        new THREE.RingGeometry(opts.radius * 0.9, opts.radius * 1.22, 28),
        new THREE.MeshBasicMaterial({
          color: 0x00f5d4,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        })
      );
      highlightRing.rotation.x = -Math.PI / 2;
      highlightRing.position.set(opts.pos.x, opts.pos.y + 0.06, opts.pos.z);
      this.scene.add(highlightRing);
    }

    const item: LootItem = {
      id: `loot_${Math.random().toString(36).slice(2, 8)}`,
      name: opts.name,
      value: opts.value,
      weight: opts.weight,
      mesh,
      radius: opts.radius,
      height: opts.height,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      carrierId: null,
      stolen: false,
      isMeshyCustom: opts.isMeshyCustom,
      priority: opts.priority,
      highlightRing,
      dropBeamTimer: opts.isMeshyCustom ? 2.4 : 0,
    };
    this.loots.push(item);
    return item;
  }

  private spawnInitialCrew() {
    // Player Gnome (Red Classic Hat!) near center-left facing the coffee table & desk
    this.createGnome('Boss Gnome (You)', true, new THREE.Vector3(-4.5, 0, 1.8), 0xe63946, 0x2a6f97);
    // 3 AI Gnome Crewmates!
    this.createGnome('Pip', false, new THREE.Vector3(-2.4, 0, 3.8), CREW_HATS[0], CREW_TUNICS[0]);
    this.createGnome('Bramble', false, new THREE.Vector3(-6.2, 0, -0.5), CREW_HATS[1], CREW_TUNICS[1]);
    this.createGnome('Crumb', false, new THREE.Vector3(2.2, 0, 5.2), CREW_HATS[2], CREW_TUNICS[2]);
  }

  private createGnome(
    name: string,
    isPlayer: boolean,
    pos: THREE.Vector3,
    hatColor: number,
    tunicColor: number
  ): GnomeAgent {
    const root = new THREE.Group();
    root.position.copy(pos);

    let visual: THREE.Object3D;
    let mixer: THREE.AnimationMixer | null = null;
    let hasRigAnims = false;

    if (this.customCharacterAsset && (isPlayer || this.customAppliesToCrew)) {
      visual = cloneLoadedAsset(this.customCharacterAsset);
      if (this.customCharacterAsset.animations.length > 0) {
        mixer = new THREE.AnimationMixer(visual);
        const clip = this.customCharacterAsset.animations[0];
        mixer.clipAction(clip).play();
        hasRigAnims = true;
      }
    } else {
      visual = buildGnomeMesh(hatColor, tunicColor);
    }

    root.add(visual);
    this.scene.add(root);

    const agent: GnomeAgent = {
      id: isPlayer ? 'player' : `ai_${Math.random().toString(36).slice(2, 7)}`,
      name,
      isPlayer,
      root,
      visual,
      mixer,
      hasRigAnims,
      hatColor,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      yaw: 0,
      grounded: true,
      carryingLootId: null,
      bonkTimer: 0,
      waddlePhase: Math.random() * Math.PI * 2,
      aiState: 'seek',
      aiTargetLootId: null,
      aiTimer: 0.4 + Math.random() * 0.8,
      bubbleText: isPlayer ? '' : GNOME_QUIPS_SEEK[Math.floor(Math.random() * GNOME_QUIPS_SEEK.length)],
      bubbleTimer: isPlayer ? 0 : 3.2 + Math.random() * 2,
    };
    this.gnomes.push(agent);
    return agent;
  }

  public spawnChaosCrew(extraCount = 3) {
    const currentAi = this.gnomes.filter((g) => !g.isPlayer).length;
    const toSpawn = Math.min(extraCount, Math.max(0, 8 - currentAi));
    for (let i = 0; i < toSpawn; i++) {
      const idx = (currentAi + i) % CREW_NAMES.length;
      const spawnPos = new THREE.Vector3(
        this.portalPos.x + 2.2 + Math.random() * 2,
        0,
        this.portalPos.z + (Math.random() - 0.5) * 3
      );
      const g = this.createGnome(
        CREW_NAMES[idx],
        false,
        spawnPos,
        CREW_HATS[idx % CREW_HATS.length],
        CREW_TUNICS[idx % CREW_TUNICS.length]
      );
      g.bubbleText = 'REINFORCEMENTS HAVE ARRIVED!!';
      g.bubbleTimer = 3.5;
      this.spawnBurst(spawnPos, 0x52ff9a, 10);
    }
    this.setAlert(`CHAOS CREW DEPLOYED! ${this.gnomes.length} BURGLARS IN THE ROOM!`, 3.5);
    audio.playSwap();
    this.emitHud();
  }

  /**
   * Drop a Meshy 3D Model (GLB/GLTF/FBX/OBJ) into the room with dramatic 3D hologram drop beam!
   */
  public dropCustomLoot(
    asset: LoadedAsset,
    name: string,
    value: number,
    scaleMultiplier = 1.4
  ) {
    const mesh = cloneLoadedAsset(asset);
    mesh.scale.multiplyScalar(scaleMultiplier);

    // Measure actual bounds after scale
    const box = new THREE.Box3().setFromObject(mesh);
    const size = new THREE.Vector3();
    box.getSize(size);
    const radius = Math.max(0.5, Math.min(1.25, Math.max(size.x, size.z) * 0.5));
    const height = Math.max(0.6, size.y);

    // Drop onto a visible prime spot (alternating between Coworker Desk & Center Coffee Table/Rug)
    const spots = [
      new THREE.Vector3(-1.2 + (Math.random() - 0.5) * 2.5, 6.5, -6.4), // drops onto Giant Desk
      new THREE.Vector3(0.6 + (Math.random() - 0.5) * 2.0, 6.2, 1.5), // drops onto Coffee Table
      new THREE.Vector3(-2.5 + (Math.random() - 0.5) * 3.0, 5.8, 4.4), // drops onto Carpet Floor
    ];
    const dropPos = spots[this.meshyLootCount % spots.length];
    this.meshyLootCount += 1;

    const item = this.registerLoot(mesh, {
      name: name || asset.name.replace(/\.[^.]+$/, ''),
      value: Math.max(100, Math.round(value)),
      weight: Math.min(1.7, 0.8 + scaleMultiplier * 0.35),
      radius,
      height,
      pos: dropPos,
      isMeshyCustom: true,
      priority: true,
    });
    item.vel.set(0, -2.5, 0);

    // Glowing Cyan/Gold 3D Materialization Hologram Drop Beam!
    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.85, radius * 1.1, 10, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x00f5d4,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beamMesh.position.set(dropPos.x, 5, dropPos.z);
    this.scene.add(beamMesh);

    const beamRing = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.6, radius * 1.35, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    beamRing.rotation.x = -Math.PI / 2;
    beamRing.position.set(dropPos.x, 0.1, dropPos.z);
    this.scene.add(beamRing);
    this.dropBeams.push({ mesh: beamMesh, ring: beamRing, life: 2.2, maxLife: 2.2 });

    // Cinematic camera focus & shake!
    this.cinematicFocus.set(dropPos.x, 2.2, dropPos.z);
    this.cinematicTimer = 2.0;
    this.camShake = 0.25;
    this.spawnBurst(new THREE.Vector3(dropPos.x, 3.0, dropPos.z), 0x00f5d4, 18);

    // Alert all free AI gnomes to immediately rush the new Meshy 3D target!
    for (const g of this.gnomes) {
      if (!g.isPlayer && !g.carryingLootId) {
        g.aiState = 'seek';
        g.aiTargetLootId = item.id;
        g.bubbleText = GNOME_QUIPS_MESHY[Math.floor(Math.random() * GNOME_QUIPS_MESHY.length)];
        g.bubbleTimer = 4.0;
      }
    }

    this.setAlert(`MESHY 3D TARGET DROPPED: ${item.name.toUpperCase()} ($${item.value})!`, 4.5);
    audio.playMeshyDrop();
    this.emitHud();
  }

  /**
   * Swap Player or Entire Gnome Crew into a Meshy Auto-Rigged / Custom 3D Character!
   */
  public applyCustomCharacter(asset: LoadedAsset, label: string, applyToCrew: boolean) {
    this.customCharacterAsset = asset;
    this.customAppliesToCrew = applyToCrew;
    this.activeCharacterName = label;

    for (const g of this.gnomes) {
      if (!g.isPlayer && !applyToCrew) continue;
      g.root.remove(g.visual);
      const nextVis = cloneLoadedAsset(asset);
      g.visual = nextVis;
      g.root.add(nextVis);
      if (asset.animations.length > 0) {
        g.mixer = new THREE.AnimationMixer(nextVis);
        g.mixer.clipAction(asset.animations[0]).play();
        g.hasRigAnims = true;
      } else {
        g.mixer = null;
        g.hasRigAnims = false;
      }
      this.spawnBurst(g.pos.clone().add(new THREE.Vector3(0, 0.7, 0)), 0xffbe0b, 12);
      if (!g.isPlayer) {
        g.bubbleText = 'LOOK AT MY NEW MESHY BODY!!';
        g.bubbleTimer = 3.5;
      }
    }

    this.setAlert(
      applyToCrew
        ? `ENTIRE CREW SWAPPED TO MESHY 3D: ${label.toUpperCase()}!`
        : `PLAYER SWAPPED TO MESHY 3D: ${label.toUpperCase()}!`,
      4.2
    );
    audio.playSwap();
    this.emitHud();
  }

  public restoreDefaultGnomes() {
    this.customCharacterAsset = null;
    this.customAppliesToCrew = false;
    this.activeCharacterName = 'Classic Garden Gnome';
    for (let i = 0; i < this.gnomes.length; i++) {
      const g = this.gnomes[i];
      g.root.remove(g.visual);
      g.visual = buildGnomeMesh(
        g.isPlayer ? 0xe63946 : CREW_HATS[i % CREW_HATS.length],
        g.isPlayer ? 0x2a6f97 : CREW_TUNICS[i % CREW_TUNICS.length]
      );
      g.root.add(g.visual);
      g.mixer = null;
      g.hasRigAnims = false;
    }
    this.setAlert('RESTORED CLASSIC GARDEN GNOMES!', 3.0);
    audio.playSwap();
    this.emitHud();
  }

  public setViralMode(enabled: boolean) {
    this.viralMode = enabled;
    this.camera.fov = enabled ? 44 : 52;
    this.camera.updateProjectionMatrix();
    this.emitHud();
  }

  public resetHeist() {
    for (const l of this.loots) {
      this.scene.remove(l.mesh);
      if (l.highlightRing) this.scene.remove(l.highlightRing);
    }
    this.loots = [];
    for (const g of this.gnomes) {
      g.carryingLootId = null;
      g.aiTargetLootId = null;
      if (g.isPlayer) {
        g.pos.set(-4.5, 0, 1.8);
        g.vel.set(0, 0, 0);
      }
    }
    this.cash = 0;
    this.stolenCount = 0;
    this.chaosScore = 0;
    this.noiseLevel = 0;
    this.spawnInitialLoot();
    this.setAlert('ROOM RESTOCKED! READY FOR ANOTHER HEIST TAKE!', 3.5);
    audio.playSwap();
    this.emitHud();
  }

  public setAlert(msg: string, duration = 3.5) {
    this.alertText = msg;
    this.alertTimer = duration;
  }

  private bindInput() {
    window.addEventListener('resize', () => this.onResize());

    window.addEventListener('keydown', (e) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === ' ') {
        e.preventDefault();
        this.playerJump();
      } else if (k === 'e') {
        this.playerGrabOrDrop();
      } else if (k === 'f') {
        this.playerYeet();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        this.playerYeet();
        return;
      }
      this.isOrbiting = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.isOrbiting) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.camYaw -= dx * 0.0065;
      this.camPitch = Math.max(0.22, Math.min(1.15, this.camPitch + dy * 0.005));
    });
    window.addEventListener('pointerup', () => {
      this.isOrbiting = false;
    });
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.camDist = Math.max(5.5, Math.min(16, this.camDist + e.deltaY * 0.008));
      },
      { passive: false }
    );
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  public onResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private getPlayer(): GnomeAgent {
    return this.gnomes[0];
  }

  private playerJump() {
    const p = this.getPlayer();
    if (!p || !p.grounded || p.bonkTimer > 0) return;
    p.vel.y = p.carryingLootId ? 7.6 : 8.8;
    p.grounded = false;
    audio.playJump();
  }

  public playerGrabOrDrop() {
    const p = this.getPlayer();
    if (!p || p.bonkTimer > 0) return;

    if (p.carryingLootId) {
      const loot = this.loots.find((l) => l.id === p.carryingLootId);
      if (loot) {
        loot.carrierId = null;
        const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        loot.mesh.position.copy(p.pos).addScaledVector(fwd, 1.0).add(new THREE.Vector3(0, 0.5, 0));
        loot.vel.copy(fwd).multiplyScalar(2.4).add(new THREE.Vector3(0, 1.5, 0));
      }
      p.carryingLootId = null;
      audio.playClatter();
      this.emitHud();
      return;
    }

    const nearest = this.findNearestFreeLoot(p.pos, 2.5);
    if (nearest) {
      nearest.carrierId = p.id;
      p.carryingLootId = nearest.id;
      this.addNoise(10);
      p.bubbleText = nearest.isMeshyCustom ? 'GOT THE MESHY LOOT!!' : `STOLE ${nearest.name.toUpperCase()}!`;
      p.bubbleTimer = 2.6;
      audio.playGrab();
      this.emitHud();
    }
  }

  public playerYeet() {
    const p = this.getPlayer();
    if (!p || !p.carryingLootId) return;
    const loot = this.loots.find((l) => l.id === p.carryingLootId);
    if (!loot) return;

    loot.carrierId = null;
    p.carryingLootId = null;
    const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    loot.mesh.position.copy(p.pos).addScaledVector(fwd, 0.9).add(new THREE.Vector3(0, 1.15, 0));
    loot.vel.copy(fwd).multiplyScalar(10.5 / Math.sqrt(loot.weight)).add(new THREE.Vector3(0, 5.2, 0));
    loot.rotVel.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
    this.addNoise(22);
    this.chaosScore += 50;
    p.bubbleText = 'YEET!!';
    p.bubbleTimer = 1.6;
    audio.playYeet();
    this.emitHud();
  }

  private findNearestFreeLoot(pos: THREE.Vector3, maxDist: number, preferPriority = false): LootItem | null {
    let best: LootItem | null = null;
    let bestScore = Infinity;
    for (const l of this.loots) {
      if (l.stolen || l.carrierId) continue;
      const d = pos.distanceTo(l.mesh.position);
      if (d > maxDist) continue;
      const score = preferPriority && l.priority ? d * 0.2 : d;
      if (score < bestScore) {
        bestScore = score;
        best = l;
      }
    }
    return best;
  }

  private getFloorHeightAt(x: number, z: number, currentY: number): number {
    let h = 0;
    for (const pl of this.platforms) {
      if (x >= pl.minX - 0.25 && x <= pl.maxX + 0.25 && z >= pl.minZ - 0.25 && z <= pl.maxZ + 0.25) {
        if (currentY >= pl.topY - 0.62) {
          h = Math.max(h, pl.topY);
        }
      }
    }
    return h;
  }

  private addNoise(amount: number) {
    this.noiseLevel = Math.min(100, this.noiseLevel + amount);
  }

  private spawnBurst(pos: THREE.Vector3, color: number, count = 12) {
    const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          3 + Math.random() * 5,
          (Math.random() - 0.5) * 7
        ),
        life: 0.55 + Math.random() * 0.45,
      });
    }
  }

  public start() {
    this.lastFrame = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stop() {
    cancelAnimationFrame(this.rafId);
  }

  private update(dt: number) {
    this.time += dt;
    this.noiseLevel = Math.max(0, this.noiseLevel - dt * 5.5);
    if (this.alertTimer > 0) this.alertTimer = Math.max(0, this.alertTimer - dt);
    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 1.4);

    // Pulse green portal ring
    const pScale = 1 + Math.sin(this.time * 4) * 0.06;
    this.portalRing.scale.set(pScale, pScale, 1);

    this.updateRoomba(dt);
    for (const g of this.gnomes) {
      if (g.isPlayer) this.updatePlayer(g, dt);
      else this.updateAiGnome(g, dt);
      this.animateGnomeVisual(g, dt);
    }
    this.updateLoots(dt);
    this.updateKnockProps(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.updateSpeechBubbles();

    this.hudTimer += dt;
    if (this.hudTimer >= 0.15) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateRoomba(dt: number) {
    // Angry Roomba hunts the loudest / carrying floor gnome, or patrols a figure-8!
    let targetX = Math.sin(this.time * 0.42) * 7.2;
    let targetZ = Math.cos(this.time * 0.65) * 5.6 - 0.5;

    if (this.noiseLevel > 28) {
      let loudest: GnomeAgent | null = null;
      let minDist = 11;
      for (const g of this.gnomes) {
        if (g.pos.y > 0.6 || g.bonkTimer > 0) continue;
        const d = g.pos.distanceTo(this.roomba.position);
        if (d < minDist && (g.carryingLootId || g.isPlayer)) {
          minDist = d;
          loudest = g;
        }
      }
      if (loudest) {
        targetX = loudest.pos.x;
        targetZ = loudest.pos.z;
      }
    }

    const dx = targetX - this.roomba.position.x;
    const dz = targetZ - this.roomba.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.25) {
      const spd = this.noiseLevel > 35 ? this.roombaSpeed * 1.35 : this.roombaSpeed;
      this.roomba.position.x += (dx / dist) * spd * dt;
      this.roomba.position.z += (dz / dist) * spd * dt;
      this.roombaAngle = Math.atan2(dx, dz);
      this.roomba.rotation.y = this.roombaAngle;
    }

    // Check comedic BONK collision with floor gnomes!
    for (const g of this.gnomes) {
      if (g.bonkTimer > 0 || g.pos.y > 0.75) continue;
      const d = Math.hypot(g.pos.x - this.roomba.position.x, g.pos.z - this.roomba.position.z);
      if (d < 1.35) {
        const pushX = (g.pos.x - this.roomba.position.x) / Math.max(0.1, d);
        const pushZ = (g.pos.z - this.roomba.position.z) / Math.max(0.1, d);
        g.vel.set(pushX * 10, 6.2, pushZ * 10);
        g.grounded = false;
        g.bonkTimer = 1.1;
        g.bubbleText = 'BONK!! ANGRY ROOMBA!!';
        g.bubbleTimer = 2.4;
        if (g.carryingLootId) {
          const loot = this.loots.find((l) => l.id === g.carryingLootId);
          if (loot) {
            loot.carrierId = null;
            loot.vel.set(-pushX * 4, 5.2, -pushZ * 4);
            loot.rotVel.set(5, 6, 4);
          }
          g.carryingLootId = null;
        }
        this.chaosScore += 75;
        if (g.isPlayer) {
          this.camShake = 0.3;
          this.setAlert('BONKED BY THE ANGRY ROOMBA! CLIMB FURNITURE TO DODGE!', 3.0);
        }
        this.spawnBurst(g.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xff2a55, 10);
        audio.playBonk();
      }
    }
  }

  private updatePlayer(p: GnomeAgent, dt: number) {
    if (p.bonkTimer > 0) p.bonkTimer = Math.max(0, p.bonkTimer - dt);
    if (p.bubbleTimer > 0) p.bubbleTimer = Math.max(0, p.bubbleTimer - dt);

    let ix = 0;
    let iz = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) iz -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) iz += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;

    if (p.bonkTimer <= 0) {
      const carry = this.loots.find((l) => l.id === p.carryingLootId);
      const sprint = this.keys.has('shift') ? 1.4 : 1.0;
      const baseSpeed = (carry ? 5.2 / Math.sqrt(carry.weight) : 6.6) * sprint;

      if (ix !== 0 || iz !== 0) {
        const len = Math.hypot(ix, iz);
        ix /= len;
        iz /= len;
        // Camera-relative movement
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        const moveX = ix * cosY + iz * sinY;
        const moveZ = -ix * sinY + iz * cosY;
        p.vel.x = moveX * baseSpeed;
        p.vel.z = moveZ * baseSpeed;
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.yaw += diff * Math.min(1, dt * 14);
        if (sprint > 1.1) this.addNoise(dt * 4);
      } else {
        p.vel.x *= Math.max(0, 1 - dt * 12);
        p.vel.z *= Math.max(0, 1 - dt * 12);
      }
    }

    this.integrateGnomePhysics(p, dt);
  }

  private updateAiGnome(g: GnomeAgent, dt: number) {
    if (g.bonkTimer > 0) {
      g.bonkTimer = Math.max(0, g.bonkTimer - dt);
      this.integrateGnomePhysics(g, dt);
      return;
    }
    if (g.bubbleTimer > 0) g.bubbleTimer = Math.max(0, g.bubbleTimer - dt);
    g.aiTimer -= dt;

    // Dodge Roomba if close on floor
    const roombaDist = Math.hypot(g.pos.x - this.roomba.position.x, g.pos.z - this.roomba.position.z);
    if (roombaDist < 2.8 && g.pos.y < 0.5) {
      const fx = (g.pos.x - this.roomba.position.x) / Math.max(0.1, roombaDist);
      const fz = (g.pos.z - this.roomba.position.z) / Math.max(0.1, roombaDist);
      g.vel.x = fx * 5.8;
      g.vel.z = fz * 5.8;
      g.yaw = Math.atan2(fx, fz);
      if (g.grounded && Math.random() < dt * 2.5) {
        g.vel.y = 7.2;
        g.grounded = false;
      }
      this.integrateGnomePhysics(g, dt);
      return;
    }

    // Carrying loot? Haul directly to Escape Gnome-Hole!
    if (g.carryingLootId) {
      const dx = this.portalPos.x + 0.6 - g.pos.x;
      const dz = this.portalPos.z - g.pos.z;
      const d = Math.hypot(dx, dz);
      const spd = 4.1;
      if (d > 0.6) {
        g.vel.x = (dx / d) * spd;
        g.vel.z = (dz / d) * spd;
        g.yaw = Math.atan2(dx, dz);
      }
      if (d < 2.1) {
        // Toss loot into the portal!
        const loot = this.loots.find((l) => l.id === g.carryingLootId);
        if (loot) {
          loot.carrierId = null;
          loot.mesh.position.set(this.portalPos.x + 0.4, 0.5, this.portalPos.z);
          this.scoreLoot(loot, g);
        }
        g.carryingLootId = null;
        g.aiTargetLootId = null;
        g.aiState = 'seek';
      }
      this.integrateGnomePhysics(g, dt);
      return;
    }

    // Seek loot (strongly prefers freshly dropped Meshy loot!)
    let target = this.loots.find((l) => l.id === g.aiTargetLootId && !l.stolen && !l.carrierId) ?? null;
    if (!target) {
      target = this.findNearestFreeLoot(g.pos, 30, true);
      g.aiTargetLootId = target?.id ?? null;
    }

    if (target) {
      const tx = target.mesh.position.x;
      const tz = target.mesh.position.z;
      const ty = target.mesh.position.y;
      const dx = tx - g.pos.x;
      const dz = tz - g.pos.z;
      const d = Math.hypot(dx, dz);

      if (d > 1.2) {
        g.vel.x = (dx / d) * 5.0;
        g.vel.z = (dz / d) * 5.0;
        g.yaw = Math.atan2(dx, dz);
        // Hop up onto tables/desk when close to elevated loot!
        if (ty > g.pos.y + 0.4 && d < 3.6 && g.grounded) {
          g.vel.y = 8.4;
          g.grounded = false;
        }
      } else {
        // Grab the loot!
        target.carrierId = g.id;
        g.carryingLootId = target.id;
        g.aiState = 'haul';
        g.bubbleText = target.isMeshyCustom
          ? `STEALING ${target.name.toUpperCase()}!!`
          : GNOME_QUIPS_HAUL[Math.floor(Math.random() * GNOME_QUIPS_HAUL.length)];
        g.bubbleTimer = 3.2;
        audio.playGrab();
      }
    } else {
      // Celebratory victory dance when room is cleared!
      g.vel.x *= 0.9;
      g.vel.z *= 0.9;
      g.yaw += dt * 3;
      if (g.grounded && Math.random() < dt * 2) {
        g.vel.y = 6.2;
        g.grounded = false;
        g.bubbleText = 'WE ROBBED THE WHOLE ROOM!! 🎉';
        g.bubbleTimer = 3.0;
      }
    }

    this.integrateGnomePhysics(g, dt);
  }

  private integrateGnomePhysics(g: GnomeAgent, dt: number) {
    g.vel.y -= 22 * dt;
    g.pos.x += g.vel.x * dt;
    g.pos.z += g.vel.z * dt;
    g.pos.y += g.vel.y * dt;

    // Room bounds
    g.pos.x = Math.max(-12.8, Math.min(12.8, g.pos.x));
    g.pos.z = Math.max(-10.8, Math.min(10.8, g.pos.z));

    const floorY = this.getFloorHeightAt(g.pos.x, g.pos.z, g.pos.y);
    if (g.pos.y <= floorY) {
      g.pos.y = floorY;
      g.vel.y = 0;
      g.grounded = true;
    } else {
      g.grounded = false;
    }

    g.root.position.copy(g.pos);
    g.root.rotation.y = g.yaw;
  }

  private animateGnomeVisual(g: GnomeAgent, dt: number) {
    const horizSpeed = Math.hypot(g.vel.x, g.vel.z);
    if (g.mixer) {
      g.mixer.update(dt * Math.max(0.35, horizSpeed * 0.35));
    }

    if (horizSpeed > 0.35 && g.grounded) {
      g.waddlePhase += dt * (g.carryingLootId ? 10 : 14);
      // Hilarious cartoon gnome side-to-side waddle!
      g.visual.rotation.z = Math.sin(g.waddlePhase) * (g.carryingLootId ? 0.19 : 0.12);
      g.visual.position.y = Math.abs(Math.sin(g.waddlePhase)) * 0.1;
    } else if (g.bonkTimer > 0) {
      g.visual.rotation.z = Math.sin(this.time * 24) * 0.55;
      g.visual.position.y = 0.08;
    } else {
      g.visual.rotation.z *= 0.85;
      g.visual.position.y *= 0.85;
    }

    // Articulated arms for default gnome mesh
    const ud = g.visual.userData as {
      leftArmPivot?: THREE.Group;
      rightArmPivot?: THREE.Group;
      hatPivot?: THREE.Group;
    };
    if (ud.leftArmPivot && ud.rightArmPivot) {
      const targetArmX = g.carryingLootId ? -2.75 : Math.sin(g.waddlePhase) * 0.5 * Math.min(1, horizSpeed / 4);
      ud.leftArmPivot.rotation.x += (targetArmX - ud.leftArmPivot.rotation.x) * Math.min(1, dt * 14);
      ud.rightArmPivot.rotation.x += (
        (g.carryingLootId ? -2.75 : -targetArmX) - ud.rightArmPivot.rotation.x
      ) * Math.min(1, dt * 14);
    }
    if (ud.hatPivot) {
      ud.hatPivot.rotation.z = Math.sin(g.waddlePhase * 0.5) * 0.14;
    }
  }

  private updateLoots(dt: number) {
    for (const l of this.loots) {
      if (l.stolen) continue;

      if (l.carrierId) {
        const carrier = this.gnomes.find((g) => g.id === l.carrierId);
        if (carrier) {
          // Hoisted hilariously right overhead!
          l.mesh.position.set(
            carrier.pos.x,
            carrier.pos.y + 1.18 + Math.abs(Math.sin(carrier.waddlePhase)) * 0.08,
            carrier.pos.z
          );
          l.mesh.rotation.set(
            Math.sin(carrier.waddlePhase) * 0.08,
            carrier.yaw,
            Math.sin(carrier.waddlePhase) * 0.14
          );
          if (l.highlightRing) l.highlightRing.visible = false;

          // Auto-score if player walks straight into the green Loot Exit zone while carrying!
          if (carrier.isPlayer) {
            const dPortal = Math.hypot(
              carrier.pos.x - (this.portalPos.x + 0.5),
              carrier.pos.z - this.portalPos.z
            );
            if (dPortal < 2.2) {
              carrier.carryingLootId = null;
              l.carrierId = null;
              this.scoreLoot(l, carrier);
            }
          }
          continue;
        } else {
          l.carrierId = null;
        }
      }

      // Free loot physics (gravity, bounce, floor/platform landing!)
      l.vel.y -= 20 * dt;
      l.mesh.position.addScaledVector(l.vel, dt);
      l.mesh.rotation.x += l.rotVel.x * dt;
      l.mesh.rotation.y += l.rotVel.y * dt;
      l.mesh.rotation.z += l.rotVel.z * dt;

      // Room boundaries bounce
      if (l.mesh.position.x < -12.6 || l.mesh.position.x > 12.6) {
        l.mesh.position.x = Math.max(-12.6, Math.min(12.6, l.mesh.position.x));
        l.vel.x *= -0.5;
      }
      if (l.mesh.position.z < -10.6 || l.mesh.position.z > 10.6) {
        l.mesh.position.z = Math.max(-10.6, Math.min(10.6, l.mesh.position.z));
        l.vel.z *= -0.5;
      }

      const floorY = this.getFloorHeightAt(l.mesh.position.x, l.mesh.position.z, l.mesh.position.y);
      if (l.mesh.position.y <= floorY) {
        if (Math.abs(l.vel.y) > 3.2) {
          audio.playClatter();
          this.addNoise(8);
          this.spawnBurst(l.mesh.position.clone(), 0xffe066, 5);
        }
        l.mesh.position.y = floorY;
        l.vel.y = Math.abs(l.vel.y) > 2.0 ? -l.vel.y * 0.35 : 0;
        l.vel.x *= Math.max(0, 1 - dt * 5);
        l.vel.z *= Math.max(0, 1 - dt * 5);
        l.rotVel.multiplyScalar(Math.max(0, 1 - dt * 6));
        // Upright gently once settled
        if (Math.abs(l.vel.y) < 0.2) {
          l.mesh.rotation.x *= 0.88;
          l.mesh.rotation.z *= 0.88;
        }
      }

      // Update highlight ring for custom Meshy loot
      if (l.highlightRing) {
        l.highlightRing.visible = true;
        l.highlightRing.position.set(l.mesh.position.x, l.mesh.position.y + 0.06, l.mesh.position.z);
        const s = 1 + Math.sin(this.time * 5) * 0.1;
        l.highlightRing.scale.set(s, s, 1);
      }

      // Check if tossed straight into the Escape Gnome-Hole!
      const dPortal = Math.hypot(
        l.mesh.position.x - (this.portalPos.x + 0.5),
        l.mesh.position.z - this.portalPos.z
      );
      if (dPortal < 2.2 && l.mesh.position.y < 1.8) {
        this.scoreLoot(l, this.getPlayer());
      }
    }
  }

  private scoreLoot(loot: LootItem, byGnome: GnomeAgent) {
    if (loot.stolen) return;
    loot.stolen = true;
    this.scene.remove(loot.mesh);
    if (loot.highlightRing) this.scene.remove(loot.highlightRing);

    this.cash += loot.value;
    this.stolenCount += 1;
    this.chaosScore += 150;
    this.camShake = 0.2;
    this.spawnBurst(this.portalPos.clone().add(new THREE.Vector3(0.5, 0.8, 0)), 0x52ff9a, 18);
    this.spawnBurst(this.portalPos.clone().add(new THREE.Vector3(0.5, 1.2, 0)), 0xffd166, 12);
    this.setAlert(`STOLEN! ${loot.name.toUpperCase()} +$${loot.value}!!`, 3.2);
    byGnome.bubbleText = `+$${loot.value} SECURED!! 💰`;
    byGnome.bubbleTimer = 2.6;
    audio.playScore();
    this.emitHud();
  }

  private updateKnockProps(dt: number) {
    for (const prop of this.knockProps) {
      // Check bumps from all gnomes (especially carrying giant loot!) & tossed loot
      for (const g of this.gnomes) {
        if (g.pos.y > 0.8) continue;
        const dx = prop.mesh.position.x - g.pos.x;
        const dz = prop.mesh.position.z - g.pos.z;
        const dist = Math.hypot(dx, dz);
        const hitR = prop.radius + (g.carryingLootId ? 0.95 : 0.55);
        if (dist < hitR && dist > 0.01) {
          const force = g.carryingLootId ? 8.5 : 5.2;
          prop.vel.x = (dx / dist) * force;
          prop.vel.z = (dz / dist) * force;
          prop.vel.y = 3.2 + Math.random() * 2.2;
          prop.rotVel.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 9);
          if (!prop.fallen) {
            prop.fallen = true;
            this.chaosScore += 40;
            this.addNoise(9);
            audio.playClatter();
          }
        }
      }

      // Integrate knockable clutter physics
      prop.vel.y -= 20 * dt;
      prop.mesh.position.addScaledVector(prop.vel, dt);
      prop.mesh.rotation.x += prop.rotVel.x * dt;
      prop.mesh.rotation.y += prop.rotVel.y * dt;
      prop.mesh.rotation.z += prop.rotVel.z * dt;

      prop.mesh.position.x = Math.max(-12.7, Math.min(12.7, prop.mesh.position.x));
      prop.mesh.position.z = Math.max(-10.7, Math.min(10.7, prop.mesh.position.z));

      if (prop.mesh.position.y <= prop.restY) {
        prop.mesh.position.y = prop.restY;
        prop.vel.y = Math.abs(prop.vel.y) > 1.8 ? -prop.vel.y * 0.35 : 0;
        prop.vel.x *= Math.max(0, 1 - dt * 4.5);
        prop.vel.z *= Math.max(0, 1 - dt * 4.5);
        prop.rotVel.multiplyScalar(Math.max(0, 1 - dt * 5));
      }
    }
  }

  private updateEffects(dt: number) {
    for (let i = this.dropBeams.length - 1; i >= 0; i--) {
      const b = this.dropBeams[i];
      b.life -= dt;
      const t = Math.max(0, b.life / b.maxLife);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = t * 0.45;
      b.mesh.rotation.y += dt * 3;
      b.ring.scale.setScalar(1 + (1 - t) * 1.4);
      (b.ring.material as THREE.MeshBasicMaterial).opacity = t * 0.9;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.scene.remove(b.ring);
        this.dropBeams.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 16 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 6;
      p.mesh.scale.setScalar(Math.max(0.01, p.life));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number) {
    const p = this.getPlayer();
    if (!p) return;

    const focusTarget = new THREE.Vector3(p.pos.x, p.pos.y + 1.15, p.pos.z);
    if (this.cinematicTimer > 0) {
      this.cinematicTimer = Math.max(0, this.cinematicTimer - dt);
      focusTarget.lerp(this.cinematicFocus, 0.72);
    }

    const dist = this.cinematicTimer > 0 ? this.camDist * 0.82 : this.camDist;
    const desired = new THREE.Vector3(
      focusTarget.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist,
      focusTarget.y + Math.sin(this.camPitch) * dist,
      focusTarget.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist
    );
    // Keep camera inside room ceiling & walls lightly
    desired.y = Math.max(1.2, Math.min(11.5, desired.y));
    desired.z = Math.min(14.5, desired.z);

    if (this.camShake > 0) {
      desired.x += (Math.random() - 0.5) * this.camShake * 0.9;
      desired.y += (Math.random() - 0.5) * this.camShake * 0.9;
    }

    this.camera.position.lerp(desired, Math.min(1, dt * 8));
    this.camera.lookAt(focusTarget);
  }

  private updateSpeechBubbles() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const activeIds = new Set<string>();

    for (const g of this.gnomes) {
      if (!g.bubbleText || g.bubbleTimer <= 0) continue;
      const worldPos = g.pos.clone().add(new THREE.Vector3(0, g.carryingLootId ? 2.55 : 1.75, 0));
      worldPos.project(this.camera);
      if (worldPos.z > 1) continue;
      const sx = (worldPos.x * 0.5 + 0.5) * w;
      const sy = (-worldPos.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < -40 || sy > h + 40) continue;

      activeIds.add(g.id);
      let el = this.bubbleEls.get(g.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'gnome-bubble';
        this.bubbleLayer.appendChild(el);
        this.bubbleEls.set(g.id, el);
      }
      el.textContent = g.bubbleText;
      el.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px) translate(-50%, -100%)`;
      el.style.opacity = String(Math.min(1, g.bubbleTimer * 1.5));
    }

    for (const [id, el] of this.bubbleEls.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        this.bubbleEls.delete(id);
      }
    }
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
  }

  private emitHud() {
    const p = this.getPlayer();
    const carrying = p ? this.loots.find((l) => l.id === p.carryingLootId) ?? null : null;
    const nearby = p && !carrying ? this.findNearestFreeLoot(p.pos, 2.5) : null;
    const remainingLoot = this.loots.filter((l) => !l.stolen).length;

    this.onHud({
      cash: this.cash,
      stolenCount: this.stolenCount,
      remainingLoot,
      crewCount: this.gnomes.length,
      chaosScore: this.chaosScore,
      carryingName: carrying?.name ?? null,
      carryingValue: carrying?.value ?? 0,
      nearbyLootName: nearby?.name ?? null,
      nearbyLootValue: nearby?.value ?? 0,
      noiseLevel: Math.round(this.noiseLevel),
      alertText: this.alertTimer > 0 ? this.alertText : '',
      activeCharacterName: this.activeCharacterName,
      meshyLootCount: this.meshyLootCount,
      viralMode: this.viralMode,
      muted: audio.muted,
    });
  }
}

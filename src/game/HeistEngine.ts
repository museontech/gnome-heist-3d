import * as THREE from 'three';
import { audio } from './audio';
import {
  buildBuiltinLootMesh,
  buildGiantRoom,
  buildGiantSlipperMesh,
  buildGnomeMesh,
  buildMegaGamingChairLoot,
} from './builders';
import { cloneLoadedAsset, LoadedAsset } from './modelLoader';
import { GnomeAgent, HudSnapshot, KnockProp, LootItem, PlatformBox, WantedPosterData } from './types';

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

const GNOME_QUIPS_FOLLOW = [
  'LEAD THE WAY BOSS!!',
  'PRESS [E] TO GRAB ME!!',
  'YEET ME AT THE DESK!!',
  'WE GOTTA STEAL THE TOASTER!',
  'PRESS [Q] FOR STAMPEDE!!',
];

const GNOME_QUIPS_HAUL = [
  'SO HEAVY!! MY TINY BACK!',
  'TO THE GNOME HOLE!!',
  'MOVE! BIG LOOT COMING!',
  'HEHEHE IT IS OURS!!',
];

const GNOME_QUIPS_MESHY = [
  'NEW MESHY LOOT!! STEAL IT!!',
  'WHOA!! FRESH 3D TARGET!!',
  'BOSS WONT MISS THIS!!',
];

const CREW_NAMES = ['Pip', 'Bramble', 'Crumb', 'Nugget', 'Sprout', 'Gizmo', 'Mochi', 'Pickles'];
const CREW_HATS = [0x3a86ff, 0x2ec4b6, 0x9b5de5, 0xfb8500, 0xff006e, 0x8ac926, 0xffbe0b];
const CREW_TUNICS = [0x1d3557, 0x2d6a4f, 0x5a189a, 0x9c6644, 0x7209b7, 0x386641, 0x3d405b];

export class HeistEngine {
  private container: HTMLElement;
  private bubbleLayer: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;
  private onPosterTrigger?: (data: WantedPosterData) => void;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;

  // Giant Human Slipper Slam state!
  private slipperMesh!: THREE.Group;
  private slipperShadow!: THREE.Mesh;
  private slipperWarnRing!: THREE.Mesh;
  private slipperPhase: 'idle' | 'telegraph' | 'slam' | 'lift' = 'idle';
  private slipperTimer = 0;
  private slipperCooldown = 0;
  private slipperTarget = new THREE.Vector3();
  private pancakesSurvived = 0;

  // Wanted Poster stats
  private biggestLootName = 'Nothing Yet!';
  private biggestLootValue = 0;
  private posterShownForClear = false;

  private platforms: PlatformBox[] = [];
  private knockProps: KnockProp[] = [];
  private loots: LootItem[] = [];
  private gnomes: GnomeAgent[] = [];
  private dropBeams: DropBeam[] = [];
  private particles: BurstParticle[] = [];

  private portalPos = new THREE.Vector3(-12.2, 0, -2.5);
  private portalRing!: THREE.Mesh;
  private roomba!: THREE.Group;
  private roombaVel = new THREE.Vector3();
  private roombaStunTimer = 0;
  private roombaAngle = 0;
  private roombaSpeed = 2.9;

  // Interactive room gimmicks
  private bouncePads: Array<{ pos: THREE.Vector3; radius: number; power: number; mesh: THREE.Object3D }> = [];
  private fanPos = new THREE.Vector3();
  private fanBlades!: THREE.Group;
  private monitorPos = new THREE.Vector3();
  private setMonitorPanic!: (panic: boolean) => void;
  private grabHalo!: THREE.Mesh;

  // Player & chaos stats
  private cash = 0;
  private stolenCount = 0;
  private chaosScore = 0;
  private combo = 0;
  private comboTimer = 0;
  private frenzyTimer = 0; // 2x cash Boss Panic frenzy!
  private giantTimer = 0; // Godzilla Gnome mode!
  private stampedeTimer = 0; // [Q] Horn stampede!
  private noiseLevel = 0;
  private meshyLootCount = 0;
  private activeCharacterName = 'Classic Garden Gnome';
  private customCharacterAsset: LoadedAsset | null = null;
  private customAppliesToCrew = false;

  // Camera orbit & cinematic focus
  private camYaw = 0.25;
  private camPitch = 0.48;
  private camDist = 9.2;
  private isOrbiting = false;
  private pointerMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private cinematicTimer = 0;
  private cinematicFocus = new THREE.Vector3();
  private camShake = 0;
  public viralMode = false;

  // Banner alert
  private alertText = 'PRESS [E] TO GRAB LOOT OR BUDDIES · [F] TO YEET · JUMP ON RED BOUNCE PADS!';
  private alertTimer = 6;

  // Input state (uses e.code so Chinese IME NEVER breaks WASD/E/F/Q!)
  private codes = new Set<string>();
  private time = 0;
  private lastFrame = 0;
  private hudTimer = 0;
  private rafId = 0;

  private bubbleEls = new Map<string, HTMLDivElement>();

  constructor(
    container: HTMLElement,
    bubbleLayer: HTMLElement,
    onHud: (snap: HudSnapshot) => void,
    onPosterTrigger?: (data: WantedPosterData) => void
  ) {
    this.container = container;
    this.bubbleLayer = bubbleLayer;
    this.onHud = onHud;
    this.onPosterTrigger = onPosterTrigger;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdfeff7);
    this.scene.fog = new THREE.Fog(0xdfeff7, 26, 52);

    this.camera = new THREE.PerspectiveCamera(
      52,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      100
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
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
    this.bouncePads = room.bouncePads;
    this.fanPos = room.fanPos;
    this.fanBlades = room.fanBlades;
    this.monitorPos = room.monitorPos;
    this.setMonitorPanic = room.setMonitorPanic;

    // Bright Golden 3D Targeting Halo so player ALWAYS sees what [E] will grab!
    this.grabHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.05, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffef40,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.grabHalo.rotation.x = -Math.PI / 2;
    this.grabHalo.visible = false;
    this.scene.add(this.grabHalo);

    // Giant Human Slipper + Ominous Floor Shadow + Red Warning Ring
    this.slipperMesh = buildGiantSlipperMesh();
    this.slipperMesh.visible = false;
    this.scene.add(this.slipperMesh);

    this.slipperShadow = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 28),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.45 })
    );
    this.slipperShadow.rotation.x = -Math.PI / 2;
    this.slipperShadow.scale.set(0.62, 1.25, 1);
    this.slipperShadow.visible = false;
    this.scene.add(this.slipperShadow);

    this.slipperWarnRing = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.55, 32),
      new THREE.MeshBasicMaterial({ color: 0xff2a55, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.slipperWarnRing.rotation.x = -Math.PI / 2;
    this.slipperWarnRing.visible = false;
    this.scene.add(this.slipperWarnRing);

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
      // Right near player spawn so [E] works within 1 second!
      { kind: 'cactus', name: 'Desk Cactus Pot', value: 300, weight: 0.8, x: -3.2, y: 0, z: 2.3 },
      { kind: 'donuts', name: 'Giant Pink Donut Box', value: 350, weight: 0.8, x: -0.6, y: 1.35, z: 1.8 },
      { kind: 'lobster', name: 'Golden Lobster Statue', value: 1200, weight: 1.25, x: 1.4, y: 1.35, z: 1.4 },
      // On Coworker Desk (y = 2.6)
      { kind: 'toaster', name: 'Chrome Pop-Up Toaster', value: 550, weight: 1.05, x: -4.8, y: 2.6, z: -6.8 },
      { kind: 'keyboard', name: 'RGB Mechanical Keyboard', value: 850, weight: 0.95, x: -1.6, y: 2.6, z: -6.2 },
      { kind: 'mug', name: "Boss's #1 Coffee Mug", value: 650, weight: 0.85, x: 1.1, y: 2.6, z: -6.7 },
      // On Giant Sofa / Box / Floor
      { kind: 'console', name: 'Retro Pocket Console', value: 500, weight: 0.85, x: 8.8, y: 1.42, z: 0.2 },
      { kind: 'lucky_cat', name: 'Giant Lucky Cat', value: 950, weight: 1.15, x: -9.4, y: 1.6, z: 3.6 },
      { kind: 'safe', name: 'Heavy Mini Gold Safe', value: 1500, weight: 1.45, x: 5.2, y: 0, z: -4.0 },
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

    // $5,000 SUPER MEGA CO-OP LOOT: Giant Boss Leather Gaming Chair (Needs 3 Gnomes!)
    const megaChair = buildMegaGamingChairLoot();
    const megaItem = this.registerLoot(megaChair.mesh, {
      name: 'Boss Leather Gaming Throne',
      value: 5000,
      weight: 2.2,
      radius: megaChair.radius,
      height: megaChair.height,
      pos: new THREE.Vector3(3.2, 0, 5.2),
      isMeshyCustom: false,
      priority: false,
    });
    megaItem.isMegaCoop = true;
    megaItem.requiredCarriers = 3;
    megaItem.coopCarrierIds = [];
    // Add bright gold co-op aura ring under the mega throne!
    const megaRing = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 1.85, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffc300,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      })
    );
    megaRing.rotation.x = -Math.PI / 2;
    megaRing.position.set(3.2, 0.06, 5.2);
    this.scene.add(megaRing);
    megaItem.highlightRing = megaRing;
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
        new THREE.RingGeometry(opts.radius * 0.9, opts.radius * 1.25, 28),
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
    // Player Gnome spawns right next to the Cactus & Coffee Table so [E] works immediately!
    this.createGnome('Boss Gnome (You)', true, new THREE.Vector3(-4.2, 0, 2.0), 0xe63946, 0x2a6f97);
    // 3 goofy AI henchmen who cheer & follow you first instead of stealing everything instantly!
    this.createGnome('Pip', false, new THREE.Vector3(-5.8, 0, 3.6), CREW_HATS[0], CREW_TUNICS[0]);
    this.createGnome('Bramble', false, new THREE.Vector3(-6.4, 0, 0.8), CREW_HATS[1], CREW_TUNICS[1]);
    this.createGnome('Crumb', false, new THREE.Vector3(-2.6, 0, 4.6), CREW_HATS[2], CREW_TUNICS[2]);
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
        mixer.clipAction(this.customCharacterAsset.animations[0]).play();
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
      carryingGnomeId: null,
      coopMegaLootId: null,
      carriedByPlayer: false,
      launchedMissileTimer: 0,
      pancakeTimer: 0,
      bonkTimer: 0,
      waddlePhase: Math.random() * Math.PI * 2,
      aiState: 'follow',
      aiTargetLootId: null,
      aiTimer: 1.0 + Math.random() * 1.5,
      bubbleText: isPlayer ? '' : GNOME_QUIPS_FOLLOW[Math.floor(Math.random() * GNOME_QUIPS_FOLLOW.length)],
      bubbleTimer: isPlayer ? 0 : 4.0 + Math.random() * 2,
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
        this.portalPos.x + 2.4 + Math.random() * 2.5,
        0,
        this.portalPos.z + (Math.random() - 0.5) * 3.5
      );
      const g = this.createGnome(
        CREW_NAMES[idx],
        false,
        spawnPos,
        CREW_HATS[idx % CREW_HATS.length],
        CREW_TUNICS[idx % CREW_TUNICS.length]
      );
      g.bubbleText = 'CHAOS CREW REPORTING!!';
      g.bubbleTimer = 3.5;
      this.spawnBurst(spawnPos, 0x52ff9a, 10);
    }
    this.setAlert(`CHAOS CREW DEPLOYED! ${this.gnomes.length} BURGLARS IN THE ROOM!`, 3.5);
    audio.playHorn();
    this.emitHud();
  }

  /**
   * [Q] CHAOS HORN — Summons all AI gnomes to charge & steal everything at once!
   */
  public triggerChaosHorn() {
    this.stampedeTimer = 14;
    const p = this.getPlayer();
    if (p) {
      p.bubbleText = 'TOOT TOOT!! STEAL EVERYTHING!! 🎺';
      p.bubbleTimer = 2.8;
    }
    for (const g of this.gnomes) {
      if (!g.isPlayer && !g.carriedByPlayer && !g.carryingLootId) {
        g.aiState = 'seek';
        g.aiTargetLootId = null;
        g.bubbleText = 'CHARGE!! GRAB THE LOOT!!';
        g.bubbleTimer = 3.0;
      }
    }
    this.registerCombo(1, 'GNOME STAMPEDE!!');
    this.setAlert('🎺 CHAOS HORN BLOWN! ALL GNOMES STAMPEDING FOR LOOT!', 3.8);
    audio.playHorn();
    this.emitHud();
  }

  /**
   * GIANT GNOME POTION — Grow 2.3x HUGE for 14 seconds & punt the Roomba!
   */
  public activateGiantMode() {
    this.giantTimer = 14;
    const p = this.getPlayer();
    if (p) {
      p.bubbleText = 'MEGA GNOME MODE!! BOW BEFORE ME!! 🍄';
      p.bubbleTimer = 3.2;
      this.spawnBurst(p.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xff006e, 20);
    }
    this.camShake = 0.35;
    this.setAlert('🍄 MEGA GNOME ACTIVATED! PUNT THE ANGRY ROOMBA & SMASH FURNITURE!', 4.5);
    audio.playGiantMode();
    this.emitHud();
  }

  /**
   * 🩴 GIANT HUMAN SLIPPER SLAM FROM THE SKY (2s shadow warning -> SLAM -> 2D Pancake!)
   */
  public triggerSlipperSlam() {
    if (this.slipperPhase !== 'idle') return;
    const p = this.getPlayer();
    const target = p ? p.pos.clone() : new THREE.Vector3(0, 0, 1);
    this.slipperTarget.set(
      Math.max(-10.5, Math.min(10.5, target.x)),
      0,
      Math.max(-8.5, Math.min(8.5, target.z))
    );
    this.slipperPhase = 'telegraph';
    this.slipperTimer = 2.0;
    this.slipperCooldown = 8.0;

    this.slipperShadow.position.set(this.slipperTarget.x, 0.08, this.slipperTarget.z);
    this.slipperShadow.visible = true;
    this.slipperWarnRing.position.set(this.slipperTarget.x, 0.09, this.slipperTarget.z);
    this.slipperWarnRing.visible = true;
    this.slipperMesh.position.set(this.slipperTarget.x, 15, this.slipperTarget.z);
    this.slipperMesh.rotation.set(0.15, (Math.random() - 0.5) * 0.6, 0);
    this.slipperMesh.visible = true;

    this.setAlert('🩴 GIANT HUMAN SLIPPER INCOMING!! DODGE THE RED SHADOW!!', 2.4);
    if (p) {
      p.bubbleText = 'LOOK UP!! GIANT SLIPPER!! 🩴😱';
      p.bubbleTimer = 2.2;
    }
    audio.playSlipperWhistle();
    this.emitHud();
  }

  /**
   * Capture a live 3D mugshot snapshot & build Wanted Poster stats!
   */
  public captureWantedPosterData(): WantedPosterData {
    // Force a clean render right before snapshotting the WebGL canvas
    this.renderer.render(this.scene, this.camera);
    let mugshotDataUrl = '';
    try {
      mugshotDataUrl = this.renderer.domElement.toDataURL('image/png');
    } catch {
      mugshotDataUrl = '';
    }
    return {
      characterName: this.activeCharacterName,
      cash: this.cash,
      stolenCount: this.stolenCount,
      chaosScore: this.chaosScore,
      biggestLootName: this.biggestLootName,
      biggestLootValue: this.biggestLootValue,
      pancakesSurvived: this.pancakesSurvived,
      mugshotDataUrl,
    };
  }

  private triggerBossFrenzy() {
    if (this.frenzyTimer > 4) return;
    this.frenzyTimer = 15;
    this.setMonitorPanic(true);
    this.camShake = 0.42;
    this.registerCombo(2, 'MONITOR SMASHED!!');
    this.spawnBurst(this.monitorPos.clone(), 0xef4444, 22);
    this.setAlert('🚨 BOSS MONITOR SMASHED! 2X CASH FRENZY FOR 15 SECONDS!!', 4.5);
    audio.playAlarm();
    for (const g of this.gnomes) {
      if (!g.isPlayer) {
        g.bubbleText = 'RUN!! BOSS HEARD US!! 2X CASH!!';
        g.bubbleTimer = 3.2;
      }
    }
    this.emitHud();
  }

  private getComboLabel(c: number): string {
    if (c >= 8) return 'MENACE TO SOCIETY!!';
    if (c >= 5) return 'UNHINGED CHAOS!';
    if (c >= 3) return 'CERTIFIED GOBLIN!';
    if (c >= 2) return 'DOUBLE TROUBLE!';
    return '';
  }

  private registerCombo(bonusChaos: number, bannerHint?: string) {
    this.combo += 1;
    this.comboTimer = 4.5;
    this.chaosScore += bonusChaos * 45 * Math.min(5, this.combo);
    if (this.combo >= 2) {
      audio.playCombo(this.combo);
    }
    if (bannerHint && this.combo >= 3) {
      this.setAlert(`🔥 ${this.combo}X COMBO · ${this.getComboLabel(this.combo)} (${bannerHint})`, 2.4);
    }
  }

  public dropCustomLoot(
    asset: LoadedAsset,
    name: string,
    value: number,
    scaleMultiplier = 1.6
  ) {
    const mesh = cloneLoadedAsset(asset);
    mesh.scale.multiplyScalar(scaleMultiplier);

    const box = new THREE.Box3().setFromObject(mesh);
    const size = new THREE.Vector3();
    box.getSize(size);
    const radius = Math.max(0.55, Math.min(1.35, Math.max(size.x, size.z) * 0.5));
    const height = Math.max(0.65, size.y);

    // Drop right in front of the player or onto the coffee table/desk so player can grab it right away!
    const p = this.getPlayer();
    const spots = [
      new THREE.Vector3(p ? Math.max(-9, Math.min(9, p.pos.x + 2.2)) : -1.0, 6.2, p ? Math.max(-7, Math.min(7, p.pos.z)) : 1.5),
      new THREE.Vector3(-1.2 + (Math.random() - 0.5) * 2.5, 6.6, -6.4),
      new THREE.Vector3(0.6 + (Math.random() - 0.5) * 2.0, 6.2, 1.5),
    ];
    const dropPos = spots[this.meshyLootCount % spots.length];
    this.meshyLootCount += 1;

    const item = this.registerLoot(mesh, {
      name: name || asset.name.replace(/\.[^.]+$/, ''),
      value: Math.max(100, Math.round(value)),
      weight: Math.min(1.6, 0.75 + scaleMultiplier * 0.28),
      radius,
      height,
      pos: dropPos,
      isMeshyCustom: true,
      priority: true,
    });
    item.vel.set(0, -3.0, 0);

    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.85, radius * 1.15, 10, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x00f5d4,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beamMesh.position.set(dropPos.x, 5, dropPos.z);
    this.scene.add(beamMesh);

    const beamRing = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.6, radius * 1.4, 28),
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

    this.cinematicFocus.set(dropPos.x, 2.0, dropPos.z);
    this.cinematicTimer = 1.6;
    this.camShake = 0.25;
    this.spawnBurst(new THREE.Vector3(dropPos.x, 2.6, dropPos.z), 0x00f5d4, 18);

    // Let 1 AI buddy get excited while leaving plenty of time for player to grab it!
    const aiBuddy = this.gnomes.find((g) => !g.isPlayer && !g.carriedByPlayer && !g.carryingLootId);
    if (aiBuddy) {
      aiBuddy.bubbleText = GNOME_QUIPS_MESHY[Math.floor(Math.random() * GNOME_QUIPS_MESHY.length)];
      aiBuddy.bubbleTimer = 3.8;
    }

    this.setAlert(`📦 MESHY 3D TARGET DROPPED: ${item.name.toUpperCase()} ($${item.value})! PRESS [E] TO GRAB!`, 4.5);
    audio.playMeshyDrop();
    this.emitHud();
  }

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
      g.carryingGnomeId = null;
      g.coopMegaLootId = null;
      g.carriedByPlayer = false;
      g.pancakeTimer = 0;
      g.aiTargetLootId = null;
      g.aiState = 'follow';
      g.root.scale.set(1, 1, 1);
      if (g.isPlayer) {
        g.pos.set(-4.2, 0, 2.0);
        g.vel.set(0, 0, 0);
      }
    }
    this.cash = 0;
    this.stolenCount = 0;
    this.chaosScore = 0;
    this.combo = 0;
    this.frenzyTimer = 0;
    this.giantTimer = 0;
    this.stampedeTimer = 0;
    this.biggestLootName = 'Nothing Yet!';
    this.biggestLootValue = 0;
    this.pancakesSurvived = 0;
    this.posterShownForClear = false;
    this.slipperPhase = 'idle';
    this.slipperMesh.visible = false;
    this.slipperShadow.visible = false;
    this.slipperWarnRing.visible = false;
    this.setMonitorPanic(false);
    this.noiseLevel = 0;
    this.spawnInitialLoot();
    this.setAlert('ROOM RESTOCKED! PRESS [E] TO GRAB LOOT OR BUDDIES, [F] TO YEET!', 4.0);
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
      // Track physical key codes so Chinese IME NEVER breaks WASD / E / F / Q / Space!
      this.codes.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        this.playerJump();
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        this.playerGrabOrDrop();
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        this.playerYeet();
      } else if (e.code === 'KeyQ') {
        e.preventDefault();
        this.triggerChaosHorn();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.codes.delete(e.code);
    });

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        this.playerYeet();
        return;
      }
      this.isOrbiting = true;
      this.pointerMoved = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.isOrbiting) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      if (Math.hypot(dx, dy) > 5) this.pointerMoved = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.camYaw -= dx * 0.0065;
      this.camPitch = Math.max(0.22, Math.min(1.15, this.camPitch + dy * 0.005));
    });
    window.addEventListener('pointerup', (e) => {
      if (this.isOrbiting && !this.pointerMoved && e.button === 0 && e.target === el) {
        // Quick left-click on canvas ALSO grabs or yeets so mouse-first players love it!
        const p = this.getPlayer();
        if (p && (p.carryingLootId || p.carryingGnomeId)) {
          this.playerYeet();
        } else {
          this.playerGrabOrDrop();
        }
      }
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
    p.vel.y = this.giantTimer > 0 ? 11.2 : p.carryingLootId ? 8.4 : 9.4;
    p.grounded = false;
    audio.playJump();
  }

  /**
   * Finds the best grab target around the player:
   * 1) Free loot within generous 4.2m horizontal & 2.4m vertical reach
   * 2) Snatchable loot off a nearby AI gnome's head!
   * 3) An AI gnome buddy you can pick up & YEET like a bowling ball!
   */
  private findPlayerGrabTarget(p: GnomeAgent):
    | { kind: 'loot'; loot: LootItem; pos: THREE.Vector3 }
    | { kind: 'mega'; loot: LootItem; pos: THREE.Vector3 }
    | { kind: 'snatch'; loot: LootItem; fromGnome: GnomeAgent; pos: THREE.Vector3 }
    | { kind: 'gnome'; gnome: GnomeAgent; pos: THREE.Vector3 }
    | null {
    const reachH = this.giantTimer > 0 ? 5.8 : 4.2;
    const reachV = this.giantTimer > 0 ? 3.5 : 2.5;

    // 1. Free loot (including $5,000 Co-op Mega Throne!)
    let bestLoot: LootItem | null = null;
    let bestDist = Infinity;
    for (const l of this.loots) {
      if (l.stolen || l.carrierId) continue;
      const dh = Math.hypot(l.mesh.position.x - p.pos.x, l.mesh.position.z - p.pos.z);
      const dv = Math.abs(l.mesh.position.y - p.pos.y);
      const extraR = l.isMegaCoop ? 1.1 : 0;
      if (dh <= reachH + extraR && dv <= reachV && dh < bestDist) {
        bestDist = dh;
        bestLoot = l;
      }
    }
    if (bestLoot) {
      return {
        kind: bestLoot.isMegaCoop ? 'mega' : 'loot',
        loot: bestLoot,
        pos: bestLoot.mesh.position,
      };
    }

    // 2. Snatch loot straight off an AI buddy!
    for (const g of this.gnomes) {
      if (g.isPlayer || !g.carryingLootId) continue;
      const dh = Math.hypot(g.pos.x - p.pos.x, g.pos.z - p.pos.z);
      if (dh <= 3.8) {
        const loot = this.loots.find((l) => l.id === g.carryingLootId && !l.stolen);
        if (loot) return { kind: 'snatch', loot, fromGnome: g, pos: g.pos };
      }
    }

    // 3. Pick up a nearby AI Gnome Buddy to YEET them!
    let bestBuddy: GnomeAgent | null = null;
    let bestBuddyDist = Infinity;
    for (const g of this.gnomes) {
      if (g.isPlayer || g.carriedByPlayer || g.launchedMissileTimer > 0) continue;
      const dh = Math.hypot(g.pos.x - p.pos.x, g.pos.z - p.pos.z);
      if (dh <= 3.6 && dh < bestBuddyDist) {
        bestBuddyDist = dh;
        bestBuddy = g;
      }
    }
    if (bestBuddy) {
      return { kind: 'gnome', gnome: bestBuddy, pos: bestBuddy.pos };
    }

    return null;
  }

  public playerGrabOrDrop() {
    const p = this.getPlayer();
    if (!p || p.bonkTimer > 0 || p.pancakeTimer > 0) return;

    // Release Co-op Mega Loot
    if (p.coopMegaLootId) {
      this.releaseMegaCoop(p.coopMegaLootId);
      audio.playClatter();
      this.emitHud();
      return;
    }

    // Drop carried loot
    if (p.carryingLootId) {
      const loot = this.loots.find((l) => l.id === p.carryingLootId);
      if (loot) {
        loot.carrierId = null;
        const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        loot.mesh.position.copy(p.pos).addScaledVector(fwd, 1.1).add(new THREE.Vector3(0, 0.5, 0));
        loot.vel.copy(fwd).multiplyScalar(2.6).add(new THREE.Vector3(0, 1.8, 0));
      }
      p.carryingLootId = null;
      audio.playClatter();
      this.emitHud();
      return;
    }

    // Drop carried gnome buddy gently
    if (p.carryingGnomeId) {
      const buddy = this.gnomes.find((g) => g.id === p.carryingGnomeId);
      if (buddy) {
        buddy.carriedByPlayer = false;
        const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        buddy.pos.copy(p.pos).addScaledVector(fwd, 1.2).add(new THREE.Vector3(0, 0.4, 0));
        buddy.vel.set(fwd.x * 2, 2.2, fwd.z * 2);
        buddy.bubbleText = 'PHEW! THOUGHT YOU WOULD YEET ME!';
        buddy.bubbleTimer = 2.4;
      }
      p.carryingGnomeId = null;
      audio.playClatter();
      this.emitHud();
      return;
    }

    // Grab nearest target!
    const target = this.findPlayerGrabTarget(p);
    if (!target) {
      p.bubbleText = 'WALK CLOSER TO LOOT OR A GNOME!';
      p.bubbleTimer = 1.6;
      return;
    }

    if (target.kind === 'mega') {
      this.joinMegaCoop(target.loot, p);
    } else if (target.kind === 'loot') {
      target.loot.carrierId = p.id;
      p.carryingLootId = target.loot.id;
      this.addNoise(10);
      p.bubbleText = target.loot.isMeshyCustom
        ? 'GOT THE MESHY LOOT!!'
        : `GOT ${target.loot.name.toUpperCase()}!`;
      p.bubbleTimer = 2.4;
      // Easter egg: grabbing a Toaster launches golden toast burst!
      if (target.loot.name.toLowerCase().includes('toaster')) {
        this.spawnBurst(target.loot.mesh.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xd68c45, 14);
        p.bubbleText = 'HOT TOAST POPPED OUT!! 🍞';
      }
      audio.playGrab();
    } else if (target.kind === 'snatch') {
      target.fromGnome.carryingLootId = null;
      target.fromGnome.bubbleText = 'HEY!! THAT WAS MINE!!';
      target.fromGnome.bubbleTimer = 2.5;
      target.loot.carrierId = p.id;
      p.carryingLootId = target.loot.id;
      p.bubbleText = 'YOINK!! BOSS PRIVILEGE!';
      p.bubbleTimer = 2.2;
      this.registerCombo(1, 'YOINKED FROM BUDDY!');
      audio.playGrab();
    } else if (target.kind === 'gnome') {
      target.gnome.carriedByPlayer = true;
      target.gnome.carryingLootId = null;
      p.carryingGnomeId = target.gnome.id;
      target.gnome.bubbleText = 'WAIT!! PUT ME DOWN!! 😱';
      target.gnome.bubbleTimer = 3.0;
      p.bubbleText = `HOISTED ${target.gnome.name.toUpperCase()}! PRESS [F] TO YEET!`;
      p.bubbleTimer = 2.5;
      audio.playGrab();
    }
    this.emitHud();
  }

  private joinMegaCoop(mega: LootItem, p: GnomeAgent) {
    if (!mega.coopCarrierIds) mega.coopCarrierIds = [];
    if (!mega.coopCarrierIds.includes(p.id)) {
      mega.coopCarrierIds.push(p.id);
    }
    p.coopMegaLootId = mega.id;

    // Automatically rally up to 3 nearby AI gnomes to rush over & lift together!
    let recruited = 0;
    for (const g of this.gnomes) {
      if (g.isPlayer || g.carriedByPlayer || g.pancakeTimer > 0) continue;
      if (g.carryingLootId) {
        const oldL = this.loots.find((l) => l.id === g.carryingLootId);
        if (oldL) oldL.carrierId = null;
        g.carryingLootId = null;
      }
      g.coopMegaLootId = mega.id;
      if (!mega.coopCarrierIds.includes(g.id)) {
        mega.coopCarrierIds.push(g.id);
      }
      g.bubbleText = recruited === 0 ? 'PIVOT!! PIVOT!! LIFT TOGETHER!!' : 'MY TINY LEGS!! $5,000!!';
      g.bubbleTimer = 3.5;
      recruited++;
      if (mega.coopCarrierIds.length >= 4) break;
    }

    const req = mega.requiredCarriers ?? 3;
    if (mega.coopCarrierIds.length < req) {
      p.bubbleText = `NEED ${req} GNOMES! CLICK [+3 CREW]!!`;
      p.bubbleTimer = 3.0;
      this.setAlert(`🏋️ TOO HEAVY! NEED ${req} GNOMES TO LIFT ${mega.name.toUpperCase()} — CLICK +3 CREW!`, 3.5);
    } else {
      p.bubbleText = 'TEAM LIFT!! WALK TO GREEN EXIT!! 🏋️';
      p.bubbleTimer = 3.0;
      this.setAlert(`🏋️ ${mega.coopCarrierIds.length}-GNOME TEAM LIFT!! STEER THE $5,000 THRONE TO LOOT EXIT!`, 4.0);
      this.registerCombo(2, 'TEAM MEGA LIFT!');
    }
    audio.playGrab();
  }

  private releaseMegaCoop(megaId: string, tossForward = false) {
    const mega = this.loots.find((l) => l.id === megaId);
    const p = this.getPlayer();
    for (const g of this.gnomes) {
      if (g.coopMegaLootId === megaId) {
        g.coopMegaLootId = null;
      }
    }
    if (mega) {
      mega.coopCarrierIds = [];
      if (tossForward && p) {
        const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        mega.vel.copy(fwd).multiplyScalar(7.5).add(new THREE.Vector3(0, 4.2, 0));
        mega.rotVel.set(2.5, 4, 2.5);
      }
    }
  }

  public playerYeet() {
    const p = this.getPlayer();
    if (!p) return;

    // 0. Toss Co-op Mega Loot forward!
    if (p.coopMegaLootId) {
      this.releaseMegaCoop(p.coopMegaLootId, true);
      p.bubbleText = 'HEAVE HO!! MEGA TOSS!! 💥';
      p.bubbleTimer = 2.0;
      this.camShake = 0.3;
      this.registerCombo(2, 'MEGA THRONE TOSS!');
      audio.playYeet();
      this.emitHud();
      return;
    }

    // 1. YEET a carried AI Gnome Buddy like a screaming bowling ball!!
    if (p.carryingGnomeId) {
      const buddy = this.gnomes.find((g) => g.id === p.carryingGnomeId);
      p.carryingGnomeId = null;
      if (buddy) {
        buddy.carriedByPlayer = false;
        buddy.launchedMissileTimer = 1.8;
        const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        buddy.pos.copy(p.pos).addScaledVector(fwd, 1.0).add(new THREE.Vector3(0, 1.1, 0));
        const power = this.giantTimer > 0 ? 18 : 13.8;
        buddy.vel.set(fwd.x * power, 6.8, fwd.z * power);
        buddy.grounded = false;
        buddy.bubbleText = 'WEEEEEEE!! TELL MY WIFE I LOVE HER!!';
        buddy.bubbleTimer = 2.8;
        p.bubbleText = 'GNOME BOWLING BALL LAUNCHED!! 🎳';
        p.bubbleTimer = 2.2;
        this.registerCombo(2, 'GNOME YEETED!!');
        this.camShake = 0.22;
        audio.playGnomeScream();
        audio.playYeet();
      }
      this.emitHud();
      return;
    }

    // 2. YEET carried giant loot!
    if (p.carryingLootId) {
      const loot = this.loots.find((l) => l.id === p.carryingLootId);
      p.carryingLootId = null;
      if (loot) {
        loot.carrierId = null;
        const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        loot.mesh.position.copy(p.pos).addScaledVector(fwd, 0.9).add(new THREE.Vector3(0, 1.25, 0));
        const power = (this.giantTimer > 0 ? 16 : 12.2) / Math.sqrt(loot.weight);
        loot.vel.copy(fwd).multiplyScalar(power).add(new THREE.Vector3(0, 5.8, 0));
        loot.rotVel.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
        this.addNoise(20);
        this.registerCombo(1, 'MEGA YEET!');
        p.bubbleText = 'YEET!! 💥';
        p.bubbleTimer = 1.6;
        audio.playYeet();
      }
      this.emitHud();
    }
  }

  private findNearestFloorOrPriorityLoot(pos: THREE.Vector3, allowElevated: boolean): LootItem | null {
    let best: LootItem | null = null;
    let bestScore = Infinity;
    for (const l of this.loots) {
      if (l.stolen || l.carrierId || l.isMegaCoop) continue;
      if (!allowElevated && l.mesh.position.y > 0.6 && !l.priority) continue;
      const d = pos.distanceTo(l.mesh.position);
      const score = l.priority ? d * 0.25 : d;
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
        if (currentY >= pl.topY - 0.65) {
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
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 8,
          3.5 + Math.random() * 5.5,
          (Math.random() - 0.5) * 8
        ),
        life: 0.55 + Math.random() * 0.5,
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
    if (this.stampedeTimer > 0) this.stampedeTimer = Math.max(0, this.stampedeTimer - dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    if (this.frenzyTimer > 0) {
      this.frenzyTimer = Math.max(0, this.frenzyTimer - dt);
      if (this.frenzyTimer <= 0) this.setMonitorPanic(false);
    }

    if (this.giantTimer > 0) {
      this.giantTimer = Math.max(0, this.giantTimer - dt);
    }

    if (this.slipperCooldown > 0) {
      this.slipperCooldown = Math.max(0, this.slipperCooldown - dt);
    }
    // Auto-trigger Giant Human Slipper Slam when noise hits 88%+!
    if (this.noiseLevel >= 88 && this.slipperPhase === 'idle' && this.slipperCooldown <= 0) {
      this.triggerSlipperSlam();
    }
    this.updateSlipper(dt);

    // Spin floor turbo fan + pulse exit portal
    this.fanBlades.rotation.y += dt * 14;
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
    this.updateGrabHalo();
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.updateSpeechBubbles();

    this.hudTimer += dt;
    if (this.hudTimer >= 0.14) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateSlipper(dt: number) {
    if (this.slipperPhase === 'idle') return;
    this.slipperTimer -= dt;

    if (this.slipperPhase === 'telegraph') {
      const t = Math.max(0, 1 - this.slipperTimer / 2.0);
      this.slipperMesh.position.set(this.slipperTarget.x, 14 - t * 4.5, this.slipperTarget.z);
      const pulse = 1 + Math.sin(this.time * 18) * 0.14;
      this.slipperWarnRing.scale.set(pulse, pulse, 1);
      this.slipperShadow.scale.set(0.55 + t * 0.25, 1.1 + t * 0.45, 1);
      if (this.slipperTimer <= 0) {
        this.slipperPhase = 'slam';
        this.slipperTimer = 0.22;
      }
      return;
    }

    if (this.slipperPhase === 'slam') {
      const t = Math.max(0, 1 - this.slipperTimer / 0.22);
      this.slipperMesh.position.y = Math.max(0.06, 9.5 * (1 - t * t));
      if (this.slipperTimer <= 0) {
        this.slipperMesh.position.y = 0.06;
        this.slipperPhase = 'lift';
        this.slipperTimer = 1.15;
        this.slipperWarnRing.visible = false;
        this.camShake = 0.55;
        this.spawnBurst(this.slipperTarget.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xffffff, 24);
        audio.playSlipperSlam();

        let squished = 0;
        for (const g of this.gnomes) {
          if (g.carriedByPlayer || g.pos.y > 1.4) continue;
          const d = Math.hypot(g.pos.x - this.slipperTarget.x, g.pos.z - this.slipperTarget.z);
          if (d < 2.75) {
            g.pancakeTimer = 2.6;
            squished++;
            this.pancakesSurvived++;
            g.bubbleText = 'SQUISHED INTO A PANCAKE!! 🥞';
            g.bubbleTimer = 2.8;
            if (g.carryingLootId) {
              const l = this.loots.find((x) => x.id === g.carryingLootId);
              if (l) {
                l.carrierId = null;
                l.vel.set((Math.random() - 0.5) * 6, 5.5, (Math.random() - 0.5) * 6);
              }
              g.carryingLootId = null;
            }
            if (g.coopMegaLootId) {
              this.releaseMegaCoop(g.coopMegaLootId);
            }
          }
        }
        if (squished > 0) {
          this.registerCombo(2, 'PANCAKED BY GIANT SLIPPER!');
          this.setAlert(`🥞 SMACK!! ${squished} GNOME(S) FLATTENED INTO PANCAKES!`, 3.2);
        } else {
          this.setAlert('🩴 DODGED THE GIANT SLIPPER!! NICE REFLEXES!', 2.6);
        }
      }
      return;
    }

    if (this.slipperPhase === 'lift') {
      const t = Math.max(0, 1 - this.slipperTimer / 1.15);
      if (t > 0.35) {
        this.slipperMesh.position.y = (t - 0.35) * 24;
      }
      if (this.slipperTimer <= 0) {
        this.slipperPhase = 'idle';
        this.slipperMesh.visible = false;
        this.slipperShadow.visible = false;
      }
    }
  }

  private updateGrabHalo() {
    const p = this.getPlayer();
    if (!p || p.carryingLootId || p.carryingGnomeId || p.coopMegaLootId) {
      this.grabHalo.visible = false;
      return;
    }
    const target = this.findPlayerGrabTarget(p);
    if (!target) {
      this.grabHalo.visible = false;
      return;
    }
    this.grabHalo.visible = true;
    this.grabHalo.position.set(target.pos.x, target.pos.y + 0.09, target.pos.z);
    const pulse = 1 + Math.sin(this.time * 7) * 0.12;
    this.grabHalo.scale.set(pulse, pulse, 1);
    const mat = this.grabHalo.material as THREE.MeshBasicMaterial;
    mat.color.setHex(target.kind === 'gnome' ? 0xff4d6d : target.kind === 'snatch' ? 0x00f5d4 : 0xffef40);
  }

  private updateRoomba(dt: number) {
    if (this.roombaStunTimer > 0) {
      this.roombaStunTimer = Math.max(0, this.roombaStunTimer - dt);
      this.roombaVel.y -= 20 * dt;
      this.roomba.position.addScaledVector(this.roombaVel, dt);
      this.roomba.rotation.x += dt * 7;
      this.roomba.rotation.z += dt * 5;
      if (this.roomba.position.y < 0) {
        this.roomba.position.y = 0;
        this.roombaVel.y = Math.abs(this.roombaVel.y) > 2 ? -this.roombaVel.y * 0.4 : 0;
        this.roombaVel.x *= 0.85;
        this.roombaVel.z *= 0.85;
      }
      this.roomba.position.x = Math.max(-12, Math.min(12, this.roomba.position.x));
      this.roomba.position.z = Math.max(-10, Math.min(10, this.roomba.position.z));
      if (this.roombaStunTimer <= 0) {
        this.roomba.rotation.x = 0;
        this.roomba.rotation.z = 0;
      }
      return;
    }

    let targetX = Math.sin(this.time * 0.42) * 7.2;
    let targetZ = Math.cos(this.time * 0.65) * 5.4 - 0.4;

    if (this.noiseLevel > 26 || this.frenzyTimer > 0) {
      let loudest: GnomeAgent | null = null;
      let minDist = 11.5;
      for (const g of this.gnomes) {
        if (g.pos.y > 0.6 || g.bonkTimer > 0 || g.carriedByPlayer) continue;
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
      const spd = this.frenzyTimer > 0 ? this.roombaSpeed * 1.45 : this.noiseLevel > 35 ? this.roombaSpeed * 1.25 : this.roombaSpeed;
      this.roomba.position.x += (dx / dist) * spd * dt;
      this.roomba.position.z += (dz / dist) * spd * dt;
      this.roombaAngle = Math.atan2(dx, dz);
      this.roomba.rotation.y = this.roombaAngle;
    }

    for (const g of this.gnomes) {
      if (g.bonkTimer > 0 || g.pos.y > 0.8 || g.carriedByPlayer) continue;
      const d = Math.hypot(g.pos.x - this.roomba.position.x, g.pos.z - this.roomba.position.z);
      const hitR = g.isPlayer && this.giantTimer > 0 ? 2.1 : 1.3;
      if (d < hitR) {
        const pushX = (this.roomba.position.x - g.pos.x) / Math.max(0.1, d);
        const pushZ = (this.roomba.position.z - g.pos.z) / Math.max(0.1, d);

        // GIANT GNOME OR YEETED GNOME MISSILE PUNTS THE ROOMBA ACROSS THE CEILING!!
        if ((g.isPlayer && this.giantTimer > 0) || g.launchedMissileTimer > 0) {
          this.roombaStunTimer = 3.2;
          this.roombaVel.set(pushX * 16, 10.5, pushZ * 16);
          this.registerCombo(3, 'ROOMBA PUNTED!!');
          this.camShake = 0.4;
          this.spawnBurst(this.roomba.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xff2a55, 18);
          this.setAlert('💥 ROOMBA PUNTED ACROSS THE ROOM!! +500 CHAOS!', 3.2);
          audio.playBoing();
          audio.playBonk();
          continue;
        }

        g.vel.set(-pushX * 10, 6.4, -pushZ * 10);
        g.grounded = false;
        g.bonkTimer = 1.0;
        g.bubbleText = 'BONK!! ANGRY ROOMBA!!';
        g.bubbleTimer = 2.4;
        if (g.carryingLootId) {
          const loot = this.loots.find((l) => l.id === g.carryingLootId);
          if (loot) {
            loot.carrierId = null;
            loot.vel.set(pushX * 4, 5.2, pushZ * 4);
            loot.rotVel.set(5, 6, 4);
          }
          g.carryingLootId = null;
        }
        this.chaosScore += 75;
        if (g.isPlayer) {
          this.camShake = 0.28;
          this.setAlert('BONKED BY THE ANGRY ROOMBA! USE MEGA GNOME OR BOUNCE PADS!', 3.0);
        }
        this.spawnBurst(g.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xff2a55, 10);
        audio.playBonk();
      }
    }
  }

  private updatePlayer(p: GnomeAgent, dt: number) {
    if (p.bonkTimer > 0) p.bonkTimer = Math.max(0, p.bonkTimer - dt);
    if (p.bubbleTimer > 0) p.bubbleTimer = Math.max(0, p.bubbleTimer - dt);
    if (p.pancakeTimer > 0) {
      p.pancakeTimer = Math.max(0, p.pancakeTimer - dt);
      p.root.scale.set(1.65, 0.09, 1.65);
      if (p.pancakeTimer <= 0) {
        p.root.scale.set(1, 1, 1);
        p.vel.y = 6.5;
        p.grounded = false;
        p.bubbleText = 'BOING!! BACK TO 3D!!';
        p.bubbleTimer = 1.8;
        audio.playPancakePop();
      }
      p.vel.x *= 0.85;
      p.vel.z *= 0.85;
      this.integrateGnomePhysics(p, dt);
      return;
    }

    // Smooth scale transition for Mega Gnome mode!
    const targetScale = this.giantTimer > 0 ? 2.25 : 1.0;
    const s = p.root.scale.x + (targetScale - p.root.scale.x) * Math.min(1, dt * 8);
    p.root.scale.setScalar(s);

    let ix = 0;
    let iz = 0;
    if (this.codes.has('KeyW') || this.codes.has('ArrowUp')) iz -= 1;
    if (this.codes.has('KeyS') || this.codes.has('ArrowDown')) iz += 1;
    if (this.codes.has('KeyA') || this.codes.has('ArrowLeft')) ix -= 1;
    if (this.codes.has('KeyD') || this.codes.has('ArrowRight')) ix += 1;

    if (p.bonkTimer <= 0) {
      const carry = this.loots.find((l) => l.id === p.carryingLootId);
      const mega = p.coopMegaLootId ? this.loots.find((l) => l.id === p.coopMegaLootId) : null;
      const megaReady = mega && (mega.coopCarrierIds?.length ?? 0) >= (mega.requiredCarriers ?? 3);
      const sprint = this.codes.has('ShiftLeft') || this.codes.has('ShiftRight') ? 1.42 : 1.0;
      const giantBoost = this.giantTimer > 0 ? 1.25 : 1.0;
      const baseSpeed =
        (mega ? (megaReady ? 4.3 : 1.1) : carry ? 5.6 / Math.sqrt(carry.weight) : 7.0) *
        sprint *
        giantBoost;

      if (ix !== 0 || iz !== 0) {
        const len = Math.hypot(ix, iz);
        ix /= len;
        iz /= len;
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
        p.yaw += diff * Math.min(1, dt * 15);
        if (sprint > 1.1) this.addNoise(dt * 4);
      } else {
        p.vel.x *= Math.max(0, 1 - dt * 12);
        p.vel.z *= Math.max(0, 1 - dt * 12);
      }
    }

    this.integrateGnomePhysics(p, dt);
    this.checkRoomGimmicksForGnome(p, dt);
  }

  private updateAiGnome(g: GnomeAgent, dt: number) {
    if (g.bubbleTimer > 0) g.bubbleTimer = Math.max(0, g.bubbleTimer - dt);

    // Flattened into a 2D pancake by the Giant Slipper!
    if (g.pancakeTimer > 0) {
      g.pancakeTimer = Math.max(0, g.pancakeTimer - dt);
      g.root.scale.set(1.65, 0.09, 1.65);
      if (g.pancakeTimer <= 0) {
        g.root.scale.set(1, 1, 1);
        g.vel.y = 6.2;
        g.grounded = false;
        audio.playPancakePop();
      }
      g.vel.x *= 0.8;
      g.vel.z *= 0.8;
      this.integrateGnomePhysics(g, dt);
      return;
    }

    // Marching in formation underneath a Co-op Mega Loot with the player!
    if (g.coopMegaLootId) {
      const mega = this.loots.find((l) => l.id === g.coopMegaLootId && !l.stolen);
      const p = this.getPlayer();
      if (!mega || !p || p.coopMegaLootId !== mega.id) {
        g.coopMegaLootId = null;
      } else {
        const idx = Math.max(1, (mega.coopCarrierIds ?? []).indexOf(g.id));
        const offsets = [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(-1.1, 0, -0.9),
          new THREE.Vector3(1.1, 0, -0.9),
          new THREE.Vector3(0, 0, -1.6),
        ];
        const off = offsets[idx % offsets.length].clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
        const desired = p.pos.clone().add(off);
        g.pos.lerp(desired, Math.min(1, dt * 8));
        g.vel.copy(p.vel);
        g.yaw = p.yaw;
        g.root.position.copy(g.pos);
        g.root.rotation.y = g.yaw;
        return;
      }
    }

    // Carried overhead by player!
    if (g.carriedByPlayer) {
      const p = this.getPlayer();
      if (p) {
        const lift = this.giantTimer > 0 ? 2.8 : 1.25;
        g.pos.set(p.pos.x, p.pos.y + lift, p.pos.z);
        g.root.position.copy(g.pos);
        g.root.rotation.y = p.yaw + Math.PI;
        g.visual.rotation.z = Math.sin(this.time * 22) * 0.4; // kicking furiously!
      }
      return;
    }

    // Flying as a YEETED GNOME BOWLING BALL!
    if (g.launchedMissileTimer > 0) {
      g.launchedMissileTimer = Math.max(0, g.launchedMissileTimer - dt);
      this.integrateGnomePhysics(g, dt);
      g.visual.rotation.x += dt * 14;
      // Check smashing into Giant Monitor!
      if (g.pos.distanceTo(this.monitorPos) < 2.6) {
        this.triggerBossFrenzy();
        g.vel.z = 5;
        g.vel.y = 4;
      }
      // Knock over any free loot on collision!
      for (const l of this.loots) {
        if (l.stolen || l.carrierId) continue;
        if (g.pos.distanceTo(l.mesh.position) < l.radius + 1.0) {
          l.vel.set((Math.random() - 0.5) * 8, 5.5, 6);
          l.rotVel.set(7, 6, 7);
          this.registerCombo(1, 'GNOME BOWLING STRIKE!');
          audio.playClatter();
        }
      }
      if (g.launchedMissileTimer <= 0) g.visual.rotation.x = 0;
      return;
    }

    if (g.bonkTimer > 0) {
      g.bonkTimer = Math.max(0, g.bonkTimer - dt);
      this.integrateGnomePhysics(g, dt);
      return;
    }

    const p = this.getPlayer();

    // Carrying loot? Haul slowly & comically to Escape Gnome-Hole!
    if (g.carryingLootId) {
      const dx = this.portalPos.x + 0.6 - g.pos.x;
      const dz = this.portalPos.z - g.pos.z;
      const d = Math.hypot(dx, dz);
      const spd = 3.2; // slower so player can even snatch it or cheer them on!
      if (d > 0.6) {
        g.vel.x = (dx / d) * spd;
        g.vel.z = (dz / d) * spd;
        g.yaw = Math.atan2(dx, dz);
      }
      if (d < 2.1) {
        const loot = this.loots.find((l) => l.id === g.carryingLootId);
        if (loot) {
          loot.carrierId = null;
          loot.mesh.position.set(this.portalPos.x + 0.4, 0.5, this.portalPos.z);
          this.scoreLoot(loot, g);
        }
        g.carryingLootId = null;
        g.aiTargetLootId = null;
        g.aiState = 'follow';
      }
      this.integrateGnomePhysics(g, dt);
      this.checkRoomGimmicksForGnome(g, dt);
      return;
    }

    // Smart pacing: for the first 7 seconds (unless player blows [Q] Horn!), AI acts as cheerful henchmen following player!
    const stampeding = this.stampedeTimer > 0;
    const allowStealing = stampeding || this.time > 7.5;

    let target: LootItem | null = null;
    if (allowStealing) {
      target = this.loots.find((l) => l.id === g.aiTargetLootId && !l.stolen && !l.carrierId) ?? null;
      if (!target) {
        target = this.findNearestFloorOrPriorityLoot(g.pos, stampeding);
        g.aiTargetLootId = target?.id ?? null;
      }
    }

    if (target) {
      const tx = target.mesh.position.x;
      const tz = target.mesh.position.z;
      const ty = target.mesh.position.y;
      const dx = tx - g.pos.x;
      const dz = tz - g.pos.z;
      const d = Math.hypot(dx, dz);

      if (d > 1.25) {
        const spd = stampeding ? 5.2 : 3.6;
        g.vel.x = (dx / d) * spd;
        g.vel.z = (dz / d) * spd;
        g.yaw = Math.atan2(dx, dz);
        if (ty > g.pos.y + 0.4 && d < 3.6 && g.grounded) {
          g.vel.y = 8.4;
          g.grounded = false;
        }
      } else {
        target.carrierId = g.id;
        g.carryingLootId = target.id;
        g.aiState = 'haul';
        g.bubbleText = target.isMeshyCustom
          ? `STEALING ${target.name.toUpperCase()}!!`
          : GNOME_QUIPS_HAUL[Math.floor(Math.random() * GNOME_QUIPS_HAUL.length)];
        g.bubbleTimer = 3.0;
        audio.playGrab();
      }
    } else if (p) {
      // Follow player playfully at a cozy ring distance so player can easily grab & YEET them!
      const dx = p.pos.x - g.pos.x;
      const dz = p.pos.z - g.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 3.2) {
        g.vel.x = (dx / d) * 4.2;
        g.vel.z = (dz / d) * 4.2;
        g.yaw = Math.atan2(dx, dz);
      } else {
        g.vel.x *= 0.85;
        g.vel.z *= 0.85;
        g.yaw = Math.atan2(dx, dz);
        if (g.grounded && Math.random() < dt * 0.6) {
          g.vel.y = 5.0;
          g.grounded = false;
        }
      }
    }

    this.integrateGnomePhysics(g, dt);
    this.checkRoomGimmicksForGnome(g, dt);
  }

  private checkRoomGimmicksForGnome(g: GnomeAgent, dt: number) {
    // 1. Bouncy Trampoline Cushions -> BOING straight onto the desk or sofa!
    for (const pad of this.bouncePads) {
      const dh = Math.hypot(g.pos.x - pad.pos.x, g.pos.z - pad.pos.z);
      if (dh < pad.radius && g.pos.y < pad.pos.y + 0.65 && g.vel.y <= 1.0) {
        g.vel.y = pad.power;
        g.grounded = false;
        g.bubbleText = 'BOING!! 🚀';
        g.bubbleTimer = 1.6;
        pad.mesh.scale.set(1.25, 0.65, 1.25);
        this.spawnBurst(pad.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xffef62, 10);
        audio.playBoing();
      }
      pad.mesh.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 10));
    }

    // 2. Spinning Turbo Floor Fan -> blasts gnomes toward the green LOOT EXIT!
    const dFan = Math.hypot(g.pos.x - this.fanPos.x, g.pos.z - this.fanPos.z);
    if (dFan < 1.45 && g.pos.y < 1.2) {
      g.vel.x = -12.5;
      g.vel.y = 7.2;
      g.vel.z = -1.2;
      g.grounded = false;
      g.bubbleText = 'TURBO WIND BOOST!! 💨';
      g.bubbleTimer = 1.8;
      audio.playYeet();
    }
  }

  private integrateGnomePhysics(g: GnomeAgent, dt: number) {
    g.vel.y -= 22 * dt;
    g.pos.x += g.vel.x * dt;
    g.pos.z += g.vel.z * dt;
    g.pos.y += g.vel.y * dt;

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
    if (g.carriedByPlayer || g.launchedMissileTimer > 0) return;

    const horizSpeed = Math.hypot(g.vel.x, g.vel.z);
    if (g.mixer) {
      g.mixer.update(dt * Math.max(0.35, horizSpeed * 0.35));
    }

    const carrying = Boolean(g.carryingLootId || g.carryingGnomeId || g.coopMegaLootId);
    if (horizSpeed > 0.35 && g.grounded) {
      g.waddlePhase += dt * (carrying ? 10 : 14);
      g.visual.rotation.z = Math.sin(g.waddlePhase) * (carrying ? 0.2 : 0.12);
      g.visual.position.y = Math.abs(Math.sin(g.waddlePhase)) * 0.1;
    } else if (g.bonkTimer > 0) {
      g.visual.rotation.z = Math.sin(this.time * 24) * 0.55;
      g.visual.position.y = 0.08;
    } else {
      g.visual.rotation.z *= 0.85;
      g.visual.position.y *= 0.85;
    }

    const ud = g.visual.userData as {
      leftArmPivot?: THREE.Group;
      rightArmPivot?: THREE.Group;
      hatPivot?: THREE.Group;
    };
    if (ud.leftArmPivot && ud.rightArmPivot) {
      const targetArmX = carrying ? -2.75 : Math.sin(g.waddlePhase) * 0.5 * Math.min(1, horizSpeed / 4);
      ud.leftArmPivot.rotation.x += (targetArmX - ud.leftArmPivot.rotation.x) * Math.min(1, dt * 14);
      ud.rightArmPivot.rotation.x += (
        (carrying ? -2.75 : -targetArmX) - ud.rightArmPivot.rotation.x
      ) * Math.min(1, dt * 14);
    }
    if (ud.hatPivot) {
      ud.hatPivot.rotation.z = Math.sin(g.waddlePhase * 0.5) * 0.14;
    }
  }

  private updateLoots(dt: number) {
    for (const l of this.loots) {
      if (l.stolen) continue;

      // Co-op Mega Loot carried in formation by 3+ gnomes!
      if (l.isMegaCoop && l.coopCarrierIds && l.coopCarrierIds.length > 0) {
        const p = this.getPlayer();
        const ready = l.coopCarrierIds.length >= (l.requiredCarriers ?? 3);
        if (p && p.coopMegaLootId === l.id) {
          const liftY = ready ? 1.08 + Math.abs(Math.sin(p.waddlePhase)) * 0.1 : 0.12;
          const back = new THREE.Vector3(-Math.sin(p.yaw) * 0.65, 0, -Math.cos(p.yaw) * 0.65);
          l.mesh.position.lerp(
            new THREE.Vector3(p.pos.x + back.x, p.pos.y + liftY, p.pos.z + back.z),
            Math.min(1, dt * 10)
          );
          l.mesh.rotation.set(
            ready ? Math.sin(p.waddlePhase) * 0.08 : 0,
            p.yaw,
            ready ? Math.sin(p.waddlePhase) * 0.12 : 0
          );
          if (l.highlightRing) l.highlightRing.visible = false;

          const dPortal = Math.hypot(
            l.mesh.position.x - (this.portalPos.x + 0.5),
            l.mesh.position.z - this.portalPos.z
          );
          if (dPortal < 2.9) {
            this.releaseMegaCoop(l.id);
            this.scoreLoot(l, p);
          }
          continue;
        }
      }

      if (l.carrierId) {
        const carrier = this.gnomes.find((g) => g.id === l.carrierId);
        if (carrier) {
          const lift = carrier.isPlayer && this.giantTimer > 0 ? 2.75 : 1.18;
          l.mesh.position.set(
            carrier.pos.x,
            carrier.pos.y + lift + Math.abs(Math.sin(carrier.waddlePhase)) * 0.08,
            carrier.pos.z
          );
          l.mesh.rotation.set(
            Math.sin(carrier.waddlePhase) * 0.08,
            carrier.yaw,
            Math.sin(carrier.waddlePhase) * 0.14
          );
          if (l.highlightRing) l.highlightRing.visible = false;

          if (carrier.isPlayer) {
            const dPortal = Math.hypot(
              carrier.pos.x - (this.portalPos.x + 0.5),
              carrier.pos.z - this.portalPos.z
            );
            if (dPortal < 2.3) {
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

      // Free loot physics
      l.vel.y -= 20 * dt;
      l.mesh.position.addScaledVector(l.vel, dt);
      l.mesh.rotation.x += l.rotVel.x * dt;
      l.mesh.rotation.y += l.rotVel.y * dt;
      l.mesh.rotation.z += l.rotVel.z * dt;

      // Check smacking into Giant Monitor -> triggers 2X BOSS FRENZY!
      if (l.vel.length() > 3.5 && l.mesh.position.distanceTo(this.monitorPos) < 2.7) {
        this.triggerBossFrenzy();
        l.vel.z = Math.abs(l.vel.z) + 4;
      }

      // Turbo Fan blasts free loot straight toward the Escape Hole!
      const dFan = Math.hypot(l.mesh.position.x - this.fanPos.x, l.mesh.position.z - this.fanPos.z);
      if (dFan < 1.45 && l.mesh.position.y < 1.2) {
        l.vel.set(-14, 7.5, -1.2);
        l.rotVel.set(8, 8, 8);
        audio.playYeet();
      }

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
        if (Math.abs(l.vel.y) < 0.2) {
          l.mesh.rotation.x *= 0.88;
          l.mesh.rotation.z *= 0.88;
        }
      }

      if (l.highlightRing) {
        l.highlightRing.visible = true;
        l.highlightRing.position.set(l.mesh.position.x, l.mesh.position.y + 0.06, l.mesh.position.z);
        const s = 1 + Math.sin(this.time * 5) * 0.1;
        l.highlightRing.scale.set(s, s, 1);
      }

      const dPortal = Math.hypot(
        l.mesh.position.x - (this.portalPos.x + 0.5),
        l.mesh.position.z - this.portalPos.z
      );
      if (dPortal < 2.4 && l.mesh.position.y < 2.2) {
        this.scoreLoot(l, this.getPlayer());
      }
    }
  }

  private scoreLoot(loot: LootItem, byGnome: GnomeAgent) {
    if (loot.stolen) return;
    loot.stolen = true;
    this.scene.remove(loot.mesh);
    if (loot.highlightRing) this.scene.remove(loot.highlightRing);

    const mult = this.frenzyTimer > 0 ? 2 : 1;
    const payout = loot.value * mult;
    this.cash += payout;
    this.stolenCount += 1;
    if (payout >= this.biggestLootValue) {
      this.biggestLootValue = payout;
      this.biggestLootName = loot.name;
    }
    this.registerCombo(2, `${loot.name.toUpperCase()} STOLEN!`);
    this.camShake = 0.24;
    this.spawnBurst(this.portalPos.clone().add(new THREE.Vector3(0.5, 0.8, 0)), 0x52ff9a, 22);
    this.spawnBurst(this.portalPos.clone().add(new THREE.Vector3(0.5, 1.3, 0)), 0xffd166, 16);
    this.setAlert(
      `${mult > 1 ? '🔥 2X FRENZY! ' : ''}STOLEN! ${loot.name.toUpperCase()} +$${payout.toLocaleString()}!!`,
      3.2
    );
    byGnome.bubbleText = `+$${payout.toLocaleString()} SECURED!! 💰`;
    byGnome.bubbleTimer = 2.6;
    audio.playScore();

    // Auto-open Wanted Poster once all room loot is stolen!
    const remaining = this.loots.filter((x) => !x.stolen).length;
    if (remaining === 0 && !this.posterShownForClear && this.onPosterTrigger) {
      this.posterShownForClear = true;
      setTimeout(() => {
        if (this.onPosterTrigger) this.onPosterTrigger(this.captureWantedPosterData());
      }, 900);
    }
    this.emitHud();
  }

  private updateKnockProps(dt: number) {
    for (const prop of this.knockProps) {
      for (const g of this.gnomes) {
        if (g.pos.y > 0.9 || g.carriedByPlayer) continue;
        const dx = prop.mesh.position.x - g.pos.x;
        const dz = prop.mesh.position.z - g.pos.z;
        const dist = Math.hypot(dx, dz);
        const hitR = prop.radius + (g.isPlayer && this.giantTimer > 0 ? 1.8 : g.carryingLootId ? 1.0 : 0.6);
        if (dist < hitR && dist > 0.01) {
          const force = g.isPlayer && this.giantTimer > 0 ? 15.0 : g.launchedMissileTimer > 0 ? 13.5 : g.carryingLootId ? 9.5 : 6.0;
          prop.vel.x = (dx / dist) * force;
          prop.vel.z = (dz / dist) * force;
          prop.vel.y = 3.8 + Math.random() * 2.8;
          prop.rotVel.set((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 11);
          if (!prop.fallen) {
            prop.fallen = true;
            this.registerCombo(1, 'FURNITURE TRASHED!');
            this.addNoise(9);
            audio.playClatter();
          }
        }
      }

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

    const focusTarget = new THREE.Vector3(p.pos.x, p.pos.y + (this.giantTimer > 0 ? 2.0 : 1.15), p.pos.z);
    if (this.cinematicTimer > 0) {
      this.cinematicTimer = Math.max(0, this.cinematicTimer - dt);
      focusTarget.lerp(this.cinematicFocus, 0.7);
    }

    const baseDist = this.giantTimer > 0 ? this.camDist * 1.25 : this.camDist;
    const dist = this.cinematicTimer > 0 ? baseDist * 0.85 : baseDist;
    const desired = new THREE.Vector3(
      focusTarget.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist,
      focusTarget.y + Math.sin(this.camPitch) * dist,
      focusTarget.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist
    );
    desired.y = Math.max(1.2, Math.min(12.2, desired.y));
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
      const offsetY = g.isPlayer && this.giantTimer > 0 ? 3.5 : g.carryingLootId || g.carryingGnomeId ? 2.55 : 1.75;
      const worldPos = g.pos.clone().add(new THREE.Vector3(0, offsetY, 0));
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
    const carryingLoot = p && p.carryingLootId ? this.loots.find((l) => l.id === p.carryingLootId) ?? null : null;
    const carryingGnome = p && p.carryingGnomeId ? this.gnomes.find((g) => g.id === p.carryingGnomeId) ?? null : null;
    const carryingMega = p && p.coopMegaLootId ? this.loots.find((l) => l.id === p.coopMegaLootId) ?? null : null;
    const nearby = p && !carryingLoot && !carryingGnome && !carryingMega ? this.findPlayerGrabTarget(p) : null;
    const remainingLoot = this.loots.filter((l) => !l.stolen).length;

    this.onHud({
      cash: this.cash,
      stolenCount: this.stolenCount,
      remainingLoot,
      crewCount: this.gnomes.length,
      chaosScore: this.chaosScore,
      combo: this.combo,
      comboLabel: this.getComboLabel(this.combo),
      frenzySeconds: Math.ceil(this.frenzyTimer),
      giantSeconds: Math.ceil(this.giantTimer),
      slipperCountdown: this.slipperPhase === 'telegraph' ? Math.max(1, Math.ceil(this.slipperTimer)) : 0,
      pancakedCount: this.pancakesSurvived,
      coopCarriers: carryingMega?.coopCarrierIds?.length ?? 0,
      coopRequired: carryingMega?.requiredCarriers ?? 3,
      carryingName: carryingMega
        ? carryingMega.name
        : carryingLoot
        ? carryingLoot.name
        : carryingGnome
        ? carryingGnome.name
        : null,
      carryingValue: carryingMega ? carryingMega.value : carryingLoot ? carryingLoot.value : 0,
      carryingKind: carryingMega ? 'mega' : carryingLoot ? 'loot' : carryingGnome ? 'gnome' : null,
      nearbyTargetName: nearby
        ? nearby.kind === 'gnome'
          ? nearby.gnome.name
          : nearby.loot.name
        : null,
      nearbyTargetValue: nearby && nearby.kind !== 'gnome' ? nearby.loot.value : 0,
      nearbyTargetKind: nearby ? nearby.kind : null,
      noiseLevel: Math.round(this.noiseLevel),
      alertText: this.alertTimer > 0 ? this.alertText : '',
      activeCharacterName: this.activeCharacterName,
      biggestLootName: this.biggestLootName,
      biggestLootValue: this.biggestLootValue,
      meshyLootCount: this.meshyLootCount,
      viralMode: this.viralMode,
      muted: audio.muted,
    });
  }
}

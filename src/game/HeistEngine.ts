import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { audio } from './audio';
import {
  buildBuiltinLootMesh,
  buildGiantRoom,
  buildGiantSmackerMesh,
  buildGnomeMesh,
  buildMegaGamingChairLoot,
} from './builders';
import {
  cloneLoadedAsset,
  detectHumanoidRig,
  LoadedAsset,
  selectCharacterClips,
} from './modelLoader';
import {
  GnomeAgent,
  HeistContractSnapshot,
  HeistMissionStep,
  HudSnapshot,
  KnockProp,
  LootItem,
  PlatformBox,
  SMACK_TOOLS,
  SmackToolMeta,
  SmackToolType,
  SolidCylinder,
  WantedPosterData,
} from './types';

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

const GNOME_QUIPS_CUSTOM = [
  'NEW 3D TARGET!! STEAL IT!!',
  'WHOA!! FRESH 3D LOOT!!',
  'BOSS WONT MISS THIS!!',
];

const CREW_NAMES = ['Pip', 'Bramble', 'Crumb', 'Nugget', 'Sprout', 'Gizmo', 'Mochi', 'Pickles'];
const CREW_HATS = [0x3b6fa6, 0x2f8a80, 0x7a4ea3, 0xc76d22, 0xb83363, 0x628c2b, 0xc49526];
const CREW_TUNICS = [0x243b57, 0x2c5742, 0x4f2978, 0x7d5336, 0x61287d, 0x35573c, 0x3b3f57];

const _tmpQuat = new THREE.Quaternion();
const _tmpQuat2 = new THREE.Quaternion();
const _tmpQuat3 = new THREE.Quaternion();
const _tmpQuatLocal = new THREE.Quaternion();
const _tmpVec3 = new THREE.Vector3();
const _tmpAxis = new THREE.Vector3();
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);

function getSmackMeta(id: SmackToolType): SmackToolMeta {
  return SMACK_TOOLS.find((t) => t.id === id) ?? SMACK_TOOLS[0];
}

export class HeistEngine {
  private container: HTMLElement;
  private bubbleLayer: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;
  private onPosterTrigger?: (data: WantedPosterData) => void;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;

  // Multi-Prop Giant Human Smacker Arsenal!
  private smackerMeshes!: Record<SmackToolType, THREE.Group>;
  private selectedSmackTool: SmackToolType = 'slipper';
  private activeSmackTool: SmackToolType = 'slipper';
  private smackShadow!: THREE.Mesh;
  private smackWarnRing!: THREE.Mesh;
  private smackPhase: 'idle' | 'telegraph' | 'slam' | 'lift' = 'idle';
  private smackTimer = 0;
  private smackTelegraphDur = 1.8;
  private smackSlamDur = 0.2;
  private smackLiftDur = 1.1;
  private smackCooldown = 0;
  private smackYaw = 0;
  private smackTarget = new THREE.Vector3();
  private smackTargetY = 0;
  private pancakesSurvived = 0;

  // Wanted Poster stats
  private biggestLootName = 'Nothing Yet!';
  private biggestLootValue = 0;
  private posterShownForClear = false;

  // Designated-Target Heist Contract System!
  private contractNumber = 0;
  private contractsCompleted = 0;
  private contractTitle = 'OFFICE HEIST ORDER';
  private contractSteps: HeistMissionStep[] = [];
  private contractJackpot = 2000;
  private missionBeacon!: THREE.Group;
  private missionBeaconRing!: THREE.Mesh;
  private missionArrowMat!: THREE.MeshStandardMaterial;

  // World colliders & animated room objects
  private platforms: PlatformBox[] = [];
  private solidBoxes: PlatformBox[] = [];
  private solidCylinders: SolidCylinder[] = [];
  private knockProps: KnockProp[] = [];
  private loots: LootItem[] = [];
  private gnomes: GnomeAgent[] = [];
  private dropBeams: DropBeam[] = [];
  private particles: BurstParticle[] = [];

  private portalPos = new THREE.Vector3(-12.2, 0, -2.5);
  private portalRing!: THREE.Mesh;
  private portalGlow!: THREE.Mesh;
  private roomba!: THREE.Group;
  private roombaBrushes: THREE.Object3D[] = [];
  private roombaVel = new THREE.Vector3();
  private roombaStunTimer = 0;
  private roombaAngle = 0;
  private roombaSpeed = 2.95;

  // Interactive room gimmicks & animated decor
  private bouncePads: Array<{ pos: THREE.Vector3; radius: number; power: number; mesh: THREE.Object3D }> = [];
  private fanPos = new THREE.Vector3();
  private fanBlades!: THREE.Group;
  private clockMinuteHand!: THREE.Object3D;
  private clockHourHand!: THREE.Object3D;
  private monitorPos = new THREE.Vector3();
  private setMonitorPanic!: (panic: boolean) => void;
  private grabHalo!: THREE.Mesh;

  // Player & chaos stats
  private cash = 0;
  private stolenCount = 0;
  private chaosScore = 0;
  private combo = 0;
  private comboTimer = 0;
  private frenzyTimer = 0;
  private giantTimer = 0;
  private stampedeTimer = 0;
  private noiseLevel = 0;
  private customLootCount = 0;
  private activeCharacterName = 'Classic Garden Gnome';
  private customCharacterAsset: LoadedAsset | null = null;
  private customAppliesToCrew = false;
  private customFacingFlipY = 0;

  // Camera orbit & cinematic focus
  private camYaw = 0.25;
  private camPitch = 0.46;
  private camDist = 9.4;
  private isOrbiting = false;
  private pointerMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private cinematicTimer = 0;
  private cinematicFocus = new THREE.Vector3();
  private camShake = 0;
  public viralMode = false;

  // Banner alert
  private alertText = '🎯 CHECK YOUR HEIST CONTRACT (TOP-LEFT) · FIND & STEAL THE GOLDEN TARGET · [T] LOCATE!';
  private alertTimer = 6.8;

  // Input state (physical e.code so IME never breaks controls)
  private codes = new Set<string>();
  private time = 0;
  private lastFrame = 0;
  private hudTimer = 0;
  private rafId = 0;

  private bubbleEls = new Map<string, HTMLDivElement>();
  private contactShadowGeo = new THREE.CircleGeometry(0.42, 18);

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
    this.scene.background = new THREE.Color(0xdad0c0);
    this.scene.fog = new THREE.Fog(0xdad0c0, 28, 58);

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
    this.renderer.toneMappingExposure = 0.86;
    container.appendChild(this.renderer.domElement);

    // Balanced studio IBL (gentle intensity so scene stays rich & cozy, never overexposed!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();

    this.setupLights();
    const room = buildGiantRoom(this.scene);
    this.platforms = room.platforms;
    this.solidBoxes = [...room.solidBoxes];
    this.solidCylinders = [...room.solidCylinders];
    // Prevent gnomes/Roomba from clipping head-first into the coffee table underside
    this.solidBoxes.push({
      minX: -1.78,
      maxX: 3.38,
      minZ: 0.08,
      maxZ: 3.12,
      minY: 0,
      topY: 1.35,
      solid: true,
      label: 'Coffee Table Volume',
    });

    this.knockProps = room.knockProps;
    this.portalPos = room.portalPos;
    this.portalRing = room.portalRing;
    this.portalGlow = room.portalGlow;
    this.roomba = room.roomba;
    this.roombaBrushes = room.roombaBrushes;
    this.bouncePads = room.bouncePads;
    this.fanPos = room.fanPos;
    this.fanBlades = room.fanBlades;
    this.clockMinuteHand = room.clockMinuteHand;
    this.clockHourHand = room.clockHourHand;
    this.monitorPos = room.monitorPos;
    this.setMonitorPanic = room.setMonitorPanic;

    // Bright Golden 3D Targeting Halo so player always sees what [E] will grab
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

    // Build all 4 Giant Human Smacker Weapons!
    this.smackerMeshes = {
      slipper: buildGiantSmackerMesh('slipper'),
      pan: buildGiantSmackerMesh('pan'),
      swatter: buildGiantSmackerMesh('swatter'),
      mallet: buildGiantSmackerMesh('mallet'),
    };
    for (const key of Object.keys(this.smackerMeshes) as SmackToolType[]) {
      this.smackerMeshes[key].visible = false;
      this.scene.add(this.smackerMeshes[key]);
    }

    this.smackShadow = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 28),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.42 })
    );
    this.smackShadow.rotation.x = -Math.PI / 2;
    this.smackShadow.visible = false;
    this.scene.add(this.smackShadow);

    this.smackWarnRing = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.62, 36),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    this.smackWarnRing.rotation.x = -Math.PI / 2;
    this.smackWarnRing.visible = false;
    this.scene.add(this.smackWarnRing);

    // Floating 3D Golden Target Beacon Arrow + Surface Ring for Designated Heist Mission!
    this.missionBeacon = new THREE.Group();
    this.missionArrowMat = new THREE.MeshStandardMaterial({
      color: 0xf4c430,
      roughness: 0.25,
      metalness: 0.65,
      emissive: 0xd99100,
      emissiveIntensity: 0.45,
    });
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.56, 6), this.missionArrowMat);
    arrowCone.rotation.x = Math.PI;
    arrowCone.position.y = 0.28;
    const arrowStem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 8), this.missionArrowMat);
    arrowStem.position.y = 0.72;
    const arrowHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.045, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    arrowHalo.rotation.x = Math.PI / 2;
    arrowHalo.position.y = 0.55;
    this.missionBeacon.add(arrowCone, arrowStem, arrowHalo);
    this.missionBeacon.visible = false;
    this.scene.add(this.missionBeacon);

    this.missionBeaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.32, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.missionBeaconRing.rotation.x = -Math.PI / 2;
    this.missionBeaconRing.visible = false;
    this.scene.add(this.missionBeaconRing);

    this.spawnInitialLoot();
    this.spawnInitialCrew();
    this.generateNextContract(true);
    this.bindInput();
    this.emitHud();
  }

  private setupLights() {
    // Cozy balanced late-afternoon Pixar lighting — rich shadow contrast & zero overexposure!
    const hemi = new THREE.HemisphereLight(0xf3e7d5, 0x6b5442, 0.48);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe6bf, 1.08);
    sun.position.set(8.5, 16.5, 10.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 44;
    const d = 16.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x8bb4d9, 0.24);
    fill.position.set(-12, 8, -8);
    this.scene.add(fill);

    // Warm cozy glow under the desk lamp
    const deskLampLight = new THREE.PointLight(0xffbd6b, 0.85, 11, 1.7);
    deskLampLight.position.set(0.8, 4.6, -8.5);
    this.scene.add(deskLampLight);

    // Subtle green shimmer from the Escape Gnome-Hole
    const portalLight = new THREE.PointLight(0x45d688, 0.55, 8.5, 1.8);
    portalLight.position.set(-11.8, 1.4, -2.5);
    this.scene.add(portalLight);
  }

  private spawnInitialLoot() {
    const specs = [
      // Right near player spawn (cleanly separated from footstool & coffee table!)
      {
        kind: 'cactus',
        name: 'Desk Cactus Pot',
        emoji: '🌵',
        clue: 'Sitting right on the rug edge near your starting spot!',
        value: 300,
        weight: 0.8,
        x: -4.0,
        y: 0,
        z: 3.4,
      },
      {
        kind: 'donuts',
        name: 'Giant Pink Donut Box',
        emoji: '🍩',
        clue: 'Perched on the walnut Coffee Table — hop up via the footstool!',
        value: 350,
        weight: 0.8,
        x: -0.6,
        y: 1.35,
        z: 1.8,
      },
      {
        kind: 'lobster',
        name: 'Golden Lobster Statue',
        emoji: '🦞',
        clue: 'Showing off on top of the center Coffee Table!',
        value: 1200,
        weight: 1.25,
        x: 1.6,
        y: 1.35,
        z: 1.4,
      },
      // On Coworker Desk (y = 2.6, cleanly clear of monitor & lamp!)
      {
        kind: 'toaster',
        name: 'Chrome Pop-Up Toaster',
        emoji: '🍞',
        clue: 'High up on the Coworker Desk — climb Book Stairs or Bounce Pad!',
        value: 550,
        weight: 1.05,
        x: -5.6,
        y: 2.6,
        z: -6.8,
      },
      {
        kind: 'keyboard',
        name: 'RGB Mechanical Keyboard',
        emoji: '⌨️',
        clue: 'Right in front of the Boss Monitor up on the Coworker Desk!',
        value: 850,
        weight: 0.95,
        x: -3.1,
        y: 2.6,
        z: -6.5,
      },
      {
        kind: 'mug',
        name: "Boss's #1 Coffee Mug",
        emoji: '☕',
        clue: 'Beside the glowing Desk Lamp on the right side of the Desk!',
        value: 650,
        weight: 0.85,
        x: 0.4,
        y: 2.6,
        z: -6.9,
      },
      // On Giant Sofa / Box / Floor
      {
        kind: 'console',
        name: 'Retro Pocket Console',
        emoji: '🎮',
        clue: 'Hidden on the blue Giant Sofa cushions — bounce up with the pad!',
        value: 500,
        weight: 0.85,
        x: 8.6,
        y: 1.44,
        z: 0.4,
      },
      {
        kind: 'lucky_cat',
        name: 'Giant Lucky Cat',
        emoji: '🐱',
        clue: 'Sitting atop the tall Cardboard Box on the left side!',
        value: 950,
        weight: 1.15,
        x: -9.4,
        y: 1.6,
        z: 3.6,
      },
      {
        kind: 'safe',
        name: 'Heavy Mini Gold Safe',
        emoji: '🔐',
        clue: 'Guarded by the Angry Roomba near the wooden Bookshelf!',
        value: 1500,
        weight: 1.45,
        x: 5.2,
        y: 0,
        z: -3.8,
      },
    ];

    for (const s of specs) {
      const built = buildBuiltinLootMesh(s.kind);
      this.registerLoot(built.mesh, {
        name: s.name,
        emoji: s.emoji,
        clue: s.clue,
        value: s.value,
        weight: s.weight,
        radius: built.radius,
        height: built.height,
        pos: new THREE.Vector3(s.x, s.y, s.z),
        isCustom3D: false,
        priority: false,
      });
    }

    // $5,000 SUPER MEGA CO-OP LOOT: Giant Boss Leather Gaming Chair (Needs 3 Gnomes!)
    const megaChair = buildMegaGamingChairLoot();
    const megaPos = new THREE.Vector3(1.5, 0, 6.2);
    const megaItem = this.registerLoot(megaChair.mesh, {
      name: 'Boss Leather Gaming Throne',
      emoji: '👑',
      clue: 'Near the front rug — press [E] to rally 3 Gnomes for a Team Lift!',
      value: 5000,
      weight: 2.2,
      radius: megaChair.radius,
      height: megaChair.height,
      pos: megaPos,
      isCustom3D: false,
      priority: false,
    });
    megaItem.isMegaCoop = true;
    megaItem.requiredCarriers = 3;
    megaItem.coopCarrierIds = [];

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
    megaRing.position.set(megaPos.x, 0.06, megaPos.z);
    this.scene.add(megaRing);
    megaItem.highlightRing = megaRing;
  }

  private registerLoot(
    mesh: THREE.Object3D,
    opts: {
      name: string;
      emoji?: string;
      clue?: string;
      value: number;
      weight: number;
      radius: number;
      height: number;
      pos: THREE.Vector3;
      isCustom3D: boolean;
      priority: boolean;
    }
  ): LootItem {
    mesh.position.copy(opts.pos);
    this.scene.add(mesh);

    let highlightRing: THREE.Mesh | undefined;
    if (opts.isCustom3D) {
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
      emoji: opts.emoji ?? (opts.isCustom3D ? '✨' : '📦'),
      clue: opts.clue ?? 'Fresh custom 3D target dropped into the room — snatch it!',
      value: opts.value,
      weight: opts.weight,
      mesh,
      radius: opts.radius,
      height: opts.height,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      carrierId: null,
      stolen: false,
      isCustom3D: opts.isCustom3D,
      priority: opts.priority,
      highlightRing,
      dropBeamTimer: opts.isCustom3D ? 2.4 : 0,
    };
    this.loots.push(item);
    return item;
  }

  private spawnInitialCrew() {
    this.createGnome('Boss Gnome (You)', true, new THREE.Vector3(-4.6, 0, 2.0), 0xe63946, 0x2a6f97);
    this.createGnome('Pip', false, new THREE.Vector3(-6.2, 0, 3.8), CREW_HATS[0], CREW_TUNICS[0]);
    this.createGnome('Bramble', false, new THREE.Vector3(-6.5, 0, 0.5), CREW_HATS[1], CREW_TUNICS[1]);
    this.createGnome('Crumb', false, new THREE.Vector3(-2.8, 0, 5.1), CREW_HATS[2], CREW_TUNICS[2]);
  }

  private createContactShadow(pos: THREE.Vector3): THREE.Mesh {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(this.contactShadowGeo, mat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(pos.x, 0.035, pos.z);
    this.scene.add(shadow);
    return shadow;
  }

  private setupCharacterVisual(
    agent: {
      visual: THREE.Group;
      modelInner: THREE.Object3D;
      mixer: THREE.AnimationMixer | null;
      walkAction: THREE.AnimationAction | null;
      idleAction: THREE.AnimationAction | null;
      proceduralRig: GnomeAgent['proceduralRig'];
      hasRigAnims: boolean;
      isCustomModel: boolean;
      characterHeight: number;
      facingFlipY: number;
    },
    asset: LoadedAsset | null,
    hatColor: number,
    tunicColor: number
  ) {
    // Clear previous inner mesh
    if (agent.modelInner && agent.modelInner.parent === agent.visual) {
      agent.visual.remove(agent.modelInner);
    }
    agent.visual.position.set(0, 0, 0);
    agent.visual.rotation.set(0, 0, 0);
    agent.visual.scale.set(1, 1, 1);

    if (asset) {
      const inner = cloneLoadedAsset(asset);
      inner.rotation.y = this.customFacingFlipY;
      agent.modelInner = inner;
      agent.visual.add(inner);
      agent.isCustomModel = true;
      agent.characterHeight = Math.max(1.0, asset.height);
      agent.facingFlipY = this.customFacingFlipY;

      // Detect humanoid rig BEFORE starting AnimationMixer so we capture exact clean rest pose + T-pose arm drop!
      const detectedRig = detectHumanoidRig(inner);
      const { walkClip, idleClip } = selectCharacterClips(asset.animations);
      if (walkClip) {
        const mixer = new THREE.AnimationMixer(inner);
        const walkAct = mixer.clipAction(walkClip);
        walkAct.play();
        let idleAct: THREE.AnimationAction | null = null;
        if (idleClip) {
          idleAct = mixer.clipAction(idleClip);
          idleAct.play();
          walkAct.setEffectiveWeight(0);
          idleAct.setEffectiveWeight(1);
        }
        agent.mixer = mixer;
        agent.walkAction = walkAct;
        agent.idleAction = idleAct;
        // Keep detectedRig alongside mixer so we can cleanly stop to Standing Idle AND raise arms when carrying loot!
        agent.proceduralRig = detectedRig;
        agent.hasRigAnims = true;
      } else {
        agent.mixer = null;
        agent.walkAction = null;
        agent.idleAction = null;
        agent.proceduralRig = detectedRig;
        agent.hasRigAnims = false;
      }
    } else {
      const gnome = buildGnomeMesh(hatColor, tunicColor);
      agent.modelInner = gnome;
      agent.visual.add(gnome);
      agent.mixer = null;
      agent.walkAction = null;
      agent.idleAction = null;
      agent.proceduralRig = null;
      agent.hasRigAnims = false;
      agent.isCustomModel = false;
      agent.characterHeight = 1.38;
      agent.facingFlipY = 0;
    }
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
    const visual = new THREE.Group();
    root.add(visual);
    this.scene.add(root);

    const contactShadow = this.createContactShadow(pos);

    const agent: GnomeAgent = {
      id: isPlayer ? 'player' : `ai_${Math.random().toString(36).slice(2, 7)}`,
      name,
      isPlayer,
      root,
      visual,
      modelInner: new THREE.Group(),
      contactShadow,
      mixer: null,
      walkAction: null,
      idleAction: null,
      proceduralRig: null,
      hasRigAnims: false,
      isCustomModel: false,
      characterHeight: 1.38,
      facingFlipY: 0,
      hatColor,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      yaw: 0,
      grounded: true,
      wasGrounded: true,
      carryingLootId: null,
      carryingGnomeId: null,
      coopMegaLootId: null,
      carriedByPlayer: false,
      launchedMissileTimer: 0,
      pancakeTimer: 0,
      bounceLockTimer: 0,
      bonkTimer: 0,
      waddlePhase: Math.random() * Math.PI * 2,
      strideBlend: 0,
      carryBlend: 0,
      landingSquish: 0,
      idleSeed: Math.random() * 100,
      aiState: 'follow',
      aiTargetLootId: null,
      aiTimer: 1.0 + Math.random() * 1.5,
      bubbleText: isPlayer ? '' : GNOME_QUIPS_FOLLOW[Math.floor(Math.random() * GNOME_QUIPS_FOLLOW.length)],
      bubbleTimer: isPlayer ? 0 : 4.0 + Math.random() * 2,
    };

    const useCustom = Boolean(this.customCharacterAsset && (isPlayer || this.customAppliesToCrew));
    this.setupCharacterVisual(agent, useCustom ? this.customCharacterAsset : null, hatColor, tunicColor);

    this.gnomes.push(agent);
    return agent;
  }

  public spawnChaosCrew(extraCount = 3) {
    const currentAi = this.gnomes.filter((g) => !g.isPlayer).length;
    const toSpawn = Math.min(extraCount, Math.max(0, 8 - currentAi));
    for (let i = 0; i < toSpawn; i++) {
      const idx = (currentAi + i) % CREW_NAMES.length;
      const spawnPos = new THREE.Vector3(
        this.portalPos.x + 2.4 + Math.random() * 2.2,
        0,
        this.portalPos.z + (Math.random() - 0.5) * 3.0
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
   * GIANT GNOME POTION — Grow 2.25x HUGE for 14 seconds & punt the Roomba!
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
   * Select active Giant Smacker prop (Slipper / Frying Pan / Fly Swatter / Squeaky Mallet)
   */
  public setSmackTool(tool: SmackToolType) {
    this.selectedSmackTool = tool;
    const meta = getSmackMeta(tool);
    this.setAlert(`${meta.emoji} SMACKER EQUIPPED: ${meta.name.toUpperCase()}!`, 2.2);
    this.emitHud();
  }

  public cycleSmackTool() {
    const idx = SMACK_TOOLS.findIndex((t) => t.id === this.selectedSmackTool);
    const next = SMACK_TOOLS[(idx + 1) % SMACK_TOOLS.length];
    this.setSmackTool(next.id);
    this.triggerSmack(next.id);
  }

  /**
   * 🩴🍳🦟🔨 GIANT HUMAN SMACKER ATTACK!
   */
  public triggerSmack(tool?: SmackToolType) {
    const chosen: SmackToolType = tool ?? this.selectedSmackTool;
    this.selectedSmackTool = chosen;
    if (this.smackPhase !== 'idle') {
      this.emitHud();
      return;
    }

    this.activeSmackTool = chosen;
    const meta = getSmackMeta(chosen);
    const p = this.getPlayer();
    const target = p ? p.pos.clone() : new THREE.Vector3(0, 0, 1);
    this.smackTarget.set(
      Math.max(-10.2, Math.min(10.2, target.x)),
      0,
      Math.max(-8.2, Math.min(8.2, target.z))
    );
    this.smackTargetY = this.getFloorHeightAt(this.smackTarget.x, this.smackTarget.z, 5.0, 0.5);
    this.smackYaw = (Math.random() - 0.5) * 0.7;

    // Distinct pacing per prop!
    if (chosen === 'slipper') {
      this.smackTelegraphDur = 1.85;
      this.smackSlamDur = 0.2;
      this.smackLiftDur = 1.1;
    } else if (chosen === 'pan') {
      this.smackTelegraphDur = 1.65;
      this.smackSlamDur = 0.24;
      this.smackLiftDur = 1.15;
    } else if (chosen === 'swatter') {
      this.smackTelegraphDur = 1.15;
      this.smackSlamDur = 0.14;
      this.smackLiftDur = 0.95;
    } else {
      // Squeaky Toy Mallet
      this.smackTelegraphDur = 1.5;
      this.smackSlamDur = 0.18;
      this.smackLiftDur = 1.15;
    }

    this.smackPhase = 'telegraph';
    this.smackTimer = this.smackTelegraphDur;
    this.smackCooldown = 7.5;

    // Hide all others, show chosen mesh
    for (const key of Object.keys(this.smackerMeshes) as SmackToolType[]) {
      this.smackerMeshes[key].visible = key === chosen;
    }
    const mesh = this.smackerMeshes[chosen];
    mesh.position.set(this.smackTarget.x, 14.5, this.smackTarget.z);
    mesh.rotation.set(chosen === 'pan' ? -0.95 : chosen === 'swatter' ? -0.7 : 0.14, this.smackYaw, 0);
    mesh.scale.set(1, 1, 1);

    // Style floor shadow & color-coded warning ring cleanly on the target surface (floor, sofa, or desk!)
    this.smackShadow.position.set(this.smackTarget.x, this.smackTargetY + 0.055, this.smackTarget.z);
    this.smackShadow.visible = true;
    this.smackWarnRing.position.set(this.smackTarget.x, this.smackTargetY + 0.065, this.smackTarget.z);
    (this.smackWarnRing.material as THREE.MeshBasicMaterial).color.setHex(meta.color);
    this.smackWarnRing.visible = true;

    this.setAlert(meta.warningText, 2.5);
    if (p) {
      p.bubbleText = `LOOK UP!! ${meta.emoji} ${meta.shortName.toUpperCase()}!! 😱`;
      p.bubbleTimer = 2.0;
    }
    audio.playSmackWhistle();
    this.emitHud();
  }

  /**
   * Backwards-compatible alias
   */
  public triggerSlipperSlam() {
    this.triggerSmack(this.selectedSmackTool);
  }

  /**
   * Capture a live 3D mugshot snapshot & build Wanted Poster stats
   */
  public captureWantedPosterData(): WantedPosterData {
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
      contractsCompleted: this.contractsCompleted,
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

    const p = this.getPlayer();
    const spots = [
      new THREE.Vector3(
        p ? Math.max(-9, Math.min(8.5, p.pos.x + 2.0)) : -1.2,
        6.4,
        p ? Math.max(-6.5, Math.min(7.5, p.pos.z)) : 1.8
      ),
      new THREE.Vector3(-1.4 + (Math.random() - 0.5) * 2.2, 6.8, -6.5),
      new THREE.Vector3(0.6 + (Math.random() - 0.5) * 1.8, 6.4, 1.6),
    ];
    const dropPos = spots[this.customLootCount % spots.length];
    this.customLootCount += 1;

    const item = this.registerLoot(mesh, {
      name: name || asset.name.replace(/\.[^.]+$/, ''),
      value: Math.max(100, Math.round(value)),
      weight: Math.min(1.6, 0.75 + scaleMultiplier * 0.28),
      radius,
      height,
      pos: dropPos,
      isCustom3D: true,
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
    this.cinematicTimer = 1.5;
    this.camShake = 0.22;
    this.spawnBurst(new THREE.Vector3(dropPos.x, 2.6, dropPos.z), 0x00f5d4, 18);

    const aiBuddy = this.gnomes.find((g) => !g.isPlayer && !g.carriedByPlayer && !g.carryingLootId);
    if (aiBuddy) {
      aiBuddy.bubbleText = GNOME_QUIPS_CUSTOM[Math.floor(Math.random() * GNOME_QUIPS_CUSTOM.length)];
      aiBuddy.bubbleTimer = 3.6;
    }

    if (!this.getActiveMissionStep()) {
      this.generateNextContract(true);
    }

    this.setAlert(`📦 3D TARGET DROPPED: ${item.name.toUpperCase()} ($${item.value})! PRESS [E] TO GRAB!`, 4.5);
    audio.playCustomDrop();
    this.emitHud();
  }

  public applyCustomCharacter(asset: LoadedAsset, label: string, applyToCrew: boolean) {
    this.customCharacterAsset = asset;
    this.customAppliesToCrew = applyToCrew;
    this.activeCharacterName = label;

    let animMode: 'clip' | 'bones' | 'chibi' = 'chibi';
    for (let i = 0; i < this.gnomes.length; i++) {
      const g = this.gnomes[i];
      if (!g.isPlayer && !applyToCrew) continue;
      this.setupCharacterVisual(
        g,
        asset,
        g.isPlayer ? 0xe63946 : CREW_HATS[i % CREW_HATS.length],
        g.isPlayer ? 0x2a6f97 : CREW_TUNICS[i % CREW_TUNICS.length]
      );
      if (g.hasRigAnims) animMode = 'clip';
      else if (g.proceduralRig) animMode = 'bones';
      this.spawnBurst(g.pos.clone().add(new THREE.Vector3(0, 0.7, 0)), 0xffbe0b, 12);
      if (!g.isPlayer) {
        g.bubbleText = 'LOOK AT MY NEW 3D BODY!! ✨';
        g.bubbleTimer = 3.5;
      }
    }

    const modeTag =
      animMode === 'clip'
        ? 'RIG WALK CLIPS'
        : animMode === 'bones'
        ? 'REAL LEG & ARM WALK'
        : 'STEADY WALK';
    this.setAlert(
      applyToCrew
        ? `CREW SWAPPED TO 3D CHARACTER: ${label.toUpperCase()} (${modeTag})!`
        : `PLAYER SWAPPED TO 3D CHARACTER: ${label.toUpperCase()} (${modeTag})!`,
      4.2
    );
    audio.playSwap();
    this.emitHud();
    return animMode;
  }

  /**
   * 1-Click 180° Front-Facing Flip for external GLB/FBX models exported facing -Z
   */
  public flipCustomCharacterFacing() {
    this.customFacingFlipY = this.customFacingFlipY === 0 ? Math.PI : 0;
    let flipped = 0;
    for (const g of this.gnomes) {
      if (g.isCustomModel) {
        g.facingFlipY = this.customFacingFlipY;
        g.modelInner.rotation.y = this.customFacingFlipY;
        flipped++;
      }
    }
    this.setAlert(
      flipped > 0
        ? `🔄 FLIPPED 3D CHARACTER FACING 180°!`
        : 'LOAD A CUSTOM 3D CHARACTER FIRST TO FLIP ITS FACING!',
      2.6
    );
    audio.playSwap();
    this.emitHud();
  }

  public restoreDefaultGnomes() {
    this.customCharacterAsset = null;
    this.customAppliesToCrew = false;
    this.customFacingFlipY = 0;
    this.activeCharacterName = 'Classic Garden Gnome';
    for (let i = 0; i < this.gnomes.length; i++) {
      const g = this.gnomes[i];
      this.setupCharacterVisual(
        g,
        null,
        g.isPlayer ? 0xe63946 : CREW_HATS[i % CREW_HATS.length],
        g.isPlayer ? 0x2a6f97 : CREW_TUNICS[i % CREW_TUNICS.length]
      );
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
      g.bounceLockTimer = 0;
      g.bonkTimer = 0;
      g.aiTargetLootId = null;
      g.aiState = 'follow';
      g.root.scale.set(1, 1, 1);
      g.visual.rotation.set(0, 0, 0);
      g.visual.position.set(0, 0, 0);
      g.visual.scale.set(1, 1, 1);
      if (g.isPlayer) {
        g.pos.set(-4.6, 0, 2.0);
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
    this.contractNumber = 0;
    this.contractsCompleted = 0;
    this.contractSteps = [];
    this.smackPhase = 'idle';
    for (const key of Object.keys(this.smackerMeshes) as SmackToolType[]) {
      this.smackerMeshes[key].visible = false;
    }
    this.smackShadow.visible = false;
    this.smackWarnRing.visible = false;
    this.setMonitorPanic(false);
    this.noiseLevel = 0;
    this.spawnInitialLoot();
    this.generateNextContract(true);
    this.setAlert('🎯 NEW HEIST CONTRACT ISSUED! FOLLOW THE GOLDEN BEACON & STEAL THE TARGET!', 4.2);
    audio.playSwap();
    this.emitHud();
  }

  // ===== DESIGNATED-TARGET HEIST CONTRACT MISSION SYSTEM =====

  private getActiveMissionStep(): HeistMissionStep | null {
    return this.contractSteps.find((s) => !s.completed) ?? null;
  }

  private generateNextContract(silent = false) {
    const avail = this.loots.filter((l) => !l.stolen);
    if (avail.length === 0) {
      this.contractSteps = [];
      return;
    }

    this.contractNumber += 1;
    const titles = [
      'ROOKIE SNATCH LIST',
      'HIGH-SHELF DESK RAID',
      'VIP GRAND THEFT ORDER',
      'ULTIMATE OFFICE CLEANOUT',
    ];
    this.contractTitle = titles[(this.contractNumber - 1) % titles.length];

    // Escalate targets: Easy Floor/Table -> Mid Guarded/Sofa -> High Desk / Custom 3D / Mega Throne!
    const pickFrom = (pool: LootItem[], used: Set<string>): LootItem | null => {
      const candidates = pool.filter((l) => !used.has(l.id));
      if (candidates.length === 0) return null;
      return candidates[Math.floor(Math.random() * candidates.length)];
    };

    const used = new Set<string>();
    const chosen: LootItem[] = [];

    const customPool = avail.filter((l) => l.isCustom3D);
    const easyPool = avail.filter((l) => !l.isMegaCoop && !l.isCustom3D && l.mesh.position.y < 1.8 && l.value <= 950);
    const midPool = avail.filter((l) => !l.isMegaCoop && !l.isCustom3D && l.value >= 550);
    const hardPool = avail.filter((l) => l.mesh.position.y >= 2.0 || l.value >= 1200 || l.isMegaCoop);

    // Step 1: Accessible warm-up target (or Custom 3D if dropped!)
    const s1 = pickFrom(customPool, used) ?? pickFrom(easyPool, used) ?? pickFrom(avail, used);
    if (s1) {
      used.add(s1.id);
      chosen.push(s1);
    }

    // Step 2: Mid-tier elevated or Roomba-guarded target
    const s2 = pickFrom(midPool, used) ?? pickFrom(avail.filter((l) => !l.isMegaCoop), used) ?? pickFrom(avail, used);
    if (s2) {
      used.add(s2.id);
      chosen.push(s2);
    }

    // Step 3: High-value Desk / Safe / $5,000 Gaming Throne finale!
    const s3 = pickFrom(hardPool, used) ?? pickFrom(avail, used);
    if (s3) {
      used.add(s3.id);
      chosen.push(s3);
    }

    const bonuses = [500, 800, 1200];
    this.contractJackpot = 1500 + this.contractNumber * 500;
    this.contractSteps = chosen.map((item, idx) => ({
      lootId: item.id,
      name: item.name,
      emoji: item.emoji,
      clue: item.clue,
      bonus: item.isMegaCoop ? 1500 : bonuses[idx] ?? 800,
      completed: false,
    }));

    if (!silent && chosen.length > 0) {
      this.setAlert(
        `🎯 CONTRACT #${this.contractNumber}: STEAL ${chosen[0].emoji} ${chosen[0].name.toUpperCase()} FIRST!`,
        4.2
      );
    }
  }

  /**
   * [T] or Click Contract Card: Pan camera briefly to show where the current mission target is hiding!
   */
  public pingMissionTarget() {
    const step = this.getActiveMissionStep();
    if (!step) {
      this.generateNextContract(false);
      this.emitHud();
      return;
    }
    const targetLoot = this.loots.find((l) => l.id === step.lootId && !l.stolen);
    const p = this.getPlayer();
    const carryingTarget = Boolean(
      p && targetLoot && (p.carryingLootId === targetLoot.id || p.coopMegaLootId === targetLoot.id)
    );

    if (carryingTarget) {
      this.cinematicFocus.set(this.portalPos.x + 0.6, 1.4, this.portalPos.z);
      this.cinematicTimer = 1.4;
      this.spawnBurst(this.portalPos.clone().add(new THREE.Vector3(0.5, 1.2, 0)), 0x4ade80, 14);
      this.setAlert(`🏃 DELIVER ${step.emoji} ${step.name.toUpperCase()} TO THE GREEN LOOT EXIT!`, 3.0);
    } else if (targetLoot) {
      this.cinematicFocus.set(targetLoot.mesh.position.x, targetLoot.mesh.position.y + 1.0, targetLoot.mesh.position.z);
      this.cinematicTimer = 1.5;
      this.spawnBurst(targetLoot.mesh.position.clone().add(new THREE.Vector3(0, targetLoot.height + 0.5, 0)), 0xfbbf24, 16);
      this.setAlert(`🔍 LOCATED: ${step.emoji} ${step.name.toUpperCase()} — ${step.clue}`, 3.8);
    }
    audio.playSwap();
    this.emitHud();
  }

  /**
   * Reroll the current active mission target to a different un-stolen item in the room
   */
  public rerollMissionTarget() {
    const stepIdx = this.contractSteps.findIndex((s) => !s.completed);
    if (stepIdx < 0) {
      this.generateNextContract(false);
      this.emitHud();
      return;
    }
    const existingIds = new Set(this.contractSteps.map((s) => s.lootId));
    const candidates = this.loots.filter((l) => !l.stolen && !existingIds.has(l.id));
    if (candidates.length === 0) {
      this.setAlert('🎯 NO OTHER TARGETS LEFT TO SWAP — GO GRAB THIS ONE!', 2.5);
      this.emitHud();
      return;
    }
    // Prefer custom 3D loot if user dropped one!
    const nextLoot =
      candidates.find((l) => l.isCustom3D) ?? candidates[Math.floor(Math.random() * candidates.length)];
    this.contractSteps[stepIdx] = {
      lootId: nextLoot.id,
      name: nextLoot.name,
      emoji: nextLoot.emoji,
      clue: nextLoot.clue,
      bonus: nextLoot.isCustom3D ? 1000 : this.contractSteps[stepIdx].bonus,
      completed: false,
    };
    this.pingMissionTarget();
  }

  private updateMissionBeacon(dt: number) {
    const step = this.getActiveMissionStep();
    const targetLoot = step ? this.loots.find((l) => l.id === step.lootId && !l.stolen) ?? null : null;
    if (!step || !targetLoot) {
      this.missionBeacon.visible = false;
      this.missionBeaconRing.visible = false;
      return;
    }

    const p = this.getPlayer();
    const carryingTarget = Boolean(
      p && (p.carryingLootId === targetLoot.id || p.coopMegaLootId === targetLoot.id)
    );

    this.missionBeacon.visible = true;
    this.missionBeacon.rotation.y += dt * 2.4;

    if (carryingTarget) {
      // Guide player straight to the Escape Gnome-Hole!
      this.missionArrowMat.color.setHex(0x4ade80);
      this.missionArrowMat.emissive.setHex(0x16a34a);
      this.missionBeacon.position.set(
        this.portalPos.x + 0.65,
        2.55 + Math.sin(this.time * 5.2) * 0.24,
        this.portalPos.z
      );
      this.missionBeaconRing.visible = false;
    } else {
      // Hover above the designated target loot!
      this.missionArrowMat.color.setHex(0xf4c430);
      this.missionArrowMat.emissive.setHex(0xd99100);
      const bob = Math.sin(this.time * 4.4) * 0.2;
      this.missionBeacon.position.set(
        targetLoot.mesh.position.x,
        targetLoot.mesh.position.y + targetLoot.height + 0.72 + bob,
        targetLoot.mesh.position.z
      );
      this.missionBeaconRing.visible = !targetLoot.carrierId;
      this.missionBeaconRing.position.set(
        targetLoot.mesh.position.x,
        targetLoot.mesh.position.y + 0.055,
        targetLoot.mesh.position.z
      );
      const rs = 1 + Math.sin(this.time * 5.5) * 0.12;
      this.missionBeaconRing.scale.set(rs, rs, 1);
    }
  }

  private buildContractSnapshot(): HeistContractSnapshot {
    const p = this.getPlayer();
    const activeIndex = this.contractSteps.findIndex((s) => !s.completed);
    const activeStep = activeIndex >= 0 ? this.contractSteps[activeIndex] : null;
    const targetLoot = activeStep
      ? this.loots.find((l) => l.id === activeStep.lootId && !l.stolen) ?? null
      : null;

    const carryingTarget = Boolean(
      p && targetLoot && (p.carryingLootId === targetLoot.id || p.coopMegaLootId === targetLoot.id)
    );

    let distanceMeters = 0;
    let compassAngleDeg = 0;
    if (p && targetLoot) {
      const destX = carryingTarget ? this.portalPos.x + 0.6 : targetLoot.mesh.position.x;
      const destZ = carryingTarget ? this.portalPos.z : targetLoot.mesh.position.z;
      const dx = destX - p.pos.x;
      const dz = destZ - p.pos.z;
      distanceMeters = Math.round(Math.hypot(dx, dz) * 10) / 10;

      // Project world direction into camera screen space (0° = UP / forward, +90° = RIGHT)
      const camForwardX = -Math.sin(this.camYaw);
      const camForwardZ = -Math.cos(this.camYaw);
      const camRightX = Math.cos(this.camYaw);
      const camRightZ = -Math.sin(this.camYaw);
      const forwardDot = dx * camForwardX + dz * camForwardZ;
      const rightDot = dx * camRightX + dz * camRightZ;
      compassAngleDeg = Math.round((Math.atan2(rightDot, forwardDot) * 180) / Math.PI);
    }

    return {
      contractNumber: this.contractNumber,
      title: this.contractTitle,
      steps: this.contractSteps.map((s) => ({ ...s })),
      activeIndex,
      activeLootId: activeStep?.lootId ?? null,
      activeTargetName: activeStep?.name ?? null,
      activeEmoji: activeStep?.emoji ?? '🏆',
      activeClue: carryingTarget
        ? 'Target in hand! Sprint or [F] Yeet into the green LOOT EXIT!'
        : activeStep?.clue ?? 'All contracts cleared — drop custom 3D loot or restock!',
      activeBonus: activeStep?.bonus ?? 0,
      carryingTarget,
      distanceMeters,
      compassAngleDeg,
      completionJackpot: this.contractJackpot,
      contractsCompleted: this.contractsCompleted,
    };
  }

  public setAlert(msg: string, duration = 3.5) {
    this.alertText = msg;
    this.alertTimer = duration;
  }

  private bindInput() {
    window.addEventListener('resize', () => this.onResize());
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => this.onResize());
      ro.observe(this.container);
    }

    window.addEventListener('keydown', (e) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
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
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        this.cycleSmackTool();
      } else if (e.code === 'Digit1') {
        e.preventDefault();
        this.triggerSmack('slipper');
      } else if (e.code === 'Digit2') {
        e.preventDefault();
        this.triggerSmack('pan');
      } else if (e.code === 'Digit3') {
        e.preventDefault();
        this.triggerSmack('swatter');
      } else if (e.code === 'Digit4') {
        e.preventDefault();
        this.triggerSmack('mallet');
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        this.pingMissionTarget();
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
      this.camPitch = Math.max(0.22, Math.min(1.12, this.camPitch + dy * 0.005));
    });
    window.addEventListener('pointerup', (e) => {
      if (this.isOrbiting && !this.pointerMoved && e.button === 0 && e.target === el) {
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
        this.camDist = Math.max(5.5, Math.min(15.5, this.camDist + e.deltaY * 0.008));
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
    if (!p || !p.grounded || p.bonkTimer > 0 || p.pancakeTimer > 0) return;
    p.vel.y = this.giantTimer > 0 ? 11.4 : p.carryingLootId ? 8.6 : 9.6;
    p.grounded = false;
    p.landingSquish = 0.22; // springy vertical stretch on takeoff!
    audio.playJump();
  }

  private findPlayerGrabTarget(p: GnomeAgent):
    | { kind: 'loot'; loot: LootItem; pos: THREE.Vector3 }
    | { kind: 'mega'; loot: LootItem; pos: THREE.Vector3 }
    | { kind: 'snatch'; loot: LootItem; fromGnome: GnomeAgent; pos: THREE.Vector3 }
    | { kind: 'gnome'; gnome: GnomeAgent; pos: THREE.Vector3 }
    | null {
    const reachH = this.giantTimer > 0 ? 5.8 : 4.2;
    const reachV = this.giantTimer > 0 ? 3.5 : 2.5;

    let bestLoot: LootItem | null = null;
    let bestDist = Infinity;
    for (const l of this.loots) {
      if (l.stolen || l.carrierId) continue;
      const dh = Math.hypot(l.mesh.position.x - p.pos.x, l.mesh.position.z - p.pos.z);
      const dv = Math.abs(l.mesh.position.y - p.pos.y);
      const extraR = l.isMegaCoop ? 1.15 : 0;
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

    for (const g of this.gnomes) {
      if (g.isPlayer || !g.carryingLootId) continue;
      const dh = Math.hypot(g.pos.x - p.pos.x, g.pos.z - p.pos.z);
      if (dh <= 3.8) {
        const loot = this.loots.find((l) => l.id === g.carryingLootId && !l.stolen);
        if (loot) return { kind: 'snatch', loot, fromGnome: g, pos: g.pos };
      }
    }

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

    if (p.coopMegaLootId) {
      this.releaseMegaCoop(p.coopMegaLootId);
      audio.playClatter();
      this.emitHud();
      return;
    }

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
      p.bubbleText = target.loot.isCustom3D
        ? 'GOT THE CUSTOM 3D LOOT!! ✨'
        : `GOT ${target.loot.name.toUpperCase()}!`;
      p.bubbleTimer = 2.4;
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
      p.bubbleText = `NEED ${req} GNOMES! CLICK [+3]!!`;
      p.bubbleTimer = 3.0;
      this.setAlert(`🏋️ TOO HEAVY! NEED ${req} GNOMES TO LIFT ${mega.name.toUpperCase()} — CLICK +3!`, 3.5);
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

    if (p.carryingLootId) {
      const loot = this.loots.find((l) => l.id === p.carryingLootId);
      p.carryingLootId = null;
      if (loot) {
        loot.carrierId = null;
        const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        loot.mesh.position.copy(p.pos).addScaledVector(fwd, 0.95).add(new THREE.Vector3(0, 1.25, 0));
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
    const protectedId = this.getActiveMissionStep()?.lootId ?? null;
    let best: LootItem | null = null;
    let bestScore = Infinity;
    for (const l of this.loots) {
      if (l.stolen || l.carrierId || l.isMegaCoop) continue;
      // Let the player hunt & steal their active designated contract target themselves!
      if (protectedId && l.id === protectedId) continue;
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

  private getFloorHeightAt(x: number, z: number, currentY: number, radius = 0.2): number {
    let h = 0;
    for (const pl of this.platforms) {
      if (
        x >= pl.minX - radius &&
        x <= pl.maxX + radius &&
        z >= pl.minZ - radius &&
        z <= pl.maxZ + radius
      ) {
        if (currentY >= pl.topY - 0.42) {
          h = Math.max(h, pl.topY);
        }
      }
    }
    return h;
  }

  /**
   * Airtight Horizontal AABB + Cylinder + Room-Wall Collision Solver!
   * Eliminates clipping through sofa, boxes, book steps, coffee table, desk pedestal, monitor, plant pot & walls.
   */
  private resolveSolidCollisions(
    pos: THREE.Vector3,
    radius: number,
    height: number,
    vel?: THREE.Vector3,
    bounce = 0
  ) {
    // 1. Room Wall Bounds (flush with walls at x = ±13.3, z = -11.2..+11.2)
    const minX = -13.05 + radius;
    const maxX = 13.05 - radius;
    const minZ = -10.95 + radius;
    const maxZ = 11.05 - radius;
    if (pos.x < minX) {
      pos.x = minX;
      if (vel && vel.x < 0) vel.x = bounce > 0 ? -vel.x * bounce : 0;
    } else if (pos.x > maxX) {
      pos.x = maxX;
      if (vel && vel.x > 0) vel.x = bounce > 0 ? -vel.x * bounce : 0;
    }
    if (pos.z < minZ) {
      pos.z = minZ;
      if (vel && vel.z < 0) vel.z = bounce > 0 ? -vel.z * bounce : 0;
    } else if (pos.z > maxZ) {
      pos.z = maxZ;
      if (vel && vel.z > 0) vel.z = bounce > 0 ? -vel.z * bounce : 0;
    }

    const entBottom = pos.y + 0.16;
    const entTop = pos.y + Math.max(0.45, height - 0.06);

    // 2. Solid Furniture AABBs
    for (const b of this.solidBoxes) {
      const boxMinY = b.minY ?? 0;
      const boxMaxY = b.topY - 0.12;
      if (entBottom >= boxMaxY || entTop <= boxMinY) continue;

      const eMinX = b.minX - radius;
      const eMaxX = b.maxX + radius;
      const eMinZ = b.minZ - radius;
      const eMaxZ = b.maxZ + radius;
      if (pos.x > eMinX && pos.x < eMaxX && pos.z > eMinZ && pos.z < eMaxZ) {
        const penL = pos.x - eMinX;
        const penR = eMaxX - pos.x;
        const penF = pos.z - eMinZ;
        const penB = eMaxZ - pos.z;
        const m = Math.min(penL, penR, penF, penB);
        if (m === penL) {
          pos.x = eMinX;
          if (vel && vel.x > 0) vel.x = bounce > 0 ? -vel.x * bounce : 0;
        } else if (m === penR) {
          pos.x = eMaxX;
          if (vel && vel.x < 0) vel.x = bounce > 0 ? -vel.x * bounce : 0;
        } else if (m === penF) {
          pos.z = eMinZ;
          if (vel && vel.z > 0) vel.z = bounce > 0 ? -vel.z * bounce : 0;
        } else {
          pos.z = eMaxZ;
          if (vel && vel.z < 0) vel.z = bounce > 0 ? -vel.z * bounce : 0;
        }
      }
    }

    // 3. Solid Cylindrical Obstacles (plant pot, footstool, lamp base, desk/table legs)
    for (const c of this.solidCylinders) {
      if (entBottom >= c.topY - 0.12 || entTop <= c.minY) continue;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minD = c.radius + radius;
      if (dist < minD) {
        const nx = dist > 0.001 ? dx / dist : 1;
        const nz = dist > 0.001 ? dz / dist : 0;
        pos.x = c.x + nx * minD;
        pos.z = c.z + nz * minD;
        if (vel) {
          const vn = vel.x * nx + vel.z * nz;
          if (vn < 0) {
            vel.x -= (1 + bounce) * vn * nx;
            vel.z -= (1 + bounce) * vn * nz;
          }
        }
      }
    }
  }

  private separateGnomes() {
    for (let i = 0; i < this.gnomes.length; i++) {
      const a = this.gnomes[i];
      if (a.carriedByPlayer) continue;
      for (let j = i + 1; j < this.gnomes.length; j++) {
        const b = this.gnomes[j];
        if (b.carriedByPlayer) continue;
        if (Math.abs(a.pos.y - b.pos.y) > 0.9) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const minD = (a.isPlayer && this.giantTimer > 0 ? 0.9 : 0.42) + (b.isPlayer && this.giantTimer > 0 ? 0.9 : 0.42);
        if (d < minD && d > 0.001) {
          const overlap = (minD - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          a.pos.x -= nx * overlap;
          a.pos.z -= nz * overlap;
          b.pos.x += nx * overlap;
          b.pos.z += nz * overlap;
        }
      }
    }
  }

  private addNoise(amount: number) {
    this.noiseLevel = Math.min(100, this.noiseLevel + amount);
  }

  private spawnBurst(pos: THREE.Vector3, color: number, count = 12) {
    const geo = new THREE.BoxGeometry(0.17, 0.17, 0.17);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 8.2,
          3.4 + Math.random() * 5.6,
          (Math.random() - 0.5) * 8.2
        ),
        life: 0.55 + Math.random() * 0.48,
      });
    }
  }

  public start() {
    this.lastFrame = 0;
    const tick = (now: number) => {
      if (this.lastFrame === 0) this.lastFrame = now;
      const dt = Math.max(0, Math.min(0.05, (now - this.lastFrame) / 1000));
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

    if (this.smackCooldown > 0) {
      this.smackCooldown = Math.max(0, this.smackCooldown - dt);
    }
    // Auto-trigger a random Giant Smacker when noise reaches 88%+!
    if (this.noiseLevel >= 88 && this.smackPhase === 'idle' && this.smackCooldown <= 0) {
      const randomTool = SMACK_TOOLS[Math.floor(Math.random() * SMACK_TOOLS.length)].id;
      this.triggerSmack(randomTool);
    }
    this.updateSmacker(dt);

    // Ambient room motion: Turbo fan, wall clock, portal shimmer, Roomba side brushes!
    this.fanBlades.rotation.y += dt * 14;
    if (this.clockMinuteHand) this.clockMinuteHand.rotation.z = -this.time * 0.25;
    if (this.clockHourHand) this.clockHourHand.rotation.z = -this.time * 0.025 - 0.8;
    const pScale = 1 + Math.sin(this.time * 4) * 0.06;
    this.portalRing.scale.set(pScale, pScale, 1);
    if (this.portalGlow) {
      const gScale = 1 + Math.sin(this.time * 5.5) * 0.03;
      this.portalGlow.scale.set(gScale, gScale, 1);
    }
    for (let i = 0; i < this.roombaBrushes.length; i++) {
      this.roombaBrushes[i].rotation.y += dt * (i === 0 ? 11 : -11);
    }

    this.updateRoomba(dt);
    for (const g of this.gnomes) {
      if (g.isPlayer) this.updatePlayer(g, dt);
      else this.updateAiGnome(g, dt);
    }
    this.separateGnomes();
    for (const g of this.gnomes) {
      if (!g.carriedByPlayer) {
        const radius = g.isPlayer && this.giantTimer > 0 ? 0.85 : 0.42;
        const height = g.characterHeight * (g.isPlayer && this.giantTimer > 0 ? 2.25 : 1.0);
        this.resolveSolidCollisions(g.pos, radius, height, g.vel, 0);
        g.root.position.copy(g.pos);
        g.root.rotation.y = g.yaw;
      }
      this.animateGnomeVisual(g, dt);
      this.updateContactShadow(g);
    }

    this.updateLoots(dt);
    this.updateKnockProps(dt);
    this.updateGrabHalo();
    this.updateMissionBeacon(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.updateSpeechBubbles();

    this.hudTimer += dt;
    if (this.hudTimer >= 0.14) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateContactShadow(g: GnomeAgent) {
    if (g.carriedByPlayer) {
      g.contactShadow.visible = false;
      return;
    }
    g.contactShadow.visible = true;
    const floorY = this.getFloorHeightAt(g.pos.x, g.pos.z, g.pos.y + 0.25, 0.25);
    const heightAbove = Math.max(0, g.pos.y - floorY);
    const baseScale = g.isPlayer && this.giantTimer > 0 ? 2.2 : g.pancakeTimer > 0 ? 1.55 : 1.0;
    const airShrink = Math.max(0.35, 1 - heightAbove * 0.14);
    g.contactShadow.position.set(g.pos.x, floorY + 0.035, g.pos.z);
    g.contactShadow.scale.setScalar(baseScale * airShrink);
    (g.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.28 * airShrink;
  }

  private updateSmacker(dt: number) {
    if (this.smackPhase === 'idle') return;
    this.smackTimer -= dt;
    const tool = this.activeSmackTool;
    const mesh = this.smackerMeshes[tool];

    if (this.smackPhase === 'telegraph') {
      const t = Math.max(0, 1 - this.smackTimer / this.smackTelegraphDur);
      const pulse = 1 + Math.sin(this.time * 18) * 0.14;
      this.smackWarnRing.scale.set(pulse, pulse, 1);

      if (tool === 'slipper') {
        mesh.position.set(this.smackTarget.x, 14 - t * 4.8, this.smackTarget.z);
        mesh.rotation.set(0.14, this.smackYaw, Math.sin(this.time * 7) * 0.05);
        this.smackShadow.scale.set(0.58 + t * 0.28, 1.15 + t * 0.45, 1);
      } else if (tool === 'pan') {
        // Dramatic frying pan overhead windup tilt!
        mesh.position.set(this.smackTarget.x, 13.5 - t * 4.2, this.smackTarget.z - 0.8 + t * 0.8);
        mesh.rotation.set(-0.95 - t * 0.35, this.smackYaw, Math.sin(this.time * 9) * 0.07);
        this.smackShadow.scale.set(0.85 + t * 0.35, 0.85 + t * 0.35, 1);
      } else if (tool === 'swatter') {
        // Quick quivering lock-on
        mesh.position.set(this.smackTarget.x, 12.5 - t * 4.0, this.smackTarget.z);
        mesh.rotation.set(-0.68, this.smackYaw, Math.sin(this.time * 24) * 0.08);
        this.smackShadow.scale.set(0.82 + t * 0.42, 0.92 + t * 0.48, 1);
      } else {
        // Playful hovering squeaky toy mallet
        mesh.position.set(this.smackTarget.x, 13.2 - t * 4.0 + Math.sin(this.time * 12) * 0.4, this.smackTarget.z);
        mesh.rotation.set(-0.35, this.smackYaw, Math.sin(this.time * 10) * 0.12);
        this.smackShadow.scale.set(0.75 + t * 0.35, 0.75 + t * 0.35, 1);
      }

      if (this.smackTimer <= 0) {
        this.smackPhase = 'slam';
        this.smackTimer = this.smackSlamDur;
      }
      return;
    }

    if (this.smackPhase === 'slam') {
      const t = Math.max(0, Math.min(1, 1 - this.smackTimer / this.smackSlamDur));
      const ease = t * t * t;
      const restY = this.smackTargetY + 0.06;
      mesh.position.y = Math.max(restY, restY + 9.2 * (1 - ease));
      if (tool === 'pan') {
        mesh.rotation.x = -1.3 * (1 - ease);
      } else if (tool === 'swatter') {
        mesh.rotation.x = -0.68 * (1 - ease);
      } else if (tool === 'mallet') {
        mesh.rotation.x = -0.35 * (1 - ease);
      }

      if (this.smackTimer <= 0) {
        mesh.position.y = restY;
        mesh.rotation.x = 0;
        this.smackPhase = 'lift';
        this.smackTimer = this.smackLiftDur;
        this.smackWarnRing.visible = false;
        this.resolveSmackerImpact(tool);
      }
      return;
    }

    if (this.smackPhase === 'lift') {
      const t = Math.max(0, 1 - this.smackTimer / this.smackLiftDur);
      const restY = this.smackTargetY + 0.06;
      if (tool === 'mallet') {
        // Squeaky rubber toy squash-and-rebound!
        if (t < 0.25) {
          const sq = Math.sin((t / 0.25) * Math.PI);
          mesh.scale.set(1 + sq * 0.22, 1 - sq * 0.32, 1 + sq * 0.22);
        } else {
          mesh.scale.set(1, 1, 1);
          mesh.position.y = restY + (t - 0.25) * 24;
        }
      } else if (t > 0.32) {
        mesh.position.y = restY + (t - 0.32) * 24;
        if (tool === 'pan') mesh.rotation.x = -(t - 0.32) * 0.9;
      }

      if (this.smackTimer <= 0) {
        this.smackPhase = 'idle';
        mesh.visible = false;
        mesh.scale.set(1, 1, 1);
        this.smackShadow.visible = false;
      }
    }
  }

  private resolveSmackerImpact(tool: SmackToolType) {
    const impactPos = new THREE.Vector3(this.smackTarget.x, this.smackTargetY + 0.35, this.smackTarget.z);
    const hitRadius = tool === 'slipper' ? 2.85 : tool === 'pan' ? 3.25 : tool === 'swatter' ? 3.65 : 3.45;
    let hits = 0;

    if (tool === 'slipper') {
      this.camShake = 0.55;
      this.spawnBurst(impactPos, 0xffffff, 24);
      audio.playSlipperSlam();
    } else if (tool === 'pan') {
      this.camShake = 0.7;
      this.spawnBurst(impactPos, 0xfbbf24, 24);
      this.spawnBurst(impactPos, 0xffffff, 12);
      audio.playPanClang();
    } else if (tool === 'swatter') {
      this.camShake = 0.45;
      this.spawnBurst(impactPos, 0xec4899, 20);
      this.spawnBurst(impactPos, 0x38bdf8, 12);
      audio.playSwatterSnap();
    } else {
      this.camShake = 0.58;
      this.spawnBurst(impactPos, 0xfacc15, 22);
      this.spawnBurst(impactPos, 0xef4444, 14);
      audio.playMalletSqueak();
    }

    // Apply hilarious tool-specific physics to gnomes!
    for (const g of this.gnomes) {
      if (g.carriedByPlayer || Math.abs(g.pos.y - this.smackTargetY) > 1.85) continue;
      const dx = g.pos.x - this.smackTarget.x;
      const dz = g.pos.z - this.smackTarget.z;
      const d = Math.hypot(dx, dz);
      if (d < hitRadius) {
        hits++;
        this.pancakesSurvived++;
        const nx = d > 0.05 ? dx / d : Math.cos(this.smackYaw);
        const nz = d > 0.05 ? dz / d : Math.sin(this.smackYaw);

        // Drop carried loot on big smack!
        if (g.carryingLootId) {
          const l = this.loots.find((x) => x.id === g.carryingLootId);
          if (l) {
            l.carrierId = null;
            l.vel.set(nx * 7 + (Math.random() - 0.5) * 3, 6.4, nz * 7 + (Math.random() - 0.5) * 3);
            l.rotVel.set(6, 7, 5);
          }
          g.carryingLootId = null;
        }
        if (g.coopMegaLootId) {
          this.releaseMegaCoop(g.coopMegaLootId);
        }

        if (tool === 'slipper') {
          g.pancakeTimer = 2.6;
          g.bubbleText = 'SQUISHED INTO A PANCAKE!! 🥞';
          g.bubbleTimer = 2.8;
        } else if (tool === 'pan') {
          g.vel.set(nx * 10.5, 12.6, nz * 10.5);
          g.grounded = false;
          g.bonkTimer = 1.6;
          g.bubbleText = 'CLANG!! MY HAT RINGS!! 🍳💫';
          g.bubbleTimer = 2.8;
        } else if (tool === 'swatter') {
          const slapX = Math.cos(this.smackYaw) * 14.5;
          const slapZ = Math.sin(this.smackYaw) * 14.5;
          g.vel.set(slapX, 5.8, slapZ);
          g.grounded = false;
          g.bonkTimer = 1.1;
          g.pancakeTimer = 1.15;
          g.bubbleText = 'SWATTED LIKE A BUG!! 🦟💨';
          g.bubbleTimer = 2.6;
        } else {
          // Squeaky Mallet -> 3 rubber-ball bounces!
          g.vel.set(nx * 8.5, 11.2, nz * 8.5);
          g.grounded = false;
          g.bounceLockTimer = 2.6;
          g.bonkTimer = 0.85;
          g.bubbleText = 'SQUEAK!! BOING BOING!! 🔨🎈';
          g.bubbleTimer = 2.8;
        }
      }
    }

    // Frying Pan, Swatter & Mallet also send nearby clutter & free loot flying for pure physics comedy!
    if (tool !== 'slipper') {
      const shockR = hitRadius + 2.2;
      for (const prop of this.knockProps) {
        const dx = prop.mesh.position.x - this.smackTarget.x;
        const dz = prop.mesh.position.z - this.smackTarget.z;
        const d = Math.hypot(dx, dz);
        if (d < shockR && d > 0.01) {
          const force = tool === 'pan' ? 13.5 : tool === 'mallet' ? 11.5 : 10.0;
          prop.vel.set((dx / d) * force, 6.2 + Math.random() * 2.5, (dz / d) * force);
          prop.rotVel.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 12);
          prop.fallen = true;
        }
      }
      for (const l of this.loots) {
        if (l.stolen || l.carrierId || l.isMegaCoop) continue;
        const dx = l.mesh.position.x - this.smackTarget.x;
        const dz = l.mesh.position.z - this.smackTarget.z;
        const d = Math.hypot(dx, dz);
        if (d < hitRadius + 1.2 && l.mesh.position.y < 1.8) {
          const nx = d > 0.05 ? dx / d : 1;
          const nz = d > 0.05 ? dz / d : 0;
          l.vel.set(nx * 8.5, 6.2, nz * 8.5);
          l.rotVel.set(6, 7, 5);
        }
      }
    }

    if (hits > 0) {
      if (tool === 'slipper') {
        this.registerCombo(2, 'PANCAKED BY GIANT SLIPPER!');
        this.setAlert(`🥞 SMACK!! ${hits} GNOME(S) FLATTENED INTO PANCAKES!`, 3.2);
      } else if (tool === 'pan') {
        this.registerCombo(3, 'CAST-IRON CLANG LAUNCH!');
        this.setAlert(`🍳 CLANG!! ${hits} GNOME(S) LAUNCHED INTO ORBIT BY FRYING PAN!`, 3.2);
      } else if (tool === 'swatter') {
        this.registerCombo(2, 'MEGA FLY SWAT!');
        this.setAlert(`🦟 THWACK!! ${hits} GNOME(S) SWATTED ACROSS THE ROOM!`, 3.2);
      } else {
        this.registerCombo(2, 'SQUEAKY MALLET BOUNCE!');
        this.setAlert(`🔨 SQUEAK-BONK!! ${hits} GNOME(S) BOUNCING LIKE RUBBER BALLS!`, 3.2);
      }
    } else {
      const meta = getSmackMeta(tool);
      this.setAlert(`${meta.emoji} DODGED THE ${meta.name.toUpperCase()}!! NICE REFLEXES!`, 2.6);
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
      this.resolveSolidCollisions(this.roomba.position, 1.15, 0.55, this.roombaVel, 0.5);
      if (this.roombaStunTimer <= 0) {
        this.roomba.rotation.x = 0;
        this.roomba.rotation.z = 0;
      }
      return;
    }

    let targetX = Math.sin(this.time * 0.42) * 6.8;
    let targetZ = Math.cos(this.time * 0.65) * 4.8 - 0.6;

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
      const spd =
        this.frenzyTimer > 0
          ? this.roombaSpeed * 1.45
          : this.noiseLevel > 35
          ? this.roombaSpeed * 1.25
          : this.roombaSpeed;
      this.roomba.position.x += (dx / dist) * spd * dt;
      this.roomba.position.z += (dz / dist) * spd * dt;
      this.roombaAngle = Math.atan2(dx, dz);
      this.roomba.rotation.y = this.roombaAngle;
    }

    // Roomba NEVER drives through solid furniture, walls, floor fan, or bounce pads!
    this.resolveSolidCollisions(this.roomba.position, 1.16, 0.55);
    const avoidCircles = [
      { x: this.fanPos.x, z: this.fanPos.z, r: 1.42 },
      ...this.bouncePads.map((bp) => ({ x: bp.pos.x, z: bp.pos.z, r: 1.2 })),
    ];
    for (const ac of avoidCircles) {
      const adx = this.roomba.position.x - ac.x;
      const adz = this.roomba.position.z - ac.z;
      const ad = Math.hypot(adx, adz);
      const minD = ac.r + 1.15;
      if (ad < minD && ad > 0.001) {
        this.roomba.position.x = ac.x + (adx / ad) * minD;
        this.roomba.position.z = ac.z + (adz / ad) * minD;
      }
    }

    for (const g of this.gnomes) {
      if (g.bonkTimer > 0 || g.pos.y > 0.8 || g.carriedByPlayer) continue;
      const d = Math.hypot(g.pos.x - this.roomba.position.x, g.pos.z - this.roomba.position.z);
      const hitR = g.isPlayer && this.giantTimer > 0 ? 2.1 : 1.32;
      if (d < hitR) {
        const pushX = (this.roomba.position.x - g.pos.x) / Math.max(0.1, d);
        const pushZ = (this.roomba.position.z - g.pos.z) / Math.max(0.1, d);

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
    if (p.bounceLockTimer > 0) p.bounceLockTimer = Math.max(0, p.bounceLockTimer - dt);

    if (p.pancakeTimer > 0) {
      p.pancakeTimer = Math.max(0, p.pancakeTimer - dt);
      p.root.scale.set(1.65, 0.09, 1.65);
      if (p.pancakeTimer <= 0) {
        p.root.scale.set(1, 1, 1);
        p.vel.y = 6.5;
        p.grounded = false;
        p.landingSquish = 0.26;
        p.bubbleText = 'BOING!! BACK TO 3D!!';
        p.bubbleTimer = 1.8;
        audio.playPancakePop();
      }
      p.vel.x *= 0.85;
      p.vel.z *= 0.85;
      this.integrateGnomePhysics(p, dt);
      return;
    }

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
        // Smooth velocity lerp makes stopping/starting feel natural & bouncy!
        const accel = Math.min(1, dt * 16);
        p.vel.x += (moveX * baseSpeed - p.vel.x) * accel;
        p.vel.z += (moveZ * baseSpeed - p.vel.z) * accel;
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.yaw += diff * Math.min(1, dt * 14);
        if (sprint > 1.1) this.addNoise(dt * 4);
      } else {
        p.vel.x *= Math.max(0, 1 - dt * 11);
        p.vel.z *= Math.max(0, 1 - dt * 11);
      }
    }

    this.integrateGnomePhysics(p, dt);
    this.checkRoomGimmicksForGnome(p, dt);
  }

  private updateAiGnome(g: GnomeAgent, dt: number) {
    if (g.bubbleTimer > 0) g.bubbleTimer = Math.max(0, g.bubbleTimer - dt);
    if (g.bounceLockTimer > 0) g.bounceLockTimer = Math.max(0, g.bounceLockTimer - dt);

    if (g.pancakeTimer > 0) {
      g.pancakeTimer = Math.max(0, g.pancakeTimer - dt);
      g.root.scale.set(1.65, 0.09, 1.65);
      if (g.pancakeTimer <= 0) {
        g.root.scale.set(1, 1, 1);
        g.vel.y = 6.2;
        g.grounded = false;
        g.landingSquish = 0.24;
        audio.playPancakePop();
      }
      g.vel.x *= 0.8;
      g.vel.z *= 0.8;
      this.integrateGnomePhysics(g, dt);
      return;
    }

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
        g.pos.y = this.getFloorHeightAt(g.pos.x, g.pos.z, g.pos.y + 0.3, 0.35);
        g.vel.copy(p.vel);
        g.yaw = p.yaw;
        g.grounded = true;
        return;
      }
    }

    if (g.carriedByPlayer) {
      const p = this.getPlayer();
      if (p) {
        const lift = this.giantTimer > 0 ? 2.85 : Math.max(1.25, p.characterHeight * 0.96);
        g.pos.set(p.pos.x, p.pos.y + lift, p.pos.z);
        g.root.position.copy(g.pos);
        g.root.rotation.y = p.yaw + Math.PI;
        g.visual.rotation.set(0, 0, Math.sin(this.time * 20) * 0.32);
      }
      return;
    }

    if (g.launchedMissileTimer > 0) {
      g.launchedMissileTimer = Math.max(0, g.launchedMissileTimer - dt);
      this.integrateGnomePhysics(g, dt);
      g.visual.rotation.x += dt * 14;
      if (g.pos.distanceTo(this.monitorPos) < 2.6) {
        this.triggerBossFrenzy();
        g.vel.z = 5;
        g.vel.y = 4;
      }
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

    if (g.carryingLootId) {
      const dx = this.portalPos.x + 0.6 - g.pos.x;
      const dz = this.portalPos.z - g.pos.z;
      const d = Math.hypot(dx, dz);
      const spd = 3.2;
      if (d > 0.6) {
        g.vel.x += ((dx / d) * spd - g.vel.x) * Math.min(1, dt * 8);
        g.vel.z += ((dz / d) * spd - g.vel.z) * Math.min(1, dt * 8);
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - g.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        g.yaw += diff * Math.min(1, dt * 10);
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
        const spd = stampeding ? 5.1 : 3.6;
        g.vel.x += ((dx / d) * spd - g.vel.x) * Math.min(1, dt * 8);
        g.vel.z += ((dz / d) * spd - g.vel.z) * Math.min(1, dt * 8);
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - g.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        g.yaw += diff * Math.min(1, dt * 10);
        if (ty > g.pos.y + 0.4 && d < 3.6 && g.grounded) {
          g.vel.y = 8.6;
          g.grounded = false;
          g.landingSquish = 0.2;
        }
      } else {
        target.carrierId = g.id;
        g.carryingLootId = target.id;
        g.aiState = 'haul';
        g.bubbleText = target.isCustom3D
          ? `STEALING ${target.name.toUpperCase()}!!`
          : GNOME_QUIPS_HAUL[Math.floor(Math.random() * GNOME_QUIPS_HAUL.length)];
        g.bubbleTimer = 3.0;
        audio.playGrab();
      }
    } else if (p) {
      const dx = p.pos.x - g.pos.x;
      const dz = p.pos.z - g.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 3.2) {
        g.vel.x += ((dx / d) * 4.1 - g.vel.x) * Math.min(1, dt * 7);
        g.vel.z += ((dz / d) * 4.1 - g.vel.z) * Math.min(1, dt * 7);
      } else {
        g.vel.x *= Math.max(0, 1 - dt * 8);
        g.vel.z *= Math.max(0, 1 - dt * 8);
        if (g.grounded && Math.random() < dt * 0.45) {
          g.vel.y = 4.6;
          g.grounded = false;
          g.landingSquish = 0.16;
        }
      }
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - g.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      g.yaw += diff * Math.min(1, dt * 9);
    }

    this.integrateGnomePhysics(g, dt);
    this.checkRoomGimmicksForGnome(g, dt);
  }

  private checkRoomGimmicksForGnome(g: GnomeAgent, dt: number) {
    for (const pad of this.bouncePads) {
      const dh = Math.hypot(g.pos.x - pad.pos.x, g.pos.z - pad.pos.z);
      if (dh < pad.radius && g.pos.y < pad.pos.y + 0.65 && g.vel.y <= 1.0) {
        g.vel.y = pad.power;
        g.grounded = false;
        g.landingSquish = 0.28;
        g.bubbleText = 'BOING!! 🚀';
        g.bubbleTimer = 1.6;
        pad.mesh.scale.set(1.25, 0.65, 1.25);
        this.spawnBurst(pad.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xffef62, 10);
        audio.playBoing();
      }
      pad.mesh.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 10));
    }

    const dFan = Math.hypot(g.pos.x - this.fanPos.x, g.pos.z - this.fanPos.z);
    if (dFan < 1.45 && g.pos.y < 1.2) {
      g.vel.x = -12.5;
      g.vel.y = 7.2;
      g.vel.z = -1.2;
      g.grounded = false;
      g.landingSquish = 0.24;
      g.bubbleText = 'TURBO WIND BOOST!! 💨';
      g.bubbleTimer = 1.8;
      audio.playYeet();
    }
  }

  private integrateGnomePhysics(g: GnomeAgent, dt: number) {
    g.wasGrounded = g.grounded;
    g.vel.y -= 22 * dt;
    g.pos.x += g.vel.x * dt;
    g.pos.z += g.vel.z * dt;
    g.pos.y += g.vel.y * dt;

    const radius = g.isPlayer && this.giantTimer > 0 ? 0.85 : 0.42;
    const height = g.characterHeight * (g.isPlayer && this.giantTimer > 0 ? 2.25 : 1.0);
    this.resolveSolidCollisions(g.pos, radius, height, g.vel, 0);

    const floorY = this.getFloorHeightAt(g.pos.x, g.pos.z, g.pos.y, 0.25);
    if (g.pos.y <= floorY) {
      const impactSpeed = -g.vel.y;
      g.pos.y = floorY;

      // Squeaky Toy Mallet rubber-ball multi-bounce!!
      if (g.bounceLockTimer > 0 && impactSpeed > 3.2) {
        g.vel.y = Math.max(6.0, impactSpeed * 0.72);
        g.grounded = false;
        g.landingSquish = -0.32;
        audio.playBoing();
      } else {
        g.vel.y = 0;
        g.grounded = true;
        if (!g.wasGrounded && impactSpeed > 3.2) {
          g.landingSquish = -Math.min(0.28, impactSpeed * 0.025);
        }
      }
    } else {
      g.grounded = false;
    }

    g.root.position.copy(g.pos);
    g.root.rotation.y = g.yaw;
  }

  /**
   * Natural Leg-Stride & Arm-Swing Character Animation (Zero Roly-Poly Wobble!)
   * Tier 1: Rigged external models with embedded Walk/Idle clips (smooth weight crossfade, zero wobble)
   * Tier 2: Humanoid skeletons, articulated limb pivots, AND auto-skinned static external models
   *         (real alternating leg stride, natural knee bend, opposite arm swing, auto T-pose arm drop)
   * Tier 3: Built-in Garden Gnomes (real hip-pivoted trouser legs + opposite arm swing + subtle bob)
   */
  private animateGnomeVisual(g: GnomeAgent, dt: number) {
    if (g.carriedByPlayer || g.launchedMissileTimer > 0) return;

    const horizSpeed = Math.hypot(g.vel.x, g.vel.z);
    const carrying = Boolean(g.carryingLootId || g.carryingGnomeId || g.coopMegaLootId);
    const speedRatio = Math.min(1, horizSpeed / 5.2);
    const targetStride = g.grounded && g.bonkTimer <= 0 && g.pancakeTimer <= 0 ? speedRatio : 0;

    // Smooth ease-in/out for crisp start, stop & overhead carrying transition
    g.strideBlend += (targetStride - g.strideBlend) * Math.min(1, dt * 12);
    if (targetStride === 0 && g.strideBlend < 0.004) g.strideBlend = 0;
    g.carryBlend += ((carrying ? 1 : 0) - g.carryBlend) * Math.min(1, dt * 12);
    if (!carrying && g.carryBlend < 0.004) g.carryBlend = 0;
    g.landingSquish *= Math.max(0, 1 - dt * 11);

    if (g.strideBlend > 0.02) {
      const freq = carrying ? 8.0 : 10.2;
      g.waddlePhase += dt * (freq * (0.45 + 0.55 * g.strideBlend));
    }

    // Dizzy bonk tumble
    if (g.bonkTimer > 0) {
      g.visual.rotation.set(0.16, 0, Math.sin(this.time * 20) * 0.35);
      g.visual.position.y = 0.05;
      g.visual.scale.set(1, 1, 1);
      if (g.mixer) g.mixer.update(dt * 0.4);
      return;
    }

    const b = g.strideBlend;
    const cb = g.carryBlend;
    const breath = Math.sin(this.time * 2.5 + g.idleSeed) * 0.014 * (1 - b * 0.8);
    const sy = Math.max(0.84, Math.min(1.16, 1 + g.landingSquish * 0.55 + breath));
    const sxz = 1 / Math.sqrt(sy);

    // Helper: compute target bone local quaternion for a world-space delta rotation in modelInner space
    const computeBoneTargetQuat = (
      rig: NonNullable<GnomeAgent['proceduralRig']>,
      part: THREE.Object3D,
      qDeltaWorld: THREE.Quaternion,
      out: THREE.Quaternion
    ): boolean => {
      const rest = rig.restQuats.get(part);
      const pWorld = rig.parentWorldQuats.get(part);
      const pInv = rig.parentInvWorldQuats.get(part);
      if (!rest || !pWorld || !pInv) return false;
      _tmpQuatLocal.copy(pInv).multiply(qDeltaWorld).multiply(pWorld);
      out.copy(_tmpQuatLocal).multiply(rest);
      return true;
    };

    // ===== TIER 1: Embedded Rig Walk / Run / Idle Clips =====
    if (g.hasRigAnims && g.mixer && g.walkAction) {
      const rig = g.proceduralRig;
      const dir = g.facingFlipY === 0 ? 1 : -1;

      if (g.idleAction) {
        g.walkAction.setEffectiveWeight(b);
        g.idleAction.setEffectiveWeight(1 - b);
        g.walkAction.timeScale = 0.72 + speedRatio * 0.72;
        g.mixer.update(dt);
      } else {
        // Single-clip rigged character (e.g. Meshy Running/Walking GLB with NO idle clip):
        // Advance run clip ONLY while moving (NEVER slow-motion running while standing still!),
        // and smoothly blend the skeleton back into a grounded, relaxed standing pose when stopped!
        if (b > 0.025) {
          g.walkAction.timeScale = 0.65 + speedRatio * 0.85;
          g.mixer.update(dt);
        } else {
          g.walkAction.timeScale = 0;
          g.mixer.update(0);
        }

        if (rig) {
          const idleWeight = 1 - b;
          if (idleWeight > 0.002) {
            // Smoothly return hips translation to grounded rest height when standing still
            if (rig.hips) {
              _tmpVec3.copy(rig.hips.position);
              rig.hips.position.copy(rig.restHipsPos).lerp(_tmpVec3, b);
            }

            // Smoothly blend every bone from relaxed standing idle pose -> animated run pose by b
            const idleBreathArm = Math.sin(this.time * 2.2 + g.idleSeed) * 0.025;
            for (const [bone, restQ] of rig.allBoneRestQuats.entries()) {
              _tmpQuat3.copy(bone.quaternion); // current animated run pose from mixer
              if (bone === rig.leftArm) {
                _tmpQuat.setFromAxisAngle(_axisZ, rig.leftArmDropZ + idleBreathArm);
                computeBoneTargetQuat(rig, bone, _tmpQuat, _tmpQuat2);
                bone.quaternion.copy(_tmpQuat2).slerp(_tmpQuat3, b);
              } else if (bone === rig.rightArm) {
                _tmpQuat.setFromAxisAngle(_axisZ, rig.rightArmDropZ - idleBreathArm);
                computeBoneTargetQuat(rig, bone, _tmpQuat, _tmpQuat2);
                bone.quaternion.copy(_tmpQuat2).slerp(_tmpQuat3, b);
              } else if (bone === rig.leftForeArm) {
                _tmpAxis.copy(_axisX).applyAxisAngle(_axisZ, -rig.leftArmDropZ);
                _tmpQuat.setFromAxisAngle(_tmpAxis, -0.16 * dir);
                computeBoneTargetQuat(rig, bone, _tmpQuat, _tmpQuat2);
                bone.quaternion.copy(_tmpQuat2).slerp(_tmpQuat3, b);
              } else if (bone === rig.rightForeArm) {
                _tmpAxis.copy(_axisX).applyAxisAngle(_axisZ, -rig.rightArmDropZ);
                _tmpQuat.setFromAxisAngle(_tmpAxis, -0.16 * dir);
                computeBoneTargetQuat(rig, bone, _tmpQuat, _tmpQuat2);
                bone.quaternion.copy(_tmpQuat2).slerp(_tmpQuat3, b);
              } else {
                bone.quaternion.copy(restQ).slerp(_tmpQuat3, b);
              }
            }
          }
        }
      }

      // Upper-Body Overhead Carry Layer! Raises arms to hold giant loot while legs keep running!
      if (cb > 0.004 && rig) {
        // Settle clavicles/shoulders cleanly so raised arms don't twist during the run clip
        if (rig.leftShoulder) {
          const restS = rig.restQuats.get(rig.leftShoulder);
          if (restS) rig.leftShoulder.quaternion.slerp(restS, cb);
        }
        if (rig.rightShoulder) {
          const restS = rig.restQuats.get(rig.rightShoulder);
          if (restS) rig.rightShoulder.quaternion.slerp(restS, cb);
        }
        if (rig.leftArm) {
          _tmpQuat.setFromAxisAngle(_axisX, -2.68 * dir);
          _tmpQuat2.setFromAxisAngle(_axisZ, rig.leftArmDropZ);
          _tmpQuat.multiply(_tmpQuat2);
          if (computeBoneTargetQuat(rig, rig.leftArm, _tmpQuat, _tmpQuat3)) {
            rig.leftArm.quaternion.slerp(_tmpQuat3, cb);
          }
        }
        if (rig.rightArm) {
          _tmpQuat.setFromAxisAngle(_axisX, -2.68 * dir);
          _tmpQuat2.setFromAxisAngle(_axisZ, rig.rightArmDropZ);
          _tmpQuat.multiply(_tmpQuat2);
          if (computeBoneTargetQuat(rig, rig.rightArm, _tmpQuat, _tmpQuat3)) {
            rig.rightArm.quaternion.slerp(_tmpQuat3, cb);
          }
        }
        if (rig.leftForeArm) {
          _tmpAxis.copy(_axisX).applyAxisAngle(_axisZ, -rig.leftArmDropZ);
          _tmpQuat.setFromAxisAngle(_tmpAxis, -0.32 * dir);
          if (computeBoneTargetQuat(rig, rig.leftForeArm, _tmpQuat, _tmpQuat3)) {
            rig.leftForeArm.quaternion.slerp(_tmpQuat3, cb);
          }
        }
        if (rig.rightForeArm) {
          _tmpAxis.copy(_axisX).applyAxisAngle(_axisZ, -rig.rightArmDropZ);
          _tmpQuat.setFromAxisAngle(_tmpAxis, -0.32 * dir);
          if (computeBoneTargetQuat(rig, rig.rightForeArm, _tmpQuat, _tmpQuat3)) {
            rig.rightForeArm.quaternion.slerp(_tmpQuat3, cb);
          }
        }
      }

      g.visual.scale.set(sxz, sy, sxz);
      g.visual.position.y = 0;
      g.visual.rotation.set(b * 0.04, 0, 0);
      return;
    }

    // ===== TIER 2: Real Humanoid Leg Stride & Normal Arm Swing =====
    // Covers: Skeleton rigs (Mixamo/FBX/GLB), Articulated Pivots (Alien Burglar), AND Auto-Skinned static models!
    if (g.proceduralRig) {
      const rig = g.proceduralRig;
      const dir = g.facingFlipY === 0 ? 1 : -1;
      const rawSin = Math.sin(g.waddlePhase);
      const rawCos = Math.cos(g.waddlePhase);
      const s = rawSin * b * dir;

      const applyWorldQuat = (part: THREE.Object3D | undefined, qDeltaWorld: THREE.Quaternion) => {
        if (!part) return;
        const rest = rig.restQuats.get(part);
        const pWorld = rig.parentWorldQuats.get(part);
        const pInv = rig.parentInvWorldQuats.get(part);
        if (!rest || !pWorld || !pInv) return;
        _tmpQuatLocal.copy(pInv).multiply(qDeltaWorld).multiply(pWorld);
        part.quaternion.copy(_tmpQuatLocal).multiply(rest);
      };

      // 1. Alternating Leg Stride (negative X = stride forward, positive X = push back)
      const legAmp = carrying ? 0.52 : 0.66;
      applyWorldQuat(rig.leftUpLeg, _tmpQuat.setFromAxisAngle(_axisX, -s * legAmp));
      applyWorldQuat(rig.rightUpLeg, _tmpQuat.setFromAxisAngle(_axisX, s * legAmp));

      // 2. Natural Knee Bend during forward swing clearance
      const kneeL = Math.max(0, rawCos) * 0.65 * b * dir;
      const kneeR = Math.max(0, -rawCos) * 0.65 * b * dir;
      applyWorldQuat(rig.leftLeg, _tmpQuat.setFromAxisAngle(_axisX, kneeL));
      applyWorldQuat(rig.rightLeg, _tmpQuat.setFromAxisAngle(_axisX, kneeR));

      // 3. Natural Opposite Arm Swing + Smooth Overhead Carry Transition!
      const armAmp = 0.58;
      const walkArmLX = s * armAmp;
      const walkArmRX = -s * armAmp;
      const carryArmX = -2.68 * dir;
      const finalArmLX = walkArmLX * (1 - cb) + carryArmX * cb;
      const finalArmRX = walkArmRX * (1 - cb) + carryArmX * cb;

      _tmpQuat.setFromAxisAngle(_axisX, finalArmLX);
      _tmpQuat2.setFromAxisAngle(_axisZ, rig.leftArmDropZ);
      applyWorldQuat(rig.leftArm, _tmpQuat.multiply(_tmpQuat2));

      _tmpQuat.setFromAxisAngle(_axisX, finalArmRX);
      _tmpQuat2.setFromAxisAngle(_axisZ, rig.rightArmDropZ);
      applyWorldQuat(rig.rightArm, _tmpQuat.multiply(_tmpQuat2));

      if (rig.leftForeArm) {
        const elbowL = ((-0.16 - Math.max(0, -rawSin) * 0.28 * b) * (1 - cb) - 0.32 * cb) * dir;
        _tmpAxis.copy(_axisX).applyAxisAngle(_axisZ, -rig.leftArmDropZ);
        applyWorldQuat(rig.leftForeArm, _tmpQuat.setFromAxisAngle(_tmpAxis, elbowL));
      }
      if (rig.rightForeArm) {
        const elbowR = ((-0.16 - Math.max(0, rawSin) * 0.28 * b) * (1 - cb) - 0.32 * cb) * dir;
        _tmpAxis.copy(_axisX).applyAxisAngle(_axisZ, -rig.rightArmDropZ);
        applyWorldQuat(rig.rightForeArm, _tmpQuat.setFromAxisAngle(_tmpAxis, elbowR));
      }

      // 4. Subtle Natural Torso Counter-Twist + Steady Level Head (NO side-to-side wobbling!)
      _tmpQuat.setFromAxisAngle(_axisY, rawSin * 0.065 * b);
      _tmpQuat2.setFromAxisAngle(_axisX, (carrying ? -0.04 : 0.05) * b * dir);
      applyWorldQuat(rig.spine, _tmpQuat.multiply(_tmpQuat2));
      applyWorldQuat(rig.head, _tmpQuat.setFromAxisAngle(_axisY, -rawSin * 0.055 * b));

      if (rig.hips) {
        rig.hips.position.y = rig.restHipsY + Math.abs(rawSin) * 0.025 * b;
      }

      // Keep whole character steady & grounded (tiny natural step bob, ZERO roly-poly roll!)
      g.visual.scale.set(sxz, sy, sxz);
      g.visual.position.y = Math.abs(rawSin) * 0.028 * b;
      const rotLerp = Math.min(1, dt * 14);
      g.visual.rotation.x += ((carrying ? -0.02 : 0.04) * b - g.visual.rotation.x) * rotLerp;
      g.visual.rotation.y += (0 - g.visual.rotation.y) * rotLerp;
      g.visual.rotation.z += (0 - g.visual.rotation.z) * rotLerp;
      return;
    }

    // ===== TIER 3: Built-in Garden Gnomes (Real Hip-Pivoted Leg Stride + Opposite Arm Swing!) =====
    const rawSine = Math.sin(g.waddlePhase);
    const stepBob = Math.abs(rawSine) * 0.036 * b;

    g.visual.position.y = stepBob;
    g.visual.scale.set(sxz, sy, sxz);

    // Steady upright body with tiny natural forward lean & virtually ZERO wobble!
    const targetLeanX = carrying ? -0.025 * b : 0.055 * b;
    const targetYaw = rawSine * 0.045 * b;
    const targetRoll = rawSine * 0.024 * b;
    const rotLerp = Math.min(1, dt * 14);
    g.visual.rotation.x += (targetLeanX - g.visual.rotation.x) * rotLerp;
    g.visual.rotation.y += (targetYaw - g.visual.rotation.y) * rotLerp;
    g.visual.rotation.z += (targetRoll - g.visual.rotation.z) * rotLerp;

    const ud = g.modelInner.userData as {
      leftArmPivot?: THREE.Group;
      rightArmPivot?: THREE.Group;
      leftLegPivot?: THREE.Group;
      rightLegPivot?: THREE.Group;
      hatPivot?: THREE.Group;
    };
    const limbLerp = Math.min(1, dt * 16);
    // Real alternating leg stride!
    if (ud.leftLegPivot && ud.rightLegPivot) {
      const legAngle = rawSine * (carrying ? 0.56 : 0.72) * b;
      ud.leftLegPivot.rotation.x += (-legAngle - ud.leftLegPivot.rotation.x) * limbLerp;
      ud.rightLegPivot.rotation.x += (legAngle - ud.rightLegPivot.rotation.x) * limbLerp;
    }
    // Natural opposite arm swing (left leg forward -> right arm forward, left arm back!)
    if (ud.leftArmPivot && ud.rightArmPivot) {
      const armAngle = rawSine * 0.68 * b;
      const targetL = carrying ? -2.72 : armAngle;
      const targetR = carrying ? -2.72 : -armAngle;
      ud.leftArmPivot.rotation.x += (targetL - ud.leftArmPivot.rotation.x) * limbLerp;
      ud.rightArmPivot.rotation.x += (targetR - ud.rightArmPivot.rotation.x) * limbLerp;
    }
    if (ud.hatPivot) {
      ud.hatPivot.rotation.z = Math.sin(g.waddlePhase - 0.5) * 0.07 * b;
      ud.hatPivot.rotation.x = -0.05 * b;
    }
  }

  private updateLoots(dt: number) {
    for (const l of this.loots) {
      if (l.stolen) continue;

      if (l.isMegaCoop && l.coopCarrierIds && l.coopCarrierIds.length > 0) {
        const p = this.getPlayer();
        const ready = l.coopCarrierIds.length >= (l.requiredCarriers ?? 3);
        if (p && p.coopMegaLootId === l.id) {
          const liftY = ready ? Math.max(1.12, p.characterHeight * 0.88) + Math.abs(Math.sin(p.waddlePhase)) * 0.08 : 0.12;
          const back = new THREE.Vector3(-Math.sin(p.yaw) * 0.65, 0, -Math.cos(p.yaw) * 0.65);
          l.mesh.position.lerp(
            new THREE.Vector3(p.pos.x + back.x, p.pos.y + liftY, p.pos.z + back.z),
            Math.min(1, dt * 10)
          );
          l.mesh.rotation.set(
            ready ? Math.sin(p.waddlePhase) * 0.06 : 0,
            p.yaw,
            ready ? Math.sin(p.waddlePhase) * 0.09 : 0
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
          const baseLift = Math.max(1.18, carrier.characterHeight * 0.96);
          const lift = carrier.isPlayer && this.giantTimer > 0 ? baseLift * 2.25 : baseLift;
          l.mesh.position.set(
            carrier.pos.x,
            carrier.pos.y + lift + carrier.visual.position.y * 0.75,
            carrier.pos.z
          );
          l.mesh.rotation.set(
            Math.sin(carrier.waddlePhase) * 0.06 * carrier.strideBlend,
            carrier.yaw,
            Math.sin(carrier.waddlePhase) * 0.09 * carrier.strideBlend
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

      // Free loot physics + solid obstacle bounce (no more loot clipping into furniture!)
      l.vel.y -= 20 * dt;
      l.mesh.position.addScaledVector(l.vel, dt);
      l.mesh.rotation.x += l.rotVel.x * dt;
      l.mesh.rotation.y += l.rotVel.y * dt;
      l.mesh.rotation.z += l.rotVel.z * dt;

      if (l.vel.length() > 3.5 && l.mesh.position.distanceTo(this.monitorPos) < 2.7) {
        this.triggerBossFrenzy();
        l.vel.z = Math.abs(l.vel.z) + 4;
      }

      const dFan = Math.hypot(l.mesh.position.x - this.fanPos.x, l.mesh.position.z - this.fanPos.z);
      if (dFan < 1.45 && l.mesh.position.y < 1.2) {
        l.vel.set(-14, 7.5, -1.2);
        l.rotVel.set(8, 8, 8);
        audio.playYeet();
      }

      this.resolveSolidCollisions(l.mesh.position, Math.min(0.8, l.radius * 0.75), l.height, l.vel, 0.45);

      const floorY = this.getFloorHeightAt(l.mesh.position.x, l.mesh.position.z, l.mesh.position.y, 0.25);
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

    // Check Designated-Target Heist Contract progression!
    const matchedStep = this.contractSteps.find((s) => !s.completed && s.lootId === loot.id);
    if (matchedStep) {
      matchedStep.completed = true;
      this.cash += matchedStep.bonus;
      this.chaosScore += 250;
      this.spawnBurst(this.portalPos.clone().add(new THREE.Vector3(0.5, 1.8, 0)), 0xfbbf24, 24);
      const nextStep = this.getActiveMissionStep();
      if (!nextStep) {
        // Entire 3-Target Heist Contract Cleared!!
        this.contractsCompleted += 1;
        this.cash += this.contractJackpot;
        this.chaosScore += 600;
        audio.playContractJackpot();
        const clearedNum = this.contractNumber;
        const jackpot = this.contractJackpot;
        this.generateNextContract(true);
        const freshNext = this.getActiveMissionStep();
        this.setAlert(
          freshNext
            ? `🏆 CONTRACT #${clearedNum} CLEARED (+$${jackpot.toLocaleString()} JACKPOT)! NEXT: ${freshNext.emoji} ${freshNext.name.toUpperCase()}!`
            : `🏆 CONTRACT #${clearedNum} CLEARED (+$${jackpot.toLocaleString()} JACKPOT)!! ROOM WIPED CLEAN!`,
          5.0
        );
        byGnome.bubbleText = `CONTRACT CLEARED!! +$${jackpot.toLocaleString()} 🏆`;
        byGnome.bubbleTimer = 3.2;
      } else {
        audio.playMissionComplete();
        this.setAlert(
          `🎯 TARGET SECURED! ${matchedStep.emoji} ${matchedStep.name.toUpperCase()} (+$${matchedStep.bonus} BONUS) → NEXT: ${nextStep.emoji} ${nextStep.name.toUpperCase()}!`,
          4.4
        );
        byGnome.bubbleText = `TARGET DONE! +$${matchedStep.bonus} 🎯`;
        byGnome.bubbleTimer = 3.0;
      }
    }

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
        const hitR = prop.radius + (g.isPlayer && this.giantTimer > 0 ? 1.7 : g.carryingLootId ? 0.95 : 0.56);
        if (dist < hitR && dist > 0.01) {
          const force =
            g.isPlayer && this.giantTimer > 0
              ? 14.5
              : g.launchedMissileTimer > 0
              ? 13.0
              : g.carryingLootId
              ? 9.0
              : 5.8;
          prop.vel.x = (dx / dist) * force;
          prop.vel.z = (dz / dist) * force;
          prop.vel.y = 3.6 + Math.random() * 2.5;
          prop.rotVel.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 10);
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

      // Solid furniture & wall collisions so flying cups/chairs bounce cleanly instead of clipping inside sofa/boxes!
      this.resolveSolidCollisions(prop.mesh.position, prop.radius * 0.85, prop.halfH * 2, prop.vel, 0.42);

      // Compute clean floor rest height (prevents tipped rolling chairs from sinking halfway into the floor!)
      const floorY = this.getFloorHeightAt(prop.mesh.position.x, prop.mesh.position.z, prop.mesh.position.y - prop.halfH + 0.35, 0.2);
      const tiltMag = Math.min(1, Math.hypot(Math.sin(prop.mesh.rotation.x), Math.sin(prop.mesh.rotation.z)));
      const effectiveHalfH = prop.restY * (1 - tiltMag) + prop.tiltRestY * tiltMag;
      const minY = floorY + effectiveHalfH;

      if (prop.mesh.position.y <= minY) {
        prop.mesh.position.y = minY;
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
    // Keep camera strictly inside room walls so orbiting NEVER clips behind walls!
    desired.x = Math.max(-12.3, Math.min(12.3, desired.x));
    desired.y = Math.max(1.45, Math.min(11.3, desired.y));
    desired.z = Math.max(-10.2, Math.min(13.6, desired.z));

    if (this.camShake > 0) {
      desired.x += (Math.random() - 0.5) * this.camShake * 0.85;
      desired.y += (Math.random() - 0.5) * this.camShake * 0.85;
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
      const offsetY =
        g.isPlayer && this.giantTimer > 0
          ? 3.55
          : g.carryingLootId || g.carryingGnomeId
          ? g.characterHeight + 1.15
          : g.characterHeight + 0.42;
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
    const activeMeta = getSmackMeta(this.activeSmackTool);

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
      smackTool: this.selectedSmackTool,
      smackCountdown: this.smackPhase === 'telegraph' ? Math.max(1, Math.ceil(this.smackTimer)) : 0,
      smackActiveEmoji: activeMeta.emoji,
      smackActiveName: activeMeta.shortName,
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
      customLootCount: this.customLootCount,
      contract: this.buildContractSnapshot(),
      viralMode: this.viralMode,
      muted: audio.muted,
    });
  }
}

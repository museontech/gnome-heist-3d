import * as THREE from 'three';

export type SmackToolType = 'slipper' | 'pan' | 'swatter' | 'mallet';

export interface SmackToolMeta {
  id: SmackToolType;
  emoji: string;
  name: string;
  shortName: string;
  warningText: string;
  color: number;
}

export const SMACK_TOOLS: SmackToolMeta[] = [
  {
    id: 'slipper',
    emoji: '🩴',
    name: 'Giant House Slipper',
    shortName: 'Slipper',
    warningText: '🩴 GIANT HOUSE SLIPPER INCOMING!! DODGE THE RED SHADOW!!',
    color: 0xef4444,
  },
  {
    id: 'pan',
    emoji: '🍳',
    name: 'Cast-Iron Frying Pan',
    shortName: 'Frying Pan',
    warningText: '🍳 GIANT FRYING PAN SWINGING DOWN!! WATCH YOUR HEAD!!',
    color: 0xf59e0b,
  },
  {
    id: 'swatter',
    emoji: '🦟',
    name: 'Mega Fly Swatter',
    shortName: 'Swatter',
    warningText: '🦟 MEGA FLY SWATTER LOCKED ON!! SCATTER!!',
    color: 0xec4899,
  },
  {
    id: 'mallet',
    emoji: '🔨',
    name: 'Squeaky Toy Mallet',
    shortName: 'Mallet',
    warningText: '🔨 GIANT SQUEAKY MALLET INCOMING!! BOUNCE ALERT!!',
    color: 0xfacc15,
  },
];

export interface PlatformBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  minY?: number;
  solid?: boolean;
  label?: string;
}

export interface SolidCylinder {
  x: number;
  z: number;
  radius: number;
  minY: number;
  topY: number;
  label?: string;
}

export interface ProceduralBoneRig {
  hips?: THREE.Object3D;
  spine?: THREE.Object3D;
  head?: THREE.Object3D;
  leftUpLeg?: THREE.Object3D;
  rightUpLeg?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftShoulder?: THREE.Object3D;
  rightShoulder?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftForeArm?: THREE.Object3D;
  rightForeArm?: THREE.Object3D;
  restQuats: Map<THREE.Object3D, THREE.Quaternion>;
  /** Full skeleton rest quaternions (so single-clip animated models cleanly settle to standing idle!) */
  allBoneRestQuats: Map<THREE.Object3D, THREE.Quaternion>;
  /** Parent world rotation at rest (in modelInner space) for exact axis-independent limb animation */
  parentWorldQuats: Map<THREE.Object3D, THREE.Quaternion>;
  parentInvWorldQuats: Map<THREE.Object3D, THREE.Quaternion>;
  /** Auto-detected arm droop angle around +Z (0 if arms hang down, ±rad if T-pose/A-pose) */
  leftArmDropZ: number;
  rightArmDropZ: number;
  restHipsY: number;
  restHipsPos: THREE.Vector3;
  source: 'skeleton' | 'pivots' | 'autoskin';
}

export interface HeistMissionStep {
  lootId: string;
  name: string;
  emoji: string;
  clue: string;
  bonus: number;
  completed: boolean;
}

export interface HeistContractSnapshot {
  contractNumber: number;
  title: string;
  steps: HeistMissionStep[];
  activeIndex: number;
  activeLootId: string | null;
  activeTargetName: string | null;
  activeEmoji: string;
  activeClue: string;
  activeBonus: number;
  carryingTarget: boolean;
  distanceMeters: number;
  compassAngleDeg: number;
  completionJackpot: number;
  contractsCompleted: number;
}

export interface LootItem {
  id: string;
  name: string;
  emoji: string;
  clue: string;
  value: number;
  weight: number;
  mesh: THREE.Object3D;
  radius: number;
  height: number;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  carrierId: string | null;
  isMegaCoop?: boolean;
  requiredCarriers?: number;
  coopCarrierIds?: string[];
  stolen: boolean;
  isCustom3D: boolean;
  priority: boolean;
  highlightRing?: THREE.Mesh;
  dropBeamTimer: number;
}

export interface KnockProp {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  radius: number;
  halfH: number;
  restY: number;
  tiltRestY: number;
  fallen: boolean;
}

export interface GnomeAgent {
  id: string;
  name: string;
  isPlayer: boolean;
  root: THREE.Group;
  visual: THREE.Group; // Outer animated holder (bounce, squash-stretch, hip sway)
  modelInner: THREE.Object3D; // Actual character mesh inside visual (for facing flip)
  contactShadow: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  walkAction: THREE.AnimationAction | null;
  idleAction: THREE.AnimationAction | null;
  proceduralRig: ProceduralBoneRig | null;
  hasRigAnims: boolean;
  isCustomModel: boolean;
  characterHeight: number;
  facingFlipY: number;
  hatColor: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  grounded: boolean;
  wasGrounded: boolean;
  carryingLootId: string | null;
  carryingGnomeId: string | null;
  coopMegaLootId: string | null;
  carriedByPlayer: boolean;
  launchedMissileTimer: number;
  pancakeTimer: number;
  bounceLockTimer: number; // Extra comedy bounce after Squeaky Mallet!
  bonkTimer: number;
  waddlePhase: number;
  strideBlend: number; // Smooth 0..1 walk transition for natural acceleration/deceleration
  carryBlend: number; // Smooth 0..1 overhead arm-lift transition when carrying loot!
  landingSquish: number; // Springy landing squish & jump stretch
  idleSeed: number;
  aiState: 'follow' | 'seek' | 'haul' | 'flee' | 'celebrate';
  aiTargetLootId: string | null;
  aiTimer: number;
  bubbleText: string;
  bubbleTimer: number;
}

export interface HudSnapshot {
  cash: number;
  stolenCount: number;
  remainingLoot: number;
  crewCount: number;
  chaosScore: number;
  combo: number;
  comboLabel: string;
  frenzySeconds: number;
  giantSeconds: number;
  smackTool: SmackToolType;
  smackCountdown: number;
  smackActiveEmoji: string;
  smackActiveName: string;
  pancakedCount: number;
  coopCarriers: number;
  coopRequired: number;
  carryingName: string | null;
  carryingValue: number;
  carryingKind: 'loot' | 'gnome' | 'mega' | null;
  nearbyTargetName: string | null;
  nearbyTargetValue: number;
  nearbyTargetKind: 'loot' | 'snatch' | 'gnome' | 'mega' | null;
  noiseLevel: number;
  alertText: string;
  activeCharacterName: string;
  biggestLootName: string;
  biggestLootValue: number;
  customLootCount: number;
  contract: HeistContractSnapshot;
  viralMode: boolean;
  muted: boolean;
}

export interface WantedPosterData {
  characterName: string;
  cash: number;
  stolenCount: number;
  chaosScore: number;
  biggestLootName: string;
  biggestLootValue: number;
  pancakesSurvived: number;
  contractsCompleted: number;
  mugshotDataUrl: string;
}

export interface Sample3DPreset {
  id: string;
  name: string;
  url: string;
  value: number;
  scale: number;
  kind: 'loot' | 'character';
  tag: string;
  promptHint: string;
}

export const SAMPLE_3D_PRESETS: Sample3DPreset[] = [
  {
    id: 'golden-toaster',
    name: 'Golden Pop-Up Toaster',
    url: './models/golden-toaster.glb',
    value: 1500,
    scale: 1.75,
    kind: 'loot',
    tag: '3D Prop',
    promptHint: 'Shiny golden retro chrome pop-up toaster with crispy toast',
  },
  {
    id: 'boss-coffee-mug',
    name: "Boss's #1 Coffee Mug",
    url: './models/boss-coffee-mug.glb',
    value: 1200,
    scale: 1.7,
    kind: 'loot',
    tag: 'Scanned 3D',
    promptHint: 'Oversized teal ceramic office mug with gold badge',
  },
  {
    id: 'cyber-duck-trophy',
    name: 'Cyber Duck Trophy',
    url: './models/cyber-duck-trophy.glb',
    value: 2000,
    scale: 1.8,
    kind: 'loot',
    tag: '3D Prop',
    promptHint: 'Neon visor golden rubber duck trophy wearing pink crown',
  },
  {
    id: 'alien-burglar',
    name: '3-Eyed Alien Suit Burglar',
    url: './models/alien-burglar.glb',
    value: 0,
    scale: 1.0,
    kind: 'character',
    tag: '3D Character',
    promptHint: 'Corporate suit lime-green 3-eyed alien wearing burglar mask',
  },
];

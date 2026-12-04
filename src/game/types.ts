import * as THREE from 'three';

export interface PlatformBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  solid?: boolean;
  label?: string;
}

export interface LootItem {
  id: string;
  name: string;
  value: number;
  weight: number; // 0.6 (light) to 1.8 (chonk)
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
  isMeshyCustom: boolean;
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
  fallen: boolean;
}

export interface GnomeAgent {
  id: string;
  name: string;
  isPlayer: boolean;
  root: THREE.Group;
  visual: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  hasRigAnims: boolean;
  hatColor: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  grounded: boolean;
  carryingLootId: string | null;
  carryingGnomeId: string | null; // Player can grab & YEET AI gnomes!
  coopMegaLootId: string | null; // Lifting a 3-4 gnome co-op super mega loot!
  carriedByPlayer: boolean;
  launchedMissileTimer: number; // When yeeted as a gnome bowling ball!
  pancakeTimer: number; // Flattened by the Giant Human Slipper!
  bonkTimer: number;
  waddlePhase: number;
  // AI fields:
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
  slipperCountdown: number; // > 0 when Giant Slipper shadow is about to slam!
  pancakedCount: number;
  coopCarriers: number;
  coopRequired: number;
  carryingName: string | null;
  carryingValue: number;
  carryingKind: 'loot' | 'gnome' | 'mega' | null;
  nearbyTargetName: string | null;
  nearbyTargetValue: number;
  nearbyTargetKind: 'loot' | 'snatch' | 'gnome' | 'mega' | null;
  noiseLevel: number; // 0..100
  alertText: string;
  activeCharacterName: string;
  biggestLootName: string;
  biggestLootValue: number;
  meshyLootCount: number;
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
  mugshotDataUrl: string;
}

export interface SampleMeshyPreset {
  id: string;
  name: string;
  url: string;
  value: number;
  scale: number;
  kind: 'loot' | 'character';
  tag: string;
  promptHint: string;
}

export const SAMPLE_MESHY_PRESETS: SampleMeshyPreset[] = [
  {
    id: 'golden-toaster',
    name: 'Golden Pop-Up Toaster',
    url: './models/golden-toaster.glb',
    value: 1500,
    scale: 1.75,
    kind: 'loot',
    tag: 'Text-to-3D',
    promptHint: 'Shiny golden retro chrome pop-up toaster with crispy toast',
  },
  {
    id: 'boss-coffee-mug',
    name: "Boss's #1 Coffee Mug",
    url: './models/boss-coffee-mug.glb',
    value: 1200,
    scale: 1.7,
    kind: 'loot',
    tag: 'Image-to-3D',
    promptHint: 'Photo of coworker giant teal ceramic coffee mug with gold badge',
  },
  {
    id: 'cyber-duck-trophy',
    name: 'Cyber Duck Trophy',
    url: './models/cyber-duck-trophy.glb',
    value: 2000,
    scale: 1.8,
    kind: 'loot',
    tag: 'Text-to-3D',
    promptHint: 'Neon visor golden rubber duck trophy wearing pink crown',
  },
  {
    id: 'alien-burglar',
    name: '3-Eyed Alien Suit Burglar',
    url: './models/alien-burglar.glb',
    value: 0,
    scale: 1.0,
    kind: 'character',
    tag: 'Auto-Rig Character',
    promptHint: 'Corporate suit lime-green 3-eyed alien wearing black burglar mask',
  },
];

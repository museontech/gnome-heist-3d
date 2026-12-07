import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ProceduralBoneRig } from './types';

export interface LoadedAsset {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  name: string;
  height: number;
}

const gltfLoader = new GLTFLoader();
const fbxLoader = new FBXLoader();
const objLoader = new OBJLoader();

function prepareMesh(root: THREE.Object3D, targetHeight: number): { wrapper: THREE.Group; height: number } {
  const wrapper = new THREE.Group();
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (mat && 'envMapIntensity' in mat) {
          (mat as THREE.MeshStandardMaterial).envMapIntensity = 0.85;
        }
      }
    }
  });

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  // Use vertical height primarily for characters/props so tall/wide models stay well-proportioned
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetHeight / maxDim;
  root.scale.multiplyScalar(scale);

  // Recompute after scaling to place bottom cleanly at y = 0 and centered on X/Z
  root.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = new THREE.Vector3();
  const scaledSize = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  scaledBox.getSize(scaledSize);

  root.position.x -= scaledCenter.x;
  root.position.z -= scaledCenter.z;
  root.position.y -= scaledBox.min.y;

  wrapper.add(root);
  return { wrapper, height: Math.max(0.65, scaledSize.y) };
}

/**
 * Inspect cloned character model for standard humanoid bones (Mixamo / auto-rig / VRM / Rigify)
 * so rigged models without embedded walk clips STILL get adorable, natural limb movement!
 */
export function detectHumanoidRig(obj: THREE.Object3D): ProceduralBoneRig | null {
  const bones: THREE.Bone[] = [];
  obj.traverse((c) => {
    if ((c as THREE.Bone).isBone) {
      bones.push(c as THREE.Bone);
    }
  });
  if (bones.length < 4) return null;

  const find = (patterns: RegExp[]): THREE.Bone | undefined => {
    for (const pat of patterns) {
      const hit = bones.find((b) => pat.test(b.name));
      if (hit) return hit;
    }
    return undefined;
  };

  const hips = find([/hips/i, /pelvis/i, /^root$/i]);
  const spine = find([/spine1/i, /spine/i, /chest/i, /torso/i]);
  const head = find([/^head$/i, /head/i]);
  const leftUpLeg = find([/left.*upleg/i, /l_?thigh/i, /thigh[._-]?l/i, /upleg[._-]?l/i, /left.*hip/i]);
  const rightUpLeg = find([/right.*upleg/i, /r_?thigh/i, /thigh[._-]?r/i, /upleg[._-]?r/i, /right.*hip/i]);
  const leftLeg = find([/left.*leg$/i, /l_?shin/i, /l_?calf/i, /shin[._-]?l/i, /left.*knee/i]);
  const rightLeg = find([/right.*leg$/i, /r_?shin/i, /r_?calf/i, /shin[._-]?r/i, /right.*knee/i]);
  const leftArm = find([/left.*arm$/i, /l_?upperarm/i, /upperarm[._-]?l/i, /left.*upperarm/i, /arm[._-]?l$/i]);
  const rightArm = find([/right.*arm$/i, /r_?upperarm/i, /upperarm[._-]?r/i, /right.*upperarm/i, /arm[._-]?r$/i]);
  const leftForeArm = find([/left.*forearm/i, /l_?forearm/i, /lowerarm[._-]?l/i, /left.*elbow/i]);
  const rightForeArm = find([/right.*forearm/i, /r_?forearm/i, /lowerarm[._-]?r/i, /right.*elbow/i]);

  if (!leftUpLeg && !rightUpLeg && !leftArm && !rightArm) return null;

  const restQuats = new Map<THREE.Bone, THREE.Quaternion>();
  for (const b of [hips, spine, head, leftUpLeg, rightUpLeg, leftLeg, rightLeg, leftArm, rightArm, leftForeArm, rightForeArm]) {
    if (b) restQuats.set(b, b.quaternion.clone());
  }

  return {
    hips,
    spine,
    head,
    leftUpLeg,
    rightUpLeg,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    leftForeArm,
    rightForeArm,
    restQuats,
    restHipsY: hips ? hips.position.y : 0,
  };
}

/**
 * Pick the best Walk/Run clip and Idle clip from an imported asset's animation list.
 */
export function selectCharacterClips(clips: THREE.AnimationClip[]): {
  walkClip: THREE.AnimationClip | null;
  idleClip: THREE.AnimationClip | null;
} {
  if (!clips || clips.length === 0) return { walkClip: null, idleClip: null };
  const walkClip =
    clips.find((c) => /walk|run|jog|sprint|move|locomotion|stride/i.test(c.name)) ?? clips[0];
  const idleClip =
    clips.find((c) => /idle|stand|breath|rest/i.test(c.name) && c !== walkClip) ?? null;
  return { walkClip, idleClip };
}

export async function loadModelFromUrl(
  url: string,
  filenameHint: string,
  targetHeight = 1.2
): Promise<LoadedAsset> {
  const ext = filenameHint.split('.').pop()?.toLowerCase() ?? 'glb';

  if (ext === 'fbx') {
    const obj = await fbxLoader.loadAsync(url);
    const anims = obj.animations ? [...obj.animations] : [];
    const { wrapper, height } = prepareMesh(obj, targetHeight);
    return { scene: wrapper, animations: anims, name: filenameHint, height };
  }
  if (ext === 'obj') {
    const obj = await objLoader.loadAsync(url);
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (!m.material) {
          m.material = new THREE.MeshStandardMaterial({ color: 0xe8b94d, roughness: 0.45 });
        }
      }
    });
    const { wrapper, height } = prepareMesh(obj, targetHeight);
    return { scene: wrapper, animations: [], name: filenameHint, height };
  }

  // Default: GLB / GLTF
  const gltf = await gltfLoader.loadAsync(url);
  const { wrapper, height } = prepareMesh(gltf.scene, targetHeight);
  return {
    scene: wrapper,
    animations: gltf.animations ? [...gltf.animations] : [],
    name: filenameHint,
    height,
  };
}

export async function loadModelFromFile(file: File, targetHeight = 1.2): Promise<LoadedAsset> {
  const blobUrl = URL.createObjectURL(file);
  try {
    return await loadModelFromUrl(blobUrl, file.name, targetHeight);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function cloneLoadedAsset(asset: LoadedAsset): THREE.Object3D {
  return SkeletonUtils.clone(asset.scene);
}

/**
 * Optional Live 3D AI Generator Connector (Text-to-3D / Image-to-3D)
 * Uses user's own session API Key when entered in the 3D Asset Lab panel.
 */
export async function generateWithLive3DApi(opts: {
  apiKey: string;
  mode: 'text' | 'image';
  prompt?: string;
  imageDataUrl?: string;
  onStatus: (msg: string) => void;
}): Promise<string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${opts.apiKey.trim()}`,
    'Content-Type': 'application/json',
  };

  let createUrl = 'https://api.meshy.ai/openapi/v2/text-to-3d';
  let body: Record<string, unknown>;
  let pollBase = 'https://api.meshy.ai/openapi/v2/text-to-3d';

  if (opts.mode === 'image' && opts.imageDataUrl) {
    createUrl = 'https://api.meshy.ai/openapi/v1/image-to-3d';
    pollBase = createUrl;
    body = {
      image_url: opts.imageDataUrl,
      enable_pbr: true,
      should_remesh: true,
      should_texture: true,
    };
  } else {
    body = {
      mode: 'preview',
      prompt: opts.prompt || 'stylized cartoon golden toaster, game prop',
      art_style: 'sculpture',
      should_remesh: true,
    };
  }

  opts.onStatus('Submitting 3D generation request...');
  const createRes = await fetch(createUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(`3D API (${createRes.status}): ${errText.slice(0, 120) || 'Request failed'}`);
  }
  const createJson = (await createRes.json()) as { result?: string };
  const taskId = createJson.result;
  if (!taskId) throw new Error('3D API did not return a task ID.');

  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 2500));
    const pollRes = await fetch(`${pollBase}/${taskId}`, { headers });
    if (!pollRes.ok) continue;
    const task = (await pollRes.json()) as {
      status?: string;
      progress?: number;
      model_urls?: { glb?: string };
      task_error?: { message?: string };
    };
    opts.onStatus(`Generating 3D mesh... ${task.progress ?? 0}% (${task.status ?? 'PENDING'})`);
    if (task.status === 'SUCCEEDED' && task.model_urls?.glb) {
      return task.model_urls.glb;
    }
    if (task.status === 'FAILED' || task.status === 'EXPIRED') {
      throw new Error(task.task_error?.message || `3D generation ${task.status}`);
    }
  }
  throw new Error('3D generation timed out.');
}

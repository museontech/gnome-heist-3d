import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedAsset {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  name: string;
}

const gltfLoader = new GLTFLoader();
const fbxLoader = new FBXLoader();
const objLoader = new OBJLoader();

function prepareMesh(root: THREE.Object3D, targetHeight: number): THREE.Group {
  const wrapper = new THREE.Group();
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetHeight / maxDim;
  root.scale.multiplyScalar(scale);

  // Recompute after scaling to place bottom cleanly at y = 0
  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  root.position.x -= scaledCenter.x;
  root.position.z -= scaledCenter.z;
  root.position.y -= scaledBox.min.y;

  wrapper.add(root);
  return wrapper;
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
    return { scene: prepareMesh(obj, targetHeight), animations: anims, name: filenameHint };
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
    return { scene: prepareMesh(obj, targetHeight), animations: [], name: filenameHint };
  }

  // Default: GLB / GLTF (Meshy's native standard!)
  const gltf = await gltfLoader.loadAsync(url);
  return {
    scene: prepareMesh(gltf.scene, targetHeight),
    animations: gltf.animations ? [...gltf.animations] : [],
    name: filenameHint,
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
 * Optional Live Meshy API Connector (Text-to-3D / Image-to-3D)
 * Uses user's own session Meshy API Key when entered in the Meshy 3D Lab panel.
 */
export async function generateWithMeshyApi(opts: {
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

  opts.onStatus('Submitting task to Meshy API...');
  const createRes = await fetch(createUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(`Meshy API (${createRes.status}): ${errText.slice(0, 120) || 'Request failed'}`);
  }
  const createJson = (await createRes.json()) as { result?: string };
  const taskId = createJson.result;
  if (!taskId) throw new Error('Meshy API did not return a task ID.');

  // Poll until SUCCEEDED (max ~2.5 min)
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
    opts.onStatus(`Meshy generating 3D mesh... ${task.progress ?? 0}% (${task.status ?? 'PENDING'})`);
    if (task.status === 'SUCCEEDED' && task.model_urls?.glb) {
      return task.model_urls.glb;
    }
    if (task.status === 'FAILED' || task.status === 'EXPIRED') {
      throw new Error(task.task_error?.message || `Meshy task ${task.status}`);
    }
  }
  throw new Error('Meshy generation timed out.');
}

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
  autoSkinned?: boolean;
}

const gltfLoader = new GLTFLoader();
const fbxLoader = new FBXLoader();
const objLoader = new OBJLoader();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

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
          (mat as THREE.MeshStandardMaterial).envMapIntensity = 0.55;
        }
      }
    }
  });

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetHeight / maxDim;
  root.scale.multiplyScalar(scale);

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
 * Automatically converts ANY unrigged static humanoid 3D character mesh (.glb/.fbx/.obj)
 * into a smoothly weighted 7-bone SkinnedMesh so its ACTUAL legs walk and its ACTUAL arms swing!
 */
function autoSkinStaticHumanoid(wrapper: THREE.Group, height: number): boolean {
  wrapper.updateMatrixWorld(true);
  const wrapperInv = wrapper.matrixWorld.clone().invert();

  const sourceMeshes: THREE.Mesh[] = [];
  let hasExistingRig = false;
  wrapper.traverse((c) => {
    if ((c as THREE.Bone).isBone || (c as THREE.SkinnedMesh).isSkinnedMesh) {
      hasExistingRig = true;
    }
    if ((c as THREE.Mesh).isMesh && !(c as THREE.SkinnedMesh).isSkinnedMesh) {
      sourceMeshes.push(c as THREE.Mesh);
    }
  });
  if (hasExistingRig || sourceMeshes.length === 0) return false;

  // Sample all vertices in wrapper-local space to measure torso/arm/leg proportions accurately
  const tmpV = new THREE.Vector3();
  const waistAbsX: number[] = [];
  let maxShoulderX = 0;
  let totalVerts = 0;
  let armYAcc = 0;
  let armYCount = 0;
  let armXAcc = 0;

  for (const mesh of sourceMeshes) {
    const posAttr = mesh.geometry?.getAttribute('position');
    if (!posAttr) continue;
    const toWrapper = new THREE.Matrix4().multiplyMatrices(wrapperInv, mesh.matrixWorld);
    for (let i = 0; i < posAttr.count; i++) {
      tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(toWrapper);
      totalVerts++;
      const ny = tmpV.y / height;
      const ax = Math.abs(tmpV.x);
      if (ny >= 0.42 && ny <= 0.56) waistAbsX.push(ax);
      if (ny >= 0.48 && ny <= 0.8) {
        if (ax > maxShoulderX) maxShoulderX = ax;
      }
    }
  }
  if (totalVerts < 48 || maxShoulderX < height * 0.14) return false;

  waistAbsX.sort((a, b) => a - b);
  const waistP70 = waistAbsX.length > 0 ? waistAbsX[Math.floor(waistAbsX.length * 0.7)] : height * 0.18;
  const waistHalfW = Math.max(height * 0.13, Math.min(height * 0.25, waistP70));
  const hasWideArms = maxShoulderX > waistHalfW * 1.42;

  const armStartX = hasWideArms ? waistHalfW * 0.94 : waistHalfW * 0.78;
  const armFullX = hasWideArms ? waistHalfW * 1.24 : waistHalfW * 1.06;
  const hipY = height * 0.43;
  const spineY = height * 0.56;
  const headY = height * 0.78;
  const shoulderPivotY = height * 0.69;
  const shoulderPivotX = Math.max(height * 0.14, Math.min(armStartX + height * 0.025, maxShoulderX * 0.62));

  // Measure average arm tip position so we auto-detect T-pose vs A-pose vs arms-down!
  for (const mesh of sourceMeshes) {
    const posAttr = mesh.geometry?.getAttribute('position');
    if (!posAttr) continue;
    const toWrapper = new THREE.Matrix4().multiplyMatrices(wrapperInv, mesh.matrixWorld);
    for (let i = 0; i < posAttr.count; i++) {
      tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(toWrapper);
      const ny = tmpV.y / height;
      const ax = Math.abs(tmpV.x);
      if (ny >= 0.34 && ny <= 0.82 && ax >= armFullX) {
        armYAcc += tmpV.y;
        armXAcc += ax;
        armYCount++;
      }
    }
  }
  const meanArmY = armYCount > 6 ? armYAcc / armYCount : height * 0.52;
  const meanArmX = armYCount > 6 ? armXAcc / armYCount : shoulderPivotX + height * 0.08;

  // Build 7-bone procedural humanoid skeleton (+ 2 arm end-effectors for pose angle measurement)
  // Indices: 0=Hips, 1=Spine, 2=Head, 3=LeftUpLeg(+X), 4=RightUpLeg(-X), 5=LeftArm(+X), 6=RightArm(-X)
  const bHips = new THREE.Bone();
  bHips.name = 'Hips';
  bHips.position.set(0, hipY, 0);

  const bSpine = new THREE.Bone();
  bSpine.name = 'Spine';
  bSpine.position.set(0, spineY - hipY, 0);
  bHips.add(bSpine);

  const bHead = new THREE.Bone();
  bHead.name = 'Head';
  bHead.position.set(0, headY - spineY, 0);
  bSpine.add(bHead);

  const bLeftUpLeg = new THREE.Bone();
  bLeftUpLeg.name = 'LeftUpLeg';
  bLeftUpLeg.position.set(height * 0.11, -height * 0.02, 0);
  bHips.add(bLeftUpLeg);

  const bRightUpLeg = new THREE.Bone();
  bRightUpLeg.name = 'RightUpLeg';
  bRightUpLeg.position.set(-height * 0.11, -height * 0.02, 0);
  bHips.add(bRightUpLeg);

  const bLeftArm = new THREE.Bone();
  bLeftArm.name = 'LeftArm';
  bLeftArm.position.set(shoulderPivotX, shoulderPivotY - spineY, 0);
  bSpine.add(bLeftArm);
  const bLeftArmTip = new THREE.Bone();
  bLeftArmTip.name = 'LeftArmEnd';
  bLeftArmTip.position.set(Math.max(0.02, meanArmX - shoulderPivotX), meanArmY - shoulderPivotY, 0);
  bLeftArm.add(bLeftArmTip);

  const bRightArm = new THREE.Bone();
  bRightArm.name = 'RightArm';
  bRightArm.position.set(-shoulderPivotX, shoulderPivotY - spineY, 0);
  bSpine.add(bRightArm);
  const bRightArmTip = new THREE.Bone();
  bRightArmTip.name = 'RightArmEnd';
  bRightArmTip.position.set(-Math.max(0.02, meanArmX - shoulderPivotX), meanArmY - shoulderPivotY, 0);
  bRightArm.add(bRightArmTip);

  const bones = [bHips, bSpine, bHead, bLeftUpLeg, bRightUpLeg, bLeftArm, bRightArm];
  const skeleton = new THREE.Skeleton(bones);

  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  for (const src of sourceMeshes) {
    if (!src.geometry || !src.geometry.getAttribute('position')) continue;
    const geo = src.geometry.clone();
    const toWrapper = new THREE.Matrix4().multiplyMatrices(wrapperInv, src.matrixWorld);
    geo.applyMatrix4(toWrapper);

    const pos = geo.getAttribute('position');
    const count = pos.count;
    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const ax = Math.abs(vx);

      let wHips = 0;
      let wSpine = 0;
      let wHead = 0;
      let wLeftLeg = 0;
      let wRightLeg = 0;
      let wLeftArm = 0;
      let wRightArm = 0;

      // 1. Leg region (below hipY)
      const legFactor = 1 - smoothstep(hipY - height * 0.1, hipY + height * 0.03, vy);
      if (legFactor > 0.001) {
        const sideSplit = smoothstep(-height * 0.035, height * 0.035, vx); // 1 = +X (Left), 0 = -X (Right)
        wLeftLeg = legFactor * sideSplit;
        wRightLeg = legFactor * (1 - sideSplit);
      }

      const upperFactor = 1 - legFactor;
      if (upperFactor > 0.001) {
        // 2. Arm region (outside torso waist/chest width in arm height band)
        const inArmY =
          smoothstep(height * 0.3, height * 0.42, vy) *
          (1 - smoothstep(height * 0.74, height * 0.84, vy));
        const armLat = smoothstep(armStartX, armFullX, ax);
        const armFactor = upperFactor * inArmY * armLat;
        if (armFactor > 0.001) {
          if (vx >= 0) wLeftArm = armFactor;
          else wRightArm = armFactor;
        }

        const coreFactor = Math.max(0, upperFactor - armFactor);
        // 3. Head vs Spine vs Hips
        const headBlend = smoothstep(headY - height * 0.05, headY + height * 0.05, vy);
        wHead = coreFactor * headBlend;
        const torsoRem = coreFactor * (1 - headBlend);
        const spineBlend = smoothstep(hipY, spineY + height * 0.04, vy);
        wSpine = torsoRem * spineBlend;
        wHips = torsoRem * (1 - spineBlend);
      }

      // Pack top 4 weights & normalize to 1.0
      const rawPairs: Array<[number, number]> = [
        [0, wHips],
        [1, wSpine],
        [2, wHead],
        [3, wLeftLeg],
        [4, wRightLeg],
        [5, wLeftArm],
        [6, wRightArm],
      ];
      const pairs = rawPairs
        .filter((p) => p[1] > 0.0005)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);

      if (pairs.length === 0) pairs.push([0, 1]);
      let sum = 0;
      for (const [, w] of pairs) sum += w;
      for (let k = 0; k < 4; k++) {
        skinIndices[i * 4 + k] = k < pairs.length ? pairs[k][0] : 0;
        skinWeights[i * 4 + k] = k < pairs.length ? pairs[k][1] / sum : 0;
      }
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const mat = Array.isArray(src.material) ? src.material.map((mm) => mm.clone()) : src.material.clone();
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    skinnedMeshes.push(sm);
  }

  if (skinnedMeshes.length === 0) return false;

  // Replace static children with the clean bound SkinnedMeshes + Skeleton root
  while (wrapper.children.length > 0) {
    wrapper.remove(wrapper.children[0]);
  }
  wrapper.add(bHips);
  for (const sm of skinnedMeshes) {
    wrapper.add(sm);
  }
  wrapper.updateMatrixWorld(true);
  for (const sm of skinnedMeshes) {
    sm.bind(skeleton);
  }
  wrapper.userData.autoSkinned = true;
  return true;
}

/**
 * Detect humanoid skeleton bones OR articulated named limb pivots on ANY character model,
 * AND compute parent world rest quaternions + auto T-pose/A-pose arm drop angles
 * so EVERY character walks with real forward/backward leg stride and natural arm swing!
 */
export function detectHumanoidRig(obj: THREE.Object3D): ProceduralBoneRig | null {
  const bones: THREE.Bone[] = [];
  const namedNodes: THREE.Object3D[] = [];
  obj.traverse((c) => {
    if ((c as THREE.Bone).isBone) {
      bones.push(c as THREE.Bone);
    } else if (c !== obj && c.name) {
      namedNodes.push(c);
    }
  });

  const useBones = bones.length >= 4;
  const pool: THREE.Object3D[] = useBones ? bones : namedNodes;
  if (pool.length < 3) return null;

  const find = (
    patterns: RegExp[],
    exclude?: THREE.Object3D,
    reject?: RegExp
  ): THREE.Object3D | undefined => {
    for (const pat of patterns) {
      const hit = pool.find(
        (n) => n !== exclude && pat.test(n.name) && (!reject || !reject.test(n.name))
      );
      if (hit) return hit;
    }
    return undefined;
  };

  const hips = find([/hips/i, /pelvis/i, /^root$/i]);
  const spine = find([/spine0?2/i, /spine0?1/i, /spine/i, /chest/i, /torso/i, /upperbody/i]);
  const head = find([/^head$/i, /head(?![a-z]*top)/i, /head/i]);

  const leftUpLeg = find(
    [
      /left.*up(?:per)?[_ .:-]?leg/i,
      /up(?:per)?[_ .:-]?leg.*left/i,
      /up(?:per)?[_ .:-]?leg.*[_ .:-]?l(?![a-z])/i,
      /l[_ .:-]?thigh/i,
      /thigh[_ .:-]?l(?![a-z])/i,
      /thigh.*left/i,
      /left.*thigh/i,
      /left.*hip/i,
      /left.*legpivot/i,
      /left[_ .:-]?leg(?![a-z])/i,
      /leg[_ .:-]?left/i,
      /^leg[_ .:-]?l$/i,
    ],
    undefined,
    /lower|shin|calf|foot|toe|ankle/i
  );
  const rightUpLeg = find(
    [
      /right.*up(?:per)?[_ .:-]?leg/i,
      /up(?:per)?[_ .:-]?leg.*right/i,
      /up(?:per)?[_ .:-]?leg.*[_ .:-]?r(?![a-z])/i,
      /r[_ .:-]?thigh/i,
      /thigh[_ .:-]?r(?![a-z])/i,
      /thigh.*right/i,
      /right.*thigh/i,
      /right.*hip/i,
      /right.*legpivot/i,
      /right[_ .:-]?leg(?![a-z])/i,
      /leg[_ .:-]?right/i,
      /^leg[_ .:-]?r$/i,
    ],
    undefined,
    /lower|shin|calf|foot|toe|ankle/i
  );

  const leftLeg = find(
    [
      /left.*(?:shin|calf|lower[_ .:-]?leg|knee)/i,
      /left.*leg(?![a-z])/i,
      /l[_ .:-]?(?:shin|calf|lower[_ .:-]?leg)/i,
      /(?:shin|calf|lower[_ .:-]?leg)[_ .:-]?l(?![a-z])/i,
    ],
    leftUpLeg,
    /up(?:per)?|thigh|foot|toe/i
  );
  const rightLeg = find(
    [
      /right.*(?:shin|calf|lower[_ .:-]?leg|knee)/i,
      /right.*leg(?![a-z])/i,
      /r[_ .:-]?(?:shin|calf|lower[_ .:-]?leg)/i,
      /(?:shin|calf|lower[_ .:-]?leg)[_ .:-]?r(?![a-z])/i,
    ],
    rightUpLeg,
    /up(?:per)?|thigh|foot|toe/i
  );

  const leftShoulder = find([/left.*(?:shoulder|clavicle|collar)/i, /l[_ .:-]?(?:shoulder|clavicle)/i, /(?:shoulder|clavicle)[_ .:-]?l(?![a-z])/i]);
  const rightShoulder = find([/right.*(?:shoulder|clavicle|collar)/i, /r[_ .:-]?(?:shoulder|clavicle)/i, /(?:shoulder|clavicle)[_ .:-]?r(?![a-z])/i]);

  const leftArm = find(
    [
      /left.*up(?:per)?[_ .:-]?arm/i,
      /up(?:per)?[_ .:-]?arm.*left/i,
      /up(?:per)?[_ .:-]?arm[_ .:-]?l(?![a-z])/i,
      /l[_ .:-]?up(?:per)?[_ .:-]?arm/i,
      /left.*armpivot/i,
      /left[_ .:-]?arm(?![a-z])/i,
      /arm[_ .:-]?left/i,
      /left.*arm$/i,
      /^l[_ .:-]?arm$/i,
      /arm[_ .:-]?l(?![a-z])/i,
    ],
    leftShoulder,
    /fore|lower|hand|finger|wrist|shoulder|clavicle|collar/i
  );
  const rightArm = find(
    [
      /right.*up(?:per)?[_ .:-]?arm/i,
      /up(?:per)?[_ .:-]?arm.*right/i,
      /up(?:per)?[_ .:-]?arm[_ .:-]?r(?![a-z])/i,
      /r[_ .:-]?up(?:per)?[_ .:-]?arm/i,
      /right.*armpivot/i,
      /right[_ .:-]?arm(?![a-z])/i,
      /arm[_ .:-]?right/i,
      /right.*arm$/i,
      /^r[_ .:-]?arm$/i,
      /arm[_ .:-]?r(?![a-z])/i,
    ],
    rightShoulder,
    /fore|lower|hand|finger|wrist|shoulder|clavicle|collar/i
  );

  const leftForeArm = find(
    [
      /left.*(?:fore[_ .:-]?arm|lower[_ .:-]?arm|elbow)/i,
      /(?:fore[_ .:-]?arm|lower[_ .:-]?arm|elbow).*left/i,
      /l[_ .:-]?(?:fore[_ .:-]?arm|lower[_ .:-]?arm)/i,
      /(?:fore[_ .:-]?arm|lower[_ .:-]?arm)[_ .:-]?l(?![a-z])/i,
    ],
    leftArm,
    /hand|finger|wrist/i
  );
  const rightForeArm = find(
    [
      /right.*(?:fore[_ .:-]?arm|lower[_ .:-]?arm|elbow)/i,
      /(?:fore[_ .:-]?arm|lower[_ .:-]?arm|elbow).*right/i,
      /r[_ .:-]?(?:fore[_ .:-]?arm|lower[_ .:-]?arm)/i,
      /(?:fore[_ .:-]?arm|lower[_ .:-]?arm)[_ .:-]?r(?![a-z])/i,
    ],
    rightArm,
    /hand|finger|wrist/i
  );

  if (!leftUpLeg && !rightUpLeg && !leftArm && !rightArm) return null;

  // Snapshot transforms in obj's local rest frame (BEFORE any AnimationMixer overwrites them!)
  obj.updateMatrixWorld(true);
  const objWorldQuat = new THREE.Quaternion();
  obj.getWorldQuaternion(objWorldQuat);
  const objInvWorldQuat = objWorldQuat.clone().invert();
  const objInvWorldMat = obj.matrixWorld.clone().invert();

  const restQuats = new Map<THREE.Object3D, THREE.Quaternion>();
  const allBoneRestQuats = new Map<THREE.Object3D, THREE.Quaternion>();
  const parentWorldQuats = new Map<THREE.Object3D, THREE.Quaternion>();
  const parentInvWorldQuats = new Map<THREE.Object3D, THREE.Quaternion>();

  const allParts = [
    hips,
    spine,
    head,
    leftUpLeg,
    rightUpLeg,
    leftLeg,
    rightLeg,
    leftShoulder,
    rightShoulder,
    leftArm,
    rightArm,
    leftForeArm,
    rightForeArm,
  ];

  // Record rest pose of EVERY bone so standing idle resets the whole skeleton cleanly (no stuck mid-stride pose!)
  for (const b of pool) {
    allBoneRestQuats.set(b, b.quaternion.clone());
  }

  for (const part of allParts) {
    if (!part) continue;
    restQuats.set(part, part.quaternion.clone());
    allBoneRestQuats.set(part, part.quaternion.clone());
    const pWorld = new THREE.Quaternion();
    if (part.parent) {
      part.parent.getWorldQuaternion(pWorld);
      pWorld.premultiply(objInvWorldQuat);
    }
    parentWorldQuats.set(part, pWorld);
    parentInvWorldQuats.set(part, pWorld.clone().invert());
  }

  // Auto-detect T-pose / A-pose downward arm drop angle from actual geometry/child vectors!
  const measureArmDropZ = (
    arm: THREE.Object3D | undefined,
    foreArm: THREE.Object3D | undefined,
    fallbackSign: number
  ): number => {
    if (!arm) return 0;
    const armPos = new THREE.Vector3();
    arm.getWorldPosition(armPos).applyMatrix4(objInvWorldMat);

    const tipPos = new THREE.Vector3();
    let hasTip = false;
    if (foreArm) {
      foreArm.getWorldPosition(tipPos).applyMatrix4(objInvWorldMat);
      hasTip = true;
    } else if (arm.children.length > 0) {
      let bestDist = 0;
      const cand = new THREE.Vector3();
      for (const ch of arm.children) {
        ch.getWorldPosition(cand).applyMatrix4(objInvWorldMat);
        const d = cand.distanceTo(armPos);
        if (d > bestDist) {
          bestDist = d;
          tipPos.copy(cand);
          hasTip = true;
        }
      }
    }
    if (!hasTip) return 0;

    const dir = tipPos.sub(armPos);
    if (dir.lengthSq() < 1e-5) return 0;
    const horiz = Math.abs(dir.x);
    const down = -dir.y;
    const angleFromDown = Math.atan2(horiz, down);
    if (angleFromDown <= 0.34) return 0;

    const dropAmount = Math.max(0, Math.min(1.42, angleFromDown - 0.18));
    const sideSign = Math.abs(armPos.x) > 0.01 ? Math.sign(armPos.x) : fallbackSign;
    return -sideSign * dropAmount;
  };

  const leftArmDropZ = measureArmDropZ(leftArm, leftForeArm, 1);
  const rightArmDropZ = measureArmDropZ(rightArm, rightForeArm, -1);

  return {
    hips,
    spine,
    head,
    leftUpLeg,
    rightUpLeg,
    leftLeg,
    rightLeg,
    leftShoulder,
    rightShoulder,
    leftArm,
    rightArm,
    leftForeArm,
    rightForeArm,
    restQuats,
    allBoneRestQuats,
    parentWorldQuats,
    parentInvWorldQuats,
    leftArmDropZ,
    rightArmDropZ,
    restHipsY: hips ? hips.position.y : 0,
    restHipsPos: hips ? hips.position.clone() : new THREE.Vector3(),
    source: obj.userData?.autoSkinned ? 'autoskin' : useBones ? 'skeleton' : 'pivots',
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
  targetHeight = 1.2,
  autoRigCharacter = false
): Promise<LoadedAsset> {
  const ext = filenameHint.split('.').pop()?.toLowerCase() ?? 'glb';

  let wrapper: THREE.Group;
  let height: number;
  let animations: THREE.AnimationClip[] = [];

  if (ext === 'fbx') {
    const obj = await fbxLoader.loadAsync(url);
    animations = obj.animations ? [...obj.animations] : [];
    const prep = prepareMesh(obj, targetHeight);
    wrapper = prep.wrapper;
    height = prep.height;
  } else if (ext === 'obj') {
    const obj = await objLoader.loadAsync(url);
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (!m.material) {
          m.material = new THREE.MeshStandardMaterial({ color: 0xd9a848, roughness: 0.55 });
        }
      }
    });
    const prep = prepareMesh(obj, targetHeight);
    wrapper = prep.wrapper;
    height = prep.height;
  } else {
    const gltf = await gltfLoader.loadAsync(url);
    animations = gltf.animations ? [...gltf.animations] : [];
    const prep = prepareMesh(gltf.scene, targetHeight);
    wrapper = prep.wrapper;
    height = prep.height;
  }

  let autoSkinned = false;
  if (autoRigCharacter && animations.length === 0 && !detectHumanoidRig(wrapper)) {
    autoSkinned = autoSkinStaticHumanoid(wrapper, height);
  }

  return { scene: wrapper, animations, name: filenameHint, height, autoSkinned };
}

export async function loadModelFromFile(
  file: File,
  targetHeight = 1.2,
  autoRigCharacter = false
): Promise<LoadedAsset> {
  const blobUrl = URL.createObjectURL(file);
  try {
    return await loadModelFromUrl(blobUrl, file.name, targetHeight, autoRigCharacter);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function cloneLoadedAsset(asset: LoadedAsset): THREE.Object3D {
  const cloned = SkeletonUtils.clone(asset.scene);
  if (asset.autoSkinned) {
    cloned.userData.autoSkinned = true;
  }
  return cloned;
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

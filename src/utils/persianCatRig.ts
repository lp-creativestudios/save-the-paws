import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CatChoreographyState } from './catBehavior';

export const BONE_INDEX = {
  PELVIS: 0,
  SPINE: 1,
  NECK: 2,
  HEAD: 3,
  TAIL_BASE: 4,
  TAIL_MID: 5,
  SHOULDER_L: 6,
  ELBOW_L: 7,
  PAW_L: 8,
  SHOULDER_R: 9,
  ELBOW_R: 10,
  PAW_R: 11,
  HIP_L: 12,
  HOCK_L: 13,
  HIND_PAW_L: 14,
  HIP_R: 15,
  HOCK_R: 16,
  HIND_PAW_R: 17,
} as const;

export interface PersianCatRig {
  group: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  bones: THREE.Bone[];
  baseBonePos: THREE.Vector3[];
  tongue: THREE.Mesh;
  headBone: THREE.Bone;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

// Empirically calibrated from Persian.glb vertex/paw symmetry (-31° aligns body & 4 paws dead straight along +Z)
const ALIGN_YAW_RAD = (-31 * Math.PI) / 180;
// Un-twists the sculpted left-turned head (-67° around cervical axis) so cranium, ears, eyes & nose look straight +Z at bind pose
const HEAD_STRAIGHTEN_YAW = (-67 * Math.PI) / 180;

interface BoneCapsule {
  boneIndex: number;
  a: [number, number, number];
  b: [number, number, number];
  sigma: number;
  mask?: 'torso' | 'leftFront' | 'rightFront' | 'leftBack' | 'rightBack' | 'tail' | 'neck' | 'head';
}

// 18-bone anatomical capsule segments calibrated to straightened (-31° / -67°) Persian.glb coordinates
const BONE_CAPSULES: BoneCapsule[] = [
  {
    boneIndex: BONE_INDEX.PELVIS,
    a: [-0.01, 0.35, -0.32],
    b: [-0.01, 0.37, -0.02],
    sigma: 0.23,
    mask: 'torso',
  },
  {
    boneIndex: BONE_INDEX.SPINE,
    a: [-0.02, 0.38, -0.02],
    b: [-0.02, 0.44, 0.34],
    sigma: 0.23,
    mask: 'torso',
  },
  {
    boneIndex: BONE_INDEX.NECK,
    a: [-0.02, 0.48, 0.31],
    b: [-0.02, 0.64, 0.44],
    sigma: 0.22,
    mask: 'neck',
  },
  {
    boneIndex: BONE_INDEX.HEAD,
    a: [-0.02, 0.65, 0.45],
    b: [-0.02, 0.87, 0.56],
    sigma: 0.25,
    mask: 'head',
  },
  {
    boneIndex: BONE_INDEX.TAIL_BASE,
    a: [0.0, 0.44, -0.34],
    b: [0.0, 0.64, -0.45],
    sigma: 0.18,
    mask: 'tail',
  },
  {
    boneIndex: BONE_INDEX.TAIL_MID,
    a: [0.0, 0.64, -0.45],
    b: [0.01, 0.86, -0.5],
    sigma: 0.21,
    mask: 'tail',
  },

  // Front-Left 3-joint animal leg (Shoulder -> Elbow -> Paw)
  {
    boneIndex: BONE_INDEX.SHOULDER_L,
    a: [0.15, 0.35, 0.35],
    b: [0.11, 0.2, 0.34],
    sigma: 0.145,
    mask: 'leftFront',
  },
  {
    boneIndex: BONE_INDEX.ELBOW_L,
    a: [0.11, 0.2, 0.34],
    b: [0.09, 0.1, 0.4],
    sigma: 0.145,
    mask: 'leftFront',
  },
  {
    boneIndex: BONE_INDEX.PAW_L,
    a: [0.09, 0.1, 0.4],
    b: [0.09, 0.03, 0.44],
    sigma: 0.13,
    mask: 'leftFront',
  },

  // Front-Right 3-joint animal leg (Shoulder -> Elbow -> Paw)
  {
    boneIndex: BONE_INDEX.SHOULDER_R,
    a: [-0.2, 0.35, 0.38],
    b: [-0.15, 0.2, 0.36],
    sigma: 0.145,
    mask: 'rightFront',
  },
  {
    boneIndex: BONE_INDEX.ELBOW_R,
    a: [-0.15, 0.2, 0.36],
    b: [-0.14, 0.1, 0.43],
    sigma: 0.145,
    mask: 'rightFront',
  },
  {
    boneIndex: BONE_INDEX.PAW_R,
    a: [-0.14, 0.1, 0.43],
    b: [-0.14, 0.03, 0.49],
    sigma: 0.13,
    mask: 'rightFront',
  },

  // Back-Left 3-joint digitigrade hind limb (Hip -> Hock -> HindPaw)
  {
    boneIndex: BONE_INDEX.HIP_L,
    a: [0.2, 0.34, -0.18],
    b: [0.18, 0.18, -0.16],
    sigma: 0.155,
    mask: 'leftBack',
  },
  {
    boneIndex: BONE_INDEX.HOCK_L,
    a: [0.18, 0.18, -0.16],
    b: [0.21, 0.09, -0.18],
    sigma: 0.145,
    mask: 'leftBack',
  },
  {
    boneIndex: BONE_INDEX.HIND_PAW_L,
    a: [0.21, 0.09, -0.18],
    b: [0.23, 0.03, -0.2],
    sigma: 0.13,
    mask: 'leftBack',
  },

  // Back-Right 3-joint digitigrade hind limb (Hip -> Hock -> HindPaw)
  {
    boneIndex: BONE_INDEX.HIP_R,
    a: [-0.21, 0.34, -0.18],
    b: [-0.17, 0.18, -0.16],
    sigma: 0.155,
    mask: 'rightBack',
  },
  {
    boneIndex: BONE_INDEX.HOCK_R,
    a: [-0.17, 0.18, -0.16],
    b: [-0.21, 0.09, -0.18],
    sigma: 0.145,
    mask: 'rightBack',
  },
  {
    boneIndex: BONE_INDEX.HIND_PAW_R,
    a: [-0.21, 0.09, -0.18],
    b: [-0.23, 0.03, -0.19],
    sigma: 0.13,
    mask: 'rightBack',
  },
];

function distPointToSegment(
  px: number,
  py: number,
  pz: number,
  a: [number, number, number],
  b: [number, number, number]
): number {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const vz = b[2] - a[2];
  const wx = px - a[0];
  const wy = py - a[1];
  const wz = pz - a[2];
  const lenSq = vx * vx + vy * vy + vz * vz;
  let t = lenSq > 1e-8 ? (wx * vx + wy * vy + wz * vz) / lenSq : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = wx - t * vx;
  const dy = wy - t * vy;
  const dz = wz - t * vz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Normalizes Persian.glb onto symmetrical Three.js body coordinates:
 *   +Y up (min.y = 0, height = 1.0), +Z straight forward along body spine & paws,
 *   -Z back toward tail, -X cat's right, +X cat's left.
 * Smoothly untwists the sculpted left-turned head around the cervical column (-0.015, y, 0.45)
 * above the shoulder ridge (and down the front chest beard) so the cat looks dead-straight ahead at bind pose.
 */
function normalizeCatGeometry(sourceGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = sourceGeo.clone();
  geo.rotateY(ALIGN_YAW_RAD);
  geo.computeBoundingBox();

  const box = geo.boundingBox!;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = size.y > 0.0001 ? 1.0 / size.y : 1.0;
  geo.translate(-center.x, -box.min.y, -center.z);
  geo.scale(scale, scale, scale);

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const pivX = -0.015;
  const pivZ = 0.45;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const zGate = smoothstep(0.18, 0.34, z);
    const frontChinDrop = smoothstep(0.42, 0.58, z) * 0.14;
    const yGate = smoothstep(0.56 - frontChinDrop, 0.68 - frontChinDrop, y);
    const skullFull = smoothstep(0.65, 0.72, y) * smoothstep(0.2, 0.28, z);
    const wTwist = Math.max(yGate * zGate, skullFull);

    if (wTwist > 0.0001) {
      const angle = HEAD_STRAIGHTEN_YAW * wTwist;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const dx = x - pivX;
      const dz = z - pivZ;
      pos.setXYZ(i, pivX + dx * c + dz * s, y, pivZ - dx * s + dz * c);

      if (norm) {
        const nx = norm.getX(i);
        const ny = norm.getY(i);
        const nz = norm.getZ(i);
        norm.setXYZ(i, nx * c + nz * s, ny, -nx * s + nz * c);
      }
    }
  }

  pos.needsUpdate = true;
  if (norm) norm.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  return geo;
}

/**
 * Computes C-infinity smooth Gaussian capsule-proximity skin weights across all 18 bones.
 * Zero torso/head bleed into paws; front-vs-back legs split cleanly at mid-belly (z = 0.08..0.16).
 */
function buildCatSkinAttributes(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const count = pos.count;

  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const boneScores = new Float32Array(BONE_CAPSULES.length);
  const midX = -0.02;

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Exclude chest beard / chin whiskers (z > 0.42 & y > 0.35) from front leg sockets
    const whiskerGuard = 1 - smoothstep(0.42, 0.56, z) * smoothstep(0.35, 0.46, y);
    // Below y=0.26 paws & wrists separate cleanly at chest midline; above y=0.30 shoulders/hips stay outside torso
    const upperLimbMix = smoothstep(0.2, 0.31, y);
    const leftEdge0 = midX - 0.015 + upperLimbMix * 0.045;
    const leftEdge1 = midX + 0.025 + upperLimbMix * 0.085;
    const rightEdge0 = midX + 0.015 - upperLimbMix * 0.045;
    const rightEdge1 = midX - 0.025 - upperLimbMix * 0.085;

    for (let k = 0; k < BONE_CAPSULES.length; k++) {
      const cap = BONE_CAPSULES[k];
      const d = distPointToSegment(x, y, z, cap.a, cap.b);
      let w = Math.exp(-(d * d) / (cap.sigma * cap.sigma));

      if (cap.mask === 'torso') {
        w *= smoothstep(0.18, 0.31, y);
      } else if (cap.mask === 'leftFront') {
        w *=
          smoothstep(leftEdge0, leftEdge1, x) *
          smoothstep(0.06, 0.16, z) *
          (1 - smoothstep(0.35, 0.45, y)) *
          whiskerGuard;
      } else if (cap.mask === 'rightFront') {
        w *=
          smoothstep(rightEdge0, rightEdge1, x) *
          smoothstep(0.06, 0.16, z) *
          (1 - smoothstep(0.35, 0.45, y)) *
          whiskerGuard;
      } else if (cap.mask === 'leftBack') {
        w *=
          smoothstep(leftEdge0, leftEdge1, x) *
          (1 - smoothstep(0.04, 0.14, z)) *
          (1 - smoothstep(0.35, 0.45, y));
      } else if (cap.mask === 'rightBack') {
        w *=
          smoothstep(rightEdge0, rightEdge1, x) *
          (1 - smoothstep(0.04, 0.14, z)) *
          (1 - smoothstep(0.35, 0.45, y));
      } else if (cap.mask === 'tail') {
        w *= (1 - smoothstep(-0.3, -0.18, z)) * smoothstep(0.28, 0.42, y);
      } else if (cap.mask === 'neck') {
        w *=
          smoothstep(0.42, 0.52, y) *
          (1 - smoothstep(0.64, 0.75, y)) *
          smoothstep(0.18, 0.32, z);
      } else if (cap.mask === 'head') {
        const cranium = smoothstep(0.56, 0.66, y) * smoothstep(0.18, 0.32, z);
        const muzzleAndWhiskers = smoothstep(0.38, 0.5, y) * smoothstep(0.46, 0.58, z);
        w *= Math.max(cranium, muzzleAndWhiskers);
        if (muzzleAndWhiskers > 0.35) {
          w = Math.max(w, muzzleAndWhiskers * 0.8);
        }
      }

      boneScores[k] = w;
    }

    let i0 = 0;
    let i1 = 1;
    let i2 = 2;
    let i3 = 3;
    let w0 = -1;
    let w1 = -1;
    let w2 = -1;
    let w3 = -1;

    for (let k = 0; k < boneScores.length; k++) {
      const s = boneScores[k];
      const bi = BONE_CAPSULES[k].boneIndex;
      if (s > w0) {
        w3 = w2;
        i3 = i2;
        w2 = w1;
        i2 = i1;
        w1 = w0;
        i1 = i0;
        w0 = s;
        i0 = bi;
      } else if (s > w1) {
        w3 = w2;
        i3 = i2;
        w2 = w1;
        i2 = i1;
        w1 = s;
        i1 = bi;
      } else if (s > w2) {
        w3 = w2;
        i3 = i2;
        w2 = s;
        i2 = bi;
      } else if (s > w3) {
        w3 = s;
        i3 = bi;
      }
    }

    const total = Math.max(1e-6, w0 + w1 + w2 + w3);
    const o = i * 4;
    skinIndices[o] = i0;
    skinIndices[o + 1] = i1;
    skinIndices[o + 2] = i2;
    skinIndices[o + 3] = i3;
    skinWeights[o] = w0 / total;
    skinWeights[o + 1] = w1 / total;
    skinWeights[o + 2] = w2 / total;
    skinWeights[o + 3] = w3 / total;
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

function createSkeletonBones(): {
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  baseBonePos: THREE.Vector3[];
} {
  // Spine + Cervical Neck + Head + Tail aligned to straightened (-31° / -67°) mesh
  const pelvis = new THREE.Bone();
  pelvis.name = 'pelvis';
  pelvis.position.set(-0.01, 0.35, -0.2);

  const spine = new THREE.Bone();
  spine.name = 'spine';
  spine.position.set(-0.01, 0.04, 0.35); // world (-0.02, 0.39, 0.15)
  pelvis.add(spine);

  const neck = new THREE.Bone();
  neck.name = 'neck';
  neck.position.set(0, 0.13, 0.23); // world (-0.02, 0.52, 0.38)
  spine.add(neck);

  const head = new THREE.Bone();
  head.name = 'head';
  head.position.set(0, 0.14, 0.08); // world (-0.02, 0.66, 0.46)
  neck.add(head);

  const tailBase = new THREE.Bone();
  tailBase.name = 'tailBase';
  tailBase.position.set(0.01, 0.1, -0.15); // world (0, 0.45, -0.35)
  pelvis.add(tailBase);

  const tailMid = new THREE.Bone();
  tailMid.name = 'tailMid';
  tailMid.position.set(0, 0.21, -0.11); // world (0, 0.66, -0.46)
  tailBase.add(tailMid);

  // Front-Left 3-joint animal leg
  const shoulderL = new THREE.Bone();
  shoulderL.name = 'shoulderL';
  shoulderL.position.set(0.17, -0.04, 0.2); // world (0.15, 0.35, 0.35)
  spine.add(shoulderL);

  const elbowL = new THREE.Bone();
  elbowL.name = 'elbowL';
  elbowL.position.set(-0.04, -0.15, -0.01); // world (0.11, 0.20, 0.34)
  shoulderL.add(elbowL);

  const pawL = new THREE.Bone();
  pawL.name = 'pawL';
  pawL.position.set(-0.02, -0.1, 0.06); // world (0.09, 0.10, 0.40)
  elbowL.add(pawL);

  // Front-Right 3-joint animal leg
  const shoulderR = new THREE.Bone();
  shoulderR.name = 'shoulderR';
  shoulderR.position.set(-0.18, -0.04, 0.23); // world (-0.20, 0.35, 0.38)
  spine.add(shoulderR);

  const elbowR = new THREE.Bone();
  elbowR.name = 'elbowR';
  elbowR.position.set(0.05, -0.15, -0.02); // world (-0.15, 0.20, 0.36)
  shoulderR.add(elbowR);

  const pawR = new THREE.Bone();
  pawR.name = 'pawR';
  pawR.position.set(0.01, -0.1, 0.07); // world (-0.14, 0.10, 0.43)
  elbowR.add(pawR);

  // Back-Left 3-joint digitigrade hind leg
  const hipL = new THREE.Bone();
  hipL.name = 'hipL';
  hipL.position.set(0.21, -0.01, 0.02); // world (0.20, 0.34, -0.18)
  pelvis.add(hipL);

  const hockL = new THREE.Bone();
  hockL.name = 'hockL';
  hockL.position.set(-0.02, -0.16, 0.02); // world (0.18, 0.18, -0.16)
  hipL.add(hockL);

  const hindPawL = new THREE.Bone();
  hindPawL.name = 'hindPawL';
  hindPawL.position.set(0.03, -0.09, -0.02); // world (0.21, 0.09, -0.18)
  hockL.add(hindPawL);

  // Back-Right 3-joint digitigrade hind leg
  const hipR = new THREE.Bone();
  hipR.name = 'hipR';
  hipR.position.set(-0.2, -0.01, 0.02); // world (-0.21, 0.34, -0.18)
  pelvis.add(hipR);

  const hockR = new THREE.Bone();
  hockR.name = 'hockR';
  hockR.position.set(0.04, -0.16, 0.02); // world (-0.17, 0.18, -0.16)
  hipR.add(hockR);

  const hindPawR = new THREE.Bone();
  hindPawR.name = 'hindPawR';
  hindPawR.position.set(-0.04, -0.09, -0.02); // world (-0.21, 0.09, -0.18)
  hockR.add(hindPawR);

  const bones = [
    pelvis,
    spine,
    neck,
    head,
    tailBase,
    tailMid,
    shoulderL,
    elbowL,
    pawL,
    shoulderR,
    elbowR,
    pawR,
    hipL,
    hockL,
    hindPawL,
    hipR,
    hockR,
    hindPawR,
  ];
  pelvis.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const baseBonePos = bones.map((b) => b.position.clone());

  return { bones, skeleton, baseBonePos };
}

export async function loadPersianCatRig(
  modelUrl = '/assets/models/Persian.glb'
): Promise<PersianCatRig> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(modelUrl);

  let sourceMesh: THREE.Mesh | null = null;
  gltf.scene.traverse((obj) => {
    if (!sourceMesh && obj instanceof THREE.Mesh) {
      sourceMesh = obj;
    }
  });

  if (!sourceMesh) {
    throw new Error('Persian.glb contains no mesh geometry.');
  }

  const normalizedGeo = normalizeCatGeometry((sourceMesh as THREE.Mesh).geometry);
  buildCatSkinAttributes(normalizedGeo);

  const rawMaterial = (sourceMesh as THREE.Mesh).material;
  const stdSrc = (
    Array.isArray(rawMaterial) ? rawMaterial[0] : rawMaterial
  ) as THREE.MeshStandardMaterial;

  const textures: THREE.Texture[] = [];
  if (stdSrc?.map) {
    stdSrc.map.colorSpace = THREE.SRGBColorSpace;
    textures.push(stdSrc.map);
  }

  const catMaterial = new THREE.MeshStandardMaterial({
    map: stdSrc?.map ?? null,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const { bones, skeleton, baseBonePos } = createSkeletonBones();

  const skinnedMesh = new THREE.SkinnedMesh(normalizedGeo, catMaterial);
  skinnedMesh.name = 'PersianCatSkinnedMesh';
  skinnedMesh.frustumCulled = false;
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.add(bones[BONE_INDEX.PELVIS]);
  skinnedMesh.bind(skeleton);

  // Small pink tongue aligned cleanly on midline beneath the straightened Persian nose
  const tongueGeo = new THREE.SphereGeometry(0.016, 12, 10);
  tongueGeo.scale(0.85, 0.35, 1.45);
  const tongueMat = new THREE.MeshStandardMaterial({
    color: 0xe88d9c,
    roughness: 0.65,
    metalness: 0.0,
    envMapIntensity: 0.3,
  });
  const tongue = new THREE.Mesh(tongueGeo, tongueMat);
  tongue.position.set(0, -0.07, 0.2);
  tongue.visible = false;
  bones[BONE_INDEX.HEAD].add(tongue);

  const group = new THREE.Group();
  group.add(skinnedMesh);

  return {
    group,
    skinnedMesh,
    skeleton,
    bones,
    baseBonePos,
    tongue,
    headBone: bones[BONE_INDEX.HEAD],
    disposables: {
      geometries: [normalizedGeo, tongueGeo],
      materials: [catMaterial, tongueMat],
      textures,
    },
  };
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Applies multi-joint animal kinematics across all 18 bones:
 * - True 2-bone neck/head up-to-down & side-to-side articulation (no side lock, no detached whiskers)
 * - Pure rotational 3-joint front (shoulder -> elbow -> paw) and digitigrade hind (hip -> hock -> hindPaw) legs
 */
export function applyCatPose(
  rig: PersianCatRig,
  state: CatChoreographyState,
  elapsedTime: number,
  catBodyYaw: number,
  userCameraYaw: number
): void {
  const b = rig.bones;
  const base = rig.baseBonePos;

  const pelvis = b[BONE_INDEX.PELVIS];
  const spine = b[BONE_INDEX.SPINE];
  const neck = b[BONE_INDEX.NECK];
  const head = b[BONE_INDEX.HEAD];
  const tailBase = b[BONE_INDEX.TAIL_BASE];
  const tailMid = b[BONE_INDEX.TAIL_MID];

  const shoulderL = b[BONE_INDEX.SHOULDER_L];
  const elbowL = b[BONE_INDEX.ELBOW_L];
  const pawL = b[BONE_INDEX.PAW_L];

  const shoulderR = b[BONE_INDEX.SHOULDER_R];
  const elbowR = b[BONE_INDEX.ELBOW_R];
  const pawR = b[BONE_INDEX.PAW_R];

  const hipL = b[BONE_INDEX.HIP_L];
  const hockL = b[BONE_INDEX.HOCK_L];
  const hindPawL = b[BONE_INDEX.HIND_PAW_L];

  const hipR = b[BONE_INDEX.HIP_R];
  const hockR = b[BONE_INDEX.HOCK_R];
  const hindPawR = b[BONE_INDEX.HIND_PAW_R];

  const sit = state.sitFactor;
  const lick = state.lickFactor;
  const pawTarget = state.pawTargetFactor;
  const inspect = state.inspectFactor;
  const lookUser = state.lookAtUserFactor;
  const meow = state.meowOpen;

  const isWalking =
    state.phase === 'walk_in' || state.phase === 'run_exit';
  const isRunning = state.isRunning;
  const strideGain = isRunning ? 1.24 : 1.0;
  const breath = Math.sin(elapsedTime * 2.4) * 0.015;

  // 4-beat lateral feline walk / brisk scamper phase angles (FL -> BR -> FR -> BL)
  const g = state.gaitCycle;
  const flPhase = g;
  const brPhase = g + Math.PI * 0.45;
  const frPhase = g + Math.PI;
  const blPhase = g + Math.PI * 1.45;

  const flSwing = isWalking ? Math.sin(flPhase) * strideGain : 0;
  const flLift = isWalking ? Math.max(0, Math.cos(flPhase)) * strideGain : 0;
  const frSwing = isWalking ? Math.sin(frPhase) * strideGain : 0;
  const frLift = isWalking ? Math.max(0, Math.cos(frPhase)) * strideGain : 0;
  const blSwing = isWalking ? Math.sin(blPhase) * strideGain : 0;
  const blLift = isWalking ? Math.max(0, Math.cos(blPhase)) * strideGain : 0;
  const brSwing = isWalking ? Math.sin(brPhase) * strideGain : 0;
  const brLift = isWalking ? Math.max(0, Math.cos(brPhase)) * strideGain : 0;

  // 1. Pelvis & Spine: seated rump drop onto folded haunches + walk/scamper prowl
  const walkBob = isWalking ? Math.abs(Math.sin(g * 2)) * (isRunning ? 0.032 : 0.02) : 0;
  const sitDip = -0.075 * sit;
  pelvis.position.set(
    base[BONE_INDEX.PELVIS].x,
    base[BONE_INDEX.PELVIS].y + sitDip + walkBob,
    base[BONE_INDEX.PELVIS].z
  );
  pelvis.rotation.set(
    -0.4 * sit + (isWalking ? Math.sin(g * 2) * (isRunning ? 0.06 : 0.03) : 0),
    0,
    isWalking ? -Math.sin(g) * 0.045 : 0
  );

  spine.rotation.set(
    0.1 * sit + 0.08 * inspect + (isRunning ? 0.08 : 0) - 0.14 * pawTarget + breath,
    isWalking ? Math.sin(g) * 0.06 : 0,
    isWalking ? Math.sin(g) * 0.055 : 0
  );

  // 2. Digitigrade Hind Legs (Hip -> Hock -> HindPaw):
  const sitHipX = -0.44 * sit;
  const sitHockX = 0.92 * sit;
  const sitHindPawX = -0.24 * sit;

  hipL.rotation.set(sitHipX - blSwing * 0.42, 0, 0.08 * sit);
  hockL.rotation.set(sitHockX + blLift * 0.62 + blSwing * 0.14, 0, 0);
  hindPawL.rotation.set(sitHindPawX + blLift * 0.42, 0, 0);

  hipR.rotation.set(sitHipX - brSwing * 0.42, 0, -0.08 * sit);
  hockR.rotation.set(sitHockX + brLift * 0.62 + brSwing * 0.14, 0, 0);
  hindPawR.rotation.set(sitHindPawX + brLift * 0.42, 0, 0);

  // 3. Front-Left 3-Joint Leg (Shoulder -> Elbow -> Paw):
  shoulderL.rotation.set(0.28 * sit - flSwing * 0.44, 0, -0.03 * sit);
  elbowL.rotation.set(-0.08 * sit + flLift * 0.68, 0, 0);
  pawL.rotation.set(0.1 * sit + flLift * 0.48, 0, 0);

  // 4. Front-Right 3-Joint Leg (Shoulder -> Elbow -> Paw — planted when sitting, crisp stride when walking/running):
  const lickWave = Math.sin(elapsedTime * 5.6);

  const walkShR_X = 0.26 * sit - frSwing * 0.44;
  const walkElbR_X = -0.08 * sit + frLift * 0.68;
  const walkPawR_X = 0.1 * sit + frLift * 0.48;

  const lickShR_X = -1.28 + lickWave * 0.09;
  const lickShR_Y = 0.14;
  const lickShR_Z = 0.28;
  const lickElbR_X = -0.86 + lickWave * 0.14;
  const lickElbR_Y = 0.08;
  const lickPawR_X = -0.22 + lickWave * 0.24;

  shoulderR.position.copy(base[BONE_INDEX.SHOULDER_R]);
  shoulderR.rotation.set(
    lick * lickShR_X + (1 - lick) * walkShR_X,
    lick * lickShR_Y,
    lick * lickShR_Z
  );
  elbowR.rotation.set(
    lick * lickElbR_X + (1 - lick) * walkElbR_X,
    lick * lickElbR_Y,
    0
  );
  pawR.rotation.set(lick * lickPawR_X + (1 - lick) * walkPawR_X, 0, 0);

  // 5. Symmetrical 2-Bone Animal Neck & Head (True Up-to-Down Pitch & Side-to-Side Yaw):
  const userTargetDelta = shortestAngleDiff(catBodyYaw, userCameraYaw);
  const clampedLookYaw = THREE.MathUtils.clamp(userTargetDelta, -1.25, 1.25);

  const sitGlanceSide = state.phase === 'sitting' ? Math.sin(elapsedTime * 1.45) * 0.22 : 0;
  const sitNodPitch = state.phase === 'sitting' ? Math.sin(elapsedTime * 1.9) * 0.07 : 0;
  const walkGlanceSide = isWalking && !isRunning ? Math.sin(elapsedTime * 2.6) * 0.28 : 0;
  const walkHeadBob = isWalking ? Math.sin(g * 2) * (isRunning ? 0.16 : 0.12) : 0;
  const startlePitch = state.phase === 'startle_meow' ? -0.28 * meow : -0.18 * meow;

  const targetNeckYaw =
    (walkGlanceSide + sitGlanceSide) * 0.45 +
    clampedLookYaw * (lookUser * 0.42 + meow * 0.35);

  const targetHeadYaw =
    (walkGlanceSide + sitGlanceSide) * 0.55 +
    clampedLookYaw * (lookUser * 0.58 + meow * 0.45);

  const targetNeckPitch =
    (startlePitch + walkHeadBob + sitNodPitch) * 0.45;

  const targetHeadPitch =
    (startlePitch + walkHeadBob + sitNodPitch) * 0.55;

  const headRoll = meow * 0.09 + (state.phase === 'sitting' ? Math.sin(elapsedTime * 1.1) * 0.05 : 0);

  neck.rotation.set(targetNeckPitch, targetNeckYaw, headRoll * 0.35);
  head.rotation.set(targetHeadPitch, targetHeadYaw, headRoll * 0.65);

  rig.tongue.visible = false;

  // 6. Fluid 2-bone S-Curve Tail Sway (low & swept back when scampering away)
  const swayFreq = isRunning ? 6.2 : isWalking ? 3.4 : 1.9;
  const swayAmp = isRunning ? 0.24 : isWalking ? 0.18 : 0.13;
  tailBase.rotation.set(
    -0.22 * sit + (isRunning ? 0.22 : 0) + 0.06 * Math.sin(elapsedTime * swayFreq),
    Math.sin(elapsedTime * swayFreq) * swayAmp,
    Math.sin(elapsedTime * swayFreq) * swayAmp * 0.35
  );
  tailMid.rotation.set(
    0.05 * Math.cos(elapsedTime * swayFreq),
    Math.sin(elapsedTime * swayFreq - 0.85) * (swayAmp * 1.45),
    Math.sin(elapsedTime * swayFreq - 0.85) * (swayAmp * 0.5)
  );
}

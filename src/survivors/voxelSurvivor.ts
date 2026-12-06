import * as THREE from 'three';
import {
  buildVoxelGeometry,
  voxelBox as box,
  voxelDel as del,
  voxelPut as put,
  type VoxelMap,
} from './voxelMeshBuilder';

export const SURVIVOR_COLORS = {
  skin: 0xe2b38f,
  skinD: 0xc99673,
  lip: 0xb86f65,
  hair: 0x24170f,
  hairHi: 0x4a3326,
  eye: 0x16110f,
  ear: 0xd4a280,
  cap: 0xd9d7d0,
  capD: 0xa5a39c,
  shirt: 0x2a3470,
  shirtD: 0x1d2552,
  sleeve: 0xb7babf,
  sleeveD: 0x8b8f95,
  glove: 0x1e1e22,
  belt: 0x25211e,
  metal: 0x9a9da3,
  pouch: 0x6a3f9a,
  holster: 0x2f2b27,
  pants: 0xa79978,
  pantsD: 0x8a7d5f,
  boot: 0x4a3426,
  sole: 0x1c1612,
  lace: 0xe8e0cc,
  pack: 0xb4552a,
  packD: 0x8a3f1d,
  olive: 0x6b6a45,
  gun: 0x2a2c30,
  gunD: 0x141518,
} as const;

export const SURVIVOR_VOXEL_SCALE = 0.275;

export type SurvivorMode = 'walk' | 'idle' | 'aim';

export interface SurvivorRig {
  root: THREE.Group;
  update: (dt: number, mode: SurvivorMode, aimPitch?: number, recoil?: number) => void;
  dispose: () => void;
}

/**
 * Builds the procedural articulated voxel survivor rig.
 * Default voxel size `S = 0.05` yields a ~1.9 m character; pass `SURVIVOR_VOXEL_SCALE`
 * to match the Grove Survivors world diorama scale.
 */
export function buildSurvivor(S = 0.05): SurvivorRig {
  const C = SURVIVOR_COLORS;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const geometries: THREE.BufferGeometry[] = [];

  const mk = (m: VoxelMap, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group => {
    const grp = new THREE.Group();
    grp.position.set(x * S, y * S, z * S);
    const geo = buildVoxelGeometry(m, S, 0.07);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);
    parent.add(grp);
    return grp;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Legs: thigh (hip pivot) + shin/boot (knee pivot)
  const leg = (side: number) => {
    const x0 = side < 0 ? -4 : 0;
    const ox = side < 0 ? -4 : 3;
    const th: VoxelMap = new Map();
    box(th, x0, -8, -2, 4, 8, 5, C.pants);
    box(th, ox, -6, -1, 1, 3, 3, C.pantsD); // cargo pocket
    box(th, x0, -8, 2, 4, 1, 1, C.pantsD); // knee pad

    const sh: VoxelMap = new Map();
    box(sh, x0, -4, -2, 4, 4, 4, C.pants);
    box(sh, x0, -4, -2, 4, 1, 4, C.pantsD);
    box(sh, x0, -8, -2, 4, 4, 4, C.boot);
    box(sh, x0, -8, 2, 4, 2, 2, C.boot); // boot + toe
    box(sh, x0, -8, -2, 4, 1, 6, C.sole);
    box(sh, x0 + 1, -7, 2, 2, 1, 1, C.lace);
    box(sh, x0 + 1, -5, 1, 2, 1, 1, C.lace);

    const t = mk(th, body, 0, 16, 0);
    const s = mk(sh, t, 0, -8, 0);
    return { t, s };
  };
  const legL = leg(-1);
  const legR = leg(1);

  // Torso + backpack
  const tm: VoxelMap = new Map();
  box(tm, -4, 0, -2, 8, 12, 5, C.shirt);
  box(tm, -4, 0, -2, 8, 1, 5, C.belt);
  box(tm, -1, 0, 2, 2, 1, 1, C.metal);
  box(tm, -4, 1, -2, 8, 1, 5, C.shirtD); // hem
  box(tm, -2, 12, -1, 4, 1, 3, C.skin);
  box(tm, -2, 11, -2, 4, 1, 5, C.shirtD);
  box(tm, -1, 11, 2, 2, 1, 1, C.skin); // neck + collar
  box(tm, -5, 0, 0, 1, 4, 3, C.pouch);
  box(tm, 4, 0, 0, 1, 5, 3, C.holster);
  put(tm, 4, 5, 1, C.gun); // pouch + holster
  box(tm, -3, 3, 2, 2, 8, 1, C.olive);
  box(tm, 1, 3, 2, 2, 8, 1, C.olive); // straps
  box(tm, -3, 11, -2, 2, 1, 5, C.olive);
  box(tm, 1, 11, -2, 2, 1, 5, C.olive);
  box(tm, -1, 8, 2, 2, 1, 1, C.olive);
  put(tm, -1, 8, 3, C.metal);
  put(tm, 0, 8, 3, C.metal);
  box(tm, -3, 1, -6, 6, 8, 4, C.pack);
  box(tm, -3, 8, -6, 6, 1, 4, C.olive); // backpack + flap
  box(tm, -2, 2, -7, 4, 4, 1, C.packD);
  box(tm, -2, 4, -7, 4, 1, 1, C.olive); // pocket + cord
  box(tm, -4, 9, -6, 8, 3, 3, C.packD);
  box(tm, -4, 9, -6, 1, 3, 3, C.olive);
  box(tm, 3, 9, -6, 1, 3, 3, C.olive);
  box(tm, -2, 9, -6, 1, 3, 3, C.olive);
  box(tm, 1, 9, -6, 1, 3, 3, C.olive); // bedroll straps
  const torso = mk(tm, body, 0, 16, 0);

  // Arms (shoulder pivot)
  const arm = (side: number) => {
    const x0 = side < 0 ? -3 : 1;
    const m: VoxelMap = new Map();
    box(m, x0, -3, -1, 3, 4, 3, C.shirt);
    box(m, x0, -3, -1, 3, 1, 3, C.shirtD); // short sleeve
    box(m, x0, -9, -1, 3, 6, 3, C.sleeve);
    box(m, x0, -9, -1, 3, 1, 3, C.sleeveD); // long sleeve + cuff
    box(m, x0, -6, -1, 3, 1, 1, C.sleeveD); // elbow crease
    box(m, x0, -11, -1, 3, 2, 3, C.glove);
    put(m, x0 + 1, -10, 2, C.glove); // glove + thumb
    if (side > 0) {
      box(m, 2, -16, 0, 1, 5, 2, C.gun);
      box(m, 2, -16, 0, 1, 1, 2, C.gunD); // pistol
    }
    return mk(m, body, side < 0 ? -4 : 4, 27, 0);
  };
  const armL = arm(-1);
  const armR = arm(1);

  // Head + cap
  const h: VoxelMap = new Map();
  box(h, -3, 0, -3, 6, 7, 7, C.skin);
  for (let z = -3; z <= 3; z++) {
    del(h, -3, 0, z);
    del(h, 2, 0, z); // narrower chin
  }
  box(h, -2, 0, -3, 4, 3, 1, C.hair);
  box(h, -3, 1, -3, 6, 6, 1, C.hair); // nape
  box(h, -3, 3, -2, 1, 2, 4, C.hair);
  box(h, 2, 3, -2, 1, 2, 4, C.hair); // side hair
  box(h, -4, 2, 0, 1, 2, 2, C.ear);
  box(h, 3, 2, 0, 1, 2, 2, C.ear); // ears
  put(h, -2, 3, 3, C.eye);
  put(h, 1, 3, 3, C.eye); // eyes
  box(h, -3, 4, 3, 3, 1, 1, C.hair);
  box(h, 0, 4, 3, 3, 1, 1, C.hair); // eyebrows
  box(h, -1, 2, 3, 2, 1, 1, C.skinD);
  box(h, -1, 1, 3, 2, 1, 1, C.lip); // nose + mouth
  box(h, -3, 5, -3, 6, 2, 7, C.cap);
  box(h, -2, 7, -2, 4, 1, 5, C.cap);
  box(h, -3, 5, -3, 6, 1, 1, C.capD); // cap
  box(h, -1, 5, -3, 2, 1, 1, C.metal); // adjustment buckle
  box(h, -3, 5, 4, 6, 1, 3, C.capD);
  box(h, -2, 5, 7, 4, 1, 1, C.capD); // visor
  const head = mk(h, body, 0, 29, 0);

  // Ponytail
  const p: VoxelMap = new Map();
  box(p, -1, -1, -1, 2, 1, 2, C.pouch);
  box(p, -1, -6, -1, 2, 5, 2, C.hair);
  put(p, 0, -3, 0, C.hairHi);
  put(p, -1, -5, -1, C.hairHi);
  const tail = mk(p, head, 0, 5, -4);

  let phase = 0;
  let idleTime = 0;

  function update(dt: number, mode: SurvivorMode, aimPitch = 0, recoil = 0): void {
    const walk = mode === 'walk';
    const aim = mode === 'aim';
    if (walk) phase += dt * 8;
    idleTime += dt;

    const s = walk ? Math.sin(phase) : 0;
    const c = walk ? Math.cos(phase) : 0;
    legL.t.rotation.x = -s * 0.65;
    legR.t.rotation.x = s * 0.65;
    legL.s.rotation.x = Math.max(0, c) * 0.9;
    legR.s.rotation.x = Math.max(0, -c) * 0.9;

    body.position.y =
      (walk ? Math.abs(c) * 0.8 - 0.4 : Math.sin(idleTime * (1000 / 700)) * 0.16) * S;
    torso.rotation.y = aim ? 0.25 : s * 0.1;
    head.rotation.y = aim ? -0.25 : walk ? -s * 0.05 : Math.sin(idleTime * (1000 / 1800)) * 0.25;
    head.rotation.x = -aimPitch * 0.45;
    tail.rotation.x = walk
      ? 0.15 + Math.abs(s) * 0.35
      : 0.08 + Math.sin(idleTime * (1000 / 900)) * 0.04;

    if (aim) {
      armR.rotation.set(-1.5 - aimPitch * 0.85 - recoil * 0.35, 0.05, 0);
      armL.rotation.set(-1.4 - aimPitch * 0.85 - recoil * 0.2, -0.4, 0);
    } else if (walk) {
      armR.rotation.set(-1.25 - aimPitch * 0.6 - recoil * 0.35 - s * 0.05, 0.04, 0);
      armL.rotation.set(-0.95 - aimPitch * 0.4 + s * 0.2, -0.25, 0);
    } else {
      armR.rotation.set(-0.55, 0, 0);
      armL.rotation.set(0.04, 0, 0);
    }
  }

  function dispose(): void {
    for (const geo of geometries) {
      geo.dispose();
    }
    mat.dispose();
  }

  return { root, update, dispose };
}

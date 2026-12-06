import * as THREE from 'three';
import type { VoxelCityLayout } from './voxelCity';

export type AddBoxFn = (
  parent: THREE.Object3D,
  x: number,
  yHeight: number,
  z: number,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  castShadow?: boolean,
  receiveShadow?: boolean
) => THREE.Mesh;

export type GetMatFn = (
  color: number,
  emissive?: number,
  emissiveIntensity?: number
) => THREE.MeshLambertMaterial;

export interface FootprintRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class PlacementRegistry {
  private rects: FootprintRect[] = [];

  public register(x: number, z: number, halfW: number, halfD: number): void {
    this.rects.push({
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD,
    });
  }

  public canPlace(x: number, z: number, halfW: number, halfD: number, margin = 1.5): boolean {
    const minX = x - halfW - margin;
    const maxX = x + halfW + margin;
    const minZ = z - halfD - margin;
    const maxZ = z + halfD + margin;

    for (let i = 0; i < this.rects.length; i++) {
      const r = this.rects[i];
      if (minX < r.maxX && maxX > r.minX && minZ < r.maxZ && maxZ > r.minZ) {
        return false;
      }
    }
    return true;
  }

  public tryPlace(x: number, z: number, halfW: number, halfD: number, margin = 1.5): boolean {
    if (!this.canPlace(x, z, halfW, halfD, margin)) return false;
    this.register(x, z, halfW, halfD);
    return true;
  }
}

export function buildJapaneseRoadsAndMarkings(
  rootGroup: THREE.Group,
  layout: VoxelCityLayout,
  addBox: AddBoxFn,
  getMat: GetMatFn
): void {
  const S = layout.halfSize * 2;
  if (!layout.plan) return;
  const { avenuesX, avenuesZ, alleys } = layout.plan;

  const stripeMat = getMat(0xcfd8e6);
  const yellowLineMat = getMat(0xe8ad38);
  const redMarkMat = getMat(0xb83535);
  const manholeMat = getMat(0x3b4252);
  const grateMat = getMat(0x282e3b);

  // Wet rainy Tokyo asphalt catches streetlamp & neon specular reflections
  const wetAsphaltMat = new THREE.MeshStandardMaterial({
    color: 0x151923,
    roughness: 0.24,
    metalness: 0.34,
  });
  const wetAlleyMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f2b,
    roughness: 0.28,
    metalness: 0.28,
  });

  // Main N-S and E-W Avenues (staggered Y heights avoid Z-fighting)
  for (const ax of avenuesX) {
    addBox(rootGroup, ax.pos, -0.5, 0, ax.width, 0.64, S - 16, wetAsphaltMat, false, true);
    const lineMat = ax.isPrimary ? yellowLineMat : stripeMat;
    for (let z = -layout.halfSize + 40; z <= layout.halfSize - 40; z += 26) {
      const nearInter = avenuesZ.some((az) => Math.abs(z - az.pos) < (az.width + ax.width) * 0.44);
      if (!nearInter && Math.abs(z - layout.railY) > 32) {
        if (ax.isPrimary) {
          addBox(rootGroup, ax.pos - 1.5, 0.34, z, 1.1, 0.18, 18, lineMat, false, true);
          addBox(rootGroup, ax.pos + 1.5, 0.34, z, 1.1, 0.18, 18, lineMat, false, true);
        } else {
          addBox(rootGroup, ax.pos, 0.34, z, 1.5, 0.18, 11, lineMat, false, true);
        }
      }
    }
  }

  for (const az of avenuesZ) {
    addBox(rootGroup, 0, -0.5, az.pos, S - 16, 0.7, az.width, wetAsphaltMat, false, true);
    const lineMat = az.isPrimary ? yellowLineMat : stripeMat;
    for (let x = -layout.halfSize + 40; x <= layout.halfSize - 40; x += 26) {
      const nearInter = avenuesX.some((ax) => Math.abs(x - ax.pos) < (ax.width + az.width) * 0.44);
      if (!nearInter) {
        if (az.isPrimary) {
          addBox(rootGroup, x, 0.34, az.pos - 1.5, 18, 0.18, 1.1, lineMat, false, true);
          addBox(rootGroup, x, 0.34, az.pos + 1.5, 18, 0.18, 1.1, lineMat, false, true);
        } else {
          addBox(rootGroup, x, 0.34, az.pos, 11, 0.18, 1.5, lineMat, false, true);
        }
      }
    }
  }

  // Narrow BSP-cut Yokocho Alleys & Secondary Side Streets
  for (const al of alleys) {
    const w = al.horiz ? al.length : al.width;
    const d = al.horiz ? al.width : al.length;
    addBox(rootGroup, al.cx, -0.5, al.cz, w, 0.6, d, wetAlleyMat, false, true);

    // Drainage grates & stone pavers inside alleys
    const steps = Math.max(2, Math.floor(al.length / 48));
    for (let i = 1; i < steps; i++) {
      const offset = -al.length / 2 + (al.length * i) / steps;
      const gx = al.horiz ? al.cx + offset : al.cx;
      const gz = al.horiz ? al.cz : al.cz + offset;
      addBox(rootGroup, gx, 0.16, gz, 4, 0.14, 4, grateMat, false, true);
    }
  }

  // Zebra Crosswalks, Scramble Crossing at (0,0), Stop Lines (停止線) & 止まれ Marks
  for (const ax of avenuesX) {
    for (const az of avenuesZ) {
      const offX = ax.width * 0.56;
      const offZ = az.width * 0.56;
      const halfSpanX = ax.width * 0.34;
      const halfSpanZ = az.width * 0.34;

      for (let s = -halfSpanX; s <= halfSpanX; s += 6.2) {
        addBox(rootGroup, ax.pos + s, 0.34, az.pos - offZ, 3, 0.18, 9, stripeMat, false, true);
        addBox(rootGroup, ax.pos + s, 0.34, az.pos + offZ, 3, 0.18, 9, stripeMat, false, true);
      }
      for (let s = -halfSpanZ; s <= halfSpanZ; s += 6.2) {
        addBox(rootGroup, ax.pos - offX, 0.34, az.pos + s, 9, 0.18, 3, stripeMat, false, true);
        addBox(rootGroup, ax.pos + offX, 0.34, az.pos + s, 9, 0.18, 3, stripeMat, false, true);
      }

      // Central Scramble Crossing diagonal bars right around player spawn (0, 0)
      if (ax.isPrimary && az.isPrimary) {
        for (let d = -16; d <= 16; d += 8) {
          addBox(rootGroup, ax.pos + d, 0.34, az.pos + d, 4.4, 0.18, 2.2, stripeMat, false, true);
          addBox(rootGroup, ax.pos + d, 0.34, az.pos - d, 4.4, 0.18, 2.2, stripeMat, false, true);
        }
      }

      const stopZ = az.width * 0.78;
      const stopX = ax.width * 0.78;
      addBox(rootGroup, ax.pos - ax.width * 0.22, 0.34, az.pos - stopZ, ax.width * 0.36, 0.18, 2, stripeMat, false, true);
      addBox(rootGroup, ax.pos + ax.width * 0.22, 0.34, az.pos + stopZ, ax.width * 0.36, 0.18, 2, stripeMat, false, true);
      addBox(rootGroup, ax.pos - stopX, 0.34, az.pos + az.width * 0.22, 2, 0.18, az.width * 0.36, stripeMat, false, true);
      addBox(rootGroup, ax.pos + stopX, 0.34, az.pos - az.width * 0.22, 2, 0.18, az.width * 0.36, stripeMat, false, true);

      if (!ax.isPrimary || !az.isPrimary) {
        addBox(rootGroup, ax.pos - ax.width * 0.22, 0.34, az.pos - stopZ - 6, 4.2, 0.18, 5.2, redMarkMat, false, true);
        addBox(rootGroup, ax.pos + ax.width * 0.22, 0.34, az.pos + stopZ + 6, 4.2, 0.18, 5.2, redMarkMat, false, true);
      }

      addBox(rootGroup, ax.pos - 6, 0.26, az.pos + 6, 4.4, 0.12, 4.4, manholeMat, false, true);
    }
  }
}

export function buildRailwayCorridor(
  rootGroup: THREE.Group,
  layout: VoxelCityLayout,
  registry: PlacementRegistry,
  addBox: AddBoxFn,
  getMat: GetMatFn
): { trainGroup: THREE.Group; crossingSignals: THREE.Mesh[] } {
  const S = layout.halfSize * 2;
  const railZ = layout.railY;
  const crossingSignals: THREE.Mesh[] = [];
  const yellowStripeMat = getMat(0xe8ad38);

  // Ballast bed, sleepers & steel rails
  addBox(rootGroup, 0, 0, railZ, S - 8, 1.5, 34, getMat(0x23262e), false, true);
  const sleeperMat = getMat(0x3a2e25);
  for (let x = -layout.halfSize + 12; x <= layout.halfSize - 12; x += 12) {
    addBox(rootGroup, x, 1.2, railZ, 4, 1.2, 26, sleeperMat, false, true);
  }
  const railSteelMat = getMat(0x8c97ab);
  addBox(rootGroup, 0, 2.2, railZ - 7, S - 8, 1.4, 2, railSteelMat, false, true);
  addBox(rootGroup, 0, 2.2, railZ + 7, S - 8, 1.4, 2, railSteelMat, false, true);

  // Tokyo Train Station Platform (駅) north of the tracks, clear of avenue crossings
  const platMat = getMat(0x383e4b);
  const canopyMat = getMat(0x28303d);
  const signWhiteMat = getMat(0xf4f7fc, 0xd8f0ff, 1.35);
  const jrGreenMat = getMat(0x22b56b, 0x199958, 1.1);
  const platformRanges: [number, number][] = [
    [-260, -68],
    [68, 260],
  ];
  for (const [px1, px2] of platformRanges) {
    const pw = px2 - px1;
    const pcx = (px1 + px2) / 2;
    const pcz = railZ - 26;
    registry.register(pcx, pcz, pw / 2 + 2, 10);

    addBox(rootGroup, pcx, 0.5, pcz, pw, 2.6, 16, platMat, true, true);
    // Yellow tactile safety blocks (点字ブロック) along platform edge
    addBox(rootGroup, pcx, 3.1, railZ - 19.2, pw - 4, 0.2, 2.2, yellowStripeMat, false, true);
    // Canopy pillars & commuter roof
    for (let sx = px1 + 20; sx <= px2 - 20; sx += 45) {
      addBox(rootGroup, sx, 3.1, pcz, 2.2, 16, 2.2, getMat(0x525d73), true, false);
    }
    addBox(rootGroup, pcx, 19, pcz, pw - 6, 2.2, 15, canopyMat, true, true);
    // Glowing station nameboards (駅名標)
    addBox(rootGroup, pcx - pw * 0.25, 14, railZ - 19, 18, 4.5, 1.4, signWhiteMat, false, false);
    addBox(rootGroup, pcx - pw * 0.25, 14, railZ - 18.2, 16, 1.1, 0.4, jrGreenMat, false, false);
    addBox(rootGroup, pcx + pw * 0.25, 14, railZ - 19, 18, 4.5, 1.4, signWhiteMat, false, false);
    addBox(rootGroup, pcx + pw * 0.25, 14, railZ - 18.2, 16, 1.1, 0.4, jrGreenMat, false, false);
    // Waiting bench
    addBox(rootGroup, pcx, 3.1, pcz - 3, 14, 2.4, 3.6, getMat(0x5d6b80), true, true);
  }

  // Railway Level Crossings at each vertical avenue
  const poleYellowMat = getMat(0xf2c94c);
  const poleBlackMat = getMat(0x16181f);
  const redSignalMat = new THREE.MeshLambertMaterial({
    color: 0xff2a2a,
    emissive: 0xff1e1e,
    emissiveIntensity: 1.5,
  });

  for (const ax of layout.plan.avenuesX) {
    addBox(rootGroup, ax.pos, 1.5, railZ, ax.width - 4, 1.4, 32, getMat(0x2c3240), false, true);
    addBox(rootGroup, ax.pos, 0.34, railZ - 21, ax.width - 8, 0.2, 3, yellowStripeMat, false, true);
    addBox(rootGroup, ax.pos, 0.34, railZ + 21, ax.width - 8, 0.2, 3, yellowStripeMat, false, true);

    for (const side of [-1, 1]) {
      const gx = ax.pos + side * (ax.width * 0.55);
      const gz = railZ + side * 20;
      registry.register(gx, gz, 4, 4);

      for (let h = 0; h < 20; h += 4) {
        addBox(
          rootGroup,
          gx,
          h,
          gz,
          3.5,
          4,
          3.5,
          (h / 4) % 2 === 0 ? poleYellowMat : poleBlackMat,
          true,
          true
        );
      }
      const sig = addBox(rootGroup, gx, 16, gz, 5.5, 3, 5.5, redSignalMat, false, false);
      crossingSignals.push(sig);

      for (let seg = 0; seg < 4; seg++) {
        addBox(
          rootGroup,
          gx - side * (4 + seg * 4),
          10,
          gz,
          4,
          1.8,
          1.8,
          seg % 2 === 0 ? poleYellowMat : poleBlackMat,
          true,
          false
        );
      }
    }
  }

  // Japanese Yamanote-inspired Commuter Train (metallic silver + lime green stripe)
  const trainGroup = new THREE.Group();
  const trainBodyMat = getMat(0xa5b2c4);
  const trainRoofMat = getMat(0x525d6e);
  const trainStripeMat = getMat(0x5ac847, 0x3ba629, 0.35);
  const trainWinMat = getMat(0xbef4ff, 0x7be0ff, 1.35);
  const trainHeadlightMat = getMat(0xfff5c0, 0xffe066, 1.8);

  for (const carIdx of [-1, 1]) {
    const cx = carIdx * 48;
    addBox(trainGroup, cx, 3, 0, 82, 4, 18, getMat(0x1b2029), true, true);
    addBox(trainGroup, cx, 7, 0, 86, 18, 22, trainBodyMat, true, true);
    addBox(trainGroup, cx, 12, 0, 86.6, 3, 22.6, trainStripeMat, false, false);
    for (let wx = -32; wx <= 32; wx += 13) {
      addBox(trainGroup, cx + wx, 15, 0, 8, 6, 23, trainWinMat, false, false);
    }
    addBox(trainGroup, cx, 25, 0, 82, 3, 18, trainRoofMat, true, true);
    addBox(trainGroup, cx - 18, 28, 0, 14, 3, 12, getMat(0x69778c), true, true);
    addBox(trainGroup, cx + 18, 28, 0, 14, 3, 12, getMat(0x69778c), true, true);
  }
  addBox(trainGroup, 92, 11, -6, 2, 3, 3, trainHeadlightMat, false, false);
  addBox(trainGroup, 92, 11, 6, 2, 3, 3, trainHeadlightMat, false, false);
  addBox(trainGroup, -92, 11, -6, 2, 3, 3, getMat(0xff4242, 0xff1e1e, 1.5), false, false);
  addBox(trainGroup, -92, 11, 6, 2, 3, 3, getMat(0xff4242, 0xff1e1e, 1.5), false, false);

  trainGroup.position.set(-180, 0, railZ);
  rootGroup.add(trainGroup);

  return { trainGroup, crossingSignals };
}

/**
 * Batch static box meshes attached directly to `rootGroup` by (material, shadow flags)
 * into InstancedMeshes to cut draw calls from thousands to dozens.
 */
export function batchStaticRootMeshes(
  rootGroup: THREE.Group,
  boxGeo: THREE.BoxGeometry,
  excluded: Set<THREE.Object3D>
): void {
  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    meshes: THREE.Mesh[];
  }
  const buckets = new Map<string, Bucket>();
  const children = [...rootGroup.children];
  let matSeq = 1;
  const matIds = new WeakMap<THREE.Material, number>();

  for (const child of children) {
    if (
      excluded.has(child) ||
      !(child instanceof THREE.Mesh) ||
      Array.isArray(child.material) ||
      child.geometry !== boxGeo
    ) {
      continue;
    }
    let mId = matIds.get(child.material);
    if (!mId) {
      mId = matSeq++;
      matIds.set(child.material, mId);
    }
    const key = `${mId}_${child.castShadow ? 1 : 0}_${child.receiveShadow ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: child.material,
        castShadow: child.castShadow,
        receiveShadow: child.receiveShadow,
        meshes: [],
      };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(child);
  }

  const dummy = new THREE.Object3D();
  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;
    const inst = new THREE.InstancedMesh(boxGeo, bucket.material, bucket.meshes.length);
    inst.castShadow = bucket.castShadow;
    inst.receiveShadow = bucket.receiveShadow;
    for (let i = 0; i < bucket.meshes.length; i++) {
      const m = bucket.meshes[i];
      dummy.position.copy(m.position);
      dummy.rotation.copy(m.rotation);
      dummy.scale.copy(m.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      rootGroup.remove(m);
    }
    inst.instanceMatrix.needsUpdate = true;
    rootGroup.add(inst);
  }
}

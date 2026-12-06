import * as THREE from 'three';

export type Voxel = [number, number, number, number];
export type VoxelMap = Map<string, Voxel>;

const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.84 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.74 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.55 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.92 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.68 },
] as const;

export const voxelKey = (x: number, y: number, z: number): string => `${x},${y},${z}`;

export function voxelPut(m: VoxelMap, x: number, y: number, z: number, color: number): void {
  m.set(voxelKey(x, y, z), [x, y, z, color]);
}

export function voxelDel(m: VoxelMap, x: number, y: number, z: number): void {
  m.delete(voxelKey(x, y, z));
}

export function voxelBox(
  m: VoxelMap,
  x0: number,
  y0: number,
  z0: number,
  w: number,
  h: number,
  d: number,
  color: number
): void {
  for (let x = x0; x < x0 + w; x++) {
    for (let y = y0; y < y0 + h; y++) {
      for (let z = z0; z < z0 + d; z++) {
        voxelPut(m, x, y, z, color);
      }
    }
  }
}

/** Per-vertex voxel ambient occlusion: creases and inner corners darken naturally. */
function computeVoxelAO(
  m: VoxelMap,
  x: number,
  y: number,
  z: number,
  faceNormal: readonly number[],
  corner: readonly number[]
): number {
  const ax = faceNormal[0] ? 0 : faceNormal[1] ? 1 : 2;
  const u = (ax + 1) % 3;
  const w = (ax + 2) % 3;
  const p = [x + faceNormal[0], y + faceNormal[1], z + faceNormal[2]];
  const a = p.slice();
  const b = p.slice();
  const c = p.slice();
  const su = corner[u] * 2 - 1;
  const sw = corner[w] * 2 - 1;
  a[u] += su;
  b[w] += sw;
  c[u] += su;
  c[w] += sw;
  const s1 = m.has(voxelKey(a[0], a[1], a[2]));
  const s2 = m.has(voxelKey(b[0], b[1], b[2]));
  const occ =
    s1 && s2 ? 0 : 3 - (Number(s1) + Number(s2) + Number(m.has(voxelKey(c[0], c[1], c[2]))));
  return [0.55, 0.72, 0.87, 1][occ];
}

/**
 * Builds a culled BufferGeometry with face shading, deterministic voxel grain,
 * and per-vertex ambient occlusion from a sparse VoxelMap.
 */
export function buildVoxelGeometry(
  m: VoxelMap,
  size: number,
  grainAmount = 0.07
): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const tmp = new THREE.Color();
  const grainBase = 1 - grainAmount / 2;

  m.forEach(([x, y, z, hex]) => {
    tmp.setHex(hex);
    const h = ((((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0) % 1000) / 1000;
    const j = grainBase + h * grainAmount;
    for (const f of FACES) {
      if (m.has(voxelKey(x + f.n[0], y + f.n[1], z + f.n[2]))) continue;
      const base = pos.length / 3;
      for (const v of f.c) {
        const k = f.s * j * computeVoxelAO(m, x, y, z, f.n, v);
        pos.push((x + v[0]) * size, (y + v[1]) * size, (z + v[2]) * size);
        nor.push(f.n[0], f.n[1], f.n[2]);
        col.push(tmp.r * k, tmp.g * k, tmp.b * k);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  });

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

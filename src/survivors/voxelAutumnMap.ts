import * as THREE from 'three';
import type { CityObstacle } from './types';
import type { BuildingMeshRecord, StreetLampRecord } from './voxelCity';
import { buildVoxelGeometry, voxelBox, voxelPut, type VoxelMap } from './voxelMeshBuilder';

export const AUTUMN_GRID_W = 128;
export const AUTUMN_GRID_D = 128;
export const AUTUMN_ROAD_WIDTH = 13;
export const AUTUMN_VOXEL_SIZE = 4.0;
export const AUTUMN_HALF_SIZE = (AUTUMN_GRID_W * AUTUMN_VOXEL_SIZE) / 2; // 256

const LEAF_COLORS = [0xb8321f, 0xd2461f, 0xe0652a, 0xd9a030];
const ROOF_COLORS = [0x4b5a66, 0x2f4a40, 0x5a3a30];
const WALL_COLORS = [0xd8cbb0, 0xc9c2b4, 0xb9b2a3, 0xd9d2c0];
const KEI_CAR_COLORS = [0xb9b29a, 0x6f8a62, 0xd9d6cc, 0x7a4a3a, 0x5d7c9c];
const MAPLE_COLORS = [0xb8321f, 0xd2461f, 0xe0652a, 0x9c2a22, 0xe8903a];

export function roadCenterX(z: number): number {
  return 64 + 12 * Math.sin(z * 0.035) + 5 * Math.sin(z * 0.09 + 1);
}

export function roadBaseY(z: number): number {
  return Math.floor(z * 0.085);
}

export function terrainHeightAtGrid(x: number, z: number): number {
  const e = Math.abs(x - roadCenterX(z)) - AUTUMN_ROAD_WIDTH / 2;
  const b = roadBaseY(z);
  if (e <= 0) return b;
  if (e <= 1.5) return b + 1;
  if (e <= 34) return b + 2;
  return b + 2 + 2 * Math.min(4, Math.floor((e - 34) / 9) + 1);
}

export function gridToWorldX(gx: number): number {
  return (gx - AUTUMN_GRID_W / 2) * AUTUMN_VOXEL_SIZE;
}

export function gridToWorldZ(gz: number): number {
  return (gz - AUTUMN_GRID_D / 2) * AUTUMN_VOXEL_SIZE;
}

export function getAutumnGroundY(worldX: number, worldZ: number): number {
  const gx = Math.max(
    0,
    Math.min(AUTUMN_GRID_W - 1, Math.floor(worldX / AUTUMN_VOXEL_SIZE + AUTUMN_GRID_W / 2))
  );
  const gz = Math.max(
    0,
    Math.min(AUTUMN_GRID_D - 1, Math.floor(worldZ / AUTUMN_VOXEL_SIZE + AUTUMN_GRID_D / 2))
  );
  return (terrainHeightAtGrid(gx, gz) + 1) * AUTUMN_VOXEL_SIZE;
}

export function getAutumnSpawnPoint(): { x: number; y: number } {
  return {
    x: gridToWorldX(roadCenterX(64)),
    y: 0,
  };
}

export interface AutumnMapBuildResult {
  rootGroup: THREE.Group;
  obstacles: CityObstacle[];
  buildingRecords: BuildingMeshRecord[];
  streetLamps: StreetLampRecord[];
  halfSize: number;
}

function createParkMillerRng(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483646;
  if (s <= 0) s = 11;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function addGridObstacle(
  obstacles: CityObstacle[],
  id: number,
  gx0: number,
  gz0: number,
  gw: number,
  gd: number,
  heightVoxels: number,
  kind: 'building' | 'prop'
): void {
  obstacles.push({
    id,
    minX: gridToWorldX(gx0),
    maxX: gridToWorldX(gx0 + gw),
    minY: gridToWorldZ(gz0),
    maxY: gridToWorldZ(gz0 + gd),
    height: heightVoxels * AUTUMN_VOXEL_SIZE,
    kind,
  });
}

function buildTerrainVoxels(terrainMap: VoxelMap, rnd: () => number, pick: <T>(a: T[]) => T): void {
  for (let x = 0; x < AUTUMN_GRID_W; x++) {
    for (let z = 0; z < AUTUMN_GRID_D; z++) {
      const h = terrainHeightAtGrid(x, z);
      const e = Math.abs(x - roadCenterX(z)) - AUTUMN_ROAD_WIDTH / 2;
      let top: number;
      if (e <= 0) {
        top = e > -1.2 ? 0xd4d4cf : 0x3b3e46;
        if (z >= 60 && z <= 65 && z % 2 === 0 && e < -1.2) top = 0xd4d4cf;
        if (rnd() < 0.07) top = pick(LEAF_COLORS);
      } else if (e <= 1.5) {
        top = 0x9b9b98;
      } else {
        top = e > 34 ? 0x66703f : rnd() < 0.5 ? 0x5b6a45 : 0x6f7550;
        if (
          terrainHeightAtGrid(x + 1, z) < h - 1 ||
          terrainHeightAtGrid(x - 1, z) < h - 1 ||
          terrainHeightAtGrid(x, z + 1) < h - 1 ||
          terrainHeightAtGrid(x, z - 1) < h - 1
        ) {
          top = 0x8a8984;
        } else if (rnd() < 0.05) {
          top = pick(LEAF_COLORS);
        }
      }
      for (let y = Math.max(0, h - 3); y <= h; y++) {
        voxelPut(terrainMap, x, y, z, y === h ? top : 0x74726c);
      }
    }
  }
}

export function buildAutumnNeighborhood(seed = 11): AutumnMapBuildResult {
  const S = AUTUMN_VOXEL_SIZE;
  const rnd = createParkMillerRng(seed);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];

  const terrainMap: VoxelMap = new Map();
  const obstacles: CityObstacle[] = [];
  const buildingRecords: BuildingMeshRecord[] = [];
  const streetLamps: StreetLampRecord[] = [];
  const occ: [number, number, number, number][] = [];
  let obstacleCounter = 1;

  const world = new THREE.Group();
  world.position.set((-AUTUMN_GRID_W * S) / 2, 0, (-AUTUMN_GRID_D * S) / 2);

  // 1. Winding street, sidewalks, lawns, hillside terraces & autumn leaves
  buildTerrainVoxels(terrainMap, rnd, pick);

  // 2. Japanese suburban 2-story houses + front garden walls
  for (const side of [-1, 1] as const) {
    for (let zc = 8; zc < AUTUMN_GRID_D - 14; zc += 22 + Math.floor(rnd() * 4)) {
      const dx = 10 + Math.floor(rnd() * 3);
      const w = 12 + Math.floor(rnd() * 4);
      const z0 = zc;
      let mx = -1e9;
      let mn = 1e9;
      for (let z = z0 - 2; z <= z0 + w + 2; z++) {
        const c = roadCenterX(z);
        mx = Math.max(mx, c);
        mn = Math.min(mn, c);
      }
      const x0 =
        side > 0
          ? Math.ceil(mx + AUTUMN_ROAD_WIDTH / 2 + 6)
          : Math.floor(mn - AUTUMN_ROAD_WIDTH / 2 - 6) - dx + 1;

      let hb = 0;
      for (let x = x0; x < x0 + dx; x++) {
        for (let z = z0; z < z0 + w; z++) {
          hb = Math.max(hb, terrainHeightAtGrid(x, z));
        }
      }
      for (let x = x0 - 1; x < x0 + dx + 1; x++) {
        for (let z = z0 - 1; z < z0 + w + 1; z++) {
          for (let y = terrainHeightAtGrid(x, z) + 1; y <= hb; y++) {
            voxelPut(terrainMap, x, y, z, 0x7b7a76);
          }
        }
      }

      const houseMap: VoxelMap = new Map();
      const wc = pick(WALL_COLORS);
      const rc = pick(ROOF_COLORS);
      const fx = side > 0 ? x0 : x0 + dx - 1;
      const bx = side > 0 ? x0 - 1 : x0 + dx;

      voxelBox(houseMap, x0, hb + 1, z0, dx, 4, w, wc);
      voxelBox(houseMap, x0 - 1, hb + 5, z0 - 1, dx + 2, 1, w + 2, rc);
      voxelBox(houseMap, x0, hb + 6, z0, dx, 4, w, wc);
      for (let i = 0; i < 4; i++) {
        const o = 1 - i;
        if (dx + 2 * o <= 0 || w + 2 * o <= 0) break;
        voxelBox(houseMap, x0 - o, hb + 10 + i, z0 - o, dx + 2 * o, 1, w + 2 * o, i === 3 ? 0x6b7c8a : rc);
      }
      for (const fl of [1, 6]) {
        for (let zz = z0 + 2; zz < z0 + w - 3; zz += 4) {
          voxelBox(houseMap, fx, hb + fl + 1, zz, 1, 2, 2, 0x2a3441);
          voxelPut(houseMap, fx, hb + fl, zz, 0xe8e2d2);
        }
      }
      voxelBox(houseMap, fx, hb + 1, z0 + w - 4, 1, 3, 2, 0x5b3d2a); // front door
      voxelBox(houseMap, bx, hb + 6, z0 + 1, 1, 1, w - 2, wc);
      voxelBox(houseMap, bx, hb + 7, z0 + 1, 1, 1, w - 2, 0x2c2c30); // balcony + railing
      voxelBox(houseMap, x0 + 2, hb + 7, z0 - 1, 2, 2, 1, 0xcfd0cc); // AC unit

      // Separate house mesh so isometric cutaway fades individual houses cleanly
      const houseGroup = new THREE.Group();
      const houseMat = new THREE.MeshLambertMaterial({ vertexColors: true });
      const houseMesh = new THREE.Mesh(buildVoxelGeometry(houseMap, S, 0.08), houseMat);
      houseMesh.castShadow = true;
      houseMesh.receiveShadow = true;
      houseGroup.add(houseMesh);
      world.add(houseGroup);

      buildingRecords.push({
        group: houseGroup,
        minX: gridToWorldX(x0),
        maxX: gridToWorldX(x0 + dx),
        minY: gridToWorldZ(z0),
        maxY: gridToWorldZ(z0 + w),
        height: 14 * S,
        currentOpacity: 1.0,
        materials: [houseMat],
      });
      addGridObstacle(obstacles, obstacleCounter++, x0, z0, dx, w, 14, 'building');

      // Garden low wall (muret) with gate opening at [z0 + w - 5 .. z0 + w - 3]
      const wx =
        side > 0
          ? Math.ceil(mx + AUTUMN_ROAD_WIDTH / 2 + 3)
          : Math.floor(mn - AUTUMN_ROAD_WIDTH / 2 - 3);
      for (let z = z0 - 1; z < z0 + w + 1; z++) {
        if (z >= z0 + w - 5 && z < z0 + w - 2) continue;
        for (let y = terrainHeightAtGrid(wx, z) + 1; y <= terrainHeightAtGrid(wx, z) + 2; y++) {
          voxelPut(terrainMap, wx, y, z, 0x9c9b95);
        }
      }
      addGridObstacle(obstacles, obstacleCounter++, wx, z0 - 1, 1, w - 4, 2, 'prop');
      addGridObstacle(obstacles, obstacleCounter++, wx, z0 + w - 2, 1, 3, 2, 'prop');

      occ.push([x0 - 2, z0 - 2, dx + 4, w + 4]);
    }
  }

  // 3. Autumn maples, evergreens & bushes
  const blob = (x: number, y: number, z: number, r: number, cols: number[], p: number) => {
    for (let a = -r; a <= r; a++) {
      for (let b = -r; b <= r; b++) {
        for (let c = -r; c <= r; c++) {
          if (a * a + b * b * 1.3 + c * c <= r * r && rnd() > p) {
            voxelPut(terrainMap, x + a, y + b, z + c, pick(cols));
          }
        }
      }
    }
  };
  for (let n = 0; n < 110; n++) {
    const x = 3 + Math.floor(rnd() * (AUTUMN_GRID_W - 6));
    const z = 3 + Math.floor(rnd() * (AUTUMN_GRID_D - 6));
    const e = Math.abs(x - roadCenterX(z)) - AUTUMN_ROAD_WIDTH / 2;
    if (e < 4 || occ.some((o) => x >= o[0] && x < o[0] + o[2] && z >= o[1] && z < o[1] + o[3])) {
      continue;
    }
    const y = terrainHeightAtGrid(x, z) + 1;
    const t = rnd();
    if (t < 0.62) {
      const r = 3 + Math.floor(rnd() * 2);
      voxelBox(terrainMap, x, y, z, 1, 3, 1, 0x4a3326);
      blob(x, y + 3 + r, z, r, MAPLE_COLORS, 0.12);
      addGridObstacle(obstacles, obstacleCounter++, x, z, 1, 1, 6, 'prop');
    } else if (t < 0.9) {
      voxelBox(terrainMap, x, y, z, 1, 3, 1, 0x3b2c22);
      voxelPut(terrainMap, x + 1, y + 3, z, 0x3b2c22);
      for (const [ox, oy, r] of [
        [0, 4, 4],
        [2, 6, 3],
        [-1, 8, 2],
      ]) {
        for (let a = -r; a <= r; a++) {
          for (let c = -r; c <= r; c++) {
            if (a * a + c * c <= r * r) {
              voxelPut(terrainMap, x + ox + a, y + oy, z + c, rnd() < 0.2 ? 0x58784a : 0x3f5a3a);
            }
          }
        }
      }
      addGridObstacle(obstacles, obstacleCounter++, x, z, 1, 1, 8, 'prop');
    } else {
      blob(x, y + 1, z, 2, [0xd95a26, 0xc44a20], 0.1);
    }
  }

  // 4. Utility poles & streetlamp light targets
  const poles: [number, number, number][] = [];
  for (let z = 10; z < AUTUMN_GRID_D - 8; z += 28) {
    const px = Math.round(roadCenterX(z) + AUTUMN_ROAD_WIDTH / 2 + 2);
    const y = terrainHeightAtGrid(px, z) + 1;
    voxelBox(terrainMap, px, y, z, 1, 14, 1, 0x6d6d70);
    voxelBox(terrainMap, px - 2, y + 13, z, 5, 1, 1, 0x4a4a4d);
    voxelBox(terrainMap, px + 1, y + 9, z, 2, 3, 1, 0x59604f);
    poles.push([px, y + 14, z]);
    streetLamps.push({
      x: gridToWorldX(px + 0.5),
      y: gridToWorldZ(z + 0.5),
      height: (y + 11) * S,
      color: 0xffc46b,
    });
    addGridObstacle(obstacles, obstacleCounter++, px, z, 1, 1, 14, 'prop');
  }

  // 5. Parked Kei cars
  for (const [z, side] of [
    [22, 1],
    [48, -1],
    [78, 1],
    [100, -1],
    [34, -1],
  ] as const) {
    const x0 = Math.round(roadCenterX(z + 4) + side * (AUTUMN_ROAD_WIDTH / 2 - 3)) - 2;
    const y = roadBaseY(z + 4) + 1;
    const col = pick(KEI_CAR_COLORS);
    const f = rnd() < 0.5 ? 1 : -1;
    voxelBox(terrainMap, x0, y + 1, z, 4, 2, 8, col);
    voxelBox(terrainMap, x0, y + 3, z + 1, 4, 2, 6, col);
    for (let k = 2; k <= 5; k++) {
      voxelPut(terrainMap, x0, y + 3, z + k, 0x2a3441);
      voxelPut(terrainMap, x0 + 3, y + 3, z + k, 0x2a3441);
    }
    voxelBox(terrainMap, x0 + 1, y + 3, f > 0 ? z + 7 : z + 1, 2, 2, 1, 0x2a3441);
    for (const wx of [x0, x0 + 3]) {
      for (const wz of [z + 1, z + 6]) {
        voxelBox(terrainMap, wx, y, wz, 1, 1, 2, 0x1c1c1e);
      }
    }
    addGridObstacle(obstacles, obstacleCounter++, x0, z, 4, 8, 5, 'prop');
  }

  // 6. Japanese signage: 避難所 shelter board, postboxes & circular street signs
  {
    const z = 66;
    const px = Math.round(roadCenterX(z) + AUTUMN_ROAD_WIDTH / 2 + 2);
    const y = terrainHeightAtGrid(px, z) + 1;
    voxelBox(terrainMap, px, y, z + 1, 1, 2, 1, 0x6d6d70);
    voxelBox(terrainMap, px, y, z + 6, 1, 2, 1, 0x6d6d70);
    voxelBox(terrainMap, px, y + 2, z, 1, 4, 8, 0xe0b020);
    for (let k = 1; k < 7; k += 2) voxelBox(terrainMap, px - 1, y + 3, z + k, 1, 2, 1, 0x3a2c10);
    for (let k = 0; k < 8; k++) {
      voxelBox(terrainMap, px - 1, y, z + k + 10, 1, 2, 1, k % 2 ? 0xe8e4d8 : 0xd9622b);
    }
    addGridObstacle(obstacles, obstacleCounter++, px - 1, z, 2, 18, 6, 'prop');
  }
  for (const z of [30, 90]) {
    const px = Math.round(roadCenterX(z) + AUTUMN_ROAD_WIDTH / 2 + 2);
    const y = terrainHeightAtGrid(px, z) + 1;
    voxelBox(terrainMap, px, y, z, 2, 2, 2, 0xc4301f);
    voxelPut(terrainMap, px, y + 1, z, 0x2a1a18);
    addGridObstacle(obstacles, obstacleCounter++, px, z, 2, 2, 2, 'prop');
  }
  for (const z of [16, 72]) {
    const px = Math.round(roadCenterX(z) - AUTUMN_ROAD_WIDTH / 2 - 2);
    const y = terrainHeightAtGrid(px, z) + 1;
    voxelBox(terrainMap, px, y, z, 1, 7, 1, 0x8a8a8c);
    voxelBox(terrainMap, px, y + 7, z, 1, 2, 2, 0xc4301f);
    voxelBox(terrainMap, px, y + 7, z + 1, 1, 1, 1, 0x2c5fb0);
    addGridObstacle(obstacles, obstacleCounter++, px, z, 1, 1, 9, 'prop');
  }

  // Merged terrain + props mesh with AO and subtle grain
  const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const terrainMesh = new THREE.Mesh(buildVoxelGeometry(terrainMap, S, 0.08), terrainMat);
  terrainMesh.castShadow = true;
  terrainMesh.receiveShadow = true;
  world.add(terrainMesh);

  // Sagging overhead power lines between utility poles
  const wirePositions: number[] = [];
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i];
    const b = poles[i + 1];
    for (const o of [-2, 0, 2]) {
      for (let k = 0; k < 12; k++) {
        const pt = (t: number): [number, number, number] => [
          (a[0] + (b[0] - a[0]) * t + o + 0.5) * S,
          (a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 3 + 0.5) * S,
          (a[2] + (b[2] - a[2]) * t + 0.5) * S,
        ];
        wirePositions.push(...pt(k / 12), ...pt((k + 1) / 12));
      }
    }
  }
  if (wirePositions.length > 0) {
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePositions, 3));
    const wireMat = new THREE.LineBasicMaterial({ color: 0x18181a });
    world.add(new THREE.LineSegments(wireGeo, wireMat));
  }

  const rootGroup = new THREE.Group();
  rootGroup.add(world);

  return {
    rootGroup,
    obstacles,
    buildingRecords,
    streetLamps,
    halfSize: AUTUMN_HALF_SIZE,
  };
}

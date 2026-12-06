import * as THREE from 'three';
import type { CityObstacle } from './types';
import {
  AUTUMN_HALF_SIZE,
  AUTUMN_VOXEL_SIZE,
  buildAutumnNeighborhood,
  getAutumnGroundY,
  getAutumnSpawnPoint,
} from './voxelAutumnMap';

export const DIORAMA_HALF_SIZE = AUTUMN_HALF_SIZE;
export const VOXEL_UNIT = AUTUMN_VOXEL_SIZE;

const DISTRICT_PREFIXES = [
  'Yanaka',
  'Kichijōji',
  'Kamakura',
  'Shimokita',
  'Kagurazaka',
  'Nakameguro',
  'Todoroki',
  'Jiyūgaoka',
  'Kōenji',
  'Setagaya',
];

export interface BuildingMeshRecord {
  group: THREE.Group;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  height: number;
  currentOpacity: number;
  materials: THREE.MeshLambertMaterial[];
}

export interface StreetLampRecord {
  x: number;
  y: number;
  height: number;
  color: number;
}

export interface VoxelCityLayout {
  seed: number;
  districtName: string;
  halfSize: number;
  obstacles: CityObstacle[];
  spawnPoint: { x: number; y: number };
  railY: number | null;
  streetLamps: StreetLampRecord[];
  getGroundY: (x: number, z: number) => number;
  plan?: {
    avenuesX: { pos: number; width: number; isPrimary?: boolean }[];
    avenuesZ: { pos: number; width: number; isPrimary?: boolean }[];
    alleys: { horiz: boolean; length: number; width: number; cx: number; cz: number }[];
  };
}

export interface BuiltVoxelCity {
  layout: VoxelCityLayout;
  rootGroup: THREE.Group;
  buildingRecords: BuildingMeshRecord[];
  trainGroup: THREE.Group;
  crossingSignals: THREE.Mesh[];
}

/** Deterministic PRNG (mulberry32) */
export function createSeededRandom(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Resolve circle vs AABB obstacles with smooth sliding around corners */
export function resolveObstacleCollisions(
  x: number,
  y: number,
  radius: number,
  obstacles: CityObstacle[],
  halfSize = DIORAMA_HALF_SIZE
): { x: number; y: number } {
  const margin = 16;
  let rx = Math.max(-halfSize + margin, Math.min(halfSize - margin, x));
  let ry = Math.max(-halfSize + margin, Math.min(halfSize - margin, y));

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const closestX = Math.max(obs.minX, Math.min(rx, obs.maxX));
      const closestY = Math.max(obs.minY, Math.min(ry, obs.maxY));
      const dx = rx - closestX;
      const dy = ry - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < radius * radius) {
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          rx += (dx / dist) * overlap;
          ry += (dy / dist) * overlap;
        } else {
          const leftPen = rx - obs.minX;
          const rightPen = obs.maxX - rx;
          const topPen = ry - obs.minY;
          const botPen = obs.maxY - ry;
          const minPen = Math.min(leftPen, rightPen, topPen, botPen);
          if (minPen === leftPen) rx = obs.minX - radius;
          else if (minPen === rightPen) rx = obs.maxX + radius;
          else if (minPen === topPen) ry = obs.minY - radius;
          else ry = obs.maxY + radius;
        }
      }
    }
  }
  return { x: rx, y: ry };
}

export function findNearestWalkablePoint(
  x: number,
  y: number,
  radius: number,
  layout: VoxelCityLayout
): { x: number; y: number } {
  const margin = 22;
  const cx = Math.max(-layout.halfSize + margin, Math.min(layout.halfSize - margin, x));
  const cy = Math.max(-layout.halfSize + margin, Math.min(layout.halfSize - margin, y));
  return resolveObstacleCollisions(cx, cy, radius, layout.obstacles, layout.halfSize);
}

export function generateVoxelCityLayout(
  seed = Math.floor(Math.random() * 900000) + 100000
): VoxelCityLayout {
  const rand = createSeededRandom(seed);
  const prefix = DISTRICT_PREFIXES[Math.floor(rand() * DISTRICT_PREFIXES.length)];
  const wardNum = 1 + Math.floor(rand() * 7);
  const districtName = `${prefix}-${wardNum} Chōme · Automne`;

  return {
    seed,
    districtName,
    halfSize: DIORAMA_HALF_SIZE,
    obstacles: [],
    spawnPoint: getAutumnSpawnPoint(),
    railY: null,
    streetLamps: [],
    getGroundY: getAutumnGroundY,
  };
}

export function buildVoxelCityDiorama(seed?: number): BuiltVoxelCity {
  const layout = generateVoxelCityLayout(seed);
  const built = buildAutumnNeighborhood(layout.seed);
  layout.obstacles.push(...built.obstacles);
  layout.streetLamps.push(...built.streetLamps);

  return {
    layout,
    rootGroup: built.rootGroup,
    buildingRecords: built.buildingRecords,
    trainGroup: new THREE.Group(),
    crossingSignals: [],
  };
}

export function disposeVoxelCity(city: BuiltVoxelCity | null | undefined): void {
  if (!city?.rootGroup) return;
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  city.rootGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.LineSegments;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) mat.forEach((m) => materials.add(m));
    else if (mat) materials.add(mat);
  });

  for (const geo of geometries) geo.dispose();
  for (const mat of materials) mat.dispose();
}

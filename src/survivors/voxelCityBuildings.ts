import * as THREE from 'three';
import type { CityObstacle } from './types';
import type { AddBoxFn, PlacementRegistry } from './voxelCityMarkings';
import type { BuildingMeshRecord, StreetLampRecord } from './voxelCity';

export type BuildingArchetype =
  | 'pencil'
  | 'kawara_house'
  | 'danchi'
  | 'konbini'
  | 'izakaya';

export interface BuildingBuilderContext {
  rootGroup: THREE.Group;
  addBox: AddBoxFn;
  registry: PlacementRegistry;
  obstacles: CityObstacle[];
  buildingRecords: BuildingMeshRecord[];
  streetLamps: StreetLampRecord[];
  nextObstacleId: () => number;
  rand: () => number;
}

const KANBAN_PALETTES: [number, number][] = [
  [0x3be8ff, 0x00c8ff],
  [0xff5ca8, 0xff1f85],
  [0xffcf4a, 0xff9f1a],
  [0x6eff8f, 0x26e65b],
  [0xff7052, 0xff3b1f],
];

const DARK_CONCRETE_WALLS = [0x424959, 0x4f5666, 0x363c4a, 0x5c6170, 0x303642];
const HOUSE_WALLS = [0x8c8478, 0x6e655b, 0x999082, 0x47413c, 0x7d766b];
const KAWARA_ROOFS = [0x242c3b, 0x2a3545, 0x38282b, 0x212933];

export function createTokyoBuilding(
  ctx: BuildingBuilderContext,
  bx: number,
  bz: number,
  bw: number,
  bd: number,
  archetype: BuildingArchetype
): void {
  const { rootGroup, addBox, registry, obstacles, buildingRecords, streetLamps, nextObstacleId, rand } = ctx;
  const bGroup = new THREE.Group();
  const bMaterials: THREE.MeshLambertMaterial[] = [];

  const makeBMat = (color: number, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshLambertMaterial => {
    const m = new THREE.MeshLambertMaterial({
      color,
      emissive,
      emissiveIntensity,
      transparent: false,
      opacity: 1.0,
    });
    bMaterials.push(m);
    return m;
  };

  const wallPalette = archetype === 'kawara_house' || archetype === 'izakaya' ? HOUSE_WALLS : DARK_CONCRETE_WALLS;
  const wallMat = makeBMat(wallPalette[Math.floor(rand() * wallPalette.length)]);
  const trimMat = makeBMat(0x282e3b);
  const steelMat = makeBMat(0x636e82);
  const roofMat = makeBMat(KAWARA_ROOFS[Math.floor(rand() * KAWARA_ROOFS.length)]);
  const bWarmWin = makeBMat(0xffd685, 0xffa833, 1.15);
  const bCoolWin = makeBMat(0xa8ecff, 0x4ec8ff, 1.05);
  const bDarkWin = makeBMat(0x131822);

  let totalHeight = 36;
  let extraMaxX = 0;
  let extraMaxZ = 0;

  const addRoofUtilities = (topY: number, rw: number, rd: number, tall: boolean) => {
    addBox(bGroup, bx, topY, bz, rw + 1.6, 2.2, rd + 1.6, trimMat);
    addBox(bGroup, bx, topY + 0.4, bz, Math.max(8, rw - 3), 2.0, Math.max(8, rd - 3), makeBMat(0x202530));
    // AC condensers
    addBox(bGroup, bx + rw * 0.22, topY + 2.2, bz + rd * 0.18, 4.5, 3.6, 3.8, steelMat);
    addBox(bGroup, bx + rw * 0.22, topY + 2.2, bz - rd * 0.16, 4.5, 3.6, 3.8, steelMat);
    // Elevated water tank (貯水槽) on stilts for taller buildings
    if (tall && rw >= 18) {
      const tx = bx - rw * 0.22;
      const tz = bz - rd * 0.14;
      addBox(bGroup, tx - 2, topY + 2.2, tz, 1.1, 3.5, 1.1, trimMat);
      addBox(bGroup, tx + 2, topY + 2.2, tz, 1.1, 3.5, 1.1, trimMat);
      addBox(bGroup, tx, topY + 5.7, tz, 6.8, 5.4, 6.8, makeBMat(0x8896ab));
      // Telecom antenna mast
      addBox(bGroup, bx + rw * 0.28, topY + 2.2, bz - rd * 0.28, 0.9, 13, 0.9, steelMat);
    }
  };

  const addGabledKawaraRoof = (baseY: number, rw: number, rd: number, gableAlongX: boolean) => {
    const ridgeWhite = makeBMat(0xcfd6e0);
    // Wide gently pitched eaves + 2 low-profile slope steps + crisp white ridge beam
    addBox(bGroup, bx, baseY, bz, rw + 5.5, 2.2, rd + 5.5, roofMat);
    if (gableAlongX) {
      addBox(bGroup, bx, baseY + 2.2, bz, rw + 3.5, 2.2, rd * 0.64, roofMat);
      addBox(bGroup, bx, baseY + 4.4, bz, rw + 2.0, 2.0, rd * 0.3, roofMat);
      addBox(bGroup, bx, baseY + 6.4, bz, rw + 2.4, 1.3, 2.4, ridgeWhite);
    } else {
      addBox(bGroup, bx, baseY + 2.2, bz, rw * 0.64, 2.2, rd + 3.5, roofMat);
      addBox(bGroup, bx, baseY + 4.4, bz, rw * 0.3, 2.0, rd + 2.0, roofMat);
      addBox(bGroup, bx, baseY + 6.4, bz, 2.4, 1.3, rd + 2.4, ridgeWhite);
    }
  };

  if (archetype === 'pencil') {
    const floors = 4 + Math.floor(rand() * 4);
    const floorH = 12;
    const bodyH = floors * floorH;
    totalHeight = bodyH + 16;

    addBox(bGroup, bx, 2, bz, bw, bodyH, bd, wallMat);
    // Ground-floor recessed commercial bay / corrugated shutter + awning
    addBox(bGroup, bx, 3, bz + bd / 2 + 0.4, bw * 0.72, 8.5, 1.0, bWarmWin, false, false);
    addBox(bGroup, bx, 12, bz + bd / 2 + 2.0, bw * 0.85, 1.6, 3.8, makeBMat(0xc73c3c));
    extraMaxZ = 3.5;

    for (let f = 1; f < floors; f++) {
      const fy = 2 + f * floorH;
      addBox(bGroup, bx, fy, bz, bw + 1.0, 1.2, bd + 1.0, trimMat);
      const cols = Math.max(1, Math.floor((bw - 4) / 9));
      for (let i = 0; i < cols; i++) {
        const wx = bx - ((cols - 1) * 7.5) / 2 + i * 7.5;
        const wMat = rand() < 0.55 ? bCoolWin : rand() < 0.8 ? bWarmWin : bDarkWin;
        addBox(bGroup, wx, fy + 3.5, bz + bd / 2 + 0.4, 4.8, 5.5, 0.9, wMat, false, false);
        addBox(bGroup, wx, fy + 3.5, bz - bd / 2 - 0.4, 4.8, 5.5, 0.9, bDarkWin, false, false);
      }
      // Side facade windows & AC outdoor box
      addBox(bGroup, bx + bw / 2 + 0.4, fy + 3.5, bz, 0.9, 5.5, bd * 0.45, rand() < 0.6 ? bWarmWin : bDarkWin, false, false);
    }

    // Stacked jutting vertical Kanban neon signs along street-facing edges
    const numKanbans = 2 + (floors >= 6 ? 1 : 0);
    for (let k = 0; k < numKanbans; k++) {
      const [col, em] = KANBAN_PALETTES[Math.floor(rand() * KANBAN_PALETTES.length)];
      const kMat = makeBMat(col, em, 1.65);
      const ky = 14 + k * 17;
      if (k % 2 === 0) {
        addBox(bGroup, bx + bw / 2 + 2.4, ky, bz + bd * 0.25, 3.2, 13, 1.6, kMat, false, false);
        extraMaxX = Math.max(extraMaxX, 4.2);
      } else {
        addBox(bGroup, bx - bw * 0.28, ky, bz + bd / 2 + 2.4, 1.6, 13, 3.2, kMat, false, false);
      }
      if (k === 0) {
        streetLamps.push({ x: bx + bw / 2 + 5, y: bz + bd / 2 + 4, height: 18, color: em });
      }
    }

    // Exterior steel stair spine along left side
    for (let f = 0; f < floors - 1; f++) {
      addBox(bGroup, bx - bw / 2 - 1.1, 4 + f * floorH, bz, 2.0, 1.4, bd * 0.55, steelMat);
    }

    addRoofUtilities(2 + bodyH, bw, bd, true);
    if (rand() < 0.6) {
      const [bc, bem] = KANBAN_PALETTES[Math.floor(rand() * KANBAN_PALETTES.length)];
      addBox(bGroup, bx, 2 + bodyH + 6, bz + bd * 0.28, bw * 0.72, 7.5, 1.8, makeBMat(bc, bem, 1.55), false, false);
    }
  } else if (archetype === 'kawara_house') {
    const h = 19;
    totalHeight = h + 10;
    addBox(bGroup, bx, 2, bz, bw, h, bd, wallMat);
    addBox(bGroup, bx, 2, bz, bw + 1.2, 2.5, bd + 1.2, trimMat);
    // Frosted shōji entry, hisashi tile eave & ground AC outdoor unit
    addBox(bGroup, bx - bw * 0.2, 4, bz + bd / 2 + 0.4, 6.5, 6.5, 0.9, bWarmWin, false, false);
    addBox(bGroup, bx + bw * 0.22, 4.5, bz + bd / 2 + 0.4, 5.5, 5.0, 0.9, rand() < 0.6 ? bWarmWin : bCoolWin, false, false);
    addBox(bGroup, bx - bw * 0.2, 11, bz + bd / 2 + 1.6, 9, 1.4, 3.2, roofMat);
    addBox(bGroup, bx + bw * 0.28, 2.4, bz + bd / 2 + 1.4, 3.6, 2.8, 2.0, steelMat);
    // Upper floor warm window + kawara gable roof
    addBox(bGroup, bx, 13.5, bz + bd / 2 + 0.4, bw * 0.55, 5.0, 0.9, bWarmWin, false, false);
    addGabledKawaraRoof(2 + h, bw, bd, bw >= bd);
    extraMaxZ = 3.0;
    extraMaxX = 2.5;
  } else if (archetype === 'danchi') {
    const floors = 3 + (rand() > 0.5 ? 1 : 0);
    const floorH = 12;
    const bodyH = floors * floorH;
    totalHeight = bodyH + 12;

    addBox(bGroup, bx, 2, bz, bw, bodyH, bd, wallMat);
    const laundryColors = [0xf2f5fa, 0x7ac7ff, 0xff9eb5];

    for (let f = 0; f < floors; f++) {
      const fy = 2 + f * floorH;
      addBox(bGroup, bx, fy + floorH - 1.2, bz, bw + 1.2, 1.5, bd + 1.2, trimMat);
      // Recessed front balcony slab & steel railing
      addBox(bGroup, bx, fy + 1.2, bz + bd / 2 + 1.6, bw * 0.84, 1.1, 3.0, steelMat);
      addBox(bGroup, bx, fy + 3.2, bz + bd / 2 + 2.8, bw * 0.84, 2.2, 0.6, trimMat);

      const numX = Math.max(2, Math.floor((bw - 6) / 11));
      for (let i = 0; i < numX; i++) {
        const wx = bx - ((numX - 1) * 9.5) / 2 + i * 9.5;
        const wMat = rand() < 0.5 ? bWarmWin : rand() < 0.78 ? bCoolWin : bDarkWin;
        addBox(bGroup, wx, fy + 3.5, bz + bd / 2 + 0.4, 5.8, 5.5, 0.9, wMat, false, false);
        addBox(bGroup, wx, fy + 3.5, bz - bd / 2 - 0.4, 5.8, 5.5, 0.9, bDarkWin, false, false);
      }
      // Drying laundry shirts hanging on upper balconies
      if (f >= 1 && rand() < 0.7) {
        const lc = laundryColors[Math.floor(rand() * laundryColors.length)];
        addBox(bGroup, bx + (rand() - 0.5) * bw * 0.4, fy + 4.8, bz + bd / 2 + 2.0, 2.6, 2.8, 0.8, makeBMat(lc));
      }
    }
    extraMaxZ = 3.2;
    addRoofUtilities(2 + bodyH, bw, bd, floors >= 4);
  } else if (archetype === 'konbini') {
    const h = 15;
    totalHeight = 20;
    addBox(bGroup, bx, 2, bz, bw, h, bd, makeBMat(0x282f3d));
    // Bright full-width Konbini glowing glass interior & 3-stripe illuminated fascia band
    addBox(bGroup, bx, 3.5, bz + bd / 2 + 0.4, bw * 0.84, 7.5, 1.1, makeBMat(0xe8fbff, 0x99ecff, 1.55), false, false);
    addBox(bGroup, bx, 12.2, bz + bd / 2 + 1.0, bw + 1.6, 1.3, 2.0, makeBMat(0xf5fbff, 0xdcf7ff, 1.6), false, false);
    const isLawson = rand() < 0.5;
    addBox(bGroup, bx, 13.6, bz + bd / 2 + 1.0, bw + 1.6, 1.2, 2.0, makeBMat(isLawson ? 0x22a8ff : 0x28b865, isLawson ? 0x008cff : 0x169c4f, 1.4), false, false);
    addBox(bGroup, bx, 11.0, bz + bd / 2 + 1.0, bw + 1.6, 1.0, 2.0, makeBMat(0xff7b29, 0xff5e00, 1.35), false, false);
    addRoofUtilities(2 + h, bw, bd, false);
    extraMaxZ = 2.5;
    streetLamps.push({ x: bx, y: bz + bd / 2 + 8, height: 13, color: isLawson ? 0x62d9ff : 0x8effc1 });
  } else {
    // 'izakaya' — timber ground restaurant with noren curtain, red chōchin lanterns & kawara gable
    const h = 23;
    totalHeight = h + 10;
    addBox(bGroup, bx, 2, bz, bw, h, bd, wallMat);
    addBox(bGroup, bx, 3.2, bz + bd / 2 + 0.4, bw * 0.72, 7.2, 1.0, bWarmWin, false, false);

    // Split Fabric Noren curtain in indigo or crimson
    const norenColor = rand() < 0.5 ? 0x243b6b : 0xa82e2e;
    const norenMat = makeBMat(norenColor);
    const panels = Math.max(2, Math.floor((bw * 0.7) / 5.5));
    for (let p = 0; p < panels; p++) {
      const nx = bx - ((panels - 1) * 4.8) / 2 + p * 4.8;
      addBox(bGroup, nx, 7.6, bz + bd / 2 + 1.8, 3.6, 3.4, 0.7, norenMat);
    }

    // Glowing Red Chōchin paper lanterns flanking entrance
    const chochinMat = makeBMat(0xff5238, 0xff2814, 1.85);
    addBox(bGroup, bx - bw * 0.34, 8.2, bz + bd / 2 + 2.4, 2.2, 3.2, 2.2, chochinMat, false, false);
    addBox(bGroup, bx + bw * 0.34, 8.2, bz + bd / 2 + 2.4, 2.2, 3.2, 2.2, chochinMat, false, false);

    // Vertical glowing kanban sign
    const [kc, kem] = KANBAN_PALETTES[Math.floor(rand() * KANBAN_PALETTES.length)];
    addBox(bGroup, bx + bw / 2 + 2.2, 11, bz + bd * 0.2, 2.8, 10, 1.6, makeBMat(kc, kem, 1.65), false, false);
    addBox(bGroup, bx, 15.5, bz + bd / 2 + 0.4, bw * 0.58, 4.8, 0.9, bWarmWin, false, false);
    addGabledKawaraRoof(2 + h, bw, bd, bw >= bd);
    extraMaxX = 3.5;
    extraMaxZ = 3.2;
    streetLamps.push({ x: bx, y: bz + bd / 2 + 7, height: 11, color: 0xff7043 });
  }

  // Register tight footprint for anti-overlap props & full collision obstacle for movement
  registry.register(bx + extraMaxX * 0.5, bz + extraMaxZ * 0.5, bw / 2 + extraMaxX + 1.5, bd / 2 + extraMaxZ + 1.5);
  rootGroup.add(bGroup);

  const minX = bx - bw / 2;
  const maxX = bx + bw / 2;
  const minY = bz - bd / 2;
  const maxY = bz + bd / 2;

  obstacles.push({
    id: nextObstacleId(),
    minX,
    maxX,
    minY,
    maxY,
    height: totalHeight,
    kind: 'building',
  });

  buildingRecords.push({
    group: bGroup,
    minX,
    maxX,
    minY,
    maxY,
    height: totalHeight,
    currentOpacity: 1.0,
    materials: bMaterials,
  });
}

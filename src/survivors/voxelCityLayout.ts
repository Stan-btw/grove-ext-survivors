export type DistrictZone = 'neon' | 'shitamachi' | 'shrine' | 'station';

export interface AvenueSegment {
  pos: number;
  width: number;
  isPrimary: boolean;
}

export interface AlleySegment {
  cx: number;
  cz: number;
  length: number;
  width: number;
  horiz: boolean;
  zone: DistrictZone;
}

export interface CityBlockParcel {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  zone: DistrictZone;
}

export interface TokyoCityPlan {
  avenuesX: AvenueSegment[];
  avenuesZ: AvenueSegment[];
  alleys: AlleySegment[];
  blocks: CityBlockParcel[];
}

function splitIntervalBSP(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  zone: DistrictZone,
  depth: number,
  rand: () => number,
  alleys: AlleySegment[],
  blocks: CityBlockParcel[]
): void {
  const w = x2 - x1;
  const d = z2 - z1;

  // Stop subdividing once parcels reach cozy Tokyo city-block dimensions
  const minStop = zone === 'shrine' ? 145 : zone === 'neon' ? 88 : 96;
  if (depth >= 3 || (w < minStop && d < minStop)) {
    if (w >= 26 && d >= 26) {
      blocks.push({ x1, z1, x2, z2, zone });
    }
    return;
  }

  // Prefer splitting along the longer axis for organic asymmetric blocks
  const canSplitX = w >= 84;
  const canSplitZ = d >= 84;
  if (!canSplitX && !canSplitZ) {
    if (w >= 26 && d >= 26) {
      blocks.push({ x1, z1, x2, z2, zone });
    }
    return;
  }

  const splitVertical = canSplitX && (!canSplitZ || w > d * 1.15 || (d <= w * 1.15 && rand() < 0.52));
  // Keep outer leaves as narrow streets (22-26u), deeper cuts as tight Tokyo yokocho alleys (11-15u)
  const gap = depth === 0 ? 22 + Math.round(rand() * 4) : 11 + Math.round(rand() * 4);
  const ratio = 0.37 + rand() * 0.26;

  if (splitVertical) {
    const splitX = Math.round(x1 + w * ratio);
    const halfGap = gap / 2;
    if (splitX - halfGap - x1 < 28 || x2 - (splitX + halfGap) < 28) {
      blocks.push({ x1, z1, x2, z2, zone });
      return;
    }
    alleys.push({
      cx: splitX,
      cz: (z1 + z2) / 2,
      length: d,
      width: gap,
      horiz: false,
      zone,
    });
    splitIntervalBSP(x1, z1, splitX - halfGap, z2, zone, depth + 1, rand, alleys, blocks);
    splitIntervalBSP(splitX + halfGap, z1, x2, z2, zone, depth + 1, rand, alleys, blocks);
  } else {
    const splitZ = Math.round(z1 + d * ratio);
    const halfGap = gap / 2;
    if (splitZ - halfGap - z1 < 28 || z2 - (splitZ + halfGap) < 28) {
      blocks.push({ x1, z1, x2, z2, zone });
      return;
    }
    alleys.push({
      cx: (x1 + x2) / 2,
      cz: splitZ,
      length: w,
      width: gap,
      horiz: true,
      zone,
    });
    splitIntervalBSP(x1, z1, x2, splitZ - halfGap, zone, depth + 1, rand, alleys, blocks);
    splitIntervalBSP(x1, splitZ + halfGap, x2, z2, zone, depth + 1, rand, alleys, blocks);
  }
}

/**
 * Generates an organic Tokyo urban street hierarchy:
 * - Wide main arteries forming a Scramble Crossing at (0, 0)
 * - Outer boulevard loop & southern railway/station belt
 * - BSP-subdivided irregular districts linked by narrow 1-2 voxel yokocho alleys
 * - Distinct neighborhood themes: neon, shitamachi, shrine, station
 */
export function buildTokyoCityPlan(
  halfSize: number,
  railY: number,
  rand: () => number
): TokyoCityPlan {
  const jx = Math.round((rand() - 0.5) * 28);
  const jz = Math.round((rand() - 0.5) * 28);

  const avenuesX: AvenueSegment[] = [
    { pos: -365 + jx, width: 38, isPrimary: false },
    { pos: 0, width: 52, isPrimary: true },
    { pos: 365 - jx, width: 38, isPrimary: false },
  ];

  const avenuesZ: AvenueSegment[] = [
    { pos: -365 + jz, width: 38, isPrimary: false },
    { pos: 0, width: 52, isPrimary: true },
    { pos: 310 + Math.round(jz * 0.5), width: 36, isPrimary: false },
  ];

  // Rotate district themes around the 4 central quadrants based on seed
  const coreZones: DistrictZone[] = ['neon', 'shitamachi', 'shrine', 'neon'];
  const rot = Math.floor(rand() * 4);
  const pickCoreZone = (idx: number): DistrictZone => coreZones[(idx + rot) % 4];

  const alleys: AlleySegment[] = [];
  const blocks: CityBlockParcel[] = [];

  const xIntervals: [number, number][] = [
    [-halfSize + 18, avenuesX[0].pos - avenuesX[0].width / 2],
    [avenuesX[0].pos + avenuesX[0].width / 2, avenuesX[1].pos - avenuesX[1].width / 2],
    [avenuesX[1].pos + avenuesX[1].width / 2, avenuesX[2].pos - avenuesX[2].width / 2],
    [avenuesX[2].pos + avenuesX[2].width / 2, halfSize - 18],
  ];

  const zIntervals: [number, number][] = [
    [-halfSize + 18, avenuesZ[0].pos - avenuesZ[0].width / 2],
    [avenuesZ[0].pos + avenuesZ[0].width / 2, avenuesZ[1].pos - avenuesZ[1].width / 2],
    [avenuesZ[1].pos + avenuesZ[1].width / 2, avenuesZ[2].pos - avenuesZ[2].width / 2],
    // Leave dedicated clear belt north of railY for Ekimae station plaza
    [avenuesZ[2].pos + avenuesZ[2].width / 2, railY - 38],
  ];

  for (let xi = 0; xi < xIntervals.length; xi++) {
    for (let zi = 0; zi < zIntervals.length; zi++) {
      const [x1, x2] = xIntervals[xi];
      const [z1, z2] = zIntervals[zi];
      if (x2 - x1 < 36 || z2 - z1 < 36) continue;

      let zone: DistrictZone;
      if (zi === 3) {
        zone = 'station';
      } else if ((xi === 1 || xi === 2) && (zi === 1 || zi === 2)) {
        const quadIdx = (xi - 1) * 2 + (zi - 1);
        zone = pickCoreZone(quadIdx);
      } else {
        zone = rand() < 0.3 ? 'neon' : 'shitamachi';
      }

      // Station front strip stays shallow (depth=1 splits horizontally only if wide)
      const startDepth = zi === 3 ? 2 : 0;
      splitIntervalBSP(x1, z1, x2, z2, zone, startDepth, rand, alleys, blocks);
    }
  }

  return { avenuesX, avenuesZ, alleys, blocks };
}

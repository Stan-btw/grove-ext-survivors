import * as THREE from 'three';
import type { AddBoxFn, GetMatFn } from './voxelCityMarkings';

export interface CityPropContext {
  rootGroup: THREE.Group;
  addBox: AddBoxFn;
  getMat: GetMatFn;
  rand: () => number;
}

export function addGroundHalo(
  ctx: CityPropContext,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  colorHex: number,
  emissiveHex: number,
  intensity = 0.45
): void {
  ctx.addBox(
    ctx.rootGroup,
    x,
    y,
    z,
    w,
    0.05,
    d,
    ctx.getMat(colorHex, emissiveHex, intensity),
    false,
    true
  );
}

export function addVoxelTree(
  ctx: CityPropContext,
  x: number,
  z: number,
  scale = 1,
  sakura = false
): void {
  const { rootGroup, addBox, getMat, rand } = ctx;
  const trunkH = 8 * scale;
  addBox(rootGroup, x, 2, z, 3.6 * scale, trunkH, 3.6 * scale, getMat(0x4d3222), true, true);

  if (sakura) {
    const outerPink = getMat(0xf48fb8, 0xff6ea8, 0.12);
    const innerPink = getMat(0xffbdd9, 0xff9ec7, 0.16);
    const petalMat = getMat(0xffa8cd);
    addBox(rootGroup, x, 2 + trunkH, z, 14 * scale, 7 * scale, 14 * scale, outerPink, true, true);
    addBox(
      rootGroup,
      x + 1.5 * scale,
      2 + trunkH + 5.5 * scale,
      z - 1.0 * scale,
      9.5 * scale,
      5.2 * scale,
      9.5 * scale,
      innerPink,
      true,
      true
    );
    for (let i = 0; i < 5; i++) {
      const px = x + (rand() - 0.5) * 15 * scale;
      const pz = z + (rand() - 0.5) * 15 * scale;
      addBox(rootGroup, px, 2.5, pz, 1.7, 0.22, 1.7, petalMat, false, true);
    }
  } else {
    addBox(
      rootGroup,
      x,
      2 + trunkH,
      z,
      12.5 * scale,
      7 * scale,
      12.5 * scale,
      getMat(0x274f3b),
      true,
      true
    );
    addBox(
      rootGroup,
      x,
      2 + trunkH + 6 * scale,
      z,
      9 * scale,
      5 * scale,
      9 * scale,
      getMat(0x34694e),
      true,
      true
    );
  }
}

export function addVoxelCar(
  ctx: CityPropContext,
  x: number,
  z: number,
  alongX: boolean,
  colorHex: number,
  isTaxi = false,
  baseY = 2
): void {
  const { rootGroup, addBox, getMat } = ctx;
  const carMat = getMat(isTaxi ? 0xebba34 : colorHex);
  const cabinMat = getMat(0x1b212e);
  const headMat = getMat(0xfff4c4, 0xffe066, 1.4);
  const tailMat = getMat(0xff3838, 0xff1111, 1.45);

  const w = alongX ? 20 : 10.5;
  const d = alongX ? 10.5 : 20;
  addBox(rootGroup, x, baseY, z, w, 4.6, d, carMat, true, true);
  addBox(
    rootGroup,
    x,
    baseY + 4.6,
    z,
    alongX ? 10.5 : 8.5,
    4.0,
    alongX ? 8.5 : 10.5,
    cabinMat,
    true,
    true
  );

  if (isTaxi) {
    addBox(
      rootGroup,
      x,
      baseY + 8.6,
      z,
      3.2,
      1.8,
      3.2,
      getMat(0xfff1a8, 0xffcc44, 1.5),
      false,
      false
    );
  }

  if (alongX) {
    addBox(rootGroup, x + 10, baseY + 1.8, z - 3, 1.4, 1.6, 2.1, headMat, false, false);
    addBox(rootGroup, x + 10, baseY + 1.8, z + 3, 1.4, 1.6, 2.1, headMat, false, false);
    addBox(rootGroup, x - 10, baseY + 1.8, z - 3, 1.4, 1.6, 2.1, tailMat, false, false);
    addBox(rootGroup, x - 10, baseY + 1.8, z + 3, 1.4, 1.6, 2.1, tailMat, false, false);
  } else {
    addBox(rootGroup, x - 3, baseY + 1.8, z + 10, 2.1, 1.6, 1.4, headMat, false, false);
    addBox(rootGroup, x + 3, baseY + 1.8, z + 10, 2.1, 1.6, 1.4, headMat, false, false);
    addBox(rootGroup, x - 3, baseY + 1.8, z - 10, 2.1, 1.6, 1.4, tailMat, false, false);
    addBox(rootGroup, x + 3, baseY + 1.8, z - 10, 2.1, 1.6, 1.4, tailMat, false, false);
  }
}

export function addVendingMachine(
  ctx: CityPropContext,
  x: number,
  z: number,
  variant: 'cyan' | 'red' | 'green',
  facingX = false
): void {
  const { rootGroup, addBox, getMat } = ctx;
  const bodyColor =
    variant === 'cyan' ? 0xd9e6f5 : variant === 'red' ? 0xc92c2c : 0x2a7d56;
  const glowColor =
    variant === 'cyan' ? 0xaaf4ff : variant === 'red' ? 0xffe4a3 : 0xb8ffda;
  const glowEmissive =
    variant === 'cyan' ? 0x3ad5ff : variant === 'red' ? 0xffae42 : 0x3de88d;

  const w = facingX ? 4.2 : 5.0;
  const d = facingX ? 5.0 : 4.2;
  addBox(rootGroup, x, 2.4, z, w, 9.2, d, getMat(bodyColor), true, true);
  if (facingX) {
    addBox(rootGroup, x + 2.15, 5.2, z, 0.5, 4.8, 3.8, getMat(glowColor, glowEmissive, 1.65), false, false);
    addBox(rootGroup, x + 2.15, 3.2, z, 0.5, 1.3, 3.4, getMat(0x181d26), false, false);
    addGroundHalo(ctx, x + 4.5, 2.26, z, 7, 8, glowColor, glowEmissive, 0.42);
  } else {
    addBox(rootGroup, x, 5.2, z + 2.15, 3.8, 4.8, 0.5, getMat(glowColor, glowEmissive, 1.65), false, false);
    addBox(rootGroup, x, 3.2, z + 2.15, 3.4, 1.3, 0.5, getMat(0x181d26), false, false);
    addGroundHalo(ctx, x, 2.26, z + 4.5, 8, 7, glowColor, glowEmissive, 0.42);
  }
}

export function addVoxelBicycle(
  ctx: CityPropContext,
  x: number,
  z: number,
  alongX: boolean,
  colorHex = 0x5c8ab8,
  baseY = 2.4
): void {
  const { rootGroup, addBox, getMat } = ctx;
  const wheelMat = getMat(0x1d222c);
  const frameMat = getMat(colorHex);
  const basketMat = getMat(0x7c8799);

  if (alongX) {
    addBox(rootGroup, x - 2.1, baseY, z, 2.2, 2.2, 0.8, wheelMat, true, false);
    addBox(rootGroup, x + 2.1, baseY, z, 2.2, 2.2, 0.8, wheelMat, true, false);
    addBox(rootGroup, x, baseY + 1.8, z, 3.8, 0.9, 0.8, frameMat, true, false);
    addBox(rootGroup, x + 1.8, baseY + 2.4, z, 1.4, 1.3, 1.6, basketMat, false, false);
  } else {
    addBox(rootGroup, x, baseY, z - 2.1, 0.8, 2.2, 2.2, wheelMat, true, false);
    addBox(rootGroup, x, baseY, z + 2.1, 0.8, 2.2, 2.2, wheelMat, true, false);
    addBox(rootGroup, x, baseY + 1.8, z, 0.8, 0.9, 3.8, frameMat, true, false);
    addBox(rootGroup, x, baseY + 2.4, z + 1.8, 1.6, 1.3, 1.4, basketMat, false, false);
  }
}

export function addConvexMirror(ctx: CityPropContext, x: number, z: number): void {
  const { rootGroup, addBox, getMat } = ctx;
  addBox(rootGroup, x, 2.4, z, 1.0, 14.5, 1.0, getMat(0x9ca6b8), true, false);
  addBox(rootGroup, x, 14.8, z + 0.5, 4.0, 4.0, 1.0, getMat(0xf06529), true, false);
  addBox(rootGroup, x, 15.2, z + 1.0, 2.8, 2.8, 0.4, getMat(0xdce8f5, 0x8fb5db, 0.35), false, false);
}

export function addSortingBins(ctx: CityPropContext, x: number, z: number): void {
  const { rootGroup, addBox, getMat } = ctx;
  addBox(rootGroup, x - 1.3, 2.4, z, 2.1, 3.4, 2.2, getMat(0xcfd8e3), true, true);
  addBox(rootGroup, x + 1.3, 2.4, z, 2.1, 3.4, 2.2, getMat(0x2a7fb8), true, true);
  addBox(rootGroup, x - 1.3, 5.2, z, 2.2, 0.6, 2.3, getMat(0x28303d), false, false);
  addBox(rootGroup, x + 1.3, 5.2, z, 2.2, 0.6, 2.3, getMat(0x27874b), false, false);
}

export function addStreetGuardrail(
  ctx: CityPropContext,
  x: number,
  z: number,
  length: number,
  alongX: boolean
): void {
  const { rootGroup, addBox, getMat } = ctx;
  const railMat = getMat(0xd2dae6);
  const posts = Math.max(2, Math.floor(length / 10));
  for (let i = 0; i <= posts; i++) {
    const off = -length / 2 + (length * i) / posts;
    const px = alongX ? x + off : x;
    const pz = alongX ? z : z + off;
    addBox(rootGroup, px, 2.4, pz, 0.9, 3.4, 0.9, railMat, true, false);
  }
  addBox(
    rootGroup,
    x,
    5.2,
    z,
    alongX ? length : 0.9,
    0.8,
    alongX ? 0.9 : length,
    railMat,
    true,
    false
  );
}

export function addYokochoLanternString(
  ctx: CityPropContext,
  cx: number,
  cz: number,
  span: number,
  horiz: boolean
): void {
  const { rootGroup, addBox, getMat } = ctx;
  const wireMat = getMat(0x161a24);
  const redLantern = getMat(0xff5238, 0xff2a1a, 1.75);
  const amberLantern = getMat(0xffb84d, 0xff8c1a, 1.55);

  const wireY = 23;
  addBox(
    rootGroup,
    cx,
    wireY,
    cz,
    horiz ? span : 0.4,
    0.4,
    horiz ? 0.4 : span,
    wireMat,
    false,
    false
  );
  const count = Math.max(2, Math.floor(span / 8));
  for (let i = 0; i < count; i++) {
    const off = -span * 0.35 + (count > 1 ? (span * 0.7 * i) / (count - 1) : 0);
    const lx = horiz ? cx + off : cx;
    const lz = horiz ? cz : cz + off;
    addBox(
      rootGroup,
      lx,
      wireY - 2.6,
      lz,
      1.9,
      2.6,
      1.9,
      i % 2 === 0 ? redLantern : amberLantern,
      false,
      false
    );
  }
}

export function addShotengaiCanopy(
  ctx: CityPropContext,
  cx: number,
  cz: number,
  length: number,
  width: number,
  horiz: boolean
): void {
  const { rootGroup, addBox, getMat } = ctx;
  const archMat = getMat(0x47556b);
  const glassMat = getMat(0x88c8e6, 0x3b86b8, 0.35);
  const steps = Math.max(3, Math.floor(length / 18));
  for (let i = 0; i < steps; i++) {
    const off = -length * 0.42 + (length * 0.84 * i) / Math.max(1, steps - 1);
    const rx = horiz ? cx + off : cx;
    const rz = horiz ? cz : cz + off;
    addBox(
      rootGroup,
      rx,
      25,
      rz,
      horiz ? 1.8 : width + 2,
      1.6,
      horiz ? width + 2 : 1.8,
      archMat,
      false,
      false
    );
  }
  addBox(
    rootGroup,
    cx,
    26.6,
    cz,
    horiz ? length * 0.88 : width * 0.85,
    1.2,
    horiz ? width * 0.85 : length * 0.88,
    glassMat,
    false,
    false
  );
}

export function addJapanesePostbox(ctx: CityPropContext, x: number, z: number): void {
  const { rootGroup, addBox, getMat } = ctx;
  const postMat = getMat(0xd63636);
  addBox(rootGroup, x, 2.4, z, 1.6, 2.8, 1.6, getMat(0x3a404f), true, true);
  addBox(rootGroup, x, 5.2, z, 3.2, 3.8, 2.8, postMat, true, true);
  addBox(rootGroup, x, 8.2, z, 3.6, 0.7, 3.2, postMat, false, false);
}

export function addJapaneseTrafficLight(
  ctx: CityPropContext,
  x: number,
  z: number,
  greenOn: boolean
): void {
  const { rootGroup, addBox, getMat } = ctx;
  const poleMat = getMat(0x475063);
  const housingMat = getMat(0x1b202b);
  addBox(rootGroup, x, 2.4, z, 1.8, 24, 1.8, poleMat, true, true);
  addBox(rootGroup, x - 5, 24, z, 11, 1.4, 1.4, poleMat, false, false);
  addBox(rootGroup, x - 7, 22.5, z, 8.5, 3.2, 2.4, housingMat, true, false);
  addBox(
    rootGroup,
    x - 9.8,
    23.4,
    z + 1.25,
    1.8,
    1.5,
    0.5,
    greenOn ? getMat(0x45f08b, 0x22d66b, 1.6) : getMat(0x1b452c),
    false,
    false
  );
  addBox(rootGroup, x - 7.0, 23.4, z + 1.25, 1.8, 1.5, 0.5, getMat(0x544519), false, false);
  addBox(
    rootGroup,
    x - 4.2,
    23.4,
    z + 1.25,
    1.8,
    1.5,
    0.5,
    !greenOn ? getMat(0xff4242, 0xff1e1e, 1.6) : getMat(0x4d1c1c),
    false,
    false
  );
}

export function addJapaneseStopSign(ctx: CityPropContext, x: number, z: number): void {
  const { rootGroup, addBox, getMat } = ctx;
  addBox(rootGroup, x, 2.4, z, 1.1, 14, 1.1, getMat(0x7c8699), true, false);
  addBox(rootGroup, x, 14, z, 4.8, 3.8, 1.2, getMat(0xd63b3b), true, false);
  addBox(rootGroup, x, 15.2, z + 0.65, 3.0, 1.0, 0.3, getMat(0xf5f5f5), false, false);
}

export function addMiniShrineCourtyard(ctx: CityPropContext, x: number, z: number): void {
  const { rootGroup, addBox, getMat } = ctx;
  const vermilion = getMat(0xd93829);
  const darkBase = getMat(0x232730);
  const stoneMat = getMat(0x7e8694);
  const lanternGlow = getMat(0xffe094, 0xffb838, 1.55);
  const gravelMat = getMat(0x595752);
  const sandoMat = getMat(0x777b84);

  // Dark stone gravel plaza + central sandō paving stones
  addBox(rootGroup, x, 2.35, z, 42, 0.5, 42, gravelMat, false, true);
  addBox(rootGroup, x, 2.5, z, 7.5, 0.4, 38, sandoMat, false, true);

  // Grand Vermilion Torii Gate (鳥居)
  addBox(rootGroup, x - 7.5, 2.9, z + 13, 2.4, 2.4, 2.4, darkBase, true, true);
  addBox(rootGroup, x + 7.5, 2.9, z + 13, 2.4, 2.4, 2.4, darkBase, true, true);
  addBox(rootGroup, x - 7.5, 5.3, z + 13, 2.0, 14.5, 2.0, vermilion, true, true);
  addBox(rootGroup, x + 7.5, 5.3, z + 13, 2.0, 14.5, 2.0, vermilion, true, true);
  addBox(rootGroup, x, 16.5, z + 13, 20, 1.7, 2.0, vermilion, true, false);
  addBox(rootGroup, x, 19.2, z + 13, 24, 2.0, 2.6, vermilion, true, false);
  addBox(rootGroup, x, 21.0, z + 13, 25, 1.0, 2.8, darkBase, false, false);

  // Stone Lanterns (灯籠) with warm ground pools
  for (const lx of [x - 10, x + 10]) {
    addBox(rootGroup, lx, 2.9, z + 1, 2.6, 4.5, 2.6, stoneMat, true, true);
    addBox(rootGroup, lx, 7.4, z + 1, 2.4, 2.4, 2.4, lanternGlow, false, false);
    addBox(rootGroup, lx, 9.8, z + 1, 4.0, 1.5, 4.0, stoneMat, true, false);
    addGroundHalo(ctx, lx, 2.52, z + 1, 10, 10, 0x524024, 0xffaa33, 0.45);
  }

  // Honden Shrine Hall with pitched kawara roof + sakura behind
  addBox(rootGroup, x, 2.9, z - 11, 16, 9, 11, getMat(0x6b3e26), true, true);
  addBox(rootGroup, x, 11.9, z - 11, 20, 2.2, 15, getMat(0x28313f), true, true);
  addBox(rootGroup, x, 14.1, z - 11, 16, 2.0, 11, getMat(0x323d4f), true, true);
  addBox(rootGroup, x, 16.1, z - 11, 14, 1.4, 2.2, getMat(0xd4a84f), false, false);
  addVoxelTree(ctx, x - 14, z - 12, 0.9, true);
  addVoxelTree(ctx, x + 14, z - 12, 0.85, true);
}

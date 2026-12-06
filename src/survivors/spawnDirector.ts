import type { DropEntity, EnemyEntity, EnemyType, GemType, PlayerEntity } from './types';
import { findNearestWalkablePoint, type VoxelCityLayout } from './voxelCity';

export function computeOffscreenSpawnDistance(zoom: number, aspect: number): number {
  const safeZoom = Math.max(0.85, zoom);
  const frustumHalfH = 220 / safeZoom;
  const halfDiag = Math.hypot(frustumHalfH * Math.max(1, aspect), frustumHalfH);
  // Spawn just outside the visible viewport corners (minimum 145 units)
  return Math.max(145, halfDiag * 1.15);
}

export function pickEnemyTypeForTime(timeSurvived: number, roll = Math.random()): EnemyType {
  if (timeSurvived > 180) {
    return roll < 0.45 ? 'demon' : roll < 0.75 ? 'ghost' : 'zombie';
  }
  if (timeSurvived > 150) {
    return roll < 0.35 ? 'demon' : roll < 0.65 ? 'ghost' : 'zombie';
  }
  if (timeSurvived > 90) {
    return roll < 0.4 ? 'ghost' : roll < 0.75 ? 'zombie' : 'skeleton';
  }
  if (timeSurvived > 45) {
    return roll < 0.5 ? 'skeleton' : roll < 0.8 ? 'zombie' : 'bat';
  }
  if (timeSurvived > 20) {
    return roll < 0.65 ? 'bat' : 'skeleton';
  }
  return 'bat';
}

export function createEnemyForWave(
  id: number,
  type: EnemyType,
  player: PlayerEntity,
  layout: VoxelCityLayout,
  spawnDistBase: number,
  timeSurvived: number
): EnemyEntity {
  const angle = Math.random() * Math.PI * 2;
  const spawnDist = spawnDistBase + Math.random() * 32;
  const rawX = player.x + Math.cos(angle) * spawnDist;
  const rawY = player.y + Math.sin(angle) * spawnDist;

  // Endless scaling past 3 minutes
  const endlessScale = timeSurvived > 180 ? 1 + (timeSurvived - 180) / 180 : 1;

  let hp = 12;
  let speed = 34;
  let damage = 6;
  let radius = 4;
  let xpValue = 1;
  let gemColor: 'blue' | 'green' | 'red' = 'blue';

  switch (type) {
    case 'bat':
      hp = Math.round(12 * endlessScale);
      speed = 46;
      damage = 5;
      radius = 3.5;
      xpValue = 1;
      gemColor = 'blue';
      break;
    case 'skeleton':
      hp = Math.round(30 * endlessScale);
      speed = 32;
      damage = 10;
      radius = 4.2;
      xpValue = 3;
      gemColor = 'blue';
      break;
    case 'zombie':
      hp = Math.round(68 * endlessScale);
      speed = 32;
      damage = 14;
      radius = 4.5;
      xpValue = 6;
      gemColor = 'green';
      break;
    case 'runner':
      hp = Math.round(44 * endlessScale);
      speed = 46;
      damage = 11;
      radius = 4.0;
      xpValue = 8;
      gemColor = 'green';
      break;
    case 'brute':
      hp = Math.round(170 * endlessScale);
      speed = 25;
      damage = 24;
      radius = 5.6;
      xpValue = 15;
      gemColor = 'red';
      break;
    case 'ghost':
      hp = Math.round(50 * endlessScale);
      speed = 30;
      damage = 12;
      radius = 4.2;
      xpValue = 5;
      gemColor = 'green';
      break;
    case 'demon':
      hp = Math.round(140 * endlessScale);
      speed = 36;
      damage = 22;
      radius = 5.5;
      xpValue = 15;
      gemColor = 'red';
      break;
    case 'boss':
      hp = 1800;
      speed = 29;
      damage = 35;
      radius = 8.5;
      xpValue = 100;
      gemColor = 'red';
      break;
  }

  const walkable =
    type === 'bat' || type === 'ghost'
      ? {
          x: Math.max(-layout.halfSize + 18, Math.min(layout.halfSize - 18, rawX)),
          y: Math.max(-layout.halfSize + 18, Math.min(layout.halfSize - 18, rawY)),
        }
      : findNearestWalkablePoint(rawX, rawY, radius, layout);

  return {
    id,
    type,
    x: walkable.x,
    y: walkable.y,
    hp,
    maxHp: hp,
    speed,
    damage,
    radius,
    xpValue,
    gemColor,
    facing: 1,
    hitFlashTimer: 0,
    knockbackVx: 0,
    knockbackVy: 0,
  };
}

export function createDropForEnemy(id: number, e: EnemyEntity): DropEntity {
  if (e.type === 'boss') {
    return {
      id,
      type: 'chest',
      x: e.x,
      y: e.y,
      value: 100,
      magnetized: false,
      vx: 0,
      vy: 0,
    };
  }

  const rand = Math.random();
  if (rand < 0.02) {
    return { id, type: 'chicken', x: e.x, y: e.y, value: 30, magnetized: false, vx: 0, vy: 0 };
  }
  if (rand < 0.035) {
    return { id, type: 'rosary', x: e.x, y: e.y, value: 0, magnetized: false, vx: 0, vy: 0 };
  }
  if (rand < 0.05) {
    return { id, type: 'magnet', x: e.x, y: e.y, value: 0, magnetized: false, vx: 0, vy: 0 };
  }

  const gemType: GemType =
    e.gemColor === 'red' ? 'gem_red' : e.gemColor === 'green' ? 'gem_green' : 'gem_blue';
  return {
    id,
    type: gemType,
    x: e.x,
    y: e.y,
    value: e.xpValue,
    magnetized: false,
    vx: 0,
    vy: 0,
  };
}

export function createZombieAt(
  id: number,
  type: 'zombie' | 'runner' | 'brute',
  x: number,
  y: number,
  layout: VoxelCityLayout,
  initialState: 'idle' | 'wander' | 'investigate' | 'chase' = 'idle'
): EnemyEntity {
  const isBrute = type === 'brute';
  const isRunner = type === 'runner';
  const radius = isBrute ? 5.6 : isRunner ? 4.0 : 4.5;
  const hp = isBrute ? 170 : isRunner ? 44 : 68;
  const speed = isBrute ? 25 : isRunner ? 46 : 32;
  const damage = isBrute ? 24 : isRunner ? 11 : 14;
  const walkable = findNearestWalkablePoint(x, y, radius, layout);
  const angle = Math.random() * Math.PI * 2;

  return {
    id,
    type,
    x: walkable.x,
    y: walkable.y,
    hp,
    maxHp: hp,
    speed,
    damage,
    radius,
    xpValue: isBrute ? 15 : isRunner ? 8 : 6,
    gemColor: isBrute ? 'red' : 'green',
    facing: Math.cos(angle) >= 0 ? 1 : -1,
    facingAngle: angle,
    hitFlashTimer: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    aiState: initialState,
    stateTimer: 1.5 + Math.random() * 3.5,
    wanderAngle: angle,
    alertIndicatorTimer: 0,
    loseSightTimer: 0,
  };
}

function pickZombieVariant(roll = Math.random()): 'zombie' | 'runner' | 'brute' {
  if (roll < 0.08) return 'brute';
  if (roll < 0.28) return 'runner';
  return 'zombie';
}

/**
 * Populates the city streets and alleys with idle/wandering zombie clusters
 * while keeping a safe buffer around the player's starting position.
 */
export function populateCityWithZombies(
  layout: VoxelCityLayout,
  nextId: () => number,
  targetCount = 85,
  safeRadius = 52
): EnemyEntity[] {
  const zombies: EnemyEntity[] = [];
  const bound = layout.halfSize - 24;
  let attempts = 0;

  while (zombies.length < targetCount && attempts < targetCount * 6) {
    attempts++;
    const cx = (Math.random() * 2 - 1) * bound;
    const cy = (Math.random() * 2 - 1) * bound;
    if (Math.hypot(cx - layout.spawnPoint.x, cy - layout.spawnPoint.y) < safeRadius) {
      continue;
    }

    const clusterSize = Math.min(targetCount - zombies.length, 2 + Math.floor(Math.random() * 4));
    for (let i = 0; i < clusterSize; i++) {
      const ox = cx + (Math.random() - 0.5) * 26;
      const oy = cy + (Math.random() - 0.5) * 26;
      if (Math.hypot(ox - layout.spawnPoint.x, oy - layout.spawnPoint.y) < safeRadius) {
        continue;
      }
      const variant = pickZombieVariant();
      const initialState = Math.random() < 0.65 ? 'idle' : 'wander';
      zombies.push(createZombieAt(nextId(), variant, ox, oy, layout, initialState));
    }
  }

  return zombies;
}

/**
 * Spawns a small distant cluster of zombies far from the player when the city
 * population gets low, preserving World War Z street tension.
 */
export function spawnDistantZombieCluster(
  layout: VoxelCityLayout,
  player: PlayerEntity,
  nextId: () => number,
  count = 4,
  alertTo?: { x: number; y: number }
): EnemyEntity[] {
  const spawned: EnemyEntity[] = [];
  const bound = layout.halfSize - 24;
  const angle = Math.random() * Math.PI * 2;
  const dist = 155 + Math.random() * 45;
  const cx = Math.max(-bound, Math.min(bound, player.x + Math.cos(angle) * dist));
  const cy = Math.max(-bound, Math.min(bound, player.y + Math.sin(angle) * dist));

  for (let i = 0; i < count; i++) {
    const ox = Math.max(-bound, Math.min(bound, cx + (Math.random() - 0.5) * 24));
    const oy = Math.max(-bound, Math.min(bound, cy + (Math.random() - 0.5) * 24));
    if (Math.hypot(ox - player.x, oy - player.y) < 110) continue;
    const z = createZombieAt(
      nextId(),
      pickZombieVariant(),
      ox,
      oy,
      layout,
      alertTo ? 'investigate' : 'wander'
    );
    if (alertTo) {
      z.alertTargetX = alertTo.x;
      z.alertTargetY = alertTo.y;
      z.stateTimer = 10;
    }
    spawned.push(z);
  }
  return spawned;
}

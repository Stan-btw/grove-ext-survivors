import type { CityObstacle, EnemyEntity, ZombieAIState } from './types';
import type { LightingMode } from './lighting';
import { DIORAMA_HALF_SIZE, resolveObstacleCollisions } from './voxelCity';
import { moveEnemyTowardTarget } from './enemySteering';

const PROXIMITY_DETECT_RADIUS = 18;
const HORDE_CHAIN_RADIUS = 44;

const VISION_RANGE_BY_LIGHT: Record<LightingMode, number> = {
  day: 64,
  dusk: 50,
  night: 38,
};

/**
 * 2D segment-vs-AABB intersection check against building obstacles.
 * Returns true when no building blocks the line of sight between (x1, y1) and (x2, y2).
 */
export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  obstacles: readonly CityObstacle[]
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return true;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (obs.kind !== 'building') continue;

    let tmin = 0;
    let tmax = 1;

    if (Math.abs(dx) < 1e-6) {
      if (x1 < obs.minX || x1 > obs.maxX) continue;
    } else {
      const invDx = 1 / dx;
      let t1 = (obs.minX - x1) * invDx;
      let t2 = (obs.maxX - x1) * invDx;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dy) < 1e-6) {
      if (y1 < obs.minY || y1 > obs.maxY) continue;
    } else {
      const invDy = 1 / dy;
      let t1 = (obs.minY - y1) * invDy;
      let t2 = (obs.maxY - y1) * invDy;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmin < tmax && tmin < 1 && tmax > 0) {
      return false;
    }
  }
  return true;
}

function transitionToState(zombie: EnemyEntity, next: ZombieAIState, timer: number): void {
  const prev = zombie.aiState ?? 'idle';
  if (prev !== 'chase' && next === 'chase') {
    zombie.alertIndicatorTimer = 1.1;
  } else if (prev !== 'investigate' && next === 'investigate') {
    zombie.alertIndicatorTimer = 0.9;
  }
  zombie.aiState = next;
  zombie.stateTimer = timer;
}

/**
 * World War Z chain reaction: an alerted zombie wakes up nearby idle/wandering zombies.
 */
export function propagateHordeAlert(
  enemies: EnemyEntity[],
  source: EnemyEntity,
  targetX: number,
  targetY: number,
  alertRadius = HORDE_CHAIN_RADIUS
): number {
  let alerted = 0;
  for (let i = 0; i < enemies.length; i++) {
    const other = enemies[i];
    if (other.id === source.id) continue;
    const state = other.aiState ?? 'idle';
    if (state === 'chase') continue;
    const dist = Math.hypot(other.x - source.x, other.y - source.y);
    if (dist <= alertRadius) {
      other.alertTargetX = targetX;
      other.alertTargetY = targetY;
      other.loseSightTimer = 0;
      transitionToState(other, dist <= alertRadius * 0.55 ? 'chase' : 'investigate', 7);
      alerted++;
    }
  }
  return alerted;
}

/**
 * Emits a noise impulse (gunshot or sprint) that alerts zombies within `noiseRadius`.
 */
export function emitNoiseToZombies(
  enemies: EnemyEntity[],
  sourceX: number,
  sourceY: number,
  noiseRadius: number,
  immediateChaseRadius: number,
  obstacles: readonly CityObstacle[]
): number {
  let newlyAlerted = 0;
  const newlyChasing: EnemyEntity[] = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const dist = Math.hypot(e.x - sourceX, e.y - sourceY);
    if (dist > noiseRadius) continue;

    const prevState = e.aiState ?? 'idle';
    const hasLoS = dist <= immediateChaseRadius && hasLineOfSight(e.x, e.y, sourceX, sourceY, obstacles);

    e.alertTargetX = sourceX;
    e.alertTargetY = sourceY;
    e.loseSightTimer = 0;

    if (dist <= immediateChaseRadius * 0.65 || hasLoS) {
      if (prevState !== 'chase') {
        newlyAlerted++;
        newlyChasing.push(e);
      }
      transitionToState(e, 'chase', 8);
    } else if (prevState !== 'chase') {
      if (prevState === 'idle' || prevState === 'wander') {
        newlyAlerted++;
      }
      transitionToState(e, 'investigate', 8);
    }
  }

  for (let i = 0; i < newlyChasing.length; i++) {
    newlyAlerted += propagateHordeAlert(enemies, newlyChasing[i], sourceX, sourceY, HORDE_CHAIN_RADIUS * 0.8);
  }

  return newlyAlerted;
}

function canZombieSpotPlayer(
  zombie: EnemyEntity,
  playerX: number,
  playerY: number,
  obstacles: readonly CityObstacle[],
  lightingMode: LightingMode
): boolean {
  const dx = playerX - zombie.x;
  const dy = playerY - zombie.y;
  const dist = Math.hypot(dx, dy);

  const visionRange = VISION_RANGE_BY_LIGHT[lightingMode];
  if (dist > visionRange) return false;

  // Close proximity sense (hearing footsteps / presence right next to zombie)
  if (dist <= PROXIMITY_DETECT_RADIUS) {
    return hasLineOfSight(zombie.x, zombie.y, playerX, playerY, obstacles);
  }

  // Forward vision cone (~115 degrees total)
  const facingAngle = zombie.facingAngle ?? 0;
  const fx = Math.cos(facingAngle);
  const fy = Math.sin(facingAngle);
  const dot = (dx / dist) * fx + (dy / dist) * fy;
  if (dot < 0.52) return false;

  return hasLineOfSight(zombie.x, zombie.y, playerX, playerY, obstacles);
}

/**
 * Updates a single zombie's behavior state machine (idle -> wander -> investigate -> chase)
 * and moves it accordingly through the city obstacles.
 */
export function updateZombieAI(
  zombie: EnemyEntity,
  playerX: number,
  playerY: number,
  obstacles: CityObstacle[],
  lightingMode: LightingMode,
  dt: number,
  allEnemies: EnemyEntity[],
  halfSize = DIORAMA_HALF_SIZE
): boolean {
  if (zombie.alertIndicatorTimer && zombie.alertIndicatorTimer > 0) {
    zombie.alertIndicatorTimer = Math.max(0, zombie.alertIndicatorTimer - dt);
  }

  const prevState = zombie.aiState ?? 'idle';
  let justSpotted = false;

  const spotted = canZombieSpotPlayer(zombie, playerX, playerY, obstacles, lightingMode);
  if (spotted) {
    zombie.alertTargetX = playerX;
    zombie.alertTargetY = playerY;
    zombie.loseSightTimer = 0;
    if (prevState !== 'chase') {
      justSpotted = true;
      transitionToState(zombie, 'chase', 8);
      propagateHordeAlert(allEnemies, zombie, playerX, playerY);
    }
  }

  const state = zombie.aiState ?? 'idle';
  zombie.stateTimer = (zombie.stateTimer ?? 2) - dt;

  if (state === 'idle') {
    if (zombie.stateTimer <= 0) {
      zombie.wanderAngle = (zombie.facingAngle ?? Math.random() * Math.PI * 2) + (Math.random() - 0.5) * 2.1;
      transitionToState(zombie, 'wander', 1.8 + Math.random() * 2.4);
    }
    return justSpotted;
  }

  if (state === 'wander') {
    const angle = zombie.wanderAngle ?? 0;
    const wanderSpeed = zombie.speed * 0.28;
    const nx = zombie.x + Math.cos(angle) * wanderSpeed * dt;
    const ny = zombie.y + Math.sin(angle) * wanderSpeed * dt;
    const resolved = resolveObstacleCollisions(nx, ny, zombie.radius * 0.85, obstacles, halfSize);
    const moved = Math.hypot(resolved.x - zombie.x, resolved.y - zombie.y);
    zombie.x = resolved.x;
    zombie.y = resolved.y;
    zombie.facingAngle = angle;
    zombie.facing = Math.cos(angle) >= 0 ? 1 : -1;

    if (moved < wanderSpeed * dt * 0.25 || zombie.stateTimer <= 0) {
      transitionToState(zombie, 'idle', 2.0 + Math.random() * 3.5);
    }
    return justSpotted;
  }

  if (state === 'investigate') {
    const tx = zombie.alertTargetX ?? playerX;
    const ty = zombie.alertTargetY ?? playerY;
    const distToNoise = Math.hypot(tx - zombie.x, ty - zombie.y);

    if (distToNoise > 7) {
      const prevX = zombie.x;
      const prevY = zombie.y;
      const origSpeed = zombie.speed;
      zombie.speed = origSpeed * 0.74;
      moveEnemyTowardTarget(zombie, tx, ty, obstacles, dt, halfSize);
      zombie.speed = origSpeed;
      const mx = zombie.x - prevX;
      const my = zombie.y - prevY;
      if (Math.hypot(mx, my) > 0.01) {
        zombie.facingAngle = Math.atan2(my, mx);
        zombie.facing = mx >= 0 ? 1 : -1;
      }
    }

    if (distToNoise <= 8 || zombie.stateTimer <= 0) {
      transitionToState(zombie, 'idle', 2.5 + Math.random() * 2.5);
    }
    return justSpotted;
  }

  // state === 'chase'
  const distToPlayer = Math.hypot(playerX - zombie.x, playerY - zombie.y);
  if (!spotted && distToPlayer > 140) {
    zombie.loseSightTimer = (zombie.loseSightTimer ?? 0) + dt;
    if (zombie.loseSightTimer > 5.5) {
      zombie.alertTargetX = zombie.alertTargetX ?? playerX;
      zombie.alertTargetY = zombie.alertTargetY ?? playerY;
      transitionToState(zombie, 'investigate', 4.0);
      return justSpotted;
    }
  } else if (spotted) {
    zombie.loseSightTimer = 0;
  }

  const prevX = zombie.x;
  const prevY = zombie.y;
  moveEnemyTowardTarget(zombie, playerX, playerY, obstacles, dt, halfSize);
  const mx = zombie.x - prevX;
  const my = zombie.y - prevY;
  if (Math.hypot(mx, my) > 0.01) {
    zombie.facingAngle = Math.atan2(my, mx);
  } else {
    zombie.facingAngle = Math.atan2(playerY - zombie.y, playerX - zombie.x);
  }
  zombie.facing = playerX - zombie.x >= 0 ? 1 : -1;

  return justSpotted;
}

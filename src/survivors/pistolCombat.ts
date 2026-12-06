import type { CityObstacle, EnemyEntity, ProjectileEntity } from './types';
import type { CameraAimRay } from './cameraRig';

export interface PistolShotResult {
  hitEnemy: EnemyEntity | null;
  headshot: boolean;
  damage: number;
  hitX: number;
  hitY: number;
  hitZ: number;
  hitWall: boolean;
  tracer: ProjectileEntity;
}

function intersectRayBuildingDistance(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  obs: CityObstacle,
  groundY: number,
  maxDist: number
): number | null {
  if (obs.kind !== 'building') return null;

  const minY = groundY - 2;
  const maxY = groundY + obs.height;
  let tmin = 0;
  let tmax = maxDist;

  const axes: Array<[number, number, number, number]> = [
    [ox, dx, obs.minX, obs.maxX],
    [oy, dy, minY, maxY],
    [oz, dz, obs.minY, obs.maxY],
  ];

  for (let i = 0; i < 3; i++) {
    const [o, d, minB, maxB] = axes[i];
    if (Math.abs(d) < 1e-6) {
      if (o < minB || o > maxB) return null;
    } else {
      const inv = 1 / d;
      let t1 = (minB - o) * inv;
      let t2 = (maxB - o) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }

  return tmin > 0 ? tmin : null;
}

function intersectRayEnemy(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  enemy: EnemyEntity,
  enemyGroundY: number,
  maxDist: number
): { t: number; hitY: number; headshot: boolean } | null {
  const horizSq = dx * dx + dz * dz;
  const height = enemy.type === 'brute' ? 11.2 : enemy.type === 'runner' ? 8.2 : 8.6;
  const hitRadius = enemy.radius * 1.18;

  if (horizSq < 1e-6) return null;

  const relX = ox - enemy.x;
  const relZ = oz - enemy.y;
  const b = relX * dx + relZ * dz;
  const c = relX * relX + relZ * relZ - hitRadius * hitRadius;
  const disc = b * b - horizSq * c;
  if (disc < 0) return null;

  const sqrtDisc = Math.sqrt(disc);
  const t0 = (-b - sqrtDisc) / horizSq;
  const t1 = (-b + sqrtDisc) / horizSq;
  const t = t0 > 0.5 ? t0 : t1 > 0.5 ? t1 : -1;
  if (t <= 0 || t > maxDist) return null;

  const hitY = oy + dy * t;
  const localY = hitY - enemyGroundY;
  if (localY < -0.5 || localY > height + 0.8) return null;

  const headshot = localY >= height * 0.64;
  return { t, hitY, headshot };
}

/**
 * Fires a 9mm pistol shot along the 3D crosshair aim ray, resolving wall occlusion,
 * zombie body/headshot hitboxes, and creating a fast visual bullet tracer.
 */
export function firePistolShot(params: {
  ray: CameraAimRay;
  playerX: number;
  playerZ: number;
  muzzleGroundY: number;
  enemies: EnemyEntity[];
  obstacles: readonly CityObstacle[];
  getGroundY: (x: number, z: number) => number;
  baseDamage?: number;
  damageMultiplier?: number;
  nextId: number;
  maxRange?: number;
}): PistolShotResult {
  const {
    ray,
    playerX,
    playerZ,
    muzzleGroundY,
    enemies,
    obstacles,
    getGroundY,
    baseDamage = 34,
    damageMultiplier = 1,
    nextId,
    maxRange = 260,
  } = params;

  const minDot = (playerX - ray.originX) * ray.dirX + (playerZ - ray.originZ) * ray.dirZ - 1.5;

  let closestWallT = maxRange;
  let hitWall = false;
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const gY = getGroundY((obs.minX + obs.maxX) * 0.5, (obs.minY + obs.maxY) * 0.5);
    const t = intersectRayBuildingDistance(
      ray.originX,
      ray.originY,
      ray.originZ,
      ray.dirX,
      ray.dirY,
      ray.dirZ,
      obs,
      gY,
      closestWallT
    );
    if (t !== null && t >= minDot && t < closestWallT) {
      closestWallT = t;
      hitWall = true;
    }
  }

  let bestEnemy: EnemyEntity | null = null;
  let bestT = closestWallT;
  let bestHitY = ray.originY + ray.dirY * closestWallT;
  let bestHeadshot = false;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const eGroundY = getGroundY(e.x, e.y);
    const hit = intersectRayEnemy(
      ray.originX,
      ray.originY,
      ray.originZ,
      ray.dirX,
      ray.dirY,
      ray.dirZ,
      e,
      eGroundY,
      bestT
    );
    if (hit && hit.t >= minDot && hit.t < bestT) {
      bestT = hit.t;
      bestEnemy = e;
      bestHitY = hit.hitY;
      bestHeadshot = hit.headshot;
    }
  }

  const hitX = ray.originX + ray.dirX * bestT;
  const hitZ = ray.originZ + ray.dirZ * bestT;
  const damage = bestEnemy
    ? Math.round(baseDamage * damageMultiplier * (bestHeadshot ? 2.1 : 1.0))
    : 0;

  // Spawn visual tracer from player's pistol muzzle toward the 3D aim point
  const aimYaw = Math.atan2(ray.dirZ, ray.dirX);
  const muzzleX = playerX + Math.cos(aimYaw) * 2.5;
  const muzzleZ = playerZ + Math.sin(aimYaw) * 2.5;
  const tdx = hitX - muzzleX;
  const tdz = hitZ - muzzleZ;
  const tDist = Math.max(0.1, Math.hypot(tdx, tdz));
  const tracerSpeed = 420;
  const tracerAngle = Math.atan2(tdz, tdx);

  const tracer: ProjectileEntity = {
    id: nextId,
    type: 'bullet',
    x: muzzleX,
    y: muzzleZ,
    vx: (tdx / tDist) * tracerSpeed,
    vy: (tdz / tDist) * tracerSpeed,
    damage: 0, // hitscan already resolved damage cleanly
    radius: 1.4,
    pierce: 1,
    duration: Math.min(0.24, tDist / tracerSpeed),
    rotation: tracerAngle,
    hitEnemyIds: new Set<number>(),
  };

  // Suppress unused variable warning while keeping signature informative
  void muzzleGroundY;

  return {
    hitEnemy: bestEnemy,
    headshot: bestHeadshot,
    damage,
    hitX,
    hitY: bestHitY,
    hitZ,
    hitWall: !bestEnemy && hitWall,
    tracer,
  };
}

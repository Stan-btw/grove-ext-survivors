import type { CityObstacle, EnemyEntity } from './types';
import { DIORAMA_HALF_SIZE, resolveObstacleCollisions } from './voxelCity';

/**
 * Check whether moving a step `(nx, ny)` collides with any building obstacle.
 */
function findBlockingObstacle(
  x: number,
  y: number,
  radius: number,
  obstacles: CityObstacle[]
): CityObstacle | null {
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const cx = Math.max(obs.minX, Math.min(x, obs.maxX));
    const cy = Math.max(obs.minY, Math.min(y, obs.maxY));
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy < radius * radius) {
      return obs;
    }
  }
  return null;
}

/**
 * Move an enemy toward `(targetX, targetY)`, steering smoothly around building
 * corners when a direct vector is blocked by an obstacle.
 */
export function moveEnemyTowardTarget(
  enemy: EnemyEntity,
  targetX: number,
  targetY: number,
  obstacles: CityObstacle[],
  dt: number,
  halfSize = DIORAMA_HALF_SIZE
): void {
  const dx = targetX - enemy.x;
  const dy = targetY - enemy.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= 1) return;

  const dirX = dx / dist;
  const dirY = dy / dist;
  const stepDist = enemy.speed * dt;

  // Flying / phasing enemies ignore building collisions
  if (enemy.type === 'bat' || enemy.type === 'ghost') {
    enemy.x += dirX * stepDist;
    enemy.y += dirY * stepDist;
    return;
  }

  const colRadius = enemy.radius * 0.85;
  const probeDist = Math.max(stepDist, colRadius + 4);
  const probeX = enemy.x + dirX * probeDist;
  const probeY = enemy.y + dirY * probeDist;

  const blocker = findBlockingObstacle(probeX, probeY, colRadius, obstacles);
  let moveX = dirX;
  let moveY = dirY;

  if (blocker) {
    // Choose tangent direction around the building toward the player
    const obsCx = (blocker.minX + blocker.maxX) / 2;
    const obsCy = (blocker.minY + blocker.maxY) / 2;

    // Candidate perpendicular tangents
    const t1x = -dirY;
    const t1y = dirX;
    const t2x = dirY;
    const t2y = -dirX;

    // Prefer the tangent pointing away from the obstacle center or closer to the player
    const awayX = enemy.x - obsCx;
    const awayY = enemy.y - obsCy;
    const dot1 = t1x * awayX + t1y * awayY;
    const dot2 = t2x * awayX + t2y * awayY;

    if (Math.abs(dot1 - dot2) > 0.5) {
      if (dot1 >= dot2) {
        moveX = t1x;
        moveY = t1y;
      } else {
        moveX = t2x;
        moveY = t2y;
      }
    } else {
      // Fallback: pick whichever corner-aligned tangent brings us closer to target
      const d1 = Math.hypot(enemy.x + t1x * 16 - targetX, enemy.y + t1y * 16 - targetY);
      const d2 = Math.hypot(enemy.x + t2x * 16 - targetX, enemy.y + t2y * 16 - targetY);
      if (d1 <= d2) {
        moveX = t1x;
        moveY = t1y;
      } else {
        moveX = t2x;
        moveY = t2y;
      }
    }

    // Blend slightly toward forward direction so enemy hugs corners smoothly
    moveX = moveX * 0.88 + dirX * 0.12;
    moveY = moveY * 0.88 + dirY * 0.12;
    const len = Math.max(0.001, Math.hypot(moveX, moveY));
    moveX /= len;
    moveY /= len;
  }

  const nextX = enemy.x + moveX * stepDist;
  const nextY = enemy.y + moveY * stepDist;
  const res = resolveObstacleCollisions(nextX, nextY, colRadius, obstacles, halfSize);
  enemy.x = res.x;
  enemy.y = res.y;
}

/**
 * Push overlapping enemies gently apart so hordes remain readable instead of
 * collapsing onto a single coordinate.
 */
export function applyEnemySeparation(enemies: EnemyEntity[], dt: number): void {
  const count = enemies.length;
  if (count < 2) return;

  const strength = Math.min(1, dt * 10);
  for (let i = 0; i < count; i++) {
    const a = enemies[i];
    for (let j = i + 1; j < count; j++) {
      const b = enemies[j];
      const minDist = (a.radius + b.radius) * 0.9;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < minDist * minDist) {
        if (distSq > 0.0004) {
          const dist = Math.sqrt(distSq);
          const push = ((minDist - dist) * 0.5) * strength;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        } else {
          // Exact overlap: nudge deterministically by ID
          const angle = ((a.id + b.id) % 12) * (Math.PI / 6);
          const push = 1.2 * strength;
          a.x -= Math.cos(angle) * push;
          a.y -= Math.sin(angle) * push;
          b.x += Math.cos(angle) * push;
          b.y += Math.sin(angle) * push;
        }
      }
    }
  }
}

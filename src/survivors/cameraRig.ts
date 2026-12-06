import type { CityObstacle } from './types';

export type CameraMode = 'iso' | 'fps' | 'tps';

export interface TpsCameraPose {
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  effectiveDistance: number;
}

const CAMERA_CYCLE: Record<CameraMode, CameraMode> = {
  iso: 'tps',
  tps: 'fps',
  fps: 'tps',
};

export function cycleCameraMode(current: CameraMode): CameraMode {
  return CAMERA_CYCLE[current] ?? 'tps';
}

export interface CameraAimRay {
  originX: number;
  originY: number;
  originZ: number;
  dirX: number;
  dirY: number;
  dirZ: number;
}

/**
 * Exponentially damps vertical ground-step transitions so stepping across voxel
 * ledges feels smooth in FPS, TPS, and isometric views, while snapping on teleports.
 */
export function smoothVerticalOffset(
  current: number | null,
  target: number,
  dt: number,
  speed = 10
): number {
  if (current === null || Math.abs(target - current) > 24) {
    return target;
  }
  if (dt <= 0) {
    return current;
  }
  const alpha = 1 - Math.exp(-speed * Math.min(dt, 0.1));
  const next = current + (target - current) * alpha;
  return Math.abs(target - next) < 0.01 ? target : next;
}

/**
 * Computes an over-the-shoulder third-person camera pose with a spring-arm ray check
 * against tall city buildings so narrow alleys and ledges never clip the camera inside walls.
 */
export function computeTpsCameraPose(params: {
  playerX: number;
  playerZ: number;
  groundY?: number;
  yaw: number;
  pitch: number;
  obstacles: readonly CityObstacle[];
  maxDistance?: number;
  halfBounds?: number;
  getGroundY?: (x: number, z: number) => number;
}): TpsCameraPose {
  const {
    playerX,
    playerZ,
    groundY = 0,
    yaw,
    pitch,
    obstacles,
    maxDistance = 30,
    halfBounds = 250,
    getGroundY,
  } = params;

  const clampedPitch = Math.max(-0.82, Math.min(0.32, pitch));
  const fx = Math.cos(yaw);
  const fz = Math.sin(yaw);
  const rx = -fz;
  const rz = fx;

  // Right-shoulder pivot gives clear center line-of-sight past the voxel survivor
  const shoulderOffset = 2.4;
  const pivotX = playerX + rx * shoulderOffset;
  const pivotY = groundY + 8.4;
  const pivotZ = playerZ + rz * shoulderOffset;

  const cosP = Math.cos(clampedPitch);
  const dirX = fx * cosP;
  const dirY = Math.sin(clampedPitch);
  const dirZ = fz * cosP;

  const minDistance = 7.5;
  const steps = 12;
  let effectiveDistance = maxDistance;

  for (let i = 1; i <= steps; i++) {
    const dist = (maxDistance * i) / steps;
    const sx = pivotX - dirX * dist;
    const sz = pivotZ - dirZ * dist;
    const floorAtSample = getGroundY ? getGroundY(sx, sz) : groundY;
    const sy = Math.max(Math.max(groundY, floorAtSample) + 2.4, pivotY - dirY * dist);

    let blocked = Math.abs(sx) > halfBounds || Math.abs(sz) > halfBounds;
    if (!blocked) {
      for (const obs of obstacles) {
        if (obs.kind !== 'building') continue;
        if (obs.height < sy - groundY - 1.2) continue;
        const pad = 1.8;
        if (
          sx >= obs.minX - pad &&
          sx <= obs.maxX + pad &&
          sz >= obs.minY - pad &&
          sz <= obs.maxY + pad
        ) {
          blocked = true;
          break;
        }
      }
    }

    if (blocked) {
      effectiveDistance = Math.max(minDistance, (maxDistance * (i - 1)) / steps);
      break;
    }
  }

  const camX = Math.max(-halfBounds, Math.min(halfBounds, pivotX - dirX * effectiveDistance));
  const camZ = Math.max(-halfBounds, Math.min(halfBounds, pivotZ - dirZ * effectiveDistance));
  const floorAtCam = getGroundY ? getGroundY(camX, camZ) : groundY;
  const camY = Math.max(Math.max(groundY, floorAtCam) + 2.4, pivotY - dirY * effectiveDistance);

  return {
    camX,
    camY,
    camZ,
    lookX: pivotX + dirX * 28,
    lookY: Math.max(1.2, pivotY + dirY * 28),
    lookZ: pivotZ + dirZ * 28,
    effectiveDistance,
  };
}

/**
 * Computes the 3D world ray passing through the center crosshair in FPS or TPS mode.
 */
export function computeCameraAimRay(params: {
  mode: CameraMode;
  playerX: number;
  playerZ: number;
  groundY?: number;
  yaw: number;
  pitch: number;
  obstacles: readonly CityObstacle[];
  tpsDistance?: number;
  halfBounds?: number;
  getGroundY?: (x: number, z: number) => number;
}): CameraAimRay {
  const {
    mode,
    playerX,
    playerZ,
    groundY = 0,
    yaw,
    pitch,
    obstacles,
    tpsDistance = 26,
    halfBounds = 250,
    getGroundY,
  } = params;

  if (mode === 'fps') {
    const cosP = Math.cos(pitch);
    return {
      originX: playerX,
      originY: groundY + 7.4,
      originZ: playerZ,
      dirX: Math.cos(yaw) * cosP,
      dirY: Math.sin(pitch),
      dirZ: Math.sin(yaw) * cosP,
    };
  }

  const pose = computeTpsCameraPose({
    playerX,
    playerZ,
    groundY,
    yaw,
    pitch,
    obstacles,
    maxDistance: tpsDistance,
    halfBounds,
    getGroundY,
  });
  const dx = pose.lookX - pose.camX;
  const dy = pose.lookY - pose.camY;
  const dz = pose.lookZ - pose.camZ;
  const len = Math.max(0.0001, Math.hypot(dx, dy, dz));
  return {
    originX: pose.camX,
    originY: pose.camY,
    originZ: pose.camZ,
    dirX: dx / len,
    dirY: dy / len,
    dirZ: dz / len,
  };
}

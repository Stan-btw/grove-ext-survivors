import { LIGHTING_PRESETS, type LightingMode } from './lighting';
import type {
  DamageNumber,
  DropEntity,
  EnemyEntity,
  GameState,
  NoisePulse,
  PlayerEntity,
  PlayerStats,
} from './types';
import type { CameraMode } from './cameraRig';

export interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
}

export interface Overlay2DParams {
  ctx: CanvasRenderingContext2D;
  state: GameState;
  width: number;
  height: number;
  cameraMode: CameraMode;
  lightingMode: LightingMode;
  fpsYaw: number;
  player: PlayerEntity;
  stats: PlayerStats;
  enemies: EnemyEntity[];
  drops: DropEntity[];
  damageNumbers: DamageNumber[];
  project: (wx: number, wy: number, wz: number, width: number, height: number) => ProjectedPoint;
  getGroundY?: (x: number, z: number) => number;
  hitMarkerTimer?: number;
  hitMarkerHeadshot?: boolean;
  crosshairSpread?: number;
  noisePulses?: NoisePulse[];
}

function drawOffscreenArrow(
  ctx: CanvasRenderingContext2D,
  angle: number,
  width: number,
  height: number,
  color: string,
  label: string
): void {
  const pad = 26;
  const cx = width / 2;
  const cy = height / 2 + 20;
  const maxX = width / 2 - pad;
  const maxY = height / 2 - pad - 24;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const t = Math.min(
    Math.abs(cos) > 0.001 ? maxX / Math.abs(cos) : Infinity,
    Math.abs(sin) > 0.001 ? maxY / Math.abs(sin) : Infinity
  );
  const ix = cx + cos * t;
  const iy = cy + sin * t;

  ctx.save();
  ctx.translate(ix, iy);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-6, -6);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (label) {
    ctx.save();
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(label, ix, iy + (sin > 0 ? -10 : 14));
    ctx.restore();
  }
}

function drawFpsRadarAndCrosshair(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fpsYaw: number,
  player: PlayerEntity,
  stats: PlayerStats,
  enemies: EnemyEntity[],
  drops: DropEntity[],
  cameraMode: CameraMode,
  hitMarkerTimer = 0,
  hitMarkerHeadshot = false,
  crosshairSpread = 0,
  noisePulses: NoisePulse[] = []
): void {
  // Tactical shooter crosshair in both FPS and TPS
  const cx = width / 2;
  const cy = height / 2;
  const gap = (cameraMode === 'fps' ? 4.5 : 5.5) + crosshairSpread * 8;
  const arm = cameraMode === 'fps' ? 6.5 : 5.5;

  ctx.save();
  // Dark outline for contrast across Day / Dusk / Night lighting
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - gap - arm, cy);
  ctx.lineTo(cx - gap, cy);
  ctx.moveTo(cx + gap, cy);
  ctx.lineTo(cx + gap + arm, cy);
  ctx.moveTo(cx, cy - gap - arm);
  ctx.lineTo(cx, cy - gap);
  ctx.moveTo(cx, cy + gap);
  ctx.lineTo(cx, cy + gap + arm);
  ctx.stroke();

  ctx.strokeStyle = stats.isReloading ? 'rgba(251, 191, 36, 0.85)' : 'rgba(241, 245, 249, 0.92)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Center dot
  ctx.fillStyle = stats.isReloading ? 'rgba(251, 191, 36, 0.95)' : 'rgba(56, 228, 255, 0.95)';
  ctx.fillRect(cx - 1, cy - 1, 2, 2);

  // Reload progress ring around crosshair
  if (stats.isReloading) {
    const progress = Math.max(0, Math.min(1, stats.reloadProgress ?? 0));
    ctx.beginPath();
    ctx.arc(cx, cy, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Hitmarker flash on zombie hit
  if (hitMarkerTimer > 0) {
    const alpha = Math.min(1, hitMarkerTimer * 7);
    ctx.strokeStyle = hitMarkerHeadshot
      ? `rgba(250, 204, 21, ${alpha.toFixed(2)})`
      : `rgba(248, 113, 113, ${alpha.toFixed(2)})`;
    ctx.lineWidth = hitMarkerHeadshot ? 2.2 : 1.7;
    const inner = 5;
    const outer = hitMarkerHeadshot ? 12 : 10;
    ctx.beginPath();
    ctx.moveTo(cx - outer, cy - outer);
    ctx.lineTo(cx - inner, cy - inner);
    ctx.moveTo(cx + outer, cy - outer);
    ctx.lineTo(cx + inner, cy - inner);
    ctx.moveTo(cx - outer, cy + outer);
    ctx.lineTo(cx - inner, cy + inner);
    ctx.moveTo(cx + outer, cy + outer);
    ctx.lineTo(cx + inner, cy + inner);
    ctx.stroke();
  }
  ctx.restore();

  // 360-degree Threat & Noise Radar (bottom-right)
  const r = 54;
  const rcx = width - r - 18;
  const rcy = height - r - 28;
  const range = 220;
  const fx = Math.cos(fpsYaw);
  const fz = Math.sin(fpsYaw);
  const rx = -fz;
  const rz = fx;

  ctx.save();
  ctx.beginPath();
  ctx.arc(rcx, rcy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 14, 24, 0.75)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.stroke();

  // Clip radar contents inside circle when supported
  if (typeof ctx.clip === 'function') {
    ctx.beginPath();
    ctx.arc(rcx, rcy, r - 1, 0, Math.PI * 2);
    ctx.clip();
  }

  // FOV wedge pointing UP
  ctx.beginPath();
  ctx.moveTo(rcx, rcy);
  ctx.arc(rcx, rcy, r - 2, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62);
  ctx.closePath();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.fill();

  // Expanding noise rings on radar
  for (const np of noisePulses) {
    const progress = 1 - Math.max(0, np.life / np.maxLife);
    const radPx = Math.min(r - 2, (np.radius * (0.25 + progress * 0.75) / range) * (r - 5));
    const dx = np.x - player.x;
    const dz = np.y - player.y;
    const localR = dx * rx + dz * rz;
    const localF = dx * fx + dz * fz;
    const scale = (r - 5) / range;
    const alpha = (1 - progress) * 0.75;
    ctx.strokeStyle =
      np.kind === 'gunshot'
        ? `rgba(248, 113, 113, ${alpha.toFixed(2)})`
        : `rgba(251, 191, 36, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(rcx + localR * scale, rcy - localF * scale, Math.max(2, radPx), 0, Math.PI * 2);
    ctx.stroke();
  }

  const plotDot = (wx: number, wz: number, size: number, color: string) => {
    const dx = wx - player.x;
    const dz = wz - player.y;
    const localR = dx * rx + dz * rz;
    const localF = dx * fx + dz * fz;
    const dist = Math.hypot(localR, localF);
    const clamped = Math.min(dist, range);
    const scale = dist > 0.01 ? (clamped / range) * (r - 5) / dist : 0;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(rcx + localR * scale, rcy - localF * scale, size, 0, Math.PI * 2);
    ctx.fill();
  };

  for (const d of drops) {
    if (d.type === 'chicken') plotDot(d.x, d.y, 2.8, '#4ade80');
    else if (d.type === 'chest') plotDot(d.x, d.y, 3.2, '#facc15');
    else if (d.type === 'magnet') plotDot(d.x, d.y, 2.8, '#38bdf8');
    else if (d.type === 'rosary') plotDot(d.x, d.y, 2.8, '#fde047');
    else plotDot(d.x, d.y, 1.1, 'rgba(96, 165, 250, 0.55)');
  }

  for (const e of enemies) {
    if (e.type === 'boss') {
      plotDot(e.x, e.y, 4.4, '#ffd700');
      plotDot(e.x, e.y, 2.8, '#ef4444');
    } else if (e.aiState === 'chase') {
      plotDot(e.x, e.y, e.type === 'brute' ? 3.0 : 2.2, '#ef4444');
    } else if (e.aiState === 'investigate') {
      plotDot(e.x, e.y, 2.1, '#f59e0b');
    } else {
      plotDot(e.x, e.y, 1.7, 'rgba(148, 163, 184, 0.72)');
    }
  }

  // Player marker
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(rcx, rcy - 4.5);
  ctx.lineTo(rcx - 3.5, rcy + 3.5);
  ctx.lineTo(rcx + 3.5, rcy + 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function renderSurvivorsOverlay2D(params: Overlay2DParams): void {
  const {
    ctx,
    state,
    width,
    height,
    cameraMode,
    lightingMode,
    fpsYaw,
    player,
    stats,
    enemies,
    drops,
    damageNumbers,
    project,
    getGroundY,
    hitMarkerTimer = 0,
    hitMarkerHeadshot = false,
    crosshairSpread = 0,
    noisePulses = [],
  } = params;

  const groundAt = getGroundY ?? (() => 0);
  ctx.clearRect(0, 0, width, height);
  if (state === 'title') return;

  const isPerspective = cameraMode === 'fps' || cameraMode === 'tps';
  const centerScr = isPerspective
    ? { x: width / 2, y: height / 2 }
    : project(player.x, groundAt(player.x, player.y) + 4, player.y, width, height);

  const edgeAlpha = LIGHTING_PRESETS[lightingMode].vignetteEdgeAlpha;
  if (edgeAlpha > 0) {
    const vig = ctx.createRadialGradient(
      centerScr.x,
      centerScr.y,
      Math.min(width, height) * 0.42,
      centerScr.x,
      centerScr.y,
      Math.max(width, height) * 0.88
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.7, `rgba(6, 10, 22, ${(edgeAlpha * 0.35).toFixed(2)})`);
    vig.addColorStop(1, `rgba(4, 8, 18, ${edgeAlpha.toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // Low-HP crimson pulse
  const hpRatio = stats.hp / Math.max(1, stats.maxHp);
  if (hpRatio > 0 && hpRatio < 0.25) {
    const pulse = 0.22 + (Math.sin(performance.now() * 0.008) * 0.5 + 0.5) * 0.2;
    const danger = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.36,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.78
    );
    danger.addColorStop(0, 'rgba(220, 38, 38, 0)');
    danger.addColorStop(1, `rgba(220, 38, 38, ${pulse.toFixed(2)})`);
    ctx.fillStyle = danger;
    ctx.fillRect(0, 0, width, height);
  }

  // Enemy health bars & zombie alert badges (! / ?)
  for (const e of enemies) {
    const showHp = e.hp < e.maxHp;
    const showAlert = (e.alertIndicatorTimer ?? 0) > 0;
    if (!showHp && !showAlert) continue;

    const topH = e.type === 'boss' ? 20 : e.type === 'brute' ? 12.5 : 10.5;
    const scr = project(e.x, groundAt(e.x, e.y) + topH, e.y, width, height);
    if (!scr.visible) continue;

    if (showHp) {
      const barW = e.type === 'boss' ? 46 : 22;
      const barH = e.type === 'boss' ? 4.5 : 3;
      const pct = Math.max(0, e.hp / e.maxHp);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillRect(scr.x - barW / 2 - 1, scr.y - 1, barW + 2, barH + 2);
      ctx.fillStyle = e.type === 'boss' ? '#ffd700' : '#ef4444';
      ctx.fillRect(scr.x - barW / 2, scr.y, barW * pct, barH);
    }

    if (showAlert) {
      ctx.save();
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      const symbol = e.aiState === 'chase' ? '!' : '?';
      const yOff = showHp ? -6 : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillText(symbol, scr.x + 1, scr.y + yOff + 1);
      ctx.fillStyle = e.aiState === 'chase' ? '#ef4444' : '#f59e0b';
      ctx.fillText(symbol, scr.x, scr.y + yOff);
      ctx.restore();
    }
  }

  const checkOffscreen = (wx: number, wz: number, color: string, label: string) => {
    const pad = 26;
    const scr = project(wx, groundAt(wx, wz) + 6, wz, width, height);
    if (
      scr.visible &&
      scr.x >= pad &&
      scr.x <= width - pad &&
      scr.y >= pad + 40 &&
      scr.y <= height - pad
    ) {
      return;
    }

    let angle: number;
    if (isPerspective) {
      const fx = Math.cos(fpsYaw);
      const fz = Math.sin(fpsYaw);
      const dx = wx - player.x;
      const dz = wz - player.y;
      const localR = dx * -fz + dz * fx;
      const localF = dx * fx + dz * fz;
      angle = Math.atan2(-localF, localR);
    } else {
      angle = Math.atan2(scr.y - (height / 2 + 20), scr.x - width / 2);
    }
    drawOffscreenArrow(ctx, angle, width, height, color, label);
  };

  for (const e of enemies) {
    if (e.type === 'boss') checkOffscreen(e.x, e.y, '#ef4444', 'BOSS');
  }
  for (const d of drops) {
    if (d.type === 'chest') checkOffscreen(d.x, d.y, '#ffd700', 'CHEST');
    else if (d.type === 'magnet') checkOffscreen(d.x, d.y, '#38bdf8', '');
    else if (d.type === 'rosary') checkOffscreen(d.x, d.y, '#fde047', '');
  }

  // Floating damage numbers
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  for (const dn of damageNumbers) {
    const floatHeight = groundAt(dn.x, dn.y) + 9 + (1 - dn.life / dn.maxLife) * 14;
    const scr = project(dn.x, floatHeight, dn.y, width, height);
    if (!scr.visible) continue;
    const alpha = Math.max(0, dn.life / dn.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#000000';
    ctx.fillText(dn.text, scr.x + 1.5, scr.y + 1.5);
    ctx.fillStyle = dn.color;
    ctx.fillText(dn.text, scr.x, scr.y);
    ctx.restore();
  }

  if (isPerspective) {
    drawFpsRadarAndCrosshair(
      ctx,
      width,
      height,
      fpsYaw,
      player,
      stats,
      enemies,
      drops,
      cameraMode,
      hitMarkerTimer,
      hitMarkerHeadshot,
      crosshairSpread,
      noisePulses
    );
  }
}

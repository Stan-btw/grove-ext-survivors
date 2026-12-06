import type {
  CityObstacle,
  EnemyEntity,
  LightningStrikeVisual,
  PlayerEntity,
  PlayerStats,
  ProjectileEntity,
  WeaponId,
} from './types';
import type { SurvivorsAudio } from './audio';

export interface CombatContext {
  player: PlayerEntity;
  stats: PlayerStats;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  lightningStrikes: LightningStrikeVisual[];
  weaponLevels: Map<WeaponId, number>;
  weaponCooldowns: Record<WeaponId, number>;
  garlicTickTimer: number;
  garlicRegenTimer: number;
  bibleAngle: number;
  bibleHitCooldowns: Map<number, number>;
  audio: SurvivorsAudio;
  nextId: () => number;
  addDamageNumber: (x: number, y: number, amount: number, color?: string) => void;
  addFloatingText: (x: number, y: number, text: string, color?: string) => void;
  createParticles: (x: number, y: number, count: number, customColor?: string) => void;
}

export function pointHitsObstacle(x: number, y: number, radius: number, obstacles: CityObstacle[]): boolean {
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (
      x + radius > obs.minX &&
      x - radius < obs.maxX &&
      y + radius > obs.minY &&
      y - radius < obs.maxY
    ) {
      return true;
    }
  }
  return false;
}

export function updateCombatWeapons(ctx: CombatContext, dt: number): void {
  const { player, stats, enemies, projectiles, weaponLevels, weaponCooldowns, audio } = ctx;

  // 1. Magic Wand
  const wandLevel = weaponLevels.get('wand') ?? 0;
  if (wandLevel > 0) {
    weaponCooldowns.wand -= dt;
    if (weaponCooldowns.wand <= 0) {
      const baseCd = wandLevel >= 5 ? 0.7 : 0.9;
      weaponCooldowns.wand = baseCd * stats.cooldownMultiplier;

      const count = wandLevel >= 4 ? 3 : wandLevel >= 2 ? 2 : 1;
      const damage = (15 + (wandLevel >= 3 ? 10 : 0)) * stats.damageMultiplier;
      const pierce = wandLevel >= 5 ? 2 : 1;

      const sorted = [...enemies].sort((a, b) => {
        const da = Math.hypot(a.x - player.x, a.y - player.y);
        const db = Math.hypot(b.x - player.x, b.y - player.y);
        return da - db;
      });

      let fired = false;
      for (let i = 0; i < count && i < sorted.length; i++) {
        const target = sorted[i];
        const angle = Math.atan2(target.y - player.y, target.x - player.x);
        const speed = wandLevel >= 3 ? 185 : 145;

        projectiles.push({
          id: ctx.nextId(),
          type: 'wand',
          x: player.x,
          y: player.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          damage,
          radius: 4,
          pierce,
          duration: 2.5,
          rotation: angle,
          hitEnemyIds: new Set<number>(),
        });
        fired = true;
      }
      if (fired) audio.playShootWand();
    }
  }

  // 2. Garlic Aura
  const garlicLevel = weaponLevels.get('garlic') ?? 0;
  if (garlicLevel > 0) {
    ctx.garlicTickTimer += dt;
    ctx.garlicRegenTimer += dt;

    if (garlicLevel >= 5 && ctx.garlicRegenTimer >= 5.0) {
      ctx.garlicRegenTimer = 0;
      stats.hp = Math.min(stats.maxHp, stats.hp + 2);
      ctx.addFloatingText(player.x, player.y - 6, '+2', '#6fcf97');
    }

    if (ctx.garlicTickTimer >= 0.4) {
      ctx.garlicTickTimer = 0;
      const baseRadius = 22;
      const mult = garlicLevel >= 4 ? 1.6 : garlicLevel >= 2 ? 1.3 : 1.0;
      const radius = baseRadius * mult;
      const dmg = (garlicLevel >= 5 ? 16 : garlicLevel >= 3 ? 11 : 6) * stats.damageMultiplier;

      let hitAny = false;
      for (const enemy of enemies) {
        const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
        if (dist <= radius + enemy.radius) {
          enemy.hp -= dmg;
          enemy.hitFlashTimer = 0.1;
          if (garlicLevel >= 3) {
            const dx = enemy.x - player.x;
            const dy = enemy.y - player.y;
            const d = Math.max(0.1, Math.hypot(dx, dy));
            enemy.knockbackVx = (dx / d) * 60;
            enemy.knockbackVy = (dy / d) * 60;
          }
          ctx.addDamageNumber(enemy.x, enemy.y, Math.round(dmg));
          hitAny = true;
        }
      }
      if (hitAny) {
        audio.playGarlicHum();
      }
    }
  }

  // 3. Holy Bible (with per-enemy hit cooldown & floating damage numbers)
  for (const [enemyId, cd] of ctx.bibleHitCooldowns) {
    const nextCd = cd - dt;
    if (nextCd <= 0) ctx.bibleHitCooldowns.delete(enemyId);
    else ctx.bibleHitCooldowns.set(enemyId, nextCd);
  }

  const bibleLevel = weaponLevels.get('bible') ?? 0;
  if (bibleLevel > 0) {
    const rotSpeed = bibleLevel >= 3 ? 3.8 : 2.8;
    ctx.bibleAngle += rotSpeed * dt;
    const count = bibleLevel >= 5 ? 4 : bibleLevel >= 4 ? 3 : bibleLevel >= 2 ? 2 : 1;
    const radius = bibleLevel >= 5 ? 36 : 28;
    const dmg = (bibleLevel >= 3 ? 18 : 13) * stats.damageMultiplier;

    for (let i = 0; i < count; i++) {
      const angle = ctx.bibleAngle + (i * Math.PI * 2) / count;
      const bx = player.x + Math.cos(angle) * radius;
      const by = player.y + Math.sin(angle) * radius;

      for (const enemy of enemies) {
        if (ctx.bibleHitCooldowns.has(enemy.id)) continue;
        const dist = Math.hypot(enemy.x - bx, enemy.y - by);
        if (dist <= 7.5 + enemy.radius) {
          enemy.hp -= dmg;
          enemy.hitFlashTimer = 0.1;
          ctx.bibleHitCooldowns.set(enemy.id, 0.35);
          const dx = enemy.x - bx;
          const dy = enemy.y - by;
          const len = Math.max(0.1, Math.hypot(dx, dy));
          enemy.knockbackVx = (dx / len) * 45;
          enemy.knockbackVy = (dy / len) * 45;
          ctx.addDamageNumber(enemy.x, enemy.y, Math.round(dmg), '#ffd700');
          audio.playEnemyHit();
        }
      }
    }
  }

  // 4. Throwing Knife
  const knifeLevel = weaponLevels.get('knife') ?? 0;
  if (knifeLevel > 0) {
    weaponCooldowns.knife -= dt;
    if (weaponCooldowns.knife <= 0) {
      weaponCooldowns.knife = 0.75 * stats.cooldownMultiplier;
      const count = knifeLevel >= 4 ? 5 : knifeLevel >= 2 ? 3 : 2;
      const dmg = (knifeLevel >= 3 ? 16 : 10) * stats.damageMultiplier;
      const speed = knifeLevel >= 3 ? 215 : 170;
      const pierce = knifeLevel >= 5 ? 99 : 1;

      const baseAngle = player.facingAngle ?? (player.facing === 1 ? 0 : Math.PI);
      const spreadStep = 0.14;
      const startOffset = -((count - 1) / 2) * spreadStep;

      for (let i = 0; i < count; i++) {
        const angle = baseAngle + startOffset + i * spreadStep;
        projectiles.push({
          id: ctx.nextId(),
          type: 'knife',
          x: player.x,
          y: player.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          damage: dmg,
          radius: 3.5,
          pierce,
          duration: 1.8,
          rotation: angle,
          hitEnemyIds: new Set<number>(),
        });
      }
      audio.playKnife();
    }
  }

  // 5. Lightning Ring
  const lightningLevel = weaponLevels.get('lightning') ?? 0;
  if (lightningLevel > 0) {
    weaponCooldowns.lightning -= dt;
    if (weaponCooldowns.lightning <= 0) {
      weaponCooldowns.lightning = 2.4 * stats.cooldownMultiplier;
      const count = lightningLevel >= 4 ? 4 : lightningLevel >= 2 ? 2 : 1;
      const dmg =
        (35 + (lightningLevel >= 3 ? 20 : 0) + (lightningLevel >= 5 ? 35 : 0)) *
        stats.damageMultiplier;
      const blastRadius = lightningLevel >= 5 ? 26 : 16;

      const nearbyEnemies = enemies.filter(
        (e) => Math.hypot(e.x - player.x, e.y - player.y) < 165
      );

      let struckAny = false;
      for (let i = 0; i < count && nearbyEnemies.length > 0; i++) {
        const idx = Math.floor(Math.random() * nearbyEnemies.length);
        const target = nearbyEnemies.splice(idx, 1)[0];
        struckAny = true;

        ctx.lightningStrikes.push({
          x: target.x,
          y: target.y,
          timer: 0.25,
        });

        for (const e of enemies) {
          if (Math.hypot(e.x - target.x, e.y - target.y) <= blastRadius + e.radius) {
            e.hp -= dmg;
            e.hitFlashTimer = 0.15;
            ctx.addDamageNumber(e.x, e.y, Math.round(dmg), '#ffe600');
            ctx.createParticles(e.x, e.y, 6, '#4de1ff');
          }
        }
      }

      if (struckAny) {
        audio.playLightning();
      }
    }
  }
}

export function updateProjectiles(
  projectiles: ProjectileEntity[],
  enemies: EnemyEntity[],
  obstacles: CityObstacle[],
  dt: number,
  callbacks: {
    onHit: (enemy: EnemyEntity, proj: ProjectileEntity) => void;
    onWallImpact: (proj: ProjectileEntity) => void;
  }
): void {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.duration -= dt;

    if (pointHitsObstacle(p.x, p.y, p.radius * 0.6, obstacles)) {
      callbacks.onWallImpact(p);
      projectiles.splice(i, 1);
      continue;
    }

    const hitSet = p.hitEnemyIds ?? (p.hitEnemyIds = new Set<number>());
    for (const enemy of enemies) {
      if (hitSet.has(enemy.id)) continue;
      const dist = Math.hypot(enemy.x - p.x, enemy.y - p.y);
      if (dist <= p.radius + enemy.radius) {
        hitSet.add(enemy.id);
        callbacks.onHit(enemy, p);
        p.pierce -= 1;
        if (p.pierce <= 0) break;
      }
    }

    if (p.duration <= 0 || p.pierce <= 0) {
      projectiles.splice(i, 1);
    }
  }
}

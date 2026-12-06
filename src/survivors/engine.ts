import type {
  BossHudInfo,
  DamageNumber,
  DropEntity,
  EnemyEntity,
  EnemyType,
  GameState,
  LightningStrikeVisual,
  MetaUpgradeId,
  MetaUpgradesState,
  NoiseLevel,
  NoisePulse,
  Particle,
  PassiveId,
  PlayerEntity,
  PlayerStats,
  ProjectileEntity,
  UpgradeOption,
  WeaponId,
} from './types';
import { SurvivorsAudio } from './audio';
import { getAvailableUpgrades, PASSIVE_DEFINITIONS, WEAPON_DEFINITIONS } from './weapons';
import { VoxelDioramaRenderer, type CameraMode, type LightingMode } from './voxelRenderer';
import { computeCameraAimRay } from './cameraRig';
import {
  DIORAMA_HALF_SIZE,
  findNearestWalkablePoint,
  resolveObstacleCollisions,
} from './voxelCity';
import { gridToWorldX, gridToWorldZ, roadCenterX } from './voxelAutumnMap';
import { updateProjectiles } from './combatSystem';
import { firePistolShot } from './pistolCombat';
import {
  computeOffscreenSpawnDistance,
  createEnemyForWave,
  createZombieAt,
  populateCityWithZombies,
  spawnDistantZombieCluster,
} from './spawnDirector';
import { applyEnemySeparation } from './enemySteering';
import { emitNoiseToZombies, updateZombieAI } from './zombieAI';
import {
  loadBankCoins,
  loadMetaUpgrades,
  loadStarterWeapon,
  purchaseMetaUpgrade,
  saveBankCoins,
  saveStarterWeapon,
} from './metaProgression';

const HIGH_SCORE_TIME_KEY = 'grove_survivors_highscore_time';
const HIGH_SCORE_KILLS_KEY = 'grove_survivors_highscore_kills';
export const BASE_PLAYER_SPEED = 56;
export const MAX_PISTOL_AMMO = 12;
export const PISTOL_RELOAD_DURATION = 1.35;
export const PISTOL_FIRE_COOLDOWN = 0.22;
export const GUNSHOT_NOISE_RADIUS = 165;
export const SPRINT_NOISE_RADIUS = 68;

export interface EngineCallbacks {
  onStateChange: (state: GameState) => void;
  onStatsChange: (stats: PlayerStats) => void;
  onLevelUp: (options: UpgradeOption[]) => void;
  onWeaponLevelsChange: (levels: Map<WeaponId, number>) => void;
  onPassiveLevelsChange: (levels: Map<PassiveId, number>) => void;
  onCityChange?: (districtName: string, seed: number) => void;
  onHighScoresChange?: (time: number, kills: number) => void;
  onBossChange?: (boss: BossHudInfo | null) => void;
  onMetaChange?: (bankCoins: number, upgrades: MetaUpgradesState, starterWeapon: WeaponId) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
}

export class SurvivorsEngine {
  public state: GameState = 'title';
  public stats: PlayerStats;
  public player: PlayerEntity;
  public enemies: EnemyEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public drops: DropEntity[] = [];
  public damageNumbers: DamageNumber[] = [];
  public particles: Particle[] = [];
  public lightningStrikes: LightningStrikeVisual[] = [];

  public weaponLevels = new Map<WeaponId, number>();
  public passiveLevels = new Map<PassiveId, number>();

  public keysPressed = new Set<string>();
  public audio = new SurvivorsAudio();
  public voxelRenderer: VoxelDioramaRenderer;

  public camera = { x: 0, y: 0, width: 960, height: 600 };
  public highScoreTime = 0;
  public highScoreKills = 0;
  public bankCoins = 0;
  public metaUpgrades: MetaUpgradesState;
  public starterWeapon: WeaponId;
  public debugEnemiesDisabled = false;
  public debugGodMode = false;

  private nextId = 1;
  private spawnTimer = 0;
  private spawnInterval = 1.0;
  private bossSpawned = false;
  private bossDefeatedOnce = false;
  private garlicTickTimer = 0;
  private garlicRegenTimer = 0;
  private bibleAngle = 0;
  private bibleHitCooldowns = new Map<number, number>();
  private screenShake = 0;
  private trainKnockTimer = 0;
  private weaponCooldowns: Record<WeaponId, number> = {
    pistol: 0,
    wand: 0,
    garlic: 0,
    bible: 0,
    knife: 0,
    lightning: 0,
  };
  private ammo = MAX_PISTOL_AMMO;
  private isReloading = false;
  private reloadTimer = 0;
  private pistolCooldown = 0;
  private recoil = 0;
  private hitMarkerTimer = 0;
  private hitMarkerHeadshot = false;
  private noisePulses: NoisePulse[] = [];
  private sprintNoiseTimer = 0;
  private noiseDisplayTimer = 0;
  private activeNoiseLevel: NoiseLevel = 'silent';
  private activeNoiseRadius = 0;
  private alertSoundCooldown = 0;
  private ambientCheckTimer = 0;

  private callbacks: EngineCallbacks;
  private canvas: HTMLCanvasElement;
  private animFrameId: number | null = null;
  private lastTime = 0;
  private lastRenderDt = 0.016;
  private suspended = false;
  private dirtyRender = true;
  private edgeTurnInput = 0;
  private titleFrameAccum = 0;
  private hudSyncTimer = 0;
  private lastSyncedHp = -1;
  private lastSyncedLevel = 1;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: EngineCallbacks,
    overlayCanvas?: HTMLCanvasElement | null
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.voxelRenderer = new VoxelDioramaRenderer(canvas, overlayCanvas);

    try {
      this.highScoreTime = Number(localStorage.getItem(HIGH_SCORE_TIME_KEY) || '0');
      this.highScoreKills = Number(localStorage.getItem(HIGH_SCORE_KILLS_KEY) || '0');
    } catch {
      // ignore
    }

    this.bankCoins = loadBankCoins();
    this.metaUpgrades = loadMetaUpgrades();
    this.starterWeapon = loadStarterWeapon();

    this.stats = this.createDefaultStats();
    this.player = this.createDefaultPlayer();
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;

    this.callbacks.onCityChange?.(
      this.voxelRenderer.city.layout.districtName,
      this.voxelRenderer.city.layout.seed
    );
    this.callbacks.onMetaChange?.(this.bankCoins, this.metaUpgrades, this.starterWeapon);
  }

  public get districtName(): string {
    return this.voxelRenderer.city.layout.districtName;
  }

  public get citySeed(): number {
    return this.voxelRenderer.city.layout.seed;
  }

  public get lightingMode(): LightingMode {
    return this.voxelRenderer.lightingMode;
  }

  public get cameraMode(): CameraMode {
    return this.voxelRenderer.cameraMode;
  }

  public toggleCameraMode(): CameraMode {
    const mode = this.voxelRenderer.toggleCameraMode();
    if (mode === 'fps') {
      if (this.player.facingAngle !== undefined) {
        this.voxelRenderer.fpsYaw = this.player.facingAngle;
      }
      this.voxelRenderer.fpsPitch = 0.02;
    } else if (mode === 'tps') {
      if (this.player.facingAngle !== undefined) {
        this.voxelRenderer.fpsYaw = this.player.facingAngle;
      }
      this.voxelRenderer.fpsPitch = -0.05;
    }
    this.callbacks.onCameraModeChange?.(mode);
    this.markRenderDirty();
    return mode;
  }

  public rotateCamera(movementX: number, movementY: number): void {
    if (this.voxelRenderer.cameraMode === 'iso') return;
    const sens = 0.0026;
    this.voxelRenderer.rotateFps(movementX * sens, -movementY * sens);
    this.player.facingAngle = this.voxelRenderer.fpsYaw;
    this.markRenderDirty();
  }

  public setEdgeTurnInput(input: number): void {
    this.edgeTurnInput = Math.max(-1, Math.min(1, input));
  }

  public cycleLightingMode(): LightingMode {
    const mode = this.voxelRenderer.cycleLightingMode();
    this.markRenderDirty();
    return mode;
  }

  public setSuspended(suspended: boolean): void {
    if (this.suspended === suspended) return;
    this.suspended = suspended;
    if (suspended) {
      this.stopLoop();
    } else {
      this.markRenderDirty();
    }
  }

  private markRenderDirty(): void {
    this.dirtyRender = true;
    if (!this.suspended && this.animFrameId === null) {
      this.startLoop();
    }
  }

  public setStarterWeapon(weapon: WeaponId): void {
    this.starterWeapon = weapon;
    saveStarterWeapon(weapon);
    this.callbacks.onMetaChange?.(this.bankCoins, this.metaUpgrades, this.starterWeapon);
  }

  public buyMetaUpgrade(id: MetaUpgradeId): boolean {
    const res = purchaseMetaUpgrade(id, this.bankCoins, this.metaUpgrades);
    if (!res.purchased) return false;
    this.bankCoins = res.coins;
    this.metaUpgrades = res.upgrades;
    this.audio.playChest();
    this.callbacks.onMetaChange?.(this.bankCoins, this.metaUpgrades, this.starterWeapon);
    return true;
  }

  // ── Debug Sandbox Controls ─────────────────────────────────────
  public debugSetEnemiesDisabled(disabled: boolean): void {
    this.debugEnemiesDisabled = disabled;
    if (disabled) {
      this.enemies = [];
      this.callbacks.onBossChange?.(null);
    }
    this.markRenderDirty();
  }

  public debugSetGodMode(enabled: boolean): void {
    this.debugGodMode = enabled;
    if (enabled) {
      this.stats.hp = this.stats.maxHp;
      this.callbacks.onStatsChange(this.stats);
    }
    this.markRenderDirty();
  }

  public debugLevelUp(): void {
    if (this.state === 'title' || this.state === 'gameover') return;
    this.stats.xp = Math.max(this.stats.xp, this.stats.nextLevelXp);
    this.triggerLevelUp();
    this.callbacks.onStatsChange(this.stats);
    this.markRenderDirty();
  }

  public debugClearEnemies(): void {
    this.enemies = [];
    this.callbacks.onBossChange?.(null);
    this.markRenderDirty();
  }

  public debugSpawnBoss(): void {
    if (this.state === 'title' || this.state === 'gameover') return;
    const layout = this.voxelRenderer.city.layout;
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 55 + Math.random() * 25;
      const z = createZombieAt(
        this.nextId++,
        i === 0 ? 'brute' : i % 3 === 0 ? 'runner' : 'zombie',
        this.player.x + Math.cos(angle) * dist,
        this.player.y + Math.sin(angle) * dist,
        layout,
        'chase'
      );
      this.enemies.push(z);
    }
    this.addFloatingText(this.player.x, this.player.y - 12, 'HORDE !', '#ef4444');
    this.markRenderDirty();
  }

  public debugSkipTime(seconds = 60): void {
    this.stats.timeSurvived = Math.max(0, this.stats.timeSurvived + seconds);
    this.callbacks.onStatsChange(this.stats);
    this.markRenderDirty();
  }

  public debugAddCoins(amount = 100): void {
    this.stats.coins += amount;
    this.bankCoins += amount;
    saveBankCoins(this.bankCoins);
    this.callbacks.onStatsChange(this.stats);
    this.callbacks.onMetaChange?.(this.bankCoins, this.metaUpgrades, this.starterWeapon);
    this.markRenderDirty();
  }

  public debugMaxAllGear(): void {
    (Object.keys(WEAPON_DEFINITIONS) as WeaponId[]).forEach((id) => {
      this.weaponLevels.set(id, WEAPON_DEFINITIONS[id].maxLevel);
    });
    (Object.keys(PASSIVE_DEFINITIONS) as PassiveId[]).forEach((id) => {
      this.passiveLevels.set(id, PASSIVE_DEFINITIONS[id].maxLevel);
    });
    this.stats.damageMultiplier =
      this.getBaseDamageMultiplier() + (this.passiveLevels.get('spinach') ?? 0) * 0.15;
    this.stats.speed =
      this.getBaseSpeed() * (1.0 + (this.passiveLevels.get('boots') ?? 0) * 0.12);
    this.stats.pickupRadius =
      this.getBasePickupRadius() * (1.0 + (this.passiveLevels.get('magnet') ?? 0) * 0.4);
    this.stats.maxHp = 100 + this.metaUpgrades.vitality * 15 + 125;
    this.stats.hp = this.stats.maxHp;
    this.callbacks.onWeaponLevelsChange(new Map(this.weaponLevels));
    this.callbacks.onPassiveLevelsChange(new Map(this.passiveLevels));
    this.callbacks.onStatsChange(this.stats);
    this.markRenderDirty();
  }

  public debugTeleportToZone(zone: 'spawn' | 'neon' | 'shrine' | 'station'): void {
    const layout = this.voxelRenderer.city.layout;
    let tx = layout.spawnPoint.x;
    let ty = layout.spawnPoint.y;
    if (zone === 'neon') {
      tx = gridToWorldX(roadCenterX(22));
      ty = gridToWorldZ(22);
    } else if (zone === 'shrine') {
      tx = gridToWorldX(roadCenterX(48)) + 36;
      ty = gridToWorldZ(48);
    } else if (zone === 'station') {
      tx = gridToWorldX(roadCenterX(104));
      ty = gridToWorldZ(104);
    }
    const safe = findNearestWalkablePoint(tx, ty, this.player.radius, layout);
    this.player.x = safe.x;
    this.player.y = safe.y;
    this.camera.x = safe.x;
    this.camera.y = safe.y;
    this.markRenderDirty();
  }

  public regenerateCity(seed?: number): void {
    const city = this.voxelRenderer.regenerateCity(seed);
    const spawn = findNearestWalkablePoint(
      city.layout.spawnPoint.x,
      city.layout.spawnPoint.y,
      this.player.radius,
      city.layout
    );
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.camera.x = spawn.x;
    this.camera.y = spawn.y;
    this.callbacks.onCityChange?.(city.layout.districtName, city.layout.seed);
    this.markRenderDirty();
  }

  public adjustZoom(delta: number): void {
    if (this.voxelRenderer.cameraMode === 'tps') {
      this.voxelRenderer.setTpsDistance(this.voxelRenderer.tpsDistance - delta * 24);
    } else {
      this.voxelRenderer.setZoom(
        this.voxelRenderer.zoom + delta,
        this.canvas.width || 960,
        this.canvas.height || 600
      );
    }
    this.markRenderDirty();
  }

  public resize(width: number, height: number): void {
    this.camera.width = width;
    this.camera.height = height;
    this.voxelRenderer.resize(width, height);
    this.markRenderDirty();
  }

  public clearInputs(): void {
    this.keysPressed.clear();
    this.edgeTurnInput = 0;
  }

  private getBaseSpeed(): number {
    return BASE_PLAYER_SPEED * (1 + this.metaUpgrades.swiftness * 0.06);
  }

  private getBaseDamageMultiplier(): number {
    return 1.0 + this.metaUpgrades.might * 0.08;
  }

  private getBasePickupRadius(): number {
    return 38 * (1 + this.metaUpgrades.magnet * 0.15);
  }

  private createDefaultStats(): PlayerStats {
    const maxHp = 100 + this.metaUpgrades.vitality * 15;
    return {
      hp: maxHp,
      maxHp,
      speed: this.getBaseSpeed(),
      damageMultiplier: this.getBaseDamageMultiplier(),
      cooldownMultiplier: 1.0,
      pickupRadius: this.getBasePickupRadius(),
      level: 1,
      xp: 0,
      nextLevelXp: 10,
      kills: 0,
      coins: 0,
      timeSurvived: 0,
      ammo: MAX_PISTOL_AMMO,
      maxAmmo: MAX_PISTOL_AMMO,
      isReloading: false,
      reloadProgress: 0,
      noiseLevel: 'silent',
      noiseRadius: 0,
      aliveZombies: 0,
      isSprinting: false,
    };
  }

  private createDefaultPlayer(): PlayerEntity {
    const layout = this.voxelRenderer.city.layout;
    const spawn = findNearestWalkablePoint(
      layout.spawnPoint.x,
      layout.spawnPoint.y,
      4.5,
      layout
    );
    return {
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: 1,
      facingAngle: Math.PI / 4,
      radius: 4.5,
      invulnerableTimer: 0,
      walkFrame: 0,
      walkTimer: 0,
    };
  }

  public startNewGame(newRandomCity = true): void {
    if (newRandomCity) {
      this.regenerateCity();
    } else {
      this.voxelRenderer.clearDynamicEntities();
    }

    this.keysPressed.clear();
    this.stats = this.createDefaultStats();
    this.player = this.createDefaultPlayer();
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
    this.enemies = [];
    this.projectiles = [];
    this.drops = [];
    this.damageNumbers = [];
    this.particles = [];
    this.lightningStrikes = [];
    this.bibleHitCooldowns.clear();

    this.weaponLevels.clear();
    this.passiveLevels.clear();
    this.weaponLevels.set('pistol', 1);

    this.weaponCooldowns = {
      pistol: 0,
      wand: 0,
      garlic: 0,
      bible: 0,
      knife: 0,
      lightning: 0,
    };

    this.ammo = MAX_PISTOL_AMMO;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.pistolCooldown = 0;
    this.recoil = 0;
    this.hitMarkerTimer = 0;
    this.hitMarkerHeadshot = false;
    this.noisePulses = [];
    this.sprintNoiseTimer = 0;
    this.noiseDisplayTimer = 0;
    this.activeNoiseLevel = 'silent';
    this.activeNoiseRadius = 0;
    this.alertSoundCooldown = 0;
    this.ambientCheckTimer = 0;
    this.edgeTurnInput = 0;

    if (this.voxelRenderer.cameraMode === 'iso') {
      this.voxelRenderer.setCameraMode('tps');
    }
    this.voxelRenderer.fpsYaw = this.player.facingAngle ?? Math.PI / 4;
    this.voxelRenderer.fpsPitch = this.voxelRenderer.cameraMode === 'fps' ? 0.02 : -0.05;

    if (!this.debugEnemiesDisabled) {
      this.enemies = populateCityWithZombies(
        this.voxelRenderer.city.layout,
        () => this.nextId++,
        85,
        52
      );
    }
    this.stats.aliveZombies = this.enemies.length;

    this.spawnTimer = 0;
    this.spawnInterval = 1.0;
    this.bossSpawned = false;
    this.bossDefeatedOnce = false;
    this.garlicTickTimer = 0;
    this.garlicRegenTimer = 0;
    this.bibleAngle = 0;
    this.screenShake = 0;
    this.trainKnockTimer = 0;
    this.hudSyncTimer = 0;
    this.lastSyncedHp = this.stats.hp;
    this.lastSyncedLevel = this.stats.level;

    this.state = 'playing';
    this.callbacks.onCameraModeChange?.(this.voxelRenderer.cameraMode);
    this.callbacks.onBossChange?.(null);
    this.callbacks.onStateChange(this.state);
    this.callbacks.onStatsChange(this.stats);
    this.callbacks.onWeaponLevelsChange(new Map(this.weaponLevels));
    this.callbacks.onPassiveLevelsChange(new Map(this.passiveLevels));
    this.markRenderDirty();
  }

  public continueEndless(): void {
    if (this.state !== 'victory') return;
    this.keysPressed.clear();
    this.state = 'playing';
    this.callbacks.onStateChange(this.state);
    if (this.stats.xp >= this.stats.nextLevelXp) {
      this.triggerLevelUp();
    }
    this.markRenderDirty();
  }

  public returnToTitle(): void {
    this.keysPressed.clear();
    this.edgeTurnInput = 0;
    this.voxelRenderer.clearDynamicEntities();
    this.enemies = [];
    this.projectiles = [];
    this.drops = [];
    this.damageNumbers = [];
    this.particles = [];
    this.lightningStrikes = [];
    this.state = 'title';
    this.callbacks.onBossChange?.(null);
    this.callbacks.onStateChange(this.state);
    this.markRenderDirty();
  }

  // ── Input Handlers ──────────────────────────────────────────────
  handleKeyDown(key: string): void {
    const k = key.toLowerCase();
    this.keysPressed.add(k);

    if (k === 'escape' || k === 'p') {
      if (this.state === 'playing') {
        this.state = 'paused';
        this.callbacks.onStateChange(this.state);
        this.markRenderDirty();
      } else if (this.state === 'paused') {
        this.state = 'playing';
        this.callbacks.onStateChange(this.state);
        this.markRenderDirty();
      }
    }

    if (k === 'm') {
      this.audio.toggleMute();
    }

    if (k === 'l') {
      this.cycleLightingMode();
    }

    if (k === 'v') {
      this.toggleCameraMode();
    }

    if (k === 'r') {
      if (this.state === 'title') {
        this.regenerateCity();
      } else if (this.state === 'playing') {
        this.reloadPistol();
      }
    }

    if (k === 'f' && this.state === 'playing') {
      this.firePistol();
    }

    if (key === '+' || key === '=') {
      this.adjustZoom(0.12);
    } else if (key === '-' || key === '_') {
      this.adjustZoom(-0.12);
    }
  }

  handleKeyUp(key: string): void {
    this.keysPressed.delete(key.toLowerCase());
  }

  // ── Upgrades ───────────────────────────────────────────────────
  applyUpgrade(id: string): void {
    if (id in WEAPON_DEFINITIONS) {
      const wId = id as WeaponId;
      const cur = this.weaponLevels.get(wId) ?? 0;
      this.weaponLevels.set(wId, cur + 1);
      this.callbacks.onWeaponLevelsChange(new Map(this.weaponLevels));
    } else if (id in PASSIVE_DEFINITIONS) {
      const pId = id as PassiveId;
      const cur = this.passiveLevels.get(pId) ?? 0;
      this.passiveLevels.set(pId, cur + 1);
      this.callbacks.onPassiveLevelsChange(new Map(this.passiveLevels));

      if (pId === 'spinach') {
        this.stats.damageMultiplier =
          this.getBaseDamageMultiplier() + (this.passiveLevels.get('spinach') ?? 0) * 0.15;
      } else if (pId === 'boots') {
        this.stats.speed =
          this.getBaseSpeed() * (1.0 + (this.passiveLevels.get('boots') ?? 0) * 0.12);
      } else if (pId === 'magnet') {
        this.stats.pickupRadius =
          this.getBasePickupRadius() * (1.0 + (this.passiveLevels.get('magnet') ?? 0) * 0.4);
      } else if (pId === 'heart') {
        this.stats.maxHp += 25;
        this.stats.hp = this.stats.maxHp;
      }
    }

    this.audio.playShootWand();
    this.callbacks.onStatsChange(this.stats);

    // Handle multi-level-ups from large XP drops / chests
    while (this.stats.xp >= this.stats.nextLevelXp) {
      if (this.triggerLevelUp()) return;
    }

    this.state = 'playing';
    this.callbacks.onStateChange(this.state);
    this.markRenderDirty();
  }

  private triggerLevelUp(): boolean {
    if (this.stats.xp < this.stats.nextLevelXp) return false;
    this.stats.level++;
    this.stats.xp -= this.stats.nextLevelXp;
    this.stats.nextLevelXp = Math.floor(10 * Math.pow(this.stats.level, 1.25));

    this.audio.playLevelUp();
    this.addFloatingText(this.player.x, this.player.y - 15, 'LEVEL UP!', '#ffe600');

    const options = getAvailableUpgrades(this.weaponLevels, this.passiveLevels, 3);
    if (options.length > 0) {
      this.state = 'levelup';
      this.callbacks.onStateChange(this.state);
      this.callbacks.onLevelUp(options);
      return true;
    }

    // All items maxed: grant bonus gold & heal instead
    this.stats.coins += 15;
    this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 15);
    this.addFloatingText(this.player.x, this.player.y - 8, '+15 OR · +15 PV', '#ffd700');
    return false;
  }

  // ── Pistol & Noise Mechanics ───────────────────────────────────
  public reloadPistol(): void {
    if (this.state !== 'playing' || this.isReloading || this.ammo >= MAX_PISTOL_AMMO) return;
    this.isReloading = true;
    this.reloadTimer = PISTOL_RELOAD_DURATION;
    this.audio.playReload();
    this.syncCombatHudStats();
    this.callbacks.onStatsChange(this.stats);
  }

  public firePistol(): void {
    if (this.state !== 'playing' || this.isReloading || this.pistolCooldown > 0) return;

    if (this.ammo <= 0) {
      this.audio.playEmptyClick();
      this.reloadPistol();
      return;
    }

    this.ammo--;
    this.pistolCooldown = PISTOL_FIRE_COOLDOWN;
    this.recoil = 1.0;
    this.screenShake = Math.max(this.screenShake, 1.3);
    this.audio.playPistolShot();

    const layout = this.voxelRenderer.city.layout;
    const groundAt = layout.getGroundY;
    const mode = this.voxelRenderer.cameraMode === 'fps' ? 'fps' : 'tps';
    const ray = computeCameraAimRay({
      mode,
      playerX: this.player.x,
      playerZ: this.player.y,
      groundY: groundAt(this.player.x, this.player.y),
      yaw: this.voxelRenderer.fpsYaw,
      pitch: this.voxelRenderer.fpsPitch,
      obstacles: layout.obstacles,
      tpsDistance: this.voxelRenderer.tpsDistance,
      halfBounds: layout.halfSize - 6,
      getGroundY: groundAt,
    });

    const shot = firePistolShot({
      ray,
      playerX: this.player.x,
      playerZ: this.player.y,
      muzzleGroundY: groundAt(this.player.x, this.player.y),
      enemies: this.enemies,
      obstacles: layout.obstacles,
      getGroundY: groundAt,
      damageMultiplier: this.stats.damageMultiplier,
      nextId: this.nextId++,
    });

    this.projectiles.push(shot.tracer);

    if (shot.hitEnemy) {
      const target = shot.hitEnemy;
      target.hp -= shot.damage;
      target.hitFlashTimer = 0.12;
      target.aiState = 'chase';
      target.alertTargetX = this.player.x;
      target.alertTargetY = this.player.y;
      target.knockbackVx = ray.dirX * 32;
      target.knockbackVy = ray.dirZ * 32;

      this.hitMarkerTimer = 0.16;
      this.hitMarkerHeadshot = shot.headshot;
      this.audio.playEnemyHit();
      this.createBloodParticles(shot.hitX, shot.hitZ, shot.headshot ? 9 : 5);
      this.addDamageNumber(
        target.x,
        target.y,
        shot.damage,
        shot.headshot ? '#facc15' : '#ffffff'
      );
      if (shot.headshot) {
        this.addFloatingText(target.x, target.y, 'HEADSHOT!', '#facc15');
      }
    } else if (shot.hitWall) {
      this.createBloodParticles(shot.hitX, shot.hitZ, 3, '#cbd5e1');
    }

    // Gunshot noise alerts zombies in a wide radius
    const alerted = emitNoiseToZombies(
      this.enemies,
      this.player.x,
      this.player.y,
      GUNSHOT_NOISE_RADIUS,
      90,
      layout.obstacles
    );
    if (alerted > 0 && this.alertSoundCooldown <= 0) {
      this.alertSoundCooldown = 1.4;
      this.audio.playZombieAlert();
    }

    this.noisePulses.push({
      x: this.player.x,
      y: this.player.y,
      radius: GUNSHOT_NOISE_RADIUS,
      life: 0.75,
      maxLife: 0.75,
      kind: 'gunshot',
    });
    this.activeNoiseLevel = 'gunshot';
    this.activeNoiseRadius = GUNSHOT_NOISE_RADIUS;
    this.noiseDisplayTimer = 0.9;

    this.syncCombatHudStats();
    this.callbacks.onStatsChange(this.stats);
  }

  private syncCombatHudStats(): void {
    this.stats.ammo = this.ammo;
    this.stats.maxAmmo = MAX_PISTOL_AMMO;
    this.stats.isReloading = this.isReloading;
    this.stats.reloadProgress = this.isReloading
      ? 1 - Math.max(0, this.reloadTimer) / PISTOL_RELOAD_DURATION
      : 0;
    this.stats.noiseLevel = this.activeNoiseLevel;
    this.stats.noiseRadius = this.activeNoiseRadius;
    this.stats.aliveZombies = this.enemies.length;
  }

  // ── Ambient Zombie Population ──────────────────────────────────
  private updateSpawning(dt: number): void {
    if (this.debugEnemiesDisabled) return;
    this.ambientCheckTimer += dt;
    if (this.ambientCheckTimer < 4.0) return;
    this.ambientCheckTimer = 0;

    if (this.enemies.length < 36) {
      const added = spawnDistantZombieCluster(
        this.voxelRenderer.city.layout,
        this.player,
        () => this.nextId++,
        5,
        this.activeNoiseLevel === 'gunshot' ? { x: this.player.x, y: this.player.y } : undefined
      );
      this.enemies.push(...added);
    }
  }

  private spawnEnemy(type: EnemyType): void {
    const aspect = Math.max(1, this.camera.width) / Math.max(1, this.camera.height);
    const spawnDist = computeOffscreenSpawnDistance(this.voxelRenderer.zoom, aspect);
    const effectiveDist =
      this.voxelRenderer.cameraMode !== 'iso' ? Math.max(115, spawnDist * 0.72) : spawnDist;
    const enemy = createEnemyForWave(
      this.nextId++,
      type,
      this.player,
      this.voxelRenderer.city.layout,
      effectiveDist,
      this.stats.timeSurvived
    );
    this.enemies.push(enemy);
  }

  // ── Main Update Loop ───────────────────────────────────────────
  tick(dt: number): void {
    this.lastRenderDt = dt;
    if (this.state !== 'playing') return;

    this.stats.timeSurvived += dt;
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 16);
    }
    if (this.trainKnockTimer > 0) {
      this.trainKnockTimer -= dt;
    }
    if (this.pistolCooldown > 0) {
      this.pistolCooldown = Math.max(0, this.pistolCooldown - dt);
    }
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 7);
    }
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    }
    if (this.alertSoundCooldown > 0) {
      this.alertSoundCooldown = Math.max(0, this.alertSoundCooldown - dt);
    }
    if (this.noiseDisplayTimer > 0) {
      this.noiseDisplayTimer = Math.max(0, this.noiseDisplayTimer - dt);
      if (this.noiseDisplayTimer === 0 && !this.stats.isSprinting) {
        this.activeNoiseLevel = 'silent';
        this.activeNoiseRadius = 0;
      }
    }
    for (let i = this.noisePulses.length - 1; i >= 0; i--) {
      this.noisePulses[i].life -= dt;
      if (this.noisePulses[i].life <= 0) this.noisePulses.splice(i, 1);
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.reloadTimer = 0;
        this.ammo = MAX_PISTOL_AMMO;
      }
    }

    this.updatePlayerMovement(dt);
    this.camera.x += (this.player.x - this.camera.x) * Math.min(1, dt * 7);
    this.camera.y += (this.player.y - this.camera.y) * Math.min(1, dt * 7);

    this.updateSpawning(dt);

    const obstacles = this.voxelRenderer.city.layout.obstacles;
    updateProjectiles(this.projectiles, this.enemies, obstacles, dt, {
      onHit: (enemy, proj) => {
        if (proj.type === 'bullet' || proj.damage <= 0) return;
        enemy.hp -= proj.damage;
        enemy.hitFlashTimer = 0.1;
        this.addDamageNumber(enemy.x, enemy.y, Math.round(proj.damage));
        this.createBloodParticles(proj.x, proj.y, 4);
        this.audio.playEnemyHit();
      },
      onWallImpact: (proj) => {
        this.createBloodParticles(
          proj.x,
          proj.y,
          2,
          proj.type === 'bullet' ? '#fde68a' : '#cbd5e1'
        );
      },
    });

    if (this.updateEnemiesAndTrainHazard(dt)) return;
    this.updateDrops(dt);
    this.updateEffects(dt);

    this.syncCombatHudStats();

    this.hudSyncTimer += dt;
    const hudChanged =
      this.stats.hp !== this.lastSyncedHp || this.stats.level !== this.lastSyncedLevel;
    if (hudChanged || this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.lastSyncedHp = this.stats.hp;
      this.lastSyncedLevel = this.stats.level;
      this.callbacks.onBossChange?.(null);
      this.callbacks.onStatsChange(this.stats);
    }
  }

  private updatePlayerMovement(dt: number): void {
    if (this.voxelRenderer.cameraMode !== 'iso') {
      let turn = 0;
      if (this.keysPressed.has('arrowleft')) turn -= 1;
      if (this.keysPressed.has('arrowright')) turn += 1;
      turn += this.edgeTurnInput * 0.85;
      if (turn !== 0) {
        this.voxelRenderer.rotateFps(turn * 2.2 * dt, 0);
        this.player.facingAngle = this.voxelRenderer.fpsYaw;
      }

      let fwd = 0;
      let strafe = 0;
      if (this.keysPressed.has('w') || this.keysPressed.has('z') || this.keysPressed.has('arrowup')) {
        fwd += 1;
      }
      if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) {
        fwd -= 1;
      }
      if (this.keysPressed.has('a') || this.keysPressed.has('q')) {
        strafe -= 1;
      }
      if (this.keysPressed.has('d')) {
        strafe += 1;
      }

      if (fwd !== 0 && strafe !== 0) {
        const inv = 1 / Math.SQRT2;
        fwd *= inv;
        strafe *= inv;
      }

      const yaw = this.voxelRenderer.fpsYaw;
      const fx = Math.cos(yaw);
      const fz = Math.sin(yaw);
      const rx = -fz;
      const rz = fx;
      const mx = fx * fwd + rx * strafe;
      const my = fz * fwd + rz * strafe;
      const isMoving = mx !== 0 || my !== 0;
      const isSprinting = isMoving && this.keysPressed.has('shift');
      this.stats.isSprinting = isSprinting;
      const moveSpeed = this.stats.speed * (isSprinting ? 1.45 : 1.0);

      this.player.vx = mx * moveSpeed;
      this.player.vy = my * moveSpeed;
      const resolved = resolveObstacleCollisions(
        this.player.x + this.player.vx * dt,
        this.player.y + this.player.vy * dt,
        this.player.radius,
        this.voxelRenderer.city.layout.obstacles,
        DIORAMA_HALF_SIZE
      );
      this.player.x = resolved.x;
      this.player.y = resolved.y;

      if (isSprinting) {
        this.sprintNoiseTimer -= dt;
        if (this.noiseDisplayTimer <= 0) {
          this.activeNoiseLevel = 'sprint';
          this.activeNoiseRadius = SPRINT_NOISE_RADIUS;
        }
        if (this.sprintNoiseTimer <= 0) {
          this.sprintNoiseTimer = 0.38;
          const alerted = emitNoiseToZombies(
            this.enemies,
            this.player.x,
            this.player.y,
            SPRINT_NOISE_RADIUS,
            36,
            this.voxelRenderer.city.layout.obstacles
          );
          if (alerted > 0 && this.alertSoundCooldown <= 0) {
            this.alertSoundCooldown = 1.6;
            this.audio.playZombieAlert();
          }
          this.noisePulses.push({
            x: this.player.x,
            y: this.player.y,
            radius: SPRINT_NOISE_RADIUS,
            life: 0.45,
            maxLife: 0.45,
            kind: 'sprint',
          });
        }
      } else {
        this.sprintNoiseTimer = 0;
        if (this.noiseDisplayTimer <= 0) {
          this.activeNoiseLevel = 'silent';
          this.activeNoiseRadius = 0;
        }
      }

      this.player.facingAngle = yaw;
      this.player.facing = fx >= 0 ? 1 : -1;
      if (mx !== 0 || my !== 0) {
        this.player.walkTimer += dt * 8;
        this.player.walkFrame = Math.floor(this.player.walkTimer) % 2;
      } else {
        this.player.walkFrame = 0;
      }
      if (this.player.invulnerableTimer > 0) {
        this.player.invulnerableTimer -= dt;
      }
      return;
    }

    let inX = 0;
    let inY = 0;
    if (this.keysPressed.has('w') || this.keysPressed.has('z') || this.keysPressed.has('arrowup')) {
      inY -= 1;
    }
    if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) {
      inY += 1;
    }
    if (this.keysPressed.has('a') || this.keysPressed.has('q') || this.keysPressed.has('arrowleft')) {
      inX -= 1;
    }
    if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) {
      inX += 1;
    }

    if (inX !== 0 && inY !== 0) {
      const inv = 1 / Math.SQRT2;
      inX *= inv;
      inY *= inv;
    }

    const mx = (inX + inY) * Math.SQRT1_2;
    const my = (inY - inX) * Math.SQRT1_2;
    this.player.vx = mx * this.stats.speed;
    this.player.vy = my * this.stats.speed;

    const resolved = resolveObstacleCollisions(
      this.player.x + this.player.vx * dt,
      this.player.y + this.player.vy * dt,
      this.player.radius,
      this.voxelRenderer.city.layout.obstacles,
      DIORAMA_HALF_SIZE
    );
    this.player.x = resolved.x;
    this.player.y = resolved.y;

    if (inX > 0) this.player.facing = 1;
    else if (inX < 0) this.player.facing = -1;

    if (mx !== 0 || my !== 0) {
      this.player.facingAngle = Math.atan2(my, mx);
      this.player.walkTimer += dt * 8;
      this.player.walkFrame = Math.floor(this.player.walkTimer) % 2;
    } else {
      this.player.walkFrame = 0;
    }

    if (this.player.invulnerableTimer > 0) {
      this.player.invulnerableTimer -= dt;
    }
  }

  private updateEnemiesAndTrainHazard(dt: number): boolean {
    const obstacles = this.voxelRenderer.city.layout.obstacles;
    const railY = this.voxelRenderer.city.layout.railY;
    const trainX = this.voxelRenderer.trainX;

    // Train hazard against player (only active on maps with a railway corridor)
    if (
      railY !== null &&
      !this.debugGodMode &&
      this.trainKnockTimer <= 0 &&
      Math.abs(this.player.y - railY) < 14 &&
      Math.abs(this.player.x - trainX) < 95 &&
      this.player.invulnerableTimer <= 0
    ) {
      this.trainKnockTimer = 0.7;
      this.stats.hp -= 25;
      this.player.invulnerableTimer = 0.6;
      this.screenShake = Math.max(this.screenShake, 6);
      this.audio.playPlayerHurt();
      this.addDamageNumber(this.player.x, this.player.y, -25, '#ff3b3b');
      this.addFloatingText(this.player.x, this.player.y - 12, 'TRAIN!', '#f59e0b');
      if (this.stats.hp <= 0) {
        this.stats.hp = 0;
        this.handleGameOver();
        return true;
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.x += e.knockbackVx * dt;
      e.y += e.knockbackVy * dt;
      e.knockbackVx *= Math.max(0, 1 - dt * 8);
      e.knockbackVy *= Math.max(0, 1 - dt * 8);
      if (e.hitFlashTimer > 0) e.hitFlashTimer -= dt;

      const spotted = updateZombieAI(
        e,
        this.player.x,
        this.player.y,
        obstacles,
        this.voxelRenderer.lightingMode,
        dt,
        this.enemies,
        DIORAMA_HALF_SIZE
      );
      if (spotted && this.alertSoundCooldown <= 0) {
        this.alertSoundCooldown = 1.5;
        this.audio.playZombieAlert();
      }

      // Train crushes non-flying enemies on the track!
      if (
        railY !== null &&
        e.type !== 'bat' &&
        e.type !== 'ghost' &&
        e.type !== 'boss' &&
        Math.abs(e.y - railY) < 13 &&
        Math.abs(e.x - trainX) < 95
      ) {
        e.hp = 0;
        this.createBloodParticles(e.x, e.y, 10, '#f59e0b');
      }

      const dist = Math.hypot(this.player.x - e.x, this.player.y - e.y);
      if (
        !this.debugGodMode &&
        dist <= e.radius + this.player.radius &&
        this.player.invulnerableTimer <= 0
      ) {
        this.stats.hp -= e.damage;
        this.player.invulnerableTimer = 0.5;
        this.screenShake = Math.max(this.screenShake, 4.2);
        this.audio.playPlayerHurt();
        this.addDamageNumber(this.player.x, this.player.y, -e.damage, '#ff3b3b');

        if (this.stats.hp <= 0) {
          this.stats.hp = 0;
          this.handleGameOver();
          return true;
        }
      }

      if (e.hp <= 0) {
        this.stats.kills++;
        this.stats.coins += e.type === 'brute' ? 5 : e.type === 'runner' ? 2 : 1;
        this.audio.playEnemyDeath();
        this.createBloodParticles(e.x, e.y, e.type === 'boss' ? 24 : 12);
        // Occasional medkit drop for pure survival sustain
        if (Math.random() < (this.stats.hp < this.stats.maxHp * 0.65 ? 0.14 : 0.05)) {
          this.drops.push({
            id: this.nextId++,
            type: 'chicken',
            x: e.x,
            y: e.y,
            value: 30,
            magnetized: false,
            vx: 0,
            vy: 0,
          });
        }
        this.enemies.splice(i, 1);

        if (e.type === 'boss' && !this.bossDefeatedOnce) {
          this.bossDefeatedOnce = true;
          this.stats.coins += 100;
          this.commitCoinsAndRecords();
          this.state = 'victory';
          this.callbacks.onBossChange?.(null);
          this.callbacks.onStateChange(this.state);
          this.callbacks.onStatsChange(this.stats);
          return true;
        }
      }
    }

    applyEnemySeparation(this.enemies, dt);
    return false;
  }

  private updateDrops(dt: number): void {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      const dist = Math.hypot(this.player.x - d.x, this.player.y - d.y);

      if (dist <= this.stats.pickupRadius || d.magnetized) {
        d.magnetized = true;
        const pullSpeed = 195;
        const dx = this.player.x - d.x;
        const dy = this.player.y - d.y;
        const len = Math.max(0.1, Math.hypot(dx, dy));
        d.vx = (dx / len) * pullSpeed;
        d.vy = (dy / len) * pullSpeed;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }

      if (dist <= this.player.radius + 4.5) {
        this.drops.splice(i, 1);
        this.collectDrop(d);
        if (this.state !== 'playing') break;
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      this.damageNumbers[i].life -= dt;
      if (this.damageNumbers[i].life <= 0) this.damageNumbers.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vz = (p.vz ?? 0) - 210 * dt;
      p.z = (p.z ?? 6) + p.vz * dt;
      if (p.z < 1.5) {
        p.z = 1.5;
        p.vz = Math.abs(p.vz) * 0.45;
        p.vx *= 0.75;
        p.vy *= 0.75;
      }
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.lightningStrikes.length - 1; i >= 0; i--) {
      this.lightningStrikes[i].timer -= dt;
      if (this.lightningStrikes[i].timer <= 0) this.lightningStrikes.splice(i, 1);
    }
  }

  private collectDrop(d: DropEntity): void {
    if (d.type === 'chicken') {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + d.value);
      this.audio.playShootWand();
      this.addFloatingText(this.player.x, this.player.y, `+${d.value} HP`, '#6fcf97');
    } else if (d.type === 'chest') {
      this.audio.playChest();
      this.stats.coins += 50;
      this.stats.xp += 80;
      this.addFloatingText(this.player.x, this.player.y, 'TREASURE CHEST!', '#ffd700');
      this.triggerLevelUp();
    } else if (d.type === 'magnet') {
      this.audio.playChest();
      this.addFloatingText(this.player.x, this.player.y, 'VACUUM!', '#4de1ff');
      for (const drop of this.drops) {
        drop.magnetized = true;
      }
    } else if (d.type === 'rosary') {
      this.audio.playLightning();
      this.screenShake = Math.max(this.screenShake, 5);
      this.addFloatingText(this.player.x, this.player.y, 'HOLY PURGE!', '#ffffff');
      for (const enemy of this.enemies) {
        if (enemy.type !== 'boss') enemy.hp = 0;
      }
    } else {
      this.stats.xp += d.value;
      this.audio.playGemPickup();
      this.triggerLevelUp();
    }
  }

  private commitCoinsAndRecords(): void {
    // Bank run coins (plus 1 coin per 10 kills bonus)
    const killBonus = Math.floor(this.stats.kills / 10);
    const earned = this.stats.coins + killBonus;
    if (earned > 0) {
      this.bankCoins += earned;
      this.stats.coins = 0; // avoid double-banking if continuing endless after victory
      saveBankCoins(this.bankCoins);
      this.callbacks.onMetaChange?.(this.bankCoins, this.metaUpgrades, this.starterWeapon);
    }

    if (this.stats.timeSurvived > this.highScoreTime) {
      this.highScoreTime = Math.floor(this.stats.timeSurvived);
      try {
        localStorage.setItem(HIGH_SCORE_TIME_KEY, String(this.highScoreTime));
      } catch {
        // ignore
      }
    }
    if (this.stats.kills > this.highScoreKills) {
      this.highScoreKills = this.stats.kills;
      try {
        localStorage.setItem(HIGH_SCORE_KILLS_KEY, String(this.highScoreKills));
      } catch {
        // ignore
      }
    }
    this.callbacks.onHighScoresChange?.(this.highScoreTime, this.highScoreKills);
  }

  private handleGameOver(): void {
    this.state = 'gameover';
    this.audio.playGameOver();
    this.commitCoinsAndRecords();
    this.callbacks.onBossChange?.(null);
    this.callbacks.onStateChange(this.state);
  }

  private addDamageNumber(x: number, y: number, amount: number, color = '#ffffff'): void {
    this.damageNumbers.push({
      id: this.nextId++,
      x: x + (Math.random() - 0.5) * 5,
      y: y + (Math.random() - 0.5) * 5,
      text: amount > 0 ? `-${amount}` : `+${Math.abs(amount)}`,
      color,
      life: 0.75,
      maxLife: 0.75,
    });
  }

  private addFloatingText(x: number, y: number, text: string, color = '#ffffff'): void {
    this.damageNumbers.push({
      id: this.nextId++,
      x,
      y,
      text,
      color,
      life: 1.25,
      maxLife: 1.25,
    });
  }

  private createBloodParticles(x: number, y: number, count: number, customColor?: string): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 18 + Math.random() * 38;
      const life = 0.45 + Math.random() * 0.35;
      this.particles.push({
        id: this.nextId++,
        x,
        y,
        z: 3 + Math.random() * 3,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        vz: 28 + Math.random() * 38,
        color: customColor ?? (Math.random() < 0.65 ? '#d92626' : '#ff5555'),
        size: 1.4 + Math.random() * 1.1,
        life,
        maxLife: life,
      });
    }
  }

  render(): void {
    const w = this.canvas.width || 960;
    const h = this.canvas.height || 600;

    this.voxelRenderer.renderFrame({
      state: this.state,
      dt: this.lastRenderDt,
      width: w,
      height: h,
      cameraTarget: this.camera,
      screenShake: this.screenShake,
      player: this.player,
      stats: this.stats,
      enemies: this.enemies,
      drops: this.drops,
      projectiles: this.projectiles,
      particles: this.particles,
      lightningStrikes: this.lightningStrikes,
      damageNumbers: this.damageNumbers,
      weaponLevels: this.weaponLevels,
      bibleAngle: this.bibleAngle,
      recoil: this.recoil,
      hitMarkerTimer: this.hitMarkerTimer,
      hitMarkerHeadshot: this.hitMarkerHeadshot,
      crosshairSpread: this.recoil * 0.8 + (this.stats.isSprinting ? 0.45 : 0),
      noisePulses: this.noisePulses,
    });
  }

  startLoop(): void {
    if (this.suspended || this.animFrameId !== null) return;
    this.lastTime = performance.now();
    const loop = (time: number) => {
      if (this.suspended) {
        this.animFrameId = null;
        return;
      }
      const dt = Math.min((time - this.lastTime) / 1000, 0.1);
      this.lastTime = time;

      if (this.state === 'playing') {
        this.tick(dt);
        this.render();
        this.dirtyRender = false;
      } else if (this.state === 'title') {
        this.titleFrameAccum += dt;
        if (this.dirtyRender || this.titleFrameAccum >= 1 / 30) {
          this.lastRenderDt = this.titleFrameAccum || dt;
          this.titleFrameAccum = 0;
          this.render();
          this.dirtyRender = false;
        }
      } else if (this.state === 'victory') {
        this.lastRenderDt = dt;
        this.render();
        this.dirtyRender = false;
      } else if (this.dirtyRender) {
        this.lastRenderDt = dt;
        this.render();
        this.dirtyRender = false;
      }

      if (this.state === 'playing' || this.state === 'title' || this.state === 'victory') {
        this.animFrameId = requestAnimationFrame(loop);
      } else {
        this.animFrameId = null;
      }
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  stopLoop(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  destroy(): void {
    this.stopLoop();
    this.voxelRenderer.dispose();
  }
}

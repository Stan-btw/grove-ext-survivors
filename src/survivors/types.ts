export type GameState = 'title' | 'playing' | 'paused' | 'levelup' | 'gameover' | 'victory';

export type WeaponId = 'pistol' | 'wand' | 'garlic' | 'bible' | 'knife' | 'lightning';
export type PassiveId = 'spinach' | 'boots' | 'magnet' | 'heart';
export type MetaUpgradeId = 'vitality' | 'might' | 'swiftness' | 'magnet';

export type MetaUpgradesState = Record<MetaUpgradeId, number>;

export interface BossHudInfo {
  name: string;
  hp: number;
  maxHp: number;
}

export type UpgradeId = WeaponId | PassiveId;

export interface WeaponDef {
  id: WeaponId;
  name: string;
  description: string;
  icon: string;
  maxLevel: number;
  levelDescriptions: string[];
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  description: string;
  icon: string;
  maxLevel: number;
  levelDescriptions: string[];
}

export interface UpgradeOption {
  id: UpgradeId;
  name: string;
  description: string;
  icon: string;
  currentLevel: number;
  isNew: boolean;
}

export type NoiseLevel = 'silent' | 'sprint' | 'gunshot';

export interface PlayerStats {
  hp: number;
  maxHp: number;
  speed: number;
  damageMultiplier: number;
  cooldownMultiplier: number;
  pickupRadius: number;
  level: number;
  xp: number;
  nextLevelXp: number;
  kills: number;
  coins: number;
  timeSurvived: number; // in seconds
  ammo?: number;
  maxAmmo?: number;
  isReloading?: boolean;
  reloadProgress?: number;
  noiseLevel?: NoiseLevel;
  noiseRadius?: number;
  aliveZombies?: number;
  isSprinting?: boolean;
}

export interface EntityPos {
  x: number;
  y: number;
}

export interface PlayerEntity extends EntityPos {
  vx: number;
  vy: number;
  facing: 1 | -1; // 1 = right, -1 = left
  facingAngle?: number;
  radius: number;
  invulnerableTimer: number;
  walkFrame: number;
  walkTimer: number;
}

export type EnemyType = 'bat' | 'skeleton' | 'zombie' | 'runner' | 'brute' | 'ghost' | 'demon' | 'boss';

export type ZombieAIState = 'idle' | 'wander' | 'investigate' | 'chase';

export interface EnemyEntity extends EntityPos {
  id: number;
  type: EnemyType;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  xpValue: number;
  gemColor: 'blue' | 'green' | 'red';
  facing: 1 | -1;
  facingAngle?: number;
  hitFlashTimer: number;
  knockbackVx: number;
  knockbackVy: number;
  aiState?: ZombieAIState;
  alertTargetX?: number;
  alertTargetY?: number;
  stateTimer?: number;
  wanderAngle?: number;
  alertIndicatorTimer?: number;
  loseSightTimer?: number;
}

export interface NoisePulse {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  kind: 'sprint' | 'gunshot';
}

export type ProjectileType = 'bullet' | 'wand' | 'knife' | 'lightning';

export interface ProjectileEntity extends EntityPos {
  id: number;
  type: ProjectileType;
  vx: number;
  vy: number;
  damage: number;
  radius: number;
  pierce: number;
  duration: number; // remaining life in seconds
  rotation: number;
  hitEnemyIds?: Set<number>;
}

export interface OrbitingBookEntity {
  angle: number;
  damage: number;
  hitCooldowns: Map<number, number>; // enemyId -> remaining cooldown
}

export type GemType = 'gem_blue' | 'gem_green' | 'gem_red' | 'chicken' | 'chest' | 'magnet' | 'rosary';

export interface DropEntity extends EntityPos {
  id: number;
  type: GemType;
  value: number; // XP or heal amount
  magnetized: boolean;
  vx: number;
  vy: number;
}

export interface DamageNumber {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number; // remaining life in seconds
  maxLife: number;
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface LightningStrikeVisual {
  x: number;
  y: number;
  timer: number;
}

export interface CityObstacle {
  id: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  height: number;
  kind: 'building' | 'prop' | 'fence';
}

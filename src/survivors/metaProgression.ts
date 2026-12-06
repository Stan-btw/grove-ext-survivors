import type { MetaUpgradeId, MetaUpgradesState, WeaponId } from './types';

const META_COINS_KEY = 'grove_survivors_bank_coins';
const META_UPGRADES_KEY = 'grove_survivors_meta_upgrades';
const STARTER_WEAPON_KEY = 'grove_survivors_starter_weapon';

export interface MetaUpgradeDef {
  id: MetaUpgradeId;
  name: string;
  description: string;
  maxRank: number;
  baseCost: number;
  costStep: number;
  bonusPerRankLabel: string;
}

export const META_UPGRADE_DEFINITIONS: Record<MetaUpgradeId, MetaUpgradeDef> = {
  vitality: {
    id: 'vitality',
    name: 'Vitalité',
    description: '+15 PV max de départ par rang',
    maxRank: 5,
    baseCost: 40,
    costStep: 35,
    bonusPerRankLabel: '+15 PV',
  },
  might: {
    id: 'might',
    name: 'Puissance',
    description: '+8 % de dégâts de départ par rang',
    maxRank: 5,
    baseCost: 50,
    costStep: 45,
    bonusPerRankLabel: '+8 % Dégâts',
  },
  swiftness: {
    id: 'swiftness',
    name: 'Célérité',
    description: '+6 % de vitesse de déplacement par rang',
    maxRank: 5,
    baseCost: 45,
    costStep: 40,
    bonusPerRankLabel: '+6 % Vitesse',
  },
  magnet: {
    id: 'magnet',
    name: 'Aimant',
    description: '+15 % de rayon de ramassage par rang',
    maxRank: 5,
    baseCost: 35,
    costStep: 30,
    bonusPerRankLabel: '+15 % Rayon',
  },
};

export const DEFAULT_META_UPGRADES: MetaUpgradesState = {
  vitality: 0,
  might: 0,
  swiftness: 0,
  magnet: 0,
};

export function getMetaUpgradeCost(id: MetaUpgradeId, currentRank: number): number {
  const def = META_UPGRADE_DEFINITIONS[id];
  if (currentRank >= def.maxRank) return Infinity;
  return def.baseCost + currentRank * def.costStep;
}

export function loadBankCoins(): number {
  try {
    const val = Number(localStorage.getItem(META_COINS_KEY) || '0');
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

export function saveBankCoins(coins: number): void {
  try {
    localStorage.setItem(META_COINS_KEY, String(Math.max(0, Math.floor(coins))));
  } catch {
    // ignore storage quota errors
  }
}

export function loadMetaUpgrades(): MetaUpgradesState {
  try {
    const raw = localStorage.getItem(META_UPGRADES_KEY);
    if (!raw) return { ...DEFAULT_META_UPGRADES };
    const parsed = JSON.parse(raw) as Partial<MetaUpgradesState>;
    return {
      vitality: clampRank(parsed.vitality, META_UPGRADE_DEFINITIONS.vitality.maxRank),
      might: clampRank(parsed.might, META_UPGRADE_DEFINITIONS.might.maxRank),
      swiftness: clampRank(parsed.swiftness, META_UPGRADE_DEFINITIONS.swiftness.maxRank),
      magnet: clampRank(parsed.magnet, META_UPGRADE_DEFINITIONS.magnet.maxRank),
    };
  } catch {
    return { ...DEFAULT_META_UPGRADES };
  }
}

export function saveMetaUpgrades(state: MetaUpgradesState): void {
  try {
    localStorage.setItem(META_UPGRADES_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function loadStarterWeapon(): WeaponId {
  try {
    const saved = localStorage.getItem(STARTER_WEAPON_KEY);
    if (
      saved === 'wand' ||
      saved === 'garlic' ||
      saved === 'bible' ||
      saved === 'knife' ||
      saved === 'lightning'
    ) {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'wand';
}

export function saveStarterWeapon(weapon: WeaponId): void {
  try {
    localStorage.setItem(STARTER_WEAPON_KEY, weapon);
  } catch {
    // ignore
  }
}

export function purchaseMetaUpgrade(
  id: MetaUpgradeId,
  coins: number,
  upgrades: MetaUpgradesState
): { purchased: boolean; coins: number; upgrades: MetaUpgradesState } {
  const rank = upgrades[id] ?? 0;
  const cost = getMetaUpgradeCost(id, rank);
  if (!Number.isFinite(cost) || coins < cost) {
    return { purchased: false, coins, upgrades };
  }
  const nextUpgrades: MetaUpgradesState = { ...upgrades, [id]: rank + 1 };
  const nextCoins = coins - cost;
  saveBankCoins(nextCoins);
  saveMetaUpgrades(nextUpgrades);
  return { purchased: true, coins: nextCoins, upgrades: nextUpgrades };
}

function clampRank(val: unknown, maxRank: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : 0;
  return Math.max(0, Math.min(maxRank, n));
}

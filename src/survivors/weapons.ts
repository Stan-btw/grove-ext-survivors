import type {
  WeaponDef,
  PassiveDef,
  WeaponId,
  PassiveId,
  UpgradeOption,
} from './types';

export const WEAPON_DEFINITIONS: Record<WeaponId, WeaponDef> = {
  pistol: {
    id: 'pistol',
    name: 'Pistolet 9mm',
    description: 'Arme de poing semi-automatique. Chargeur 12 balles, rechargement avec R.',
    icon: '🔫',
    maxLevel: 5,
    levelDescriptions: [
      'Pistolet 9mm fiable — visée au crosshair.',
      '+15% dégâts.',
      '+15% dégâts.',
      '+15% dégâts.',
      '+15% dégâts.',
    ],
  },
  wand: {
    id: 'wand',
    name: 'Magic Wand',
    description: 'Fires magic bolts at the nearest enemy automatically.',
    icon: '🪄',
    maxLevel: 5,
    levelDescriptions: [
      'Fires 1 magic projectile at the closest foe.',
      'Fires +1 additional projectile.',
      '+10 base damage, +20% projectile speed.',
      'Fires +1 additional projectile.',
      'Projectiles pierce 1 enemy, -0.2s cooldown.',
    ],
  },
  garlic: {
    id: 'garlic',
    name: 'Garlic Aura',
    description: 'Damages nearby foes in a protective holy circle.',
    icon: '🧄',
    maxLevel: 5,
    levelDescriptions: [
      'Damages enemies entering close proximity.',
      '+30% aura radius.',
      '+5 damage per tick and repels enemies.',
      '+30% aura radius.',
      'Aura deals double damage and regenerates 2 HP every 5 seconds.',
    ],
  },
  bible: {
    id: 'bible',
    name: 'King Bible',
    description: 'Spins sacred books around you, hitting all enemies in orbit.',
    icon: '📖',
    maxLevel: 5,
    levelDescriptions: [
      '1 holy book orbits around you.',
      '+1 book (2 orbiting opposite).',
      '+30% rotation speed and +4 damage.',
      '+1 book (3 total).',
      '+1 book (4 total) and +25% orbit radius.',
    ],
  },
  knife: {
    id: 'knife',
    name: 'Throwing Knife',
    description: 'Throws quick piercing daggers in the direction you face.',
    icon: '🗡️',
    maxLevel: 5,
    levelDescriptions: [
      'Throws 2 piercing knives straight ahead.',
      '+1 knife in the spread.',
      '+6 damage and +30% projectile speed.',
      '+2 knives in the spread.',
      'Knives pierce through all enemies.',
    ],
  },
  lightning: {
    id: 'lightning',
    name: 'Lightning Ring',
    description: 'Calls down thunderbolts to strike random enemies.',
    icon: '⚡',
    maxLevel: 5,
    levelDescriptions: [
      'Strikes 1 random enemy for heavy thunder damage.',
      '+1 additional lightning strike.',
      '+20 damage per bolt.',
      '+2 additional strikes.',
      'Massive blast radius and +35 damage.',
    ],
  },
};

export const PASSIVE_DEFINITIONS: Record<PassiveId, PassiveDef> = {
  spinach: {
    id: 'spinach',
    name: 'Spinach',
    description: 'Increases all weapon damage by +15%.',
    icon: '🥬',
    maxLevel: 5,
    levelDescriptions: [
      '+15% damage to all attacks.',
      '+15% damage to all attacks.',
      '+15% damage to all attacks.',
      '+15% damage to all attacks.',
      '+15% damage to all attacks.',
    ],
  },
  boots: {
    id: 'boots',
    name: 'Winged Boots',
    description: 'Increases hero movement speed by +12%.',
    icon: '👢',
    maxLevel: 5,
    levelDescriptions: [
      '+12% hero movement speed.',
      '+12% hero movement speed.',
      '+12% hero movement speed.',
      '+12% hero movement speed.',
      '+12% hero movement speed.',
    ],
  },
  magnet: {
    id: 'magnet',
    name: 'Attractorb',
    description: 'Increases gem pickup attraction radius by +40%.',
    icon: '🧲',
    maxLevel: 5,
    levelDescriptions: [
      '+40% gem vacuum radius.',
      '+40% gem vacuum radius.',
      '+40% gem vacuum radius.',
      '+40% gem vacuum radius.',
      '+40% gem vacuum radius.',
    ],
  },
  heart: {
    id: 'heart',
    name: 'Hollow Heart',
    description: 'Increases max health by +25 and heals instantly.',
    icon: '❤️',
    maxLevel: 5,
    levelDescriptions: [
      '+25 Max HP and instant full heal.',
      '+25 Max HP and instant full heal.',
      '+25 Max HP and instant full heal.',
      '+25 Max HP and instant full heal.',
      '+25 Max HP and instant full heal.',
    ],
  },
};

export function getAvailableUpgrades(
  weaponLevels: Map<WeaponId, number>,
  passiveLevels: Map<PassiveId, number>,
  maxChoices = 3
): UpgradeOption[] {
  const candidates: UpgradeOption[] = [];

  // Check Weapons
  (Object.keys(WEAPON_DEFINITIONS) as WeaponId[]).forEach((wId) => {
    const def = WEAPON_DEFINITIONS[wId];
    const currentLvl = weaponLevels.get(wId) ?? 0;
    if (currentLvl < def.maxLevel) {
      candidates.push({
        id: wId,
        name: def.name,
        icon: def.icon,
        description: def.levelDescriptions[currentLvl] || def.description,
        currentLevel: currentLvl,
        isNew: currentLvl === 0,
      });
    }
  });

  // Check Passives
  (Object.keys(PASSIVE_DEFINITIONS) as PassiveId[]).forEach((pId) => {
    const def = PASSIVE_DEFINITIONS[pId];
    const currentLvl = passiveLevels.get(pId) ?? 0;
    if (currentLvl < def.maxLevel) {
      candidates.push({
        id: pId,
        name: def.name,
        icon: def.icon,
        description: def.levelDescriptions[currentLvl] || def.description,
        currentLevel: currentLvl,
        isNew: currentLvl === 0,
      });
    }
  });

  // Shuffle candidates
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  return candidates.slice(0, maxChoices);
}

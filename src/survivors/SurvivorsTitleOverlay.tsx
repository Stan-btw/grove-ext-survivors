import React from 'react';
import {
  Crosshair,
  MapPin,
  Moon,
  Play,
  Shuffle,
  Skull,
  Sun,
  Sunset,
  Trophy,
  Volume2,
} from 'lucide-react';
import type { LightingMode } from './voxelRenderer';
import type { MetaUpgradeId, MetaUpgradesState, WeaponId } from './types';

interface SurvivorsTitleOverlayProps {
  districtName: string;
  citySeed: number;
  highScoreTime: number;
  highScoreKills: number;
  lightingMode: LightingMode;
  bankCoins: number;
  metaUpgrades: MetaUpgradesState;
  starterWeapon: WeaponId;
  onStartGame: () => void;
  onRegenerateCity?: () => void;
  onCycleLighting?: () => void;
  onSelectStarterWeapon: (weapon: WeaponId) => void;
  onBuyMetaUpgrade: (id: MetaUpgradeId) => void;
  formatTime: (seconds: number) => string;
}

export function SurvivorsTitleOverlay({
  districtName,
  citySeed,
  highScoreTime,
  highScoreKills,
  lightingMode,
  onStartGame,
  onRegenerateCity,
  onCycleLighting,
  formatTime,
}: SurvivorsTitleOverlayProps) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex flex-col items-center justify-end pb-6 sm:justify-center sm:pb-0 bg-gradient-to-t from-black/65 via-black/20 to-black/35 text-center px-6">
      <div className="max-w-md w-full p-5 rounded-2xl bg-zinc-950/90 backdrop-blur-md border border-zinc-800/90 shadow-2xl flex flex-col items-center animate-in fade-in zoom-in-95 duration-300">
        <div className="w-full flex items-center justify-between mb-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-200 text-[10px] font-mono uppercase tracking-widest">
            <span>Survie Zombie · TPS / FPS</span>
          </div>

          {onCycleLighting && (
            <button
              type="button"
              onClick={onCycleLighting}
              title={`Luminosité : ${lightingMode === 'day' ? 'Jour' : lightingMode === 'night' ? 'Nuit' : 'Crépuscule'} (L)`}
              className="p-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-amber-300 transition cursor-pointer"
            >
              {lightingMode === 'day' ? (
                <Sun size={13} />
              ) : lightingMode === 'night' ? (
                <Moon size={13} />
              ) : (
                <Sunset size={13} />
              )}
            </button>
          )}
        </div>

        <h1 className="text-3xl font-extrabold tracking-wider text-zinc-100 font-serif drop-shadow-lg">
          GROVE SURVIVORS
        </h1>
        <p className="mt-1 text-xs text-zinc-400 tracking-wide">
          Restez discret dans les rues infestées — le bruit attire la horde
        </p>

        {/* City Seed Badge + Reroll */}
        <div className="mt-4 w-full flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-900/90 border border-zinc-800 text-xs">
          <div className="flex items-center gap-2 text-left">
            <MapPin size={14} className="text-amber-400 shrink-0" />
            <div>
              <div className="font-semibold text-zinc-100">{districtName}</div>
              <div className="text-[10px] font-mono text-zinc-500">Secteur #{citySeed}</div>
            </div>
          </div>
          {onRegenerateCity && (
            <button
              type="button"
              onClick={onRegenerateCity}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-medium border border-zinc-700 transition cursor-pointer"
              title="Générer une nouvelle ville aléatoire (Touche R)"
            >
              <Shuffle size={12} className="text-amber-300" />
              <span>Nouvelle Ville (R)</span>
            </button>
          )}
        </div>

        {/* Starting Loadout & Survival Rules */}
        <div className="mt-3 w-full px-3 py-2.5 rounded-lg bg-zinc-900/80 border border-zinc-800 text-left space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-zinc-100">
              <Crosshair size={13} className="text-sky-400" />
              <span>Pistolet 9mm</span>
            </span>
            <span className="font-mono text-[11px] text-zinc-400">12 balles · Rechargement (R)</span>
          </div>
          <div className="flex items-start gap-1.5 text-[11px] text-zinc-400 leading-snug">
            <Volume2 size={13} className="text-amber-400 shrink-0 mt-0.5" />
            <span>
              Les zombies errent tant qu&apos;ils ne vous repèrent pas. Courir ou tirer alerte le
              quartier par vagues.
            </span>
          </div>
        </div>

        {/* Compact Controls */}
        <div className="mt-3 w-full px-3 py-2.5 rounded-lg bg-zinc-900/75 border border-zinc-800/80 text-left text-[11px] text-zinc-400 grid grid-cols-2 gap-x-3 gap-y-1">
          <div className="flex justify-between">
            <span>Marcher (discret)</span>
            <span className="font-mono text-zinc-200">ZQSD</span>
          </div>
          <div className="flex justify-between">
            <span>Courir (bruit)</span>
            <span className="font-mono text-zinc-200">Shift</span>
          </div>
          <div className="flex justify-between">
            <span>Viser &amp; Tirer</span>
            <span className="font-mono text-zinc-200">Souris / Clic</span>
          </div>
          <div className="flex justify-between">
            <span>Recharger</span>
            <span className="font-mono text-zinc-200">Touche R</span>
          </div>
          <div className="flex justify-between">
            <span>Caméra TPS / FPS</span>
            <span className="font-mono text-zinc-200">Touche V</span>
          </div>
          <div className="flex justify-between">
            <span>Pause / Son / Lum.</span>
            <span className="font-mono text-zinc-200">P · M · L</span>
          </div>
        </div>

        {(highScoreTime > 0 || highScoreKills > 0) && (
          <div className="mt-3 flex items-center justify-center gap-6 text-xs text-amber-300 font-mono">
            <span className="flex items-center gap-1.5">
              <Trophy size={13} className="text-amber-400" />
              Record : {formatTime(highScoreTime)}
            </span>
            <span className="flex items-center gap-1.5">
              <Skull size={13} className="text-red-400" />
              {highScoreKills} éliminés
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onStartGame}
          className="mt-4 w-full flex items-center justify-center gap-2 px-8 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-zinc-950 font-bold text-sm tracking-wide shadow-lg hover:shadow-amber-500/25 transition cursor-pointer"
        >
          <Play size={16} className="fill-zinc-950" />
          <span>ENTRER DANS LA ZONE (ESPACE)</span>
        </button>
      </div>
    </div>
  );
}

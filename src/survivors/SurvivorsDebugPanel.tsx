import React from 'react';
import {
  ArrowUpCircle,
  Bug,
  Coins,
  FastForward,
  MapPin,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Skull,
  Trash2,
  X,
  Zap,
} from 'lucide-react';

export interface SurvivorsDebugPanelProps {
  enemiesDisabled: boolean;
  godMode: boolean;
  onToggleEnemiesDisabled: () => void;
  onToggleGodMode: () => void;
  onLevelUp: () => void;
  onMaxGear: () => void;
  onClearEnemies: () => void;
  onSpawnBoss: () => void;
  onSkipTime: () => void;
  onAddCoins: () => void;
  onRegenerateCity?: () => void;
  onTeleportZone: (zone: 'spawn' | 'neon' | 'shrine' | 'station') => void;
  onClose: () => void;
}

export function SurvivorsDebugPanel({
  enemiesDisabled,
  godMode,
  onToggleEnemiesDisabled,
  onToggleGodMode,
  onLevelUp,
  onMaxGear,
  onClearEnemies,
  onSpawnBoss,
  onSkipTime,
  onAddCoins,
  onRegenerateCity,
  onTeleportZone,
  onClose,
}: SurvivorsDebugPanelProps) {
  return (
    <div className="pointer-events-auto fixed top-14 right-3 z-30 w-64 rounded-lg bg-zinc-950/92 border border-zinc-800 shadow-2xl backdrop-blur-md p-3 text-xs text-zinc-200">
      <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-zinc-800">
        <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-100">
          <Bug size={13} className="text-amber-400" />
          <span>Debug Sandbox</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Fermer (F3)"
          className="p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      {/* Toggles */}
      <div className="space-y-1.5 mb-3">
        <button
          type="button"
          onClick={onToggleEnemiesDisabled}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded border text-left transition cursor-pointer ${
            enemiesDisabled
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
              : 'bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
          }`}
        >
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldOff size={13} />
            <span>Désactiver zombies</span>
          </span>
          <span className="font-mono text-[10px] font-bold uppercase">
            {enemiesDisabled ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleGodMode}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded border text-left transition cursor-pointer ${
            godMode
              ? 'bg-sky-500/15 border-sky-500/40 text-sky-200'
              : 'bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
          }`}
        >
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldCheck size={13} />
            <span>Invincible (God)</span>
          </span>
          <span className="font-mono text-[10px] font-bold uppercase">
            {godMode ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-1.5 mb-3">
        <button
          type="button"
          onClick={onLevelUp}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition cursor-pointer"
        >
          <ArrowUpCircle size={13} className="text-amber-400 shrink-0" />
          <span className="truncate">+1 Niveau</span>
        </button>

        <button
          type="button"
          onClick={onMaxGear}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition cursor-pointer"
        >
          <Zap size={13} className="text-sky-400 shrink-0" />
          <span className="truncate">Tout Maxer</span>
        </button>

        <button
          type="button"
          onClick={onClearEnemies}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition cursor-pointer"
        >
          <Trash2 size={13} className="text-zinc-400 shrink-0" />
          <span className="truncate">Vider zombies</span>
        </button>

        <button
          type="button"
          onClick={onSpawnBoss}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition cursor-pointer"
        >
          <Skull size={13} className="text-red-400 shrink-0" />
          <span className="truncate">Spawn Horde</span>
        </button>

        <button
          type="button"
          onClick={onSkipTime}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition cursor-pointer"
        >
          <FastForward size={13} className="text-zinc-400 shrink-0" />
          <span className="truncate">+60s Chrono</span>
        </button>

        <button
          type="button"
          onClick={onAddCoins}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition cursor-pointer"
        >
          <Coins size={13} className="text-amber-300 shrink-0" />
          <span className="truncate">+100 Pièces</span>
        </button>
      </div>

      {/* Teleportation & map regen */}
      <div className="pt-2 border-t border-zinc-800 space-y-1.5">
        <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
          <MapPin size={11} />
          <span>Téléporter quartier</span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              ['spawn', 'Centre'],
              ['neon', 'Sud'],
              ['shrine', 'Colline'],
              ['station', 'Nord'],
            ] as const
          ).map(([zone, label]) => (
            <button
              key={zone}
              type="button"
              onClick={() => onTeleportZone(zone)}
              className="px-1.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] font-medium text-zinc-300 transition cursor-pointer text-center"
            >
              {label}
            </button>
          ))}
        </div>

        {onRegenerateCity && (
          <button
            type="button"
            onClick={onRegenerateCity}
            className="w-full mt-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-medium text-zinc-300 transition cursor-pointer"
          >
            <RefreshCw size={12} />
            <span>Régénérer la ville</span>
          </button>
        )}
      </div>
    </div>
  );
}

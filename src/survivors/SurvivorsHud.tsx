import React, { useEffect } from 'react';
import {
  Volume2,
  VolumeX,
  Play,
  RotateCcw,
  Pause,
  Trophy,
  Skull,
  Timer,
  Heart,
  Sparkles,
  MapPin,
  ZoomIn,
  ZoomOut,
  Sun,
  Sunset,
  Moon,
  Home,
  Eye,
  Bug,
  Crosshair,
  Volume1,
} from 'lucide-react';
import type { CameraMode, LightingMode } from './voxelRenderer';
import { SurvivorsDebugPanel } from './SurvivorsDebugPanel';
import type {
  BossHudInfo,
  GameState,
  MetaUpgradeId,
  MetaUpgradesState,
  PassiveId,
  PlayerStats,
  UpgradeOption,
  WeaponId,
} from './types';
import { SurvivorsTitleOverlay } from './SurvivorsTitleOverlay';

interface SurvivorsHudProps {
  state: GameState;
  stats: PlayerStats;
  weaponLevels: Map<WeaponId, number>;
  passiveLevels: Map<PassiveId, number>;
  levelUpOptions: UpgradeOption[];
  soundMuted: boolean;
  lightingMode?: LightingMode;
  cameraMode?: CameraMode;
  highScoreTime: number;
  highScoreKills: number;
  districtName?: string;
  citySeed?: number;
  bossInfo?: BossHudInfo | null;
  bankCoins: number;
  metaUpgrades: MetaUpgradesState;
  starterWeapon: WeaponId;
  onStartGame: () => void;
  onRestartGame: () => void;
  onReturnToTitle: () => void;
  onContinueEndless: () => void;
  onRegenerateCity?: () => void;
  onSelectUpgrade: (id: string) => void;
  onToggleSound: () => void;
  onTogglePause: () => void;
  onZoom?: (delta: number) => void;
  onCycleLighting?: () => void;
  onToggleCamera?: () => void;
  onSelectStarterWeapon: (weapon: WeaponId) => void;
  onBuyMetaUpgrade: (id: MetaUpgradeId) => void;
  debugOpen?: boolean;
  debugEnemiesDisabled?: boolean;
  debugGodMode?: boolean;
  onToggleDebug?: () => void;
  onDebugToggleEnemiesDisabled?: () => void;
  onDebugToggleGodMode?: () => void;
  onDebugLevelUp?: () => void;
  onDebugMaxGear?: () => void;
  onDebugClearEnemies?: () => void;
  onDebugSpawnBoss?: () => void;
  onDebugSkipTime?: () => void;
  onDebugAddCoins?: () => void;
  onDebugTeleportZone?: (zone: 'spawn' | 'neon' | 'shrine' | 'station') => void;
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function SurvivorsHud({
  state,
  stats,
  weaponLevels: _weaponLevels,
  passiveLevels: _passiveLevels,
  levelUpOptions,
  soundMuted,
  lightingMode = 'dusk',
  cameraMode = 'iso',
  highScoreTime,
  highScoreKills,
  districtName = 'Akebono-1 Chōme',
  citySeed = 104920,
  bossInfo = null,
  bankCoins,
  metaUpgrades,
  starterWeapon,
  onStartGame,
  onRestartGame,
  onReturnToTitle,
  onContinueEndless,
  onRegenerateCity,
  onSelectUpgrade,
  onToggleSound,
  onTogglePause,
  onZoom,
  onCycleLighting,
  onToggleCamera,
  onSelectStarterWeapon,
  onBuyMetaUpgrade,
  debugOpen = false,
  debugEnemiesDisabled = false,
  debugGodMode = false,
  onToggleDebug,
  onDebugToggleEnemiesDisabled,
  onDebugToggleGodMode,
  onDebugLevelUp,
  onDebugMaxGear,
  onDebugClearEnemies,
  onDebugSpawnBoss,
  onDebugSkipTime,
  onDebugAddCoins,
  onDebugTeleportZone,
}: SurvivorsHudProps) {
  useEffect(() => {
    if (state !== 'levelup' || levelUpOptions.length === 0) return;

    const handler = (e: KeyboardEvent) => {
      if (e.key === '1' && levelUpOptions[0]) onSelectUpgrade(levelUpOptions[0].id);
      else if (e.key === '2' && levelUpOptions[1]) onSelectUpgrade(levelUpOptions[1].id);
      else if (e.key === '3' && levelUpOptions[2]) onSelectUpgrade(levelUpOptions[2].id);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [state, levelUpOptions, onSelectUpgrade]);

  const hpPercent = Math.min(100, Math.max(0, (stats.hp / Math.max(1, stats.maxHp)) * 100));
  const ammo = stats.ammo ?? 12;
  const maxAmmo = stats.maxAmmo ?? 12;
  const isReloading = stats.isReloading ?? false;
  const reloadPct = Math.round((stats.reloadProgress ?? 0) * 100);
  const noiseLevel = stats.noiseLevel ?? 'silent';
  const bossPercent = bossInfo
    ? Math.min(100, Math.max(0, (bossInfo.hp / Math.max(1, bossInfo.maxHp)) * 100))
    : 0;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none overflow-hidden font-sans">
      {state !== 'title' && (
        <div className="absolute top-0 left-0 right-0 z-20 flex flex-col">
          {/* Top Survival HUD Bar */}
          <div className="pointer-events-auto flex items-center justify-between px-4 py-2.5 bg-gradient-to-b from-black/85 via-black/50 to-transparent text-white text-xs">
            <div className="flex items-center gap-3">
              {/* HP Bar */}
              <div className="flex items-center gap-1.5">
                <Heart size={14} className="text-red-500 fill-red-500" />
                <div className="relative h-3.5 w-28 bg-zinc-900 border border-zinc-700 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 to-red-400 transition-all duration-100"
                    style={{ width: `${hpPercent}%` }}
                  />
                  <div className="absolute inset-0 flex items-center justify-center text-[9px] font-bold font-mono text-white drop-shadow">
                    {Math.ceil(stats.hp)} / {stats.maxHp}
                  </div>
                </div>
              </div>

              {/* Pistol Ammo */}
              <div className="flex items-center gap-2 border-l border-zinc-700/60 pl-3">
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900/90 border border-zinc-700/80 font-mono">
                  <Crosshair size={13} className="text-sky-400" />
                  {isReloading ? (
                    <span className="text-amber-300 text-[11px] font-bold">
                      RECH. {reloadPct}%
                    </span>
                  ) : (
                    <span
                      className={`text-xs font-bold ${
                        ammo === 0 ? 'text-red-400 animate-pulse' : ammo <= 3 ? 'text-amber-300' : 'text-zinc-100'
                      }`}
                    >
                      {ammo} <span className="text-zinc-500">/ {maxAmmo}</span>
                    </span>
                  )}
                </div>
                {ammo <= 3 && !isReloading && (
                  <span className="text-[10px] font-mono text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 rounded">
                    [R] Recharger
                  </span>
                )}
              </div>

              {/* Noise Indicator */}
              <div
                className={`hidden md:flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-mono uppercase tracking-wider ${
                  noiseLevel === 'gunshot'
                    ? 'bg-red-500/20 border-red-500/50 text-red-300'
                    : noiseLevel === 'sprint'
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : 'bg-zinc-900/80 border-zinc-800 text-zinc-400'
                }`}
              >
                <Volume1 size={12} />
                <span>
                  {noiseLevel === 'gunshot'
                    ? 'Tir (Alerte)'
                    : noiseLevel === 'sprint'
                      ? 'Course (Bruit)'
                      : 'Discret'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-amber-200/90 bg-zinc-900/80 px-2.5 py-1 rounded-md border border-zinc-800">
                <MapPin size={12} className="text-amber-400" />
                <span className="font-medium">{districtName}</span>
                <span className="text-[10px] font-mono text-zinc-500">#{citySeed}</span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-base font-bold text-zinc-100 bg-zinc-900/80 px-3 py-1 rounded-md border border-zinc-800 shadow">
                <Timer size={14} className="text-zinc-400" />
                <span>{formatTime(stats.timeSurvived)}</span>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3 font-mono text-xs">
                <span className="flex items-center gap-1 text-red-400" title="Zombies éliminés">
                  <Skull size={13} />
                  <span>{stats.kills}</span>
                </span>
                <span
                  className="hidden sm:flex items-center gap-1 text-zinc-400"
                  title="Zombies actifs dans le secteur"
                >
                  <span>Zone: {stats.aliveZombies ?? 0}</span>
                </span>
              </div>

              <div className="flex items-center gap-1">
                {onToggleCamera && (
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    title={`Caméra : ${
                      cameraMode === 'fps'
                        ? 'Première personne (FPS)'
                        : cameraMode === 'tps'
                          ? 'Troisième personne (3P)'
                          : 'Isométrique'
                    } (V)`}
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border transition cursor-pointer ${
                      cameraMode === 'fps'
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                        : cameraMode === 'tps'
                          ? 'bg-zinc-100/15 border-zinc-300/60 text-white'
                          : 'bg-zinc-900/80 border-zinc-700 text-zinc-300 hover:text-white hover:bg-zinc-800'
                    }`}
                  >
                    <Eye size={12} />
                    <span>{cameraMode === 'fps' ? 'FPS' : cameraMode === 'tps' ? '3P' : 'ISO'}</span>
                  </button>
                )}
                {onCycleLighting && (
                  <button
                    type="button"
                    onClick={onCycleLighting}
                    title={`Luminosité : ${lightingMode === 'day' ? 'Jour' : lightingMode === 'night' ? 'Nuit' : 'Crépuscule'} (L)`}
                    className="p-1 rounded hover:bg-zinc-800 text-amber-300 hover:text-amber-200 transition cursor-pointer"
                  >
                    {lightingMode === 'day' ? (
                      <Sun size={15} />
                    ) : lightingMode === 'night' ? (
                      <Moon size={15} />
                    ) : (
                      <Sunset size={15} />
                    )}
                  </button>
                )}
                {onZoom && (cameraMode === 'iso' || cameraMode === 'tps') && (
                  <>
                    <button
                      type="button"
                      onClick={() => onZoom(-0.14)}
                      title="Dézoomer (-)"
                      className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
                    >
                      <ZoomOut size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onZoom(0.14)}
                      title="Zoomer (+)"
                      className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
                    >
                      <ZoomIn size={15} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onToggleSound}
                  title="Son On/Off (M)"
                  className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
                >
                  {soundMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
                {onToggleDebug && (
                  <button
                    type="button"
                    onClick={onToggleDebug}
                    title="Options Debug (F3)"
                    className={`p-1 rounded hover:bg-zinc-800 transition cursor-pointer ${
                      debugOpen || debugEnemiesDisabled || debugGodMode
                        ? 'text-amber-300 bg-amber-500/15'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Bug size={15} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onTogglePause}
                  title="Pause / Reprendre (P ou Échap)"
                  className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
                >
                  {state === 'paused' ? <Play size={15} /> : <Pause size={15} />}
                </button>
              </div>
            </div>
          </div>

          {/* Dedicated Boss Health Bar */}
          {bossInfo && (
            <div className="mx-auto mt-1 w-80 max-w-[85vw] px-3 py-1.5 rounded-lg bg-zinc-950/85 border border-red-500/40 shadow-lg">
              <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider text-red-300 mb-1">
                <span>{bossInfo.name}</span>
                <span className="font-mono">
                  {Math.ceil(bossInfo.hp)} / {bossInfo.maxHp}
                </span>
              </div>
              <div className="h-2 w-full bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                <div
                  className="h-full bg-gradient-to-r from-red-700 via-red-500 to-amber-400 transition-all duration-100"
                  style={{ width: `${bossPercent}%` }}
                />
              </div>
            </div>
          )}

          {cameraMode !== 'iso' && (
            <div className="fixed bottom-3 left-3 px-2.5 py-1 rounded-md bg-zinc-950/75 border border-zinc-800 text-[10px] font-mono text-zinc-300">
              {cameraMode === 'fps' ? (
                <>
                  ZQSD bouger · Shift courir · Clic tirer · R recharger ·{' '}
                  <span className="text-sky-300 font-bold">V</span> vue 3P
                </>
              ) : (
                <>
                  ZQSD bouger · Shift courir · Clic tirer · R recharger ·{' '}
                  <span className="text-white font-bold">V</span> vue FPS
                </>
              )}
            </div>
          )}
        </div>
      )}

      {state === 'title' && (
        <SurvivorsTitleOverlay
          districtName={districtName}
          citySeed={citySeed}
          highScoreTime={highScoreTime}
          highScoreKills={highScoreKills}
          lightingMode={lightingMode}
          bankCoins={bankCoins}
          metaUpgrades={metaUpgrades}
          starterWeapon={starterWeapon}
          onStartGame={onStartGame}
          onRegenerateCity={onRegenerateCity}
          onCycleLighting={onCycleLighting}
          onSelectStarterWeapon={onSelectStarterWeapon}
          onBuyMetaUpgrade={onBuyMetaUpgrade}
          formatTime={formatTime}
        />
      )}

      {/* Level Up Modal */}
      {state === 'levelup' && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-md px-4">
          <div className="max-w-lg w-full flex flex-col items-center animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-widest mb-1">
              <Sparkles size={14} className="animate-spin text-amber-400" />
              <span>Nouveau Niveau !</span>
              <Sparkles size={14} className="animate-spin text-amber-400" />
            </div>
            <h2 className="text-2xl font-black text-white tracking-wide font-serif mb-6">
              CHOISIS UNE AMÉLIORATION
            </h2>

            <div className="w-full space-y-3">
              {levelUpOptions.map((opt, idx) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectUpgrade(opt.id)}
                  className="w-full group text-left p-3.5 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 hover:border-amber-400/80 transition-all duration-150 flex items-center justify-between shadow-md cursor-pointer hover:scale-[1.01]"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 flex items-center justify-center rounded-md bg-zinc-800 group-hover:bg-zinc-700 border border-zinc-700 text-2xl shadow-inner">
                      {opt.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-zinc-100 group-hover:text-amber-300 transition">
                          {opt.name}
                        </span>
                        {opt.isNew ? (
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                            NOUVEAU !
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono font-bold text-zinc-400">
                            Niv. {opt.currentLevel} → {opt.currentLevel + 1}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5 line-clamp-2">{opt.description}</p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-zinc-500 group-hover:text-white px-2 py-1 rounded bg-zinc-800 border border-zinc-700">
                    [{idx + 1}]
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Victory Modal */}
      {state === 'victory' && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md text-center px-6">
          <div className="max-w-md w-full p-6 rounded-2xl bg-zinc-950/90 border border-amber-400/40 shadow-2xl flex flex-col items-center animate-in fade-in zoom-in-95 duration-300">
            <Trophy size={40} className="text-amber-400 mb-2" />
            <h2 className="text-2xl font-black text-amber-300 tracking-wider font-serif">
              SEIGNEUR VAMPIRE VAINCU !
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              {districtName} est libéré (+100 pièces bonus en banque : {bankCoins} 🪙)
            </p>
            <div className="mt-5 w-full flex flex-col gap-2">
              <button
                type="button"
                onClick={onContinueEndless}
                className="w-full flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs tracking-wide transition cursor-pointer"
              >
                <Play size={14} className="fill-zinc-950" />
                <span>CONTINUER EN MODE INFINI</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onRestartGame}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold transition cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>Nouvelle Ville</span>
                </button>
                <button
                  type="button"
                  onClick={onReturnToTitle}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs font-semibold transition cursor-pointer"
                >
                  <Home size={13} />
                  <span>Écran Titre</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Screen */}
      {state === 'gameover' && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/85 backdrop-blur-md text-center px-6">
          <div className="max-w-md w-full flex flex-col items-center animate-in fade-in zoom-in-95 duration-300">
            <div className="text-5xl mb-2">💀</div>
            <h2 className="text-3xl font-black text-red-500 tracking-wider font-serif">
              VOUS AVEZ PÉRI
            </h2>
            <p className="text-xs text-zinc-400 mt-1 uppercase tracking-wider">
              Tombé dans les rues de {districtName}
            </p>

            <div className="mt-6 w-full p-4 rounded-lg bg-zinc-900 border border-zinc-800 space-y-3 text-xs">
              <div className="flex justify-between items-center text-zinc-300">
                <span className="flex items-center gap-1.5 text-zinc-400">
                  <Timer size={14} /> Temps Survécu
                </span>
                <span className="font-mono font-bold text-white text-sm">
                  {formatTime(stats.timeSurvived)}
                </span>
              </div>
              <div className="flex justify-between items-center text-zinc-300">
                <span className="flex items-center gap-1.5 text-zinc-400">
                  <Skull size={14} /> Zombies Éliminés
                </span>
                <span className="font-mono font-bold text-red-400 text-sm">{stats.kills}</span>
              </div>
            </div>

            <div className="mt-6 w-full flex flex-col gap-2">
              <button
                type="button"
                onClick={onStartGame}
                className="w-full flex items-center justify-center gap-2 px-8 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-sm tracking-wide shadow-lg hover:shadow-amber-400/20 transition cursor-pointer"
              >
                <RotateCcw size={16} />
                <span>NOUVELLE VILLE & RÉESSAYER (ESPACE)</span>
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="w-full flex items-center justify-center gap-2 px-6 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs font-semibold transition cursor-pointer"
              >
                <Home size={14} />
                <span>RETOUR À L&apos;ÉCRAN TITRE (BOUTIQUE)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {state === 'paused' && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/60 backdrop-blur-xs">
          <div className="w-72 p-6 rounded-xl bg-zinc-900 border border-zinc-800 text-center shadow-2xl">
            <h3 className="text-xl font-bold text-white tracking-widest uppercase mb-1">PAUSE</h3>
            <p className="text-xs text-zinc-400 mb-5">
              {districtName} · P ou Échap pour reprendre
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full flex items-center justify-center gap-2 px-6 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold tracking-wider transition cursor-pointer"
              >
                <Play size={13} className="fill-zinc-950" />
                <span>REPRENDRE</span>
              </button>
              <button
                type="button"
                onClick={onRestartGame}
                className="w-full flex items-center justify-center gap-2 px-6 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold tracking-wider transition cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>RECOMMENCER</span>
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="w-full flex items-center justify-center gap-2 px-6 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-semibold tracking-wider transition cursor-pointer"
              >
                <Home size={13} />
                <span>ÉCRAN TITRE</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {debugOpen &&
        state !== 'title' &&
        onToggleDebug &&
        onDebugToggleEnemiesDisabled &&
        onDebugToggleGodMode &&
        onDebugLevelUp &&
        onDebugMaxGear &&
        onDebugClearEnemies &&
        onDebugSpawnBoss &&
        onDebugSkipTime &&
        onDebugAddCoins &&
        onDebugTeleportZone && (
          <SurvivorsDebugPanel
            enemiesDisabled={debugEnemiesDisabled}
            godMode={debugGodMode}
            onToggleEnemiesDisabled={onDebugToggleEnemiesDisabled}
            onToggleGodMode={onDebugToggleGodMode}
            onLevelUp={onDebugLevelUp}
            onMaxGear={onDebugMaxGear}
            onClearEnemies={onDebugClearEnemies}
            onSpawnBoss={onDebugSpawnBoss}
            onSkipTime={onDebugSkipTime}
            onAddCoins={onDebugAddCoins}
            onRegenerateCity={onRegenerateCity}
            onTeleportZone={onDebugTeleportZone}
            onClose={onToggleDebug}
          />
        )}
    </div>
  );
}

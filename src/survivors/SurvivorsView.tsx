import React, { useEffect, useRef, useState, useCallback } from 'react';
import { BASE_PLAYER_SPEED, MAX_PISTOL_AMMO, SurvivorsEngine } from './engine';
import { SurvivorsHud } from './SurvivorsHud';
import type { CameraMode, LightingMode } from './voxelRenderer';
import { DEFAULT_META_UPGRADES } from './metaProgression';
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

interface SurvivorsViewProps {
  onClose?: () => void;
  standalone?: boolean;
}

/** Requests browser Pointer Lock without throwing in environments that disallow it (e.g. WKWebView). */
function tryRequestPointerLock(canvas: HTMLCanvasElement | null): void {
  if (!canvas || document.pointerLockElement === canvas) return;
  try {
    const result = canvas.requestPointerLock?.() as unknown;
    if (result && typeof (result as Promise<void>).catch === 'function') {
      (result as Promise<void>).catch(() => {
        // Fallback to free mouse-delta tracking when pointer lock is unavailable
      });
    }
  } catch {
    // Fallback to free mouse-delta tracking when pointer lock is unavailable
  }
}

export function SurvivorsView({ onClose: _onClose, standalone: _standalone = false }: SurvivorsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SurvivorsEngine | null>(null);
  const debugOpenRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>('title');
  const [stats, setStats] = useState<PlayerStats>({
    hp: 100,
    maxHp: 100,
    speed: BASE_PLAYER_SPEED,
    damageMultiplier: 1.0,
    cooldownMultiplier: 1.0,
    pickupRadius: 38,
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
  });
  const [weaponLevels, setWeaponLevels] = useState<Map<WeaponId, number>>(new Map());
  const [passiveLevels, setPassiveLevels] = useState<Map<PassiveId, number>>(new Map());
  const [levelUpOptions, setLevelUpOptions] = useState<UpgradeOption[]>([]);
  const [soundMuted, setSoundMuted] = useState(false);
  const [lightingMode, setLightingMode] = useState<LightingMode>('day');
  const [cameraMode, setCameraMode] = useState<CameraMode>('tps');
  const [highScoreTime, setHighScoreTime] = useState(0);
  const [highScoreKills, setHighScoreKills] = useState(0);
  const [districtName, setDistrictName] = useState('');
  const [citySeed, setCitySeed] = useState(0);
  const [bossInfo, setBossInfo] = useState<BossHudInfo | null>(null);
  const [bankCoins, setBankCoins] = useState(0);
  const [metaUpgrades, setMetaUpgrades] = useState<MetaUpgradesState>({ ...DEFAULT_META_UPGRADES });
  const [starterWeapon, setStarterWeapon] = useState<WeaponId>('wand');
  const [debugOpen, setDebugOpen] = useState(false);
  const [debugEnemiesDisabled, setDebugEnemiesDisabled] = useState(false);
  const [debugGodMode, setDebugGodMode] = useState(false);

  useEffect(() => {
    if (!canvasHostRef.current || !containerRef.current) return;

    const canvasHost = canvasHostRef.current;
    // Create a fresh canvas per mount so StrictMode / HMR remounts never inherit a forceContextLoss()'d canvas
    const canvas = document.createElement('canvas');
    canvas.className = 'block w-full h-full';
    canvasHost.replaceChildren(canvas);
    canvasRef.current = canvas;

    const overlayCanvas = overlayCanvasRef.current;
    const container = containerRef.current;

    const engine = new SurvivorsEngine(
      canvas,
      {
        onStateChange: (st) => setGameState(st),
        onStatsChange: (s) => setStats({ ...s }),
        onLevelUp: (opts) => setLevelUpOptions(opts),
        onWeaponLevelsChange: (w) => setWeaponLevels(new Map(w)),
        onPassiveLevelsChange: (p) => setPassiveLevels(new Map(p)),
        onCityChange: (name, seed) => {
          setDistrictName(name);
          setCitySeed(seed);
        },
        onHighScoresChange: (t, k) => {
          setHighScoreTime(t);
          setHighScoreKills(k);
        },
        onBossChange: (boss) => setBossInfo(boss ? { ...boss } : null),
        onMetaChange: (coins, upgrades, starter) => {
          setBankCoins(coins);
          setMetaUpgrades({ ...upgrades });
          setStarterWeapon(starter);
        },
        onCameraModeChange: (mode) => setCameraMode(mode),
      },
      overlayCanvas
    );

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const w = Math.floor(rect.width);
        const h = Math.floor(rect.height);
        canvas.width = w;
        canvas.height = h;
        engine.resize(w, h);
      }
    };
    resize();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    engineRef.current = engine;
    setSoundMuted(engine.audio.muted);
    setLightingMode(engine.lightingMode);
    setHighScoreTime(engine.highScoreTime);
    setHighScoreKills(engine.highScoreKills);
    setDistrictName(engine.districtName);
    setCitySeed(engine.citySeed);
    setBankCoins(engine.bankCoins);
    setMetaUpgrades({ ...engine.metaUpgrades });
    setStarterWeapon(engine.starterWeapon);

    engine.render();
    engine.setSuspended(document.hidden || !document.hasFocus());
    engine.startLoop();

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'F3') {
        e.preventDefault();
        setDebugOpen((prev) => !prev);
        return;
      }
      if (e.key === ' ' && (engine.state === 'title' || engine.state === 'gameover')) {
        engine.startNewGame(engine.state === 'gameover');
        return;
      }
      engine.handleKeyDown(e.key);
      if (e.key.toLowerCase() === 'l') {
        setLightingMode(engine.lightingMode);
      }
      if (e.key.toLowerCase() === 'm') {
        setSoundMuted(engine.audio.muted);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engine.handleKeyUp(e.key);
    };

    let lastMousePos: { x: number; y: number } | null = null;
    const resetMouseTracking = () => {
      lastMousePos = null;
      engine.setEdgeTurnInput(0);
    };

    const onBlur = () => {
      resetMouseTracking();
      engine.clearInputs();
      if (engine.state === 'playing') {
        engine.handleKeyDown('Escape');
      }
      engine.setSuspended(true);
    };

    const onFocus = () => {
      resetMouseTracking();
      if (!document.hidden) {
        engine.setSuspended(false);
        const active = document.activeElement as HTMLElement | null;
        if (!active || active === document.body || active.tagName === 'BUTTON') {
          container.focus({ preventScroll: true });
        }
      }
    };

    const onVisibilityChange = () => {
      resetMouseTracking();
      engine.setSuspended(document.hidden || !document.hasFocus());
    };

    const onPointerLockChange = () => {
      resetMouseTracking();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (engine.cameraMode === 'iso' || engine.cameraMode === 'tps') {
        engine.adjustZoom(e.deltaY < 0 ? 0.1 : -0.1);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      window.focus();
      container.focus({ preventScroll: true });
      if (!document.hidden) {
        engine.setSuspended(false);
      }
      if (engine.state === 'playing' && engine.cameraMode !== 'iso' && !debugOpenRef.current) {
        tryRequestPointerLock(canvas);
        engine.firePistol();
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (engine.state !== 'playing' || engine.cameraMode === 'iso' || debugOpenRef.current) {
        resetMouseTracking();
        return;
      }

      if (document.pointerLockElement === canvas) {
        engine.setEdgeTurnInput(0);
        engine.rotateCamera(e.movementX, e.movementY);
        return;
      }

      const target = e.target as Node | null;
      if (target && target !== container && !canvasHost.contains(target)) {
        resetMouseTracking();
        return;
      }

      if (!document.hidden) {
        engine.setSuspended(false);
      }

      if (lastMousePos !== null) {
        const dx = e.clientX - lastMousePos.x;
        const dy = e.clientY - lastMousePos.y;
        if (Math.abs(dx) < 220 && Math.abs(dy) < 220) {
          engine.rotateCamera(dx, dy);
        }
      }
      lastMousePos = { x: e.clientX, y: e.clientY };

      const rect = container.getBoundingClientRect();
      if (rect.width > 0) {
        const relX = (e.clientX - rect.left) / rect.width;
        if (relX < 0.08) {
          engine.setEdgeTurnInput(-((0.08 - Math.max(0, relX)) / 0.08));
        } else if (relX > 0.92) {
          engine.setEdgeTurnInput((Math.min(1, relX) - 0.92) / 0.08);
        } else {
          engine.setEdgeTurnInput(0);
        }
      }
    };

    const onMouseLeave = () => {
      resetMouseTracking();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockChange);
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('mouseleave', onMouseLeave);
    canvasHost.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockChange);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('mouseleave', onMouseLeave);
      canvasHost.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore
        }
      }
      engine.destroy();
      engineRef.current = null;
      canvasRef.current = null;
      canvas.remove();
    };
  }, []);

  const focusPlaySurface = useCallback((requestLock: boolean) => {
    window.focus();
    containerRef.current?.focus({ preventScroll: true });
    if (!document.hidden) {
      engineRef.current?.setSuspended(false);
    }
    if (requestLock) {
      tryRequestPointerLock(canvasRef.current);
    }
  }, []);

  const handleStartGame = useCallback(() => {
    if (engineRef.current) {
      const shouldRegen = engineRef.current.state === 'gameover';
      engineRef.current.startNewGame(shouldRegen);
      focusPlaySurface(true);
    }
  }, [focusPlaySurface]);

  const handleRestartGame = useCallback(() => {
    engineRef.current?.startNewGame(true);
    focusPlaySurface(true);
  }, [focusPlaySurface]);

  const handleReturnToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleContinueEndless = useCallback(() => {
    engineRef.current?.continueEndless();
  }, []);

  const handleRegenerateCity = useCallback(() => {
    engineRef.current?.regenerateCity();
  }, []);

  const handleSelectUpgrade = useCallback((id: string) => {
    engineRef.current?.applyUpgrade(id);
  }, []);

  const handleToggleSound = useCallback(() => {
    if (engineRef.current) {
      setSoundMuted(engineRef.current.audio.toggleMute());
    }
  }, []);

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const resuming = engine.state === 'paused';
    engine.handleKeyDown('Escape');
    if (resuming) {
      focusPlaySurface(true);
    }
  }, [focusPlaySurface]);

  const handleZoom = useCallback((delta: number) => {
    engineRef.current?.adjustZoom(delta);
  }, []);

  useEffect(() => {
    debugOpenRef.current = debugOpen;
    if (gameState === 'playing' && cameraMode !== 'iso' && !debugOpen) {
      focusPlaySurface(false);
      return;
    }
    if ((gameState !== 'playing' || cameraMode === 'iso' || debugOpen) && document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
  }, [gameState, cameraMode, debugOpen, focusPlaySurface]);

  const handleCycleLighting = useCallback(() => {
    if (engineRef.current) {
      setLightingMode(engineRef.current.cycleLightingMode());
    }
  }, []);

  const handleToggleCamera = useCallback(() => {
    if (engineRef.current) {
      setCameraMode(engineRef.current.toggleCameraMode());
    }
  }, []);

  const handleSelectStarterWeapon = useCallback((w: WeaponId) => {
    engineRef.current?.setStarterWeapon(w);
  }, []);

  const handleBuyMetaUpgrade = useCallback((id: MetaUpgradeId) => {
    engineRef.current?.buyMetaUpgrade(id);
  }, []);

  const handleToggleDebug = useCallback(() => {
    setDebugOpen((prev) => !prev);
  }, []);

  const handleDebugToggleEnemiesDisabled = useCallback(() => {
    setDebugEnemiesDisabled((prev) => {
      const next = !prev;
      engineRef.current?.debugSetEnemiesDisabled(next);
      return next;
    });
  }, []);

  const handleDebugToggleGodMode = useCallback(() => {
    setDebugGodMode((prev) => {
      const next = !prev;
      engineRef.current?.debugSetGodMode(next);
      return next;
    });
  }, []);

  const handleDebugLevelUp = useCallback(() => {
    engineRef.current?.debugLevelUp();
  }, []);

  const handleDebugMaxGear = useCallback(() => {
    engineRef.current?.debugMaxAllGear();
  }, []);

  const handleDebugClearEnemies = useCallback(() => {
    engineRef.current?.debugClearEnemies();
  }, []);

  const handleDebugSpawnBoss = useCallback(() => {
    engineRef.current?.debugSpawnBoss();
  }, []);

  const handleDebugSkipTime = useCallback(() => {
    engineRef.current?.debugSkipTime(60);
  }, []);

  const handleDebugAddCoins = useCallback(() => {
    engineRef.current?.debugAddCoins(100);
  }, []);

  const handleDebugTeleportZone = useCallback((zone: 'spawn' | 'neon' | 'shrine' | 'station') => {
    engineRef.current?.debugTeleportToZone(zone);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-0 flex-1 overflow-hidden bg-[#131d33] focus:outline-none"
      tabIndex={0}
    >
      <div
        ref={canvasHostRef}
        className={`w-full h-full ${
          gameState === 'playing' && cameraMode !== 'iso' && !debugOpen ? 'cursor-none' : ''
        }`}
      />
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 block w-full h-full z-10"
      />

      <SurvivorsHud
        state={gameState}
        stats={stats}
        weaponLevels={weaponLevels}
        passiveLevels={passiveLevels}
        levelUpOptions={levelUpOptions}
        soundMuted={soundMuted}
        lightingMode={lightingMode}
        cameraMode={cameraMode}
        highScoreTime={highScoreTime}
        highScoreKills={highScoreKills}
        districtName={districtName}
        citySeed={citySeed}
        bossInfo={bossInfo}
        bankCoins={bankCoins}
        metaUpgrades={metaUpgrades}
        starterWeapon={starterWeapon}
        onStartGame={handleStartGame}
        onRestartGame={handleRestartGame}
        onReturnToTitle={handleReturnToTitle}
        onContinueEndless={handleContinueEndless}
        onRegenerateCity={handleRegenerateCity}
        onSelectUpgrade={handleSelectUpgrade}
        onToggleSound={handleToggleSound}
        onTogglePause={handleTogglePause}
        onZoom={handleZoom}
        onCycleLighting={handleCycleLighting}
        onToggleCamera={handleToggleCamera}
        onSelectStarterWeapon={handleSelectStarterWeapon}
        onBuyMetaUpgrade={handleBuyMetaUpgrade}
        debugOpen={debugOpen}
        debugEnemiesDisabled={debugEnemiesDisabled}
        debugGodMode={debugGodMode}
        onToggleDebug={handleToggleDebug}
        onDebugToggleEnemiesDisabled={handleDebugToggleEnemiesDisabled}
        onDebugToggleGodMode={handleDebugToggleGodMode}
        onDebugLevelUp={handleDebugLevelUp}
        onDebugMaxGear={handleDebugMaxGear}
        onDebugClearEnemies={handleDebugClearEnemies}
        onDebugSpawnBoss={handleDebugSpawnBoss}
        onDebugSkipTime={handleDebugSkipTime}
        onDebugAddCoins={handleDebugAddCoins}
        onDebugTeleportZone={handleDebugTeleportZone}
      />
    </div>
  );
}

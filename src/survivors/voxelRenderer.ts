import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  EnemyEntity,
  DropEntity,
  NoisePulse,
  ProjectileEntity,
  Particle,
  LightningStrikeVisual,
  DamageNumber,
  PlayerEntity,
  PlayerStats,
  WeaponId,
  GameState,
} from './types';
import { buildVoxelCityDiorama, disposeVoxelCity, type BuiltVoxelCity } from './voxelCity';
import {
  applyLightingPreset,
  createLightingRig,
  LIGHTING_PRESETS,
  updateLightingTargets,
  type LightingMode,
  type LightingRig,
} from './lighting';
import {
  ENTITY_VOXEL_SCALE,
  VoxelMeshFactory,
  type EnemyMeshEntry,
  type PlayerRig,
} from './entityMeshes';
import type { SurvivorMode } from './voxelSurvivor';
import { renderSurvivorsOverlay2D, type ProjectedPoint } from './voxelOverlay2d';
import {
  computeTpsCameraPose,
  cycleCameraMode,
  smoothVerticalOffset,
  type CameraMode,
} from './cameraRig';

export type { LightingMode, CameraMode };
export { ENTITY_VOXEL_SCALE };

export class VoxelDioramaRenderer {
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.OrthographicCamera;
  public fpsCamera: THREE.PerspectiveCamera;
  public cameraMode: CameraMode = 'tps';
  public fpsYaw = Math.PI / 4;
  public fpsPitch = -0.05;
  public tpsDistance = 26;
  public city: BuiltVoxelCity;
  public zoom = 2.35;
  public lightingMode: LightingMode = 'day';
  public trainX = -180;
  private currentAnimatedZoom = 0.82;

  private overlayCanvas: HTMLCanvasElement | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;

  private meshFactory = new VoxelMeshFactory();
  private lightingRig: LightingRig;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private bloomPass: UnrealBloomPass;
  private rainLines: THREE.LineSegments;
  private rainMat: THREE.LineBasicMaterial;
  private rainPositions: Float32Array;
  private rainOffsets: Float32Array;

  // Dynamic Scene Groups
  private dynamicGroup = new THREE.Group();
  private playerGroup = new THREE.Group();
  private playerRig: PlayerRig;
  private fpsPistolGroup: THREE.Group;
  private garlicGroup = new THREE.Group();
  private bibleGroup = new THREE.Group();
  private projectilesGroup = new THREE.Group();
  private dropsGroup = new THREE.Group();
  private particlesGroup = new THREE.Group();
  private lightningGroup = new THREE.Group();

  // Tracked entity meshes
  private enemyMeshes = new Map<number, EnemyMeshEntry>();
  private enemyGroundY = new Map<number, number>();
  private dropMeshes = new Map<number, THREE.Group>();
  private projectileMeshes = new Map<number, THREE.Group>();
  private particleMeshes = new Map<number, THREE.Mesh>();

  // Reusable per-frame scratch state to avoid GC churn in the 60/120fps render loop
  private readonly activeIdsScratch = new Set<number>();
  private readonly projVec = new THREE.Vector3();
  private readonly scratchColor = new THREE.Color();

  private titleOrbitAngle = 0;
  private trainProgress = 0;
  private smoothedCamGroundY: number | null = null;
  private smoothedPlayerGroundY: number | null = null;

  constructor(
    webglCanvas: HTMLCanvasElement,
    overlayCanvas?: HTMLCanvasElement | null,
    initialSeed?: number
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: webglCanvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    if (overlayCanvas) {
      this.overlayCanvas = overlayCanvas;
      this.overlayCtx = overlayCanvas.getContext('2d');
    }

    this.scene = new THREE.Scene();

    const aspect = (webglCanvas.width || 960) / (webglCanvas.height || 600);
    const frustumHalfH = 220;
    this.camera = new THREE.OrthographicCamera(
      -frustumHalfH * aspect,
      frustumHalfH * aspect,
      frustumHalfH,
      -frustumHalfH,
      -700,
      1800
    );
    this.fpsCamera = new THREE.PerspectiveCamera(72, aspect, 0.8, 1200);

    this.lightingRig = createLightingRig(this.scene, this.lightingMode);

    this.city = buildVoxelCityDiorama(initialSeed);
    this.scene.add(this.city.rootGroup);

    this.scene.add(this.dynamicGroup);
    this.dynamicGroup.add(this.playerGroup);
    this.dynamicGroup.add(this.garlicGroup);
    this.dynamicGroup.add(this.bibleGroup);
    this.dynamicGroup.add(this.projectilesGroup);
    this.dynamicGroup.add(this.dropsGroup);
    this.dynamicGroup.add(this.particlesGroup);
    this.dynamicGroup.add(this.lightningGroup);

    this.playerRig = this.meshFactory.buildPlayerRig(
      this.playerGroup,
      LIGHTING_PRESETS[this.lightingMode].playerLightIntensity
    );
    this.fpsPistolGroup = this.meshFactory.createFpsPistolViewmodel();
    this.fpsPistolGroup.position.set(0.36, -0.32, -0.58);
    this.fpsPistolGroup.visible = false;
    this.fpsCamera.add(this.fpsPistolGroup);
    this.scene.add(this.fpsCamera);
    this.meshFactory.buildGarlicAura(this.garlicGroup);

    applyLightingPreset(
      this.renderer,
      this.scene,
      this.lightingRig,
      this.playerRig.light,
      this.lightingMode
    );

    // Subtle rain streaks around camera view for rainy Tokyo night atmosphere
    const rainCount = 180;
    this.rainPositions = new Float32Array(rainCount * 6);
    this.rainOffsets = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 440;
      this.rainOffsets[i * 3 + 1] = Math.random() * 140;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 440;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0x9ac4f8,
      transparent: true,
      opacity: LIGHTING_PRESETS[this.lightingMode].rainOpacity,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = LIGHTING_PRESETS[this.lightingMode].rainOpacity > 0;
    this.scene.add(this.rainLines);

    // Selective HDR Bloom composer (threshold 0.90 so only neon signs, lamps & bolts bloom)
    const initW = webglCanvas.width || 960;
    const initH = webglCanvas.height || 600;
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.composer.setSize(initW, initH);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initW, initH),
      LIGHTING_PRESETS[this.lightingMode].bloomStrength,
      0.42,
      0.9
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.setCameraMode('tps');
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    const isPerspective = mode === 'fps' || mode === 'tps';
    this.renderPass.camera = isPerspective ? this.fpsCamera : this.camera;
    const targetFov = mode === 'tps' ? 66 : 72;
    if (this.fpsCamera.fov !== targetFov) {
      this.fpsCamera.fov = targetFov;
      this.fpsCamera.updateProjectionMatrix();
    }
    const preset = LIGHTING_PRESETS[this.lightingMode];
    if (isPerspective) {
      const density =
        mode === 'tps'
          ? this.lightingMode === 'day'
            ? 0.0014
            : 0.0019
          : this.lightingMode === 'day'
            ? 0.0017
            : 0.0023;
      this.scene.fog = new THREE.FogExp2(preset.skyColor, density);
    } else {
      this.scene.fog = null;
    }
  }

  public toggleCameraMode(): CameraMode {
    const next = cycleCameraMode(this.cameraMode);
    this.setCameraMode(next);
    return next;
  }

  public rotateFps(deltaYaw: number, deltaPitch: number): void {
    this.fpsYaw += deltaYaw;
    const maxPitch = this.cameraMode === 'tps' ? 0.32 : 0.95;
    this.fpsPitch = Math.max(-0.82, Math.min(maxPitch, this.fpsPitch + deltaPitch));
  }

  public setTpsDistance(nextDist: number): void {
    this.tpsDistance = Math.max(14, Math.min(54, nextDist));
  }

  public setLightingMode(mode: LightingMode): void {
    this.lightingMode = mode;
    applyLightingPreset(
      this.renderer,
      this.scene,
      this.lightingRig,
      this.playerRig.light,
      mode
    );
    const preset = LIGHTING_PRESETS[mode];
    this.bloomPass.strength = preset.bloomStrength;
    this.rainMat.opacity = preset.rainOpacity;
    this.rainLines.visible = preset.rainOpacity > 0;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(preset.skyColor);
      this.scene.fog.density = mode === 'day' ? 0.0017 : 0.0023;
    }
  }

  public cycleLightingMode(): LightingMode {
    const order: LightingMode[] = ['dusk', 'day', 'night'];
    const next = order[(order.indexOf(this.lightingMode) + 1) % order.length];
    this.setLightingMode(next);
    return next;
  }

  public regenerateCity(seed?: number): BuiltVoxelCity {
    if (this.city?.rootGroup) {
      this.scene.remove(this.city.rootGroup);
      disposeVoxelCity(this.city);
    }
    this.clearDynamicEntities();
    this.city = buildVoxelCityDiorama(seed);
    this.scene.add(this.city.rootGroup);
    return this.city;
  }

  public clearDynamicEntities(): void {
    this.smoothedCamGroundY = null;
    this.smoothedPlayerGroundY = null;
    for (const [, entry] of this.enemyMeshes) {
      this.dynamicGroup.remove(entry.group);
    }
    this.enemyMeshes.clear();
    this.enemyGroundY.clear();

    for (const [, grp] of this.dropMeshes) {
      this.dropsGroup.remove(grp);
    }
    this.dropMeshes.clear();

    for (const [, grp] of this.projectileMeshes) {
      this.projectilesGroup.remove(grp);
    }
    this.projectileMeshes.clear();

    for (const [, m] of this.particleMeshes) {
      this.particlesGroup.remove(m);
    }
    this.particleMeshes.clear();
  }

  public resize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);

    if (this.overlayCanvas) {
      this.overlayCanvas.width = w;
      this.overlayCanvas.height = h;
    }

    const aspect = w / h;
    const frustumHalfH = 220 / this.zoom;
    this.camera.left = -frustumHalfH * aspect;
    this.camera.right = frustumHalfH * aspect;
    this.camera.top = frustumHalfH;
    this.camera.bottom = -frustumHalfH;
    this.camera.updateProjectionMatrix();

    this.fpsCamera.aspect = aspect;
    this.fpsCamera.updateProjectionMatrix();
  }

  public setZoom(newZoom: number, width: number, height: number): void {
    this.zoom = Math.max(0.85, Math.min(3.8, newZoom));
    this.resize(width, height);
  }

  public projectToScreen(
    wx: number,
    heightY: number,
    wz: number,
    width: number,
    height: number
  ): ProjectedPoint {
    const v = this.projVec.set(wx, heightY, wz);
    const activeCam =
      this.cameraMode !== 'iso' ? this.fpsCamera : this.camera;
    v.project(activeCam);
    return {
      x: (v.x * 0.5 + 0.5) * width,
      y: (-(v.y * 0.5) + 0.5) * height,
      visible: v.z >= -1 && v.z <= 1,
    };
  }

  public renderFrame(params: {
    state: GameState;
    dt: number;
    width: number;
    height: number;
    cameraTarget: { x: number; y: number };
    screenShake: number;
    player: PlayerEntity;
    stats: PlayerStats;
    enemies: EnemyEntity[];
    drops: DropEntity[];
    projectiles: ProjectileEntity[];
    particles: Particle[];
    lightningStrikes: LightningStrikeVisual[];
    damageNumbers: DamageNumber[];
    weaponLevels: Map<WeaponId, number>;
    bibleAngle: number;
    recoil?: number;
    hitMarkerTimer?: number;
    hitMarkerHeadshot?: boolean;
    crosshairSpread?: number;
    noisePulses?: NoisePulse[];
  }): void {
    const {
      state,
      dt,
      width,
      height,
      cameraTarget,
      screenShake,
      player,
      stats,
      enemies,
      drops,
      projectiles,
      particles,
      lightningStrikes,
      damageNumbers,
      weaponLevels,
      bibleAngle,
      recoil = 0,
      hitMarkerTimer = 0,
      hitMarkerHeadshot = false,
      crosshairSpread = 0,
      noisePulses = [],
    } = params;

    // 1. Camera Positioning (Title Orbit / Isometric Diorama / First- & Third-Person Tokyo Street View)
    const isoDist = 420;
    const aspect = Math.max(1, width) / Math.max(1, height);
    const isMoving = Math.hypot(player.vx, player.vy) > 5;
    const isPerspective = state !== 'title' && this.cameraMode !== 'iso';
    const inFps = state !== 'title' && this.cameraMode === 'fps';
    const inTps = state !== 'title' && this.cameraMode === 'tps';
    this.renderPass.camera = isPerspective ? this.fpsCamera : this.camera;

    const groundAt = this.city.layout.getGroundY;
    const rawPlayerGroundY = groundAt(player.x, player.y);
    const activeAnimDt = state === 'playing' || state === 'victory' ? dt : 0;
    const smoothCamY = smoothVerticalOffset(this.smoothedCamGroundY, rawPlayerGroundY, activeAnimDt, 10);
    const smoothPlayerY = smoothVerticalOffset(this.smoothedPlayerGroundY, rawPlayerGroundY, activeAnimDt, 18);
    this.smoothedCamGroundY = smoothCamY;
    this.smoothedPlayerGroundY = smoothPlayerY;

    if (state === 'title') {
      const frustumHalfH = 220 / 0.9;
      this.camera.left = -frustumHalfH * aspect;
      this.camera.right = frustumHalfH * aspect;
      this.camera.top = frustumHalfH;
      this.camera.bottom = -frustumHalfH;
      this.camera.updateProjectionMatrix();
      this.titleOrbitAngle += dt * 0.18;
      const ox = Math.cos(Math.PI / 4 + Math.sin(this.titleOrbitAngle) * 0.25) * isoDist * 1.4;
      const oz = Math.sin(Math.PI / 4 + Math.sin(this.titleOrbitAngle) * 0.25) * isoDist * 1.4;
      const titleCenter = this.city.layout.spawnPoint;
      const titleGroundY = groundAt(titleCenter.x, titleCenter.y);
      this.camera.position.set(titleCenter.x + ox, titleGroundY + isoDist * 0.92, titleCenter.y + oz);
      this.camera.lookAt(titleCenter.x, titleGroundY, titleCenter.y);
      updateLightingTargets(
        this.lightingRig,
        titleCenter.x,
        titleCenter.y,
        this.city.layout.streetLamps,
        this.lightingMode
      );
    } else if (inFps) {
      if (Math.abs(this.fpsCamera.aspect - aspect) > 0.001) {
        this.fpsCamera.aspect = aspect;
        this.fpsCamera.updateProjectionMatrix();
      }
      const shakeX = screenShake > 0 ? (Math.random() - 0.5) * screenShake * 0.35 : 0;
      const shakeY = screenShake > 0 ? (Math.random() - 0.5) * screenShake * 0.25 : 0;
      const headBob = isMoving ? Math.sin(stats.timeSurvived * 12) * 0.24 : 0;
      const eyeX = player.x + shakeX;
      const eyeY = smoothCamY + 7.4 + headBob + shakeY;
      const eyeZ = player.y;
      const cosP = Math.cos(this.fpsPitch);
      this.fpsCamera.position.set(eyeX, eyeY, eyeZ);
      this.fpsCamera.lookAt(
        eyeX + Math.cos(this.fpsYaw) * cosP * 20,
        eyeY + Math.sin(this.fpsPitch) * 20,
        eyeZ + Math.sin(this.fpsYaw) * cosP * 20
      );
      updateLightingTargets(
        this.lightingRig,
        player.x,
        player.y,
        this.city.layout.streetLamps,
        this.lightingMode
      );
    } else if (inTps) {
      if (Math.abs(this.fpsCamera.aspect - aspect) > 0.001) {
        this.fpsCamera.aspect = aspect;
        this.fpsCamera.updateProjectionMatrix();
      }
      const pose = computeTpsCameraPose({
        playerX: player.x,
        playerZ: player.y,
        groundY: smoothCamY,
        yaw: this.fpsYaw,
        pitch: this.fpsPitch,
        obstacles: this.city.layout.obstacles,
        maxDistance: this.tpsDistance,
        halfBounds: this.city.layout.halfSize - 6,
        getGroundY: groundAt,
      });
      const shakeX = screenShake > 0 ? (Math.random() - 0.5) * screenShake * 0.45 : 0;
      const shakeY = screenShake > 0 ? (Math.random() - 0.5) * screenShake * 0.35 : 0;
      this.fpsCamera.position.set(pose.camX + shakeX, pose.camY + shakeY, pose.camZ);
      this.fpsCamera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
      updateLightingTargets(
        this.lightingRig,
        player.x,
        player.y,
        this.city.layout.streetLamps,
        this.lightingMode
      );
    } else {
      this.currentAnimatedZoom += (this.zoom - this.currentAnimatedZoom) * Math.min(1, dt * 6);
      const frustumHalfH = 220 / this.currentAnimatedZoom;
      this.camera.left = -frustumHalfH * aspect;
      this.camera.right = frustumHalfH * aspect;
      this.camera.top = frustumHalfH;
      this.camera.bottom = -frustumHalfH;
      this.camera.updateProjectionMatrix();
      const shakeX = screenShake > 0 ? (Math.random() - 0.5) * screenShake : 0;
      const shakeZ = screenShake > 0 ? (Math.random() - 0.5) * screenShake : 0;
      const tx = cameraTarget.x + shakeX;
      const tz = cameraTarget.y + shakeZ;
      this.camera.position.set(tx + isoDist, smoothCamY + isoDist * 0.88, tz + isoDist);
      this.camera.lookAt(tx, smoothCamY, tz);
      updateLightingTargets(
        this.lightingRig,
        tx,
        tz,
        this.city.layout.streetLamps,
        this.lightingMode
      );
    }

    // 2. Commuter Train & Railway Signals (active only on railway maps)
    if (this.city.layout.railY !== null) {
      if (state === 'title' || state === 'playing' || state === 'victory') {
        this.trainProgress = (this.trainProgress + dt * 110) % 1600;
      }
      this.trainX = -750 + this.trainProgress;
      this.city.trainGroup.position.x = this.trainX;

      const trainNearCrossing = Math.abs(this.trainX) < 560;
      const blinkOn = Math.floor(performance.now() / 220) % 2 === 0;
      for (let i = 0; i < this.city.crossingSignals.length; i++) {
        const sig = this.city.crossingSignals[i];
        sig.visible = !trainNearCrossing || (i % 2 === 0 ? blinkOn : !blinkOn);
      }
    }

    // 3. Building Occlusion Cutaway (isometric only; keep all buildings solid in FPS & TPS)
    const px = player.x;
    const pz = player.y;
    for (const b of this.city.buildingRecords) {
      const bcx = (b.minX + b.maxX) / 2;
      const bcz = (b.minY + b.maxY) / 2;
      const bw = b.maxX - b.minX;
      const bd = b.maxY - b.minY;

      const depthDiff = bcx + bcz - (px + pz);
      const screenXDiff = Math.abs(bcx - bcz - (px - pz));
      const isOccluding =
        !isPerspective &&
        state !== 'title' &&
        depthDiff > -15 &&
        depthDiff < 150 + b.height * 2.0 &&
        screenXDiff < (bw + bd) * 0.72 + 8;

      const targetOpacity = isOccluding ? 0.24 : 1.0;
      if (Math.abs(b.currentOpacity - targetOpacity) > 0.01) {
        b.currentOpacity += (targetOpacity - b.currentOpacity) * Math.min(1, dt * 10);
        if (targetOpacity === 1.0 && b.currentOpacity > 0.99) {
          b.currentOpacity = 1.0;
        }
        const isTransparent = b.currentOpacity < 0.99;
        const writeDepth = b.currentOpacity > 0.95;
        for (const mat of b.materials) {
          if (mat.transparent !== isTransparent) {
            mat.transparent = isTransparent;
            mat.needsUpdate = true;
          }
          mat.opacity = b.currentOpacity;
          mat.depthWrite = writeDepth;
        }
      }
    }

    // 4. Player Rig Animation (hide body meshes in FPS while keeping player PointLight on)
    this.playerGroup.position.set(player.x, smoothPlayerY, player.y);
    const moveAngle = player.facingAngle ?? (player.facing === 1 ? Math.PI / 4 : -Math.PI * 0.75);
    this.playerGroup.rotation.y = -moveAngle + Math.PI / 2;

    const animDt = state === 'playing' || state === 'title' || state === 'victory' ? dt : 0;
    const survivorMode: SurvivorMode =
      state === 'title' ? 'idle' : isMoving ? 'walk' : 'aim';
    const aimPitch = state === 'title' ? 0 : this.fpsPitch;
    this.playerRig.survivor.update(animDt, survivorMode, aimPitch, recoil);

    // FPS pistol viewmodel with recoil & walk sway
    this.fpsPistolGroup.visible = inFps && state === 'playing';
    if (this.fpsPistolGroup.visible) {
      const sway = isMoving ? Math.sin(stats.timeSurvived * 10) * 0.014 : 0;
      const reloadDrop = stats.isReloading ? -0.22 * Math.sin((stats.reloadProgress ?? 0) * Math.PI) : 0;
      this.fpsPistolGroup.position.set(0.36 + sway, -0.32 + Math.abs(sway) * 0.6 + reloadDrop, -0.58 + recoil * 0.14);
      this.fpsPistolGroup.rotation.set(recoil * 0.45 - (stats.isReloading ? 0.4 : 0), 0, 0);
    }

    const flashHide = player.invulnerableTimer > 0 && Math.floor(stats.timeSurvived * 20) % 2 === 0;
    const showBody = !inFps && !flashHide;
    this.playerGroup.visible = true;
    for (const child of this.playerGroup.children) {
      if (!(child instanceof THREE.PointLight)) {
        child.visible = showBody;
      }
    }

    // 5. Garlic Aura
    const garlicLevel = weaponLevels.get('garlic') ?? 0;
    if (garlicLevel > 0) {
      this.garlicGroup.visible = true;
      const radius = 22 * (garlicLevel >= 4 ? 1.6 : garlicLevel >= 2 ? 1.3 : 1.0);
      const pulse = 0.92 + Math.sin(stats.timeSurvived * 6) * 0.08;
      this.garlicGroup.position.set(player.x, smoothPlayerY + 0.3, player.y);
      this.garlicGroup.scale.set(radius * pulse, 1, radius * pulse);
      this.garlicGroup.rotation.y = stats.timeSurvived * 1.5;
    } else {
      this.garlicGroup.visible = false;
    }

    // 6. Orbiting Holy Bibles
    const bibleLevel = weaponLevels.get('bible') ?? 0;
    const bibleCount =
      bibleLevel >= 5 ? 4 : bibleLevel >= 4 ? 3 : bibleLevel >= 2 ? 2 : bibleLevel >= 1 ? 1 : 0;
    while (this.bibleGroup.children.length < bibleCount) {
      const book = new THREE.Group();
      this.meshFactory.addVoxel(book, 0, 0, 0, 6, 8, 2.2, this.meshFactory.getMat(0x7a1c1c));
      this.meshFactory.addVoxel(
        book,
        0,
        0,
        0,
        6.4,
        2,
        2.6,
        this.meshFactory.getMat(0xffd700, 0xffaa00, 0.8)
      );
      book.scale.setScalar(ENTITY_VOXEL_SCALE * 1.1);
      this.bibleGroup.add(book);
    }
    for (let i = 0; i < this.bibleGroup.children.length; i++) {
      const book = this.bibleGroup.children[i];
      if (i < bibleCount) {
        book.visible = true;
        const radius = (bibleLevel >= 5 ? 36 : 28) + (inFps ? 4 : 0);
        const angle = bibleAngle + (i * Math.PI * 2) / bibleCount;
        book.position.set(
          player.x + Math.cos(angle) * radius,
          smoothPlayerY + (inFps ? 3.5 : 5.5) + Math.sin(stats.timeSurvived * 5 + i) * 0.9,
          player.y + Math.sin(angle) * radius
        );
        book.rotation.y = -angle;
      } else {
        book.visible = false;
      }
    }

    // 7. Sync Enemies
    const activeEnemyIds = this.activeIdsScratch;
    activeEnemyIds.clear();
    for (const e of enemies) {
      activeEnemyIds.add(e.id);
      let entry = this.enemyMeshes.get(e.id);
      if (!entry) {
        entry = this.meshFactory.createEnemyMesh(e.type);
        this.enemyMeshes.set(e.id, entry);
        this.dynamicGroup.add(entry.group);
      }
      const egY = smoothVerticalOffset(
        this.enemyGroundY.get(e.id) ?? null,
        groundAt(e.x, e.y),
        activeAnimDt,
        16
      );
      this.enemyGroundY.set(e.id, egY);
      entry.group.position.set(e.x, egY, e.y);
      const facingAngle = e.facingAngle ?? Math.atan2(player.y - e.y, player.x - e.x);
      entry.group.rotation.y = -facingAngle + Math.PI / 2;

      const aiState = e.aiState ?? 'chase';
      const legRate = aiState === 'idle' ? 2.2 : aiState === 'wander' ? 4.2 : aiState === 'investigate' ? 7.8 : 12.5;
      const legAmp = aiState === 'idle' ? 0.06 : aiState === 'wander' ? 0.28 : aiState === 'investigate' ? 0.44 : 0.6;
      const animPhase = stats.timeSurvived * legRate + e.id;
      if (entry.leftLeg && entry.rightLeg) {
        const swing = Math.sin(animPhase) * legAmp;
        entry.leftLeg.rotation.x = swing;
        entry.rightLeg.rotation.x = -swing;
      }
      if (entry.leftWing && entry.rightWing) {
        const flap = Math.sin(animPhase * 1.8) * 0.65;
        entry.leftWing.rotation.z = flap;
        entry.rightWing.rotation.z = -flap;
      }

      const isFlashing = e.hitFlashTimer > 0;
      for (let mIdx = 0; mIdx < entry.bodyMeshes.length; mIdx++) {
        entry.bodyMeshes[mIdx].material = isFlashing
          ? this.meshFactory.flashMat
          : entry.origMaterials[mIdx];
      }
    }
    for (const [id, entry] of this.enemyMeshes) {
      if (!activeEnemyIds.has(id)) {
        this.dynamicGroup.remove(entry.group);
        this.enemyMeshes.delete(id);
        this.enemyGroundY.delete(id);
      }
    }

    // 8. Sync Drops
    const activeDropIds = this.activeIdsScratch;
    activeDropIds.clear();
    for (const d of drops) {
      activeDropIds.add(d.id);
      let grp = this.dropMeshes.get(d.id);
      if (!grp) {
        grp = this.meshFactory.createDropMesh(d.type);
        this.dropMeshes.set(d.id, grp);
        this.dropsGroup.add(grp);
      }
      const bob = Math.sin(stats.timeSurvived * 4.5 + d.id) * 1.0;
      grp.position.set(d.x, groundAt(d.x, d.y) + Math.max(0, bob), d.y);
      grp.rotation.y = stats.timeSurvived * 2.5 + d.id;
    }
    for (const [id, grp] of this.dropMeshes) {
      if (!activeDropIds.has(id)) {
        this.dropsGroup.remove(grp);
        this.dropMeshes.delete(id);
      }
    }

    // 9. Sync Projectiles
    const activeProjIds = this.activeIdsScratch;
    activeProjIds.clear();
    for (const p of projectiles) {
      activeProjIds.add(p.id);
      let grp = this.projectileMeshes.get(p.id);
      if (!grp) {
        grp = this.meshFactory.createProjectileMesh(p.type);
        this.projectileMeshes.set(p.id, grp);
        this.projectilesGroup.add(grp);
      }
      grp.position.set(p.x, groundAt(p.x, p.y), p.y);
      grp.rotation.y = -p.rotation + Math.PI / 2;
    }
    for (const [id, grp] of this.projectileMeshes) {
      if (!activeProjIds.has(id)) {
        this.projectilesGroup.remove(grp);
        this.projectileMeshes.delete(id);
      }
    }

    // 10. Sync Particles (with smooth life-based shrink)
    const activeParticleIds = this.activeIdsScratch;
    activeParticleIds.clear();
    for (const pt of particles) {
      activeParticleIds.add(pt.id);
      let mesh = this.particleMeshes.get(pt.id);
      if (!mesh) {
        const col = this.scratchColor.set(pt.color).getHex();
        mesh = this.meshFactory.addVoxel(
          this.particlesGroup,
          pt.x,
          pt.z ?? 3,
          pt.y,
          pt.size * 0.7,
          pt.size * 0.7,
          pt.size * 0.7,
          this.meshFactory.getMat(col),
          false
        );
        this.particleMeshes.set(pt.id, mesh);
      }
      const lifeRatio = Math.max(0.15, pt.life / Math.max(0.01, pt.maxLife));
      const s = pt.size * 0.7 * lifeRatio;
      mesh.scale.set(s, s, s);
      mesh.position.set(pt.x, groundAt(pt.x, pt.y) + Math.max(0.5, pt.z ?? 2), pt.y);
      mesh.rotation.x += dt * 8;
      mesh.rotation.z += dt * 6;
    }
    for (const [id, mesh] of this.particleMeshes) {
      if (!activeParticleIds.has(id)) {
        this.particlesGroup.remove(mesh);
        this.particleMeshes.delete(id);
      }
    }

    // 11. Rebuild Lightning Strikes
    while (this.lightningGroup.children.length > 0) {
      this.lightningGroup.remove(this.lightningGroup.children[0]);
    }
    if (lightningStrikes.length > 0) {
      const boltMat = this.meshFactory.getMat(0xd6f8ff, 0x4de1ff, 1.0);
      for (const l of lightningStrikes) {
        const lgY = groundAt(l.x, l.y);
        for (let seg = 0; seg < 8; seg++) {
          const jx = (Math.random() - 0.5) * 4;
          const jz = (Math.random() - 0.5) * 4;
          this.meshFactory.addVoxel(
            this.lightningGroup,
            l.x + jx,
            lgY + 4 + seg * 12,
            l.y + jz,
            2.2,
            13,
            2.2,
            boltMat,
            false
          );
        }
        this.meshFactory.addVoxel(this.lightningGroup, l.x, lgY + 0.5, l.y, 16, 0.8, 16, boltMat, false);
      }
    }

    // 11.5 Rain streaks (dusk / night only, zero per-frame allocations)
    if (this.rainLines.visible) {
      const dropSpeed = 165 * dt;
      const cx = state === 'title' ? 0 : cameraTarget.x;
      const cz = state === 'title' ? 0 : cameraTarget.y;
      const posArr = this.rainPositions;
      const offArr = this.rainOffsets;
      const count = offArr.length / 3;
      for (let i = 0; i < count; i++) {
        let ry = offArr[i * 3 + 1] - dropSpeed;
        if (ry < 2) ry += 140;
        offArr[i * 3 + 1] = ry;
        const rx = cx + offArr[i * 3];
        const rz = cz + offArr[i * 3 + 2];
        const base = i * 6;
        posArr[base] = rx;
        posArr[base + 1] = ry;
        posArr[base + 2] = rz;
        posArr[base + 3] = rx - 0.8;
        posArr[base + 4] = ry - 7.5;
        posArr[base + 5] = rz + 0.5;
      }
      const attr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.needsUpdate = true;
    }

    this.composer.render();

    // 12. 2D Overlay (Vignette, Low-HP Pulse, Health Bars, Radar & Crosshair in FPS, Damage Numbers)
    if (this.overlayCtx && this.overlayCanvas) {
      renderSurvivorsOverlay2D({
        ctx: this.overlayCtx,
        state,
        width,
        height,
        cameraMode: this.cameraMode,
        lightingMode: this.lightingMode,
        fpsYaw: this.fpsYaw,
        player,
        stats,
        enemies,
        drops,
        damageNumbers,
        project: (wx, wy, wz, w, h) => this.projectToScreen(wx, wy, wz, w, h),
        getGroundY: (wx, wz) => groundAt(wx, wz),
        hitMarkerTimer,
        hitMarkerHeadshot,
        crosshairSpread,
        noisePulses,
      });
    }
  }

  public dispose(): void {
    this.clearDynamicEntities();
    disposeVoxelCity(this.city);
    this.meshFactory.dispose();
    if (this.lightingRig.dirLight.shadow.map) {
      this.lightingRig.dirLight.shadow.map.dispose();
      this.lightingRig.dirLight.shadow.map = null;
    }
    this.rainLines.geometry.dispose();
    this.rainMat.dispose();
    this.bloomPass.dispose();
    this.composer.dispose();
    this.scene.clear();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

import * as THREE from 'three';
import type { StreetLampRecord } from './voxelCity';

export type LightingMode = 'dusk' | 'day' | 'night';

export interface LightingPreset {
  skyColor: number;
  exposure: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  ambientColor: number;
  ambientIntensity: number;
  dirColor: number;
  dirIntensity: number;
  fillColor: number;
  fillIntensity: number;
  streetLightIntensity: number;
  playerLightIntensity: number;
  vignetteEdgeAlpha: number;
  bloomStrength: number;
  rainOpacity: number;
}

export const LIGHTING_PRESETS: Record<LightingMode, LightingPreset> = {
  dusk: {
    skyColor: 0x0b0f19,
    exposure: 1.25,
    hemiSky: 0x7aa2e8,
    hemiGround: 0x262e40,
    hemiIntensity: 1.45,
    ambientColor: 0x3b4966,
    ambientIntensity: 0.45,
    dirColor: 0xd0e2ff,
    dirIntensity: 1.75,
    fillColor: 0xffb88c,
    fillIntensity: 0.65,
    streetLightIntensity: 2.5,
    playerLightIntensity: 2.35,
    vignetteEdgeAlpha: 0.24,
    bloomStrength: 0.36,
    rainOpacity: 0.22,
  },
  day: {
    skyColor: 0xa9b0bf,
    exposure: 1.25,
    hemiSky: 0xb8c4dc,
    hemiGround: 0x6a5a4a,
    hemiIntensity: 1.35,
    ambientColor: 0x8ea4c9,
    ambientIntensity: 0.45,
    dirColor: 0xffc27a,
    dirIntensity: 2.15,
    fillColor: 0xb3d1ff,
    fillIntensity: 0.65,
    streetLightIntensity: 0.4,
    playerLightIntensity: 0.85,
    vignetteEdgeAlpha: 0.06,
    bloomStrength: 0.12,
    rainOpacity: 0,
  },
  night: {
    skyColor: 0x05080f,
    exposure: 1.15,
    hemiSky: 0x5373b8,
    hemiGround: 0x1a202e,
    hemiIntensity: 1.05,
    ambientColor: 0x28354f,
    ambientIntensity: 0.36,
    dirColor: 0xa6c2ff,
    dirIntensity: 1.35,
    fillColor: 0xffa878,
    fillIntensity: 0.42,
    streetLightIntensity: 2.85,
    playerLightIntensity: 2.65,
    vignetteEdgeAlpha: 0.4,
    bloomStrength: 0.48,
    rainOpacity: 0.28,
  },
};

export interface LightingRig {
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  dirLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  streetPointLights: THREE.PointLight[];
  nearestIndices: Int32Array;
  nearestDistSq: Float64Array;
}

export function createLightingRig(scene: THREE.Scene, initialMode: LightingMode): LightingRig {
  const preset = LIGHTING_PRESETS[initialMode];

  const hemiLight = new THREE.HemisphereLight(
    preset.hemiSky,
    preset.hemiGround,
    preset.hemiIntensity
  );
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(preset.ambientColor, preset.ambientIntensity);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(preset.dirColor, preset.dirIntensity);
  dirLight.position.set(-220, 380, 180);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 50;
  dirLight.shadow.camera.far = 1100;
  const shadowBound = 190;
  dirLight.shadow.camera.left = -shadowBound;
  dirLight.shadow.camera.right = shadowBound;
  dirLight.shadow.camera.top = shadowBound;
  dirLight.shadow.camera.bottom = -shadowBound;
  dirLight.shadow.bias = -0.0008;
  scene.add(dirLight);
  scene.add(dirLight.target);

  const fillLight = new THREE.DirectionalLight(preset.fillColor, preset.fillIntensity);
  fillLight.position.set(210, 240, -190);
  fillLight.castShadow = false;
  scene.add(fillLight);
  scene.add(fillLight.target);

  const streetPointLights: THREE.PointLight[] = [];
  for (let i = 0; i < 6; i++) {
    const pl = new THREE.PointLight(0xffc36b, preset.streetLightIntensity, 155, 0);
    pl.castShadow = false;
    scene.add(pl);
    streetPointLights.push(pl);
  }

  return {
    hemiLight,
    ambientLight,
    dirLight,
    fillLight,
    streetPointLights,
    nearestIndices: new Int32Array(streetPointLights.length),
    nearestDistSq: new Float64Array(streetPointLights.length),
  };
}

export function applyLightingPreset(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  rig: LightingRig,
  playerLight: THREE.PointLight | undefined,
  mode: LightingMode
): void {
  const preset = LIGHTING_PRESETS[mode];
  renderer.setClearColor(preset.skyColor, 1);
  renderer.toneMappingExposure = preset.exposure;
  scene.background = new THREE.Color(preset.skyColor);
  rig.hemiLight.color.setHex(preset.hemiSky);
  rig.hemiLight.groundColor.setHex(preset.hemiGround);
  rig.hemiLight.intensity = preset.hemiIntensity;
  rig.ambientLight.color.setHex(preset.ambientColor);
  rig.ambientLight.intensity = preset.ambientIntensity;
  rig.dirLight.color.setHex(preset.dirColor);
  rig.dirLight.intensity = preset.dirIntensity;
  rig.fillLight.color.setHex(preset.fillColor);
  rig.fillLight.intensity = preset.fillIntensity;
  if (playerLight) {
    playerLight.intensity = preset.playerLightIntensity;
  }
}

export function updateLightingTargets(
  rig: LightingRig,
  tx: number,
  tz: number,
  streetLamps: StreetLampRecord[],
  mode: LightingMode
): void {
  rig.dirLight.position.set(tx - 180, 360, tz + 140);
  rig.dirLight.target.position.set(tx, 0, tz);
  rig.dirLight.target.updateMatrixWorld();

  rig.fillLight.position.set(tx + 210, 240, tz - 190);
  rig.fillLight.target.position.set(tx, 0, tz);
  rig.fillLight.target.updateMatrixWorld();

  // Select nearest streetlamps & neon fixtures in-place with zero GC churn
  const poolSize = rig.streetPointLights.length;
  const indices = rig.nearestIndices;
  const dists = rig.nearestDistSq;
  let count = 0;
  let worstSlot = 0;

  for (let i = 0; i < streetLamps.length; i++) {
    const lamp = streetLamps[i];
    const dx = lamp.x - tx;
    const dz = lamp.y - tz;
    const distSq = dx * dx + dz * dz;
    if (count < poolSize) {
      indices[count] = i;
      dists[count] = distSq;
      if (count === 0 || distSq > dists[worstSlot]) {
        worstSlot = count;
      }
      count++;
    } else if (distSq < dists[worstSlot]) {
      indices[worstSlot] = i;
      dists[worstSlot] = distSq;
      worstSlot = 0;
      for (let k = 1; k < poolSize; k++) {
        if (dists[k] > dists[worstSlot]) {
          worstSlot = k;
        }
      }
    }
  }

  const streetIntensity = LIGHTING_PRESETS[mode].streetLightIntensity;
  for (let i = 0; i < poolSize; i++) {
    const pl = rig.streetPointLights[i];
    if (i < count) {
      const lamp = streetLamps[indices[i]];
      pl.position.set(lamp.x, lamp.height, lamp.y);
      pl.color.setHex(lamp.color);
      pl.intensity = streetIntensity;
    } else {
      pl.intensity = 0;
    }
  }
}

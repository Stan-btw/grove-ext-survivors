import * as THREE from 'three';
import type { DropEntity, EnemyType, ProjectileType } from './types';
import { buildSurvivor, SURVIVOR_VOXEL_SCALE, type SurvivorRig } from './voxelSurvivor';

export const ENTITY_VOXEL_SCALE = 0.42;

export interface EnemyMeshEntry {
  group: THREE.Group;
  leftLeg?: THREE.Mesh;
  rightLeg?: THREE.Mesh;
  leftWing?: THREE.Mesh;
  rightWing?: THREE.Mesh;
  bodyMeshes: THREE.Mesh[];
  origMaterials: THREE.Material[];
  type: EnemyType;
}

export interface PlayerRig {
  group: THREE.Group;
  survivor: SurvivorRig;
  light: THREE.PointLight;
}

export class VoxelMeshFactory {
  public readonly boxGeo = new THREE.BoxGeometry(1, 1, 1);
  public readonly ringGeo = new THREE.RingGeometry(6.5, 8.2, 24);
  public readonly flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private readonly ringMat = new THREE.MeshBasicMaterial({
    color: 0xffe08a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  private matCache = new Map<string, THREE.MeshLambertMaterial>();
  private playerSurvivor: SurvivorRig | null = null;

  public getMat(
    color: number,
    emissive = 0x000000,
    emissiveIntensity = 0,
    opacity = 1
  ): THREE.MeshLambertMaterial {
    const key = `${color}_${emissive}_${emissiveIntensity}_${opacity}`;
    let m = this.matCache.get(key);
    if (!m) {
      m = new THREE.MeshLambertMaterial({
        color,
        emissive,
        emissiveIntensity,
        transparent: opacity < 1,
        opacity,
      });
      this.matCache.set(key, m);
    }
    return m;
  }

  public addVoxel(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    castShadow = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(this.boxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  public buildPlayerRig(group: THREE.Group, playerLightIntensity: number): PlayerRig {
    this.playerSurvivor?.dispose();
    const survivor = buildSurvivor(SURVIVOR_VOXEL_SCALE);
    this.playerSurvivor = survivor;
    group.add(survivor.root);

    const ringMesh = new THREE.Mesh(this.ringGeo, this.ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.scale.setScalar(ENTITY_VOXEL_SCALE);
    ringMesh.position.y = 0.45 * ENTITY_VOXEL_SCALE;
    group.add(ringMesh);

    const light = new THREE.PointLight(0xffe0a3, playerLightIntensity, 95, 0);
    light.position.set(0, 18 * ENTITY_VOXEL_SCALE, 0);
    group.add(light);

    return { group, survivor, light };
  }

  public buildGarlicAura(garlicGroup: THREE.Group): void {
    const runeMat = this.getMat(0xffe680, 0xffcc33, 0.9, 0.75);
    const segments = 16;
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      this.addVoxel(
        garlicGroup,
        Math.cos(angle),
        0.6,
        Math.sin(angle),
        1.8,
        0.7,
        1.8,
        runeMat,
        false
      );
    }
    garlicGroup.visible = false;
  }

  public createEnemyMesh(type: EnemyType): EnemyMeshEntry {
    const group = new THREE.Group();
    const bodyMeshes: THREE.Mesh[] = [];
    const origMaterials: THREE.Material[] = [];

    const addPart = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material
    ) => {
      const m = this.addVoxel(group, x, y, z, w, h, d, mat, true);
      bodyMeshes.push(m);
      origMaterials.push(mat);
      return m;
    };

    let leftLeg: THREE.Mesh | undefined;
    let rightLeg: THREE.Mesh | undefined;
    let leftWing: THREE.Mesh | undefined;
    let rightWing: THREE.Mesh | undefined;

    if (type === 'bat') {
      const bodyMat = this.getMat(0x633d82);
      const wingMat = this.getMat(0x8857b0);
      const eyeMat = this.getMat(0xff3b3b, 0xff1111, 1.0);
      addPart(0, 12, 0, 5.5, 5.5, 5.5, bodyMat);
      addPart(-1.4, 12.5, 2.8, 1.2, 1.2, 0.6, eyeMat);
      addPart(1.4, 12.5, 2.8, 1.2, 1.2, 0.6, eyeMat);
      leftWing = addPart(-5.5, 13, 0, 6.5, 1.5, 4, wingMat);
      rightWing = addPart(5.5, 13, 0, 6.5, 1.5, 4, wingMat);
    } else if (type === 'skeleton') {
      const boneMat = this.getMat(0xf2ece1);
      const darkBone = this.getMat(0xb5ad9e);
      const eyeMat = this.getMat(0xff3b3b, 0xff0000, 0.9);
      leftLeg = addPart(-1.8, 3, 0, 2.4, 6, 2.4, darkBone);
      rightLeg = addPart(1.8, 3, 0, 2.4, 6, 2.4, darkBone);
      addPart(0, 9, 0, 6.5, 7, 4, boneMat);
      addPart(-4.5, 9.5, 1.5, 2, 6, 2, darkBone);
      addPart(4.5, 9.5, 1.5, 2, 6, 2, darkBone);
      addPart(0, 15.5, 0, 6.5, 6, 6, boneMat);
      addPart(-1.5, 16, 3.1, 1.4, 1.4, 0.5, eyeMat);
      addPart(1.5, 16, 3.1, 1.4, 1.4, 0.5, eyeMat);
    } else if (type === 'zombie' || type === 'runner' || type === 'brute') {
      const isRunner = type === 'runner';
      const isBrute = type === 'brute';
      const skinMat = this.getMat(isRunner ? 0x9c8b7a : isBrute ? 0x546e48 : 0x74a35d);
      const shirtMat = this.getMat(isRunner ? 0x7a3434 : isBrute ? 0x262930 : 0x6e5d4f);
      const pantsMat = this.getMat(isBrute ? 0x1e222a : 0x3f4657);
      const eyeMat = this.getMat(
        isRunner ? 0xffaa22 : 0xff3b3b,
        isRunner ? 0xff7700 : 0xff1111,
        0.95
      );
      leftLeg = addPart(-2, 3, 0, 3.2, 6, 3.2, pantsMat);
      rightLeg = addPart(2, 3, 0, 3.2, 6, 3.2, pantsMat);
      addPart(0, 9.5, 0, isBrute ? 10 : 8, 8, isBrute ? 6.2 : 5, shirtMat);
      addPart(-5.2, 11, 3.5, 2.6, 2.6, 7.5, skinMat);
      addPart(5.2, 11, 3.5, 2.6, 2.6, 7.5, skinMat);
      addPart(0, 16.5, 0.5, 7, 6.5, 6.5, skinMat);
      addPart(-1.6, 17, 3.8, 1.4, 1.4, 0.5, eyeMat);
      addPart(1.6, 17, 3.8, 1.4, 1.4, 0.5, eyeMat);
    } else if (type === 'ghost') {
      const ghostMat = this.getMat(0xc4f0ff, 0x5ecfff, 0.65, 0.78);
      const eyeMat = this.getMat(0x0b1320);
      addPart(0, 12, 0, 8, 13, 7, ghostMat);
      addPart(0, 19, 0, 7, 3, 6, ghostMat);
      addPart(-1.8, 15, 3.6, 1.5, 2, 0.5, eyeMat);
      addPart(1.8, 15, 3.6, 1.5, 2, 0.5, eyeMat);
    } else if (type === 'demon') {
      const bodyMat = this.getMat(0xc93030);
      const darkMat = this.getMat(0x6b1a1a);
      const hornMat = this.getMat(0x3d2424);
      const eyeMat = this.getMat(0xffe600, 0xffb700, 1.0);
      leftLeg = addPart(-2.8, 3.5, 0, 3.8, 7, 3.8, darkMat);
      rightLeg = addPart(2.8, 3.5, 0, 3.8, 7, 3.8, darkMat);
      addPart(0, 11.5, 0, 10.5, 10, 6.5, bodyMat);
      addPart(-6.8, 11.5, 1, 3.2, 8.5, 3.5, bodyMat);
      addPart(6.8, 11.5, 1, 3.2, 8.5, 3.5, bodyMat);
      addPart(0, 19, 0, 8, 7, 7, bodyMat);
      addPart(-4.5, 23, 0, 2.2, 4.5, 2.2, hornMat);
      addPart(4.5, 23, 0, 2.2, 4.5, 2.2, hornMat);
      addPart(-1.8, 19.5, 3.6, 1.8, 1.5, 0.6, eyeMat);
      addPart(1.8, 19.5, 3.6, 1.8, 1.5, 0.6, eyeMat);
    } else {
      const armorMat = this.getMat(0x3c2c54);
      const capeMat = this.getMat(0xb82121);
      const skinMat = this.getMat(0xede4f5);
      const goldMat = this.getMat(0xffd700, 0xffaa00, 0.7);
      const eyeMat = this.getMat(0xff1414, 0xff0000, 1.0);

      leftLeg = addPart(-4, 5, 0, 5, 10, 5, armorMat);
      rightLeg = addPart(4, 5, 0, 5, 10, 5, armorMat);
      addPart(0, 17, 0, 15, 15, 9, armorMat);
      addPart(0, 16, -5.5, 19, 18, 2.5, capeMat);
      addPart(-9.5, 17, 1, 4, 12, 4, capeMat);
      addPart(9.5, 17, 1, 4, 12, 4, capeMat);
      addPart(0, 29, 0, 11, 10, 10, skinMat);
      addPart(0, 35.5, 0, 11.5, 3.5, 10.5, goldMat);
      addPart(-2.5, 29.5, 5.1, 2.4, 2, 0.8, eyeMat);
      addPart(2.5, 29.5, 5.1, 2.4, 2, 0.8, eyeMat);
    }

    const scale =
      type === 'boss'
        ? ENTITY_VOXEL_SCALE * 1.25
        : type === 'brute'
          ? ENTITY_VOXEL_SCALE * 1.28
          : type === 'demon'
            ? ENTITY_VOXEL_SCALE * 1.1
            : type === 'runner'
              ? ENTITY_VOXEL_SCALE * 0.96
              : ENTITY_VOXEL_SCALE;
    group.scale.setScalar(scale);

    return { group, leftLeg, rightLeg, leftWing, rightWing, bodyMeshes, origMaterials, type };
  }

  public createDropMesh(type: DropEntity['type']): THREE.Group {
    const g = new THREE.Group();
    if (type === 'gem_blue' || type === 'gem_green' || type === 'gem_red') {
      const color = type === 'gem_red' ? 0xff4d4d : type === 'gem_green' ? 0x4cd97b : 0x4da6ff;
      const emissive = type === 'gem_red' ? 0xd92626 : type === 'gem_green' ? 0x1f9e4d : 0x1a75ff;
      const mat = this.getMat(color, emissive, 0.85);
      this.addVoxel(g, 0, 4.5, 0, 4.2, 6.5, 4.2, mat, false);
      this.addVoxel(g, 0, 4.5, 0, 6, 3.5, 6, mat, false);
    } else if (type === 'chest') {
      const woodMat = this.getMat(0x8a4f28);
      const goldMat = this.getMat(0xffd700, 0xffaa00, 0.75);
      this.addVoxel(g, 0, 4.5, 0, 11, 8, 8, woodMat);
      this.addVoxel(g, 0, 5, 0, 11.5, 2, 8.5, goldMat);
      this.addVoxel(g, 0, 5, 4.2, 2.5, 3.5, 1, goldMat);
    } else if (type === 'chicken') {
      const roastMat = this.getMat(0xd9793b);
      const boneMat = this.getMat(0xf2ece1);
      this.addVoxel(g, 0, 3.5, 0, 7, 5, 5.5, roastMat);
      this.addVoxel(g, 4.5, 4, 0, 3, 2, 2, boneMat);
    } else if (type === 'magnet') {
      const redMat = this.getMat(0xff3b3b, 0xcc1111, 0.6);
      const silverMat = this.getMat(0xd8dee9);
      this.addVoxel(g, -2.5, 5, 0, 2.2, 6, 2.2, redMat);
      this.addVoxel(g, 2.5, 5, 0, 2.2, 6, 2.2, redMat);
      this.addVoxel(g, 0, 2.5, 0, 7.2, 2.2, 2.2, silverMat);
    } else {
      const goldMat = this.getMat(0xffe066, 0xffcc00, 0.95);
      this.addVoxel(g, 0, 6, 0, 2.4, 9, 2.4, goldMat);
      this.addVoxel(g, 0, 7.5, 0, 7, 2.4, 2.4, goldMat);
    }
    g.scale.setScalar(ENTITY_VOXEL_SCALE * 1.05);
    return g;
  }

  public createProjectileMesh(type: ProjectileType): THREE.Group {
    const grp = new THREE.Group();
    if (type === 'bullet') {
      const tracerMat = this.getMat(0xffe599, 0xffb703, 1.8);
      this.addVoxel(grp, 0, 6.8, 0, 0.7, 0.7, 11, tracerMat, false);
      return grp;
    }
    if (type === 'wand') {
      const mat = this.getMat(0x70f3ff, 0x38e4ff, 1.0);
      this.addVoxel(grp, 0, 9, 0, 4.5, 4.5, 4.5, mat, false);
    } else {
      this.addVoxel(grp, 0, 9, 2, 1.8, 1.3, 6.5, this.getMat(0xe5e9f0), false);
      this.addVoxel(grp, 0, 9, -2.5, 2.2, 1.8, 3, this.getMat(0x6e472b), false);
    }
    grp.scale.setScalar(ENTITY_VOXEL_SCALE * 1.15);
    return grp;
  }

  public createFpsPistolViewmodel(): THREE.Group {
    const grp = new THREE.Group();
    const slideMat = this.getMat(0x2a2f3a);
    const gripMat = this.getMat(0x1b1e24);
    const sightMat = this.getMat(0x52e0ff, 0x38bdf8, 0.9);
    const skinMat = this.getMat(0xd4a484);
    // Slide + barrel
    this.addVoxel(grp, 0, 0, -0.35, 0.14, 0.14, 0.72, slideMat, false);
    // Front tritium sight
    this.addVoxel(grp, 0, 0.09, -0.66, 0.03, 0.04, 0.04, sightMat, false);
    // Grip
    this.addVoxel(grp, 0, -0.16, -0.06, 0.12, 0.26, 0.16, gripMat, false);
    // Gloved hand
    this.addVoxel(grp, 0, -0.17, -0.04, 0.15, 0.16, 0.2, skinMat, false);
    return grp;
  }

  public dispose(): void {
    this.playerSurvivor?.dispose();
    this.playerSurvivor = null;
    this.boxGeo.dispose();
    this.ringGeo.dispose();
    this.flashMat.dispose();
    this.ringMat.dispose();
    for (const mat of this.matCache.values()) {
      mat.dispose();
    }
    this.matCache.clear();
  }
}

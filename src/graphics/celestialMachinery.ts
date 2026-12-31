import * as THREE from 'three';
import { buildGlyph2027Structure } from '../engine/glyph2027';
import { smootherstep } from '../engine/metamorphosis';
import type { ForceWeights, MetamorphosisState } from '../engine/types';
import {
  ACCRETION_FRAGMENT_SHADER,
  ACCRETION_VERTEX_SHADER,
  CORE_FRAGMENT_SHADER,
  CORE_VERTEX_SHADER,
  FILAMENT_FRAGMENT_SHADER,
  FILAMENT_VERTEX_SHADER,
} from './shaders';
import { createAstrolabeRingTexture, createBrushedMetalMap } from './textures';

export interface MachineryUpdateParams {
  time: number;
  simTime: number;
  weights: ForceWeights;
  metamorphosis: MetamorphosisState;
  dyingFragmentation: number;
  alignmentFactor: number;
  collapseFactor: number;
  silenceFactor: number;
  glyph2027Factor: number;
  energyLevel: number;
  goldTint: number;
  fieldIntensity: number;
}

const _colorGold = new THREE.Color('#F2C572');
const _colorSilver = new THREE.Color('#DCE5F4');
const _colorWork = new THREE.Color();

/**
 * Multi-part procedural astronomical machinery with continuous opacity,
 * progressive geometric construction/deconstruction, and zero visibility popping.
 */
export class CelestialMachinery {
  public readonly root = new THREE.Group();

  private readonly coreMesh: THREE.Mesh;
  private readonly coreMaterial: THREE.ShaderMaterial;

  private readonly accretionMesh: THREE.Mesh;
  private readonly accretionMaterial: THREE.ShaderMaterial;

  private readonly gimbalRings: THREE.Group[] = [];
  private readonly astrolabePlates: THREE.Mesh[] = [];

  private readonly chronosGroup = new THREE.Group();
  private readonly chronosHands: THREE.Mesh[] = [];
  private readonly chronosHandGoldMat: THREE.MeshPhysicalMaterial;
  private readonly chronosHandSilverMat: THREE.MeshPhysicalMaterial;
  private readonly chronosEchoRings: THREE.Mesh[] = [];
  private readonly chronosEchoMats: THREE.MeshBasicMaterial[] = [];

  private readonly lunariaGroup = new THREE.Group();
  private readonly lunariaCrystals: THREE.InstancedMesh;
  private readonly lunariaCrystalMat: THREE.MeshPhysicalMaterial;
  private readonly lunariaCageMat: THREE.LineBasicMaterial;

  private readonly solarisGroup = new THREE.Group();
  private readonly solarisArchMat: THREE.MeshBasicMaterial;

  private readonly quantaGroup = new THREE.Group();
  private readonly quantaShellA: THREE.LineSegments;
  private readonly quantaShellB: THREE.LineSegments;
  private readonly quantaMatA: THREE.LineBasicMaterial;
  private readonly quantaMatB: THREE.LineBasicMaterial;

  private readonly nihilHaloRing: THREE.Mesh;
  private readonly nihilHaloMat: THREE.MeshBasicMaterial;

  private readonly filamentLines: THREE.LineSegments;
  private readonly filamentMat: THREE.ShaderMaterial;
  private readonly filamentPositions: Float32Array;
  private readonly filamentNodeCount = 54;

  private readonly glyph2027Group = new THREE.Group();
  private readonly glyph2027LineMat: THREE.LineBasicMaterial;
  private readonly glyph2027HaloMat: THREE.MeshBasicMaterial;

  private readonly metalPlatinumMat: THREE.MeshPhysicalMaterial;
  private readonly metalGoldMat: THREE.MeshPhysicalMaterial;
  private readonly metalObsidianMat: THREE.MeshPhysicalMaterial;
  private readonly astrolabeMat: THREE.MeshBasicMaterial;

  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];
  private readonly disposableTextures: THREE.Texture[] = [];

  // Reusable scratch math (zero GC in render loop)
  private readonly _mat4 = new THREE.Matrix4();
  private readonly _vecA = new THREE.Vector3();
  private readonly _quat = new THREE.Quaternion();
  private readonly _scale = new THREE.Vector3();

  constructor(maxAnisotropy: number) {
    const astrolabeTex = createAstrolabeRingTexture(maxAnisotropy);
    const brushedTex = createBrushedMetalMap(maxAnisotropy);
    this.disposableTextures.push(astrolabeTex, brushedTex);

    // Calibrated PBR metallic materials with smooth opacity support (no abrupt silence cuts)
    this.metalPlatinumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#C8CED8'),
      metalness: 0.92,
      roughness: 0.22,
      bumpMap: brushedTex,
      bumpScale: 0.015,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
      transparent: true,
      opacity: 1,
    });

    this.metalGoldMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#D4AF6A'),
      metalness: 0.94,
      roughness: 0.24,
      bumpMap: brushedTex,
      bumpScale: 0.012,
      emissive: new THREE.Color('#664718'),
      emissiveIntensity: 0.18,
      clearcoat: 0.35,
      transparent: true,
      opacity: 1,
    });

    this.metalObsidianMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#191B22'),
      metalness: 0.55,
      roughness: 0.52,
      bumpMap: brushedTex,
      bumpScale: 0.02,
      transparent: true,
      opacity: 1,
    });

    this.chronosHandGoldMat = this.metalGoldMat.clone();
    this.chronosHandSilverMat = this.metalPlatinumMat.clone();

    this.astrolabeMat = new THREE.MeshBasicMaterial({
      map: astrolabeTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.disposableMaterials.push(
      this.metalPlatinumMat,
      this.metalGoldMat,
      this.metalObsidianMat,
      this.chronosHandGoldMat,
      this.chronosHandSilverMat,
      this.astrolabeMat
    );

    // 1. CENTRAL SINGULARITY / SOLAR / NIHIL CORE SPHERE
    const coreGeo = new THREE.SphereGeometry(2.15, 56, 56);
    this.coreMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTurbulence: { value: 0.4 },
        uSolaris: { value: 0 },
        uNihil: { value: 0 },
        uGravitas: { value: 0 },
        uCollapse: { value: 0 },
        uSilence: { value: 0 },
        uEnergy: { value: 0.5 },
        uOpacity: { value: 1.0 },
      },
      vertexShader: CORE_VERTEX_SHADER,
      fragmentShader: CORE_FRAGMENT_SHADER,
      transparent: true,
    });
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMaterial);
    this.root.add(this.coreMesh);
    this.disposableGeometries.push(coreGeo);
    this.disposableMaterials.push(this.coreMaterial);

    // 2. GRAVITAS RELATIVISTIC ACCRETION & LENSING DISC
    const accretionGeo = new THREE.PlaneGeometry(24, 24, 1, 1);
    this.accretionMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.0 },
        uGold: { value: 0.5 },
        uSilence: { value: 0 },
      },
      vertexShader: ACCRETION_VERTEX_SHADER,
      fragmentShader: ACCRETION_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.accretionMesh = new THREE.Mesh(accretionGeo, this.accretionMaterial);
    this.accretionMesh.rotation.x = -Math.PI * 0.46;
    this.root.add(this.accretionMesh);
    this.disposableGeometries.push(accretionGeo);
    this.disposableMaterials.push(this.accretionMaterial);

    // 3. FIVE CONCENTRIC MULTI-AXIS ASTRONOMICAL GIMBAL RINGS
    const ringSpecs = [
      { r: 4.5, tube: 0.045, mat: this.metalGoldMat, plate: true, teeth: 48 },
      { r: 6.3, tube: 0.055, mat: this.metalPlatinumMat, plate: false, teeth: 60 },
      { r: 8.2, tube: 0.06, mat: this.metalObsidianMat, plate: true, teeth: 72 },
      { r: 10.3, tube: 0.042, mat: this.metalPlatinumMat, plate: false, teeth: 36 },
      { r: 12.6, tube: 0.036, mat: this.metalGoldMat, plate: true, teeth: 24 },
    ];

    const toothGeo = new THREE.BoxGeometry(0.05, 0.26, 0.08);
    this.disposableGeometries.push(toothGeo);

    const zAxis = new THREE.Vector3(0, 0, 1);
    ringSpecs.forEach((spec, idx) => {
      const group = new THREE.Group();
      const torusGeo = new THREE.TorusGeometry(spec.r, spec.tube, 14, 96);
      const torus = new THREE.Mesh(torusGeo, spec.mat);
      group.add(torus);
      this.disposableGeometries.push(torusGeo);

      const innerGeo = new THREE.TorusGeometry(spec.r - 0.19, spec.tube * 0.42, 10, 96);
      const innerMesh = new THREE.Mesh(
        innerGeo,
        idx % 2 === 0 ? this.metalPlatinumMat : this.metalGoldMat
      );
      group.add(innerMesh);
      this.disposableGeometries.push(innerGeo);

      const teethInst = new THREE.InstancedMesh(
        toothGeo,
        idx % 2 === 0 ? this.metalGoldMat : this.metalPlatinumMat,
        spec.teeth
      );
      for (let t = 0; t < spec.teeth; t++) {
        const a = (t / spec.teeth) * Math.PI * 2;
        const isCardinal = t % Math.max(1, Math.floor(spec.teeth / 12)) === 0;
        this._vecA.set(Math.cos(a) * (spec.r + 0.13), Math.sin(a) * (spec.r + 0.13), 0);
        this._quat.setFromAxisAngle(zAxis, a - Math.PI / 2);
        this._scale.set(isCardinal ? 1.4 : 0.75, isCardinal ? 1.65 : 0.85, 1.0);
        this._mat4.compose(this._vecA, this._quat, this._scale);
        teethInst.setMatrixAt(t, this._mat4);
      }
      teethInst.instanceMatrix.needsUpdate = true;
      teethInst.computeBoundingSphere();
      group.add(teethInst);

      if (spec.plate) {
        const plateGeo = new THREE.PlaneGeometry(spec.r * 2.18, spec.r * 2.18);
        const plate = new THREE.Mesh(plateGeo, this.astrolabeMat);
        plate.position.z = 0.02 * (idx - 2);
        group.add(plate);
        this.astrolabePlates.push(plate);
        this.disposableGeometries.push(plateGeo);
      }

      this.gimbalRings.push(group);
      this.root.add(group);
    });

    // 4. CHRONOS MULTILAYERED ASTRONOMICAL CLOCKWORK
    this.buildChronosAssembly();
    this.root.add(this.chronosGroup);

    // 5. LUNARIA CRYSTALLINE OCTAHEDRA & OBSERVATORY LATTICE
    this.lunariaCrystalMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#EEF2F8'),
      metalness: 0.28,
      roughness: 0.14,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.lunariaCageMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#DCE2EC'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposableMaterials.push(this.lunariaCrystalMat, this.lunariaCageMat);
    this.lunariaCrystals = this.buildLunariaAssembly();
    this.root.add(this.lunariaGroup);

    // 6. SOLARIS MAGNETIC PROMINENCE ARCHES
    this.solarisArchMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#F2C572'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposableMaterials.push(this.solarisArchMat);
    this.buildSolarisProminences();
    this.root.add(this.solarisGroup);

    // 7. QUANTA SUPERPOSITION INTERFERENCE SHELLS
    this.quantaMatA = new THREE.LineBasicMaterial({
      color: new THREE.Color('#D8E0EE'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.quantaMatB = new THREE.LineBasicMaterial({
      color: new THREE.Color('#D4AF6A'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposableMaterials.push(this.quantaMatA, this.quantaMatB);
    const { shellA, shellB } = this.buildQuantaShells();
    this.quantaShellA = shellA;
    this.quantaShellB = shellB;
    this.root.add(this.quantaGroup);

    // 8. NIHIL SHARP WHITE HORIZON RING
    const nihilRingGeo = new THREE.TorusGeometry(3.48, 0.022, 12, 96);
    this.nihilHaloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#FFFFFF'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.nihilHaloRing = new THREE.Mesh(nihilRingGeo, this.nihilHaloMat);
    this.root.add(this.nihilHaloRing);
    this.disposableGeometries.push(nihilRingGeo);
    this.disposableMaterials.push(this.nihilHaloMat);

    // 9. DYNAMIC ENERGY FILAMENT WEB
    const maxSegments = 96;
    this.filamentPositions = new Float32Array(maxSegments * 2 * 3);
    const lineProgress = new Float32Array(maxSegments * 2);
    for (let i = 0; i < maxSegments; i++) {
      lineProgress[i * 2] = 0;
      lineProgress[i * 2 + 1] = 1;
    }
    const filamentGeo = new THREE.BufferGeometry();
    filamentGeo.setAttribute('position', new THREE.BufferAttribute(this.filamentPositions, 3));
    filamentGeo.setAttribute('aLineProgress', new THREE.BufferAttribute(lineProgress, 1));
    this.filamentMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.4 },
        uGold: { value: 0.4 },
        uSilence: { value: 0 },
      },
      vertexShader: FILAMENT_VERTEX_SHADER,
      fragmentShader: FILAMENT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.filamentLines = new THREE.LineSegments(filamentGeo, this.filamentMat);
    this.filamentLines.frustumCulled = false;
    this.root.add(this.filamentLines);
    this.disposableGeometries.push(filamentGeo);
    this.disposableMaterials.push(this.filamentMat);

    // 10. 3D "2027" STRUCTURAL SPINE
    this.glyph2027LineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#F5DFB0'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.glyph2027HaloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#D4AF6A'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposableMaterials.push(this.glyph2027LineMat, this.glyph2027HaloMat);
    this.build2027Sculpture();
    this.root.add(this.glyph2027Group);
  }

  private buildChronosAssembly(): void {
    const longHandGeo = new THREE.BoxGeometry(0.055, 8.8, 0.04);
    longHandGeo.translate(0, 3.2, 0.25);
    const shortHandGeo = new THREE.BoxGeometry(0.085, 5.4, 0.05);
    shortHandGeo.translate(0, 1.8, -0.25);
    const longHand = new THREE.Mesh(longHandGeo, this.chronosHandGoldMat);
    const shortHand = new THREE.Mesh(shortHandGeo, this.chronosHandSilverMat);
    this.chronosHands.push(longHand, shortHand);
    this.chronosGroup.add(longHand, shortHand);
    this.disposableGeometries.push(longHandGeo, shortHandGeo);

    for (let i = 0; i < 3; i++) {
      const echoGeo = new THREE.TorusGeometry(5.6 + i * 1.9, 0.018, 8, 96);
      const echoMat = new THREE.MeshBasicMaterial({
        color: i === 1 ? '#E7C582' : '#CDD5E0',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const echoMesh = new THREE.Mesh(echoGeo, echoMat);
      echoMesh.position.z = (i - 1) * 1.25;
      this.chronosEchoRings.push(echoMesh);
      this.chronosEchoMats.push(echoMat);
      this.chronosGroup.add(echoMesh);
      this.disposableGeometries.push(echoGeo);
      this.disposableMaterials.push(echoMat);
    }
  }

  private buildLunariaAssembly(): THREE.InstancedMesh {
    const crystalGeo = new THREE.OctahedronGeometry(0.28, 0);
    this.disposableGeometries.push(crystalGeo);

    const count = 48;
    const inst = new THREE.InstancedMesh(crystalGeo, this.lunariaCrystalMat, count);
    for (let i = 0; i < count; i++) {
      const tier = i % 3;
      const a = (i / count) * Math.PI * 2 * 3;
      const r = 4.6 + tier * 2.1;
      const y = Math.sin(a * 2 + tier) * 2.2;
      this._vecA.set(Math.cos(a) * r, y, Math.sin(a) * r);
      this._quat.setFromEuler(new THREE.Euler(a * 0.5, a, tier));
      const s = 0.65 + (i % 5) * 0.18;
      this._scale.set(s * 0.65, s * 1.9, s * 0.65);
      this._mat4.compose(this._vecA, this._quat, this._scale);
      inst.setMatrixAt(i, this._mat4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    this.lunariaGroup.add(inst);

    const cageGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(7.2, 0));
    const cage = new THREE.LineSegments(cageGeo, this.lunariaCageMat);
    this.lunariaGroup.add(cage);
    this.disposableGeometries.push(cageGeo);

    return inst;
  }

  private buildSolarisProminences(): void {
    for (let i = 0; i < 8; i++) {
      const az = (i / 8) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 18; s++) {
        const t = (s / 18) * Math.PI;
        const x = Math.cos(t) * 2.6;
        const y = Math.sin(t) * (4.1 + (i % 3) * 0.9);
        const z = Math.sin(t * 2) * 0.75;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.032, 6, false);
      const arch = new THREE.Mesh(tubeGeo, this.solarisArchMat);
      arch.rotation.y = az;
      arch.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.45;
      this.solarisGroup.add(arch);
      this.disposableGeometries.push(tubeGeo);
    }
  }

  private buildQuantaShells(): { shellA: THREE.LineSegments; shellB: THREE.LineSegments } {
    const geoA = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(5.8, 1));
    const geoB = new THREE.EdgesGeometry(new THREE.DodecahedronGeometry(7.6, 0));
    const shellA = new THREE.LineSegments(geoA, this.quantaMatA);
    const shellB = new THREE.LineSegments(geoB, this.quantaMatB);
    this.quantaGroup.add(shellA, shellB);
    this.disposableGeometries.push(geoA, geoB);
    return { shellA, shellB };
  }

  private build2027Sculpture(): void {
    const data = buildGlyph2027Structure();
    const positions = new Float32Array(data.segments.length * 6);
    data.segments.forEach((seg, idx) => {
      const o = idx * 6;
      positions[o] = seg.x1;
      positions[o + 1] = seg.y1;
      positions[o + 2] = seg.z1;
      positions[o + 3] = seg.x2;
      positions[o + 4] = seg.y2;
      positions[o + 5] = seg.z2;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geo, this.glyph2027LineMat);
    this.glyph2027Group.add(lines);
    this.disposableGeometries.push(geo);

    const haloGeo = new THREE.TorusGeometry(8.5, 0.018, 8, 96);
    const halo = new THREE.Mesh(haloGeo, this.glyph2027HaloMat);
    halo.scale.set(1.0, 0.74, 1.0);
    this.glyph2027Group.add(halo);
    this.disposableGeometries.push(haloGeo);
  }

  public update(p: MachineryUpdateParams): void {
    const {
      time,
      simTime,
      weights,
      metamorphosis,
      dyingFragmentation,
      alignmentFactor,
      collapseFactor,
      silenceFactor,
      glyph2027Factor,
      energyLevel,
      goldTint,
      fieldIntensity,
    } = p;

    // Continuous global visibility envelope (fades cleanly to 0 before culling at 0.002)
    const visibility = Math.max(0, 1 - smootherstep(0.0, 1.0, silenceFactor));
    const mKind = metamorphosis.kind;
    const mInt = metamorphosis.intensity;

    // 1. CENTRAL CORE SPHERE (smooth continuous opacity + smooth scale, zero popping)
    const coreOpacity = Math.max(0, (1 - smootherstep(0.05, 0.75, glyph2027Factor)) * visibility);
    const coreScale =
      (1.0 + weights[0] * 0.34 + weights[3] * 0.56 + Math.sin(time * 1.4) * 0.03) *
      (1.0 - collapseFactor * 0.78) *
      (0.35 + 0.65 * coreOpacity);
    this.coreMesh.visible = coreOpacity > 0.002;
    this.coreMesh.scale.setScalar(Math.max(0.02, coreScale));
    this.coreMaterial.uniforms.uTime.value = simTime;
    this.coreMaterial.uniforms.uTurbulence.value =
      (0.2 + weights[0] * 1.15 + weights[4] * 0.5 + (mKind === 6 ? mInt * 0.65 : 0)) *
      fieldIntensity;
    this.coreMaterial.uniforms.uSolaris.value = weights[0];
    this.coreMaterial.uniforms.uNihil.value = weights[3];
    this.coreMaterial.uniforms.uGravitas.value = weights[2];
    this.coreMaterial.uniforms.uCollapse.value = collapseFactor;
    this.coreMaterial.uniforms.uSilence.value = silenceFactor;
    this.coreMaterial.uniforms.uEnergy.value = energyLevel;
    this.coreMaterial.uniforms.uOpacity.value = coreOpacity;

    // 2. RELATIVISTIC ACCRETION DISC (fades smoothly from 0; swells on Lunaria->Gravitas)
    const accBase =
      weights[2] * 0.92 +
      weights[0] * 0.24 +
      alignmentFactor * 0.44 +
      weights[6] * 0.2 +
      (mKind === 1 ? mInt * 0.35 : 0);
    const accOpacity = Math.min(
      0.95,
      Math.max(0, accBase * (1 - glyph2027Factor * 0.85) * (1 - collapseFactor * 0.55) * visibility)
    );
    this.accretionMesh.visible = accOpacity > 0.002;
    this.accretionMaterial.uniforms.uTime.value = simTime;
    this.accretionMaterial.uniforms.uOpacity.value = accOpacity;
    this.accretionMaterial.uniforms.uGold.value = goldTint;
    this.accretionMaterial.uniforms.uSilence.value = silenceFactor;
    this.accretionMesh.rotation.z = simTime * 0.06;
    // Progressive radial construction scale as accretion forms or dissolves into Nihil
    const accScale = 0.72 + 0.28 * smootherstep(0, 0.5, accBase) - (mKind === 2 ? mInt * 0.18 : 0);
    this.accretionMesh.scale.setScalar(Math.max(0.2, accScale));

    // 3. CONCENTRIC GIMBAL RINGS (continuous metallic opacity + Chronos->Genesis unlock expansion)
    this.metalPlatinumMat.opacity = visibility;
    this.metalGoldMat.opacity = visibility;
    this.metalObsidianMat.opacity = visibility;
    this.metalGoldMat.emissiveIntensity =
      (0.12 + goldTint * 0.22 + (mKind === 6 ? mInt * 0.25 : 0)) * visibility;

    const alignLock = Math.max(alignmentFactor, weights[5] * 0.85, glyph2027Factor * 0.95);
    this.astrolabeMat.opacity =
      (0.18 + weights[5] * 0.52 + alignmentFactor * 0.35 + glyph2027Factor * 0.18) * visibility;

    const unlockExpand = mKind === 5 ? mInt * 0.24 : 0;
    const convergePull = mKind === 6 ? -mInt * 0.14 : 0;

    for (let i = 0; i < this.gimbalRings.length; i++) {
      const ring = this.gimbalRings[i];
      const dir = i % 2 === 0 ? 1 : -1;
      const freeRotX = simTime * (0.14 + i * 0.045) * dir + i * 0.75;
      const freeRotY = simTime * (0.11 + i * 0.03) * -dir + i * 1.1;
      const freeRotZ = simTime * (0.18 - i * 0.02) * dir + unlockExpand * dir * (i + 1) * 0.6;

      const targetRotX =
        glyph2027Factor > 0.05
          ? 0.06 * dir * glyph2027Factor + 0.18 * (i - 2) * (1 - alignmentFactor) * (1 - glyph2027Factor)
          : 0.18 * (i - 2) * (1 - alignmentFactor);
      const targetRotY =
        glyph2027Factor > 0.05
          ? 0.04 * -dir * glyph2027Factor + 0.14 * (i - 2) * (1 - alignmentFactor) * (1 - glyph2027Factor)
          : 0.14 * (i - 2) * (1 - alignmentFactor);

      ring.rotation.x = THREE.MathUtils.lerp(freeRotX, targetRotX, alignLock);
      ring.rotation.y = THREE.MathUtils.lerp(freeRotY, targetRotY, alignLock);
      ring.rotation.z = freeRotZ;

      const fragOffset = dyingFragmentation * (i - 2) * 0.75 + unlockExpand * (i - 2) * 0.85;
      ring.position.set(
        Math.sin(i * 2.1 + time * 0.2) * fragOffset,
        Math.cos(i * 1.7 + time * 0.18) * fragOffset * 0.6,
        Math.sin(i * 1.3) * fragOffset
      );

      const ringScale =
        (1.0 + glyph2027Factor * (i < 2 ? 0.42 : 0.12) + unlockExpand * 0.45 + convergePull) *
        (1.0 - collapseFactor * 0.88);
      ring.scale.setScalar(Math.max(0.02, ringScale));
      ring.visible = visibility > 0.002;
    }

    // 4. CHRONOS ASTRONOMICAL CLOCKWORK (continuous hand & echo opacity + smooth construction scale)
    const chronosEnv = smootherstep(
      0.02,
      0.48,
      Math.max(weights[5], alignmentFactor * 0.68)
    ) * (1 - smootherstep(0.05, 0.55, glyph2027Factor)) * visibility;

    this.chronosGroup.visible = chronosEnv > 0.002;
    this.chronosHandGoldMat.opacity = chronosEnv;
    this.chronosHandSilverMat.opacity = chronosEnv;
    if (this.chronosGroup.visible) {
      const unlockSpread = mKind === 5 ? 1 + mInt * 0.42 : 1;
      const cScale = (0.55 + 0.45 * chronosEnv) * unlockSpread * (1 - collapseFactor * 0.85);
      this.chronosGroup.scale.setScalar(Math.max(0.04, cScale));

      const tickStep =
        Math.floor(simTime * 2) * 0.12 + Math.pow(simTime * 2 - Math.floor(simTime * 2), 3) * 0.12;
      this.chronosHands[0].rotation.z = -tickStep - (mKind === 5 ? mInt * 1.4 : 0);
      this.chronosHands[1].rotation.z = simTime * 0.22 + (mKind === 5 ? mInt * 1.1 : 0);

      this.chronosEchoRings.forEach((echo, idx) => {
        echo.rotation.z = simTime * (0.25 - idx * 0.12) * (idx % 2 === 0 ? 1 : -1);
        echo.rotation.x = Math.sin(simTime * 0.4 + idx) * (0.18 + (mKind === 5 ? mInt * 0.45 : 0));
        this.chronosEchoMats[idx].opacity = (0.24 - idx * 0.05) * chronosEnv;
      });
    }

    // 5. LUNARIA CRYSTALLINE SPIRE FIELD (continuous opacity + fracture rotation during Lunaria->Gravitas)
    const lunariaRaw = weights[1] + alignmentFactor * 0.36 + weights[6] * 0.12;
    const lunariaEnv =
      smootherstep(0.02, 0.46, lunariaRaw) *
      (1 - smootherstep(0.02, 0.42, glyph2027Factor)) *
      visibility;

    this.lunariaGroup.visible = lunariaEnv > 0.002;
    this.lunariaCrystalMat.opacity = lunariaEnv * 0.85;
    this.lunariaCageMat.opacity = lunariaEnv * 0.28;
    if (this.lunariaGroup.visible) {
      const fractureSpin = mKind === 1 ? mInt * 1.65 : 0;
      const fractureExpand = mKind === 1 ? 1 + mInt * 0.35 : 1;
      this.lunariaGroup.rotation.y = simTime * 0.12 + fractureSpin;
      this.lunariaGroup.rotation.x = Math.sin(simTime * 0.18) * 0.25 + fractureSpin * 0.35;
      this.lunariaGroup.scale.setScalar(
        Math.max(0.05, (0.58 + 0.42 * lunariaEnv) * fractureExpand * (1 - collapseFactor * 0.88))
      );
      this.lunariaCrystals.rotation.y = -simTime * 0.08 - fractureSpin * 0.5;
    }

    // 6. SOLARIS MAGNETIC PROMINENCE ARCHES (smooth thermal cooling gold -> silver on Solaris->Lunaria)
    const solarRaw = weights[0] + alignmentFactor * 0.32;
    const solarEnv =
      smootherstep(0.02, 0.44, solarRaw) *
      (1 - smootherstep(0.04, 0.5, glyph2027Factor)) *
      visibility;

    this.solarisGroup.visible = solarEnv > 0.002;
    if (this.solarisGroup.visible) {
      this.solarisArchMat.opacity = solarEnv * 0.56;
      // Cool arch color toward crystalline silver-white during Solaris -> Lunaria
      const coolAmt = mKind === 0 ? metamorphosis.progress * mInt * 0.9 : 0;
      _colorWork.copy(_colorGold).lerp(_colorSilver, coolAmt);
      this.solarisArchMat.color.copy(_colorWork);

      const unwindScale = mKind === 0 ? 1 + mInt * 0.38 : 1;
      this.solarisGroup.rotation.y = simTime * 0.32 + (mKind === 0 ? mInt * 1.2 : 0);
      this.solarisGroup.rotation.x = Math.sin(simTime * 0.25) * 0.22;
      this.solarisGroup.scale.setScalar(
        Math.max(
          0.05,
          (0.62 + 0.38 * solarEnv) *
            unwindScale *
            (0.92 + 0.12 * Math.sin(simTime * 1.5)) *
            (1 - collapseFactor * 0.85)
        )
      );
    }

    // 7. QUANTA HARMONIC INTERFERENCE SHELLS (continuous opacity + smooth harmonic breathing — no binary jump!)
    const quantaRaw = weights[4] + alignmentFactor * 0.34 + (mKind === 3 ? mInt * 0.38 : 0);
    const quantaEnv =
      smootherstep(0.02, 0.45, quantaRaw) *
      (1 - smootherstep(0.04, 0.48, glyph2027Factor)) *
      visibility;

    this.quantaGroup.visible = quantaEnv > 0.002;
    if (this.quantaGroup.visible) {
      const harmonicWave = 0.5 + 0.5 * Math.sin(simTime * 2.1);
      this.quantaMatA.opacity = quantaEnv * (0.18 + 0.14 * harmonicWave);
      this.quantaMatB.opacity = quantaEnv * (0.12 + 0.12 * (1 - harmonicWave));
      this.quantaShellA.rotation.set(simTime * 0.28, simTime * 0.41, 0);
      this.quantaShellB.rotation.set(-simTime * 0.22, simTime * 0.19, simTime * 0.31);
      const qBuild = 0.55 + 0.45 * quantaEnv;
      this.quantaShellA.scale.setScalar((0.88 + 0.14 * harmonicWave) * qBuild * (1 - collapseFactor * 0.85));
      this.quantaShellB.scale.setScalar((1.06 - 0.14 * harmonicWave) * qBuild * (1 - collapseFactor * 0.85));
    }

    // 8. NIHIL SHARP WHITE HORIZON RING (continuous emergence on Gravitas->Nihil & ripple on Nihil->Quanta)
    const nihilRaw = weights[3] + (mKind === 2 ? mInt * 0.45 : 0) + (mKind === 3 ? mInt * 0.25 : 0);
    const nihilEnv =
      smootherstep(0.02, 0.42, nihilRaw) * (1 - smootherstep(0.02, 0.35, glyph2027Factor)) * visibility;
    this.nihilHaloRing.visible = nihilEnv > 0.002;
    if (this.nihilHaloRing.visible) {
      this.nihilHaloMat.opacity = nihilEnv * 0.92;
      const horizonRipple = mKind === 3 ? 1 + Math.sin(time * 9.0) * 0.04 * mInt : 1;
      this.nihilHaloRing.scale.setScalar((0.8 + 0.2 * nihilEnv) * horizonRipple);
      this.nihilHaloRing.rotation.x = Math.sin(time * 0.35) * 0.25;
      this.nihilHaloRing.rotation.y = time * 0.25;
    }

    // 9. DYNAMIC ENERGY FILAMENT NETWORK (brightens during metamorphoses; recedes cleanly around 2027)
    const glyphClearance = 1 - smootherstep(0.12, 0.78, glyph2027Factor) * 0.92;
    const filOpacity =
      (0.24 +
        alignmentFactor * 0.65 +
        weights[6] * 0.52 +
        weights[0] * 0.34 +
        mInt * 0.36) *
      (1 - weights[3] * 0.72) *
      glyphClearance *
      visibility;
    this.filamentLines.visible = filOpacity > 0.002;
    if (this.filamentLines.visible) {
      this.updateFilaments(simTime, collapseFactor, glyph2027Factor, mInt);
      this.filamentMat.uniforms.uTime.value = time;
      this.filamentMat.uniforms.uOpacity.value = Math.min(0.95, filOpacity);
      this.filamentMat.uniforms.uGold.value = goldTint;
      this.filamentMat.uniforms.uSilence.value = silenceFactor;
    }

    // 10. 3D "2027" STRUCTURAL SPINE
    const gVis = smootherstep(0.0, 1.0, glyph2027Factor) * visibility;
    this.glyph2027Group.visible = gVis > 0.002;
    if (this.glyph2027Group.visible) {
      this.glyph2027LineMat.opacity = gVis * 0.42;
      this.glyph2027HaloMat.opacity = gVis * 0.34;
      this.glyph2027Group.scale.setScalar(0.92 + gVis * 0.08);
      this.glyph2027Group.rotation.y = Math.sin(time * 0.35) * 0.04;
    }
  }

  private updateFilaments(
    simTime: number,
    collapseFactor: number,
    glyph2027Factor: number,
    morphIntensity: number
  ): void {
    const pos = this.filamentPositions;
    const scale =
      (1 - collapseFactor * 0.88) * (1 + glyph2027Factor * 0.32 + morphIntensity * 0.14);
    const segmentCount = 96;

    for (let i = 0; i < segmentCount; i++) {
      const n1 = i % this.filamentNodeCount;
      const n2 = (i * 7 + 13) % this.filamentNodeCount;

      const a1 = (n1 / this.filamentNodeCount) * Math.PI * 2 + simTime * (0.15 + (n1 % 3) * 0.07);
      const r1 = (4.4 + (n1 % 4) * 2.15) * scale;
      const y1 = Math.sin(a1 * 2 + n1) * 3.1 * scale;

      const a2 = (n2 / this.filamentNodeCount) * Math.PI * 2 - simTime * (0.12 + (n2 % 4) * 0.06);
      const r2 = (4.6 + (n2 % 5) * 1.9) * scale;
      const y2 = Math.cos(a2 * 2 + n2) * 3.2 * scale;

      const o = i * 6;
      pos[o] = Math.cos(a1) * r1;
      pos[o + 1] = y1;
      pos[o + 2] = Math.sin(a1) * r1;

      pos[o + 3] = Math.cos(a2) * r2;
      pos[o + 4] = y2;
      pos[o + 5] = Math.sin(a2) * r2;
    }

    const attr = this.filamentLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.disposableGeometries) g.dispose();
    for (const m of this.disposableMaterials) m.dispose();
    for (const t of this.disposableTextures) t.dispose();
  }
}

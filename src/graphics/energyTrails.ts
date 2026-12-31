import * as THREE from 'three';
import { createSeededRng } from '../engine/prng';
import type { ForceWeights, MetamorphosisState } from '../engine/types';
import type { ParticleTargetBuffers } from './particleTargets';
import { TRAIL_FRAGMENT_SHADER, TRAIL_VERTEX_SHADER } from './shaders';

export interface TrailUpdateParams {
  simTime: number;
  weights: ForceWeights;
  metamorphosis: MetamorphosisState;
  collapseFactor: number;
  silenceFactor: number;
  glyph2027Factor: number;
  energyLevel: number;
  goldTint: number;
  fieldIntensity: number;
}

/**
 * Persistent luminous particle trail system.
 * Tracks 320 hero tracer particles across 7 historical spatial positions, painting
 * sweeping calligraphic arcs of starlight during celestial metamorphoses, orbital motion,
 * Chronos echo reversals, and gravitational capture. Zero heap allocations in tick().
 */
export class EnergyTrailSystem {
  public readonly mesh: THREE.LineSegments;

  private readonly tracerCount = 320;
  private readonly historySteps = 7;
  private readonly tracerIndices: Uint32Array;
  private readonly history: Float32Array; // tracerCount * historySteps * 3
  private readonly linePositions: Float32Array;
  private readonly material: THREE.ShaderMaterial;

  private buffers: ParticleTargetBuffers | null = null;
  private initializedHistory = false;

  constructor(seed: number) {
    const rng = createSeededRng(seed ^ 0x51a7);
    this.tracerIndices = new Uint32Array(this.tracerCount);
    for (let i = 0; i < this.tracerCount; i++) {
      this.tracerIndices[i] = i;
    }

    this.history = new Float32Array(this.tracerCount * this.historySteps * 3);

    const segmentsPerTracer = this.historySteps - 1;
    const totalSegments = this.tracerCount * segmentsPerTracer;
    this.linePositions = new Float32Array(totalSegments * 2 * 3);
    const fadeAttr = new Float32Array(totalSegments * 2);
    const goldAttr = new Float32Array(totalSegments * 2);

    let ptr = 0;
    for (let i = 0; i < this.tracerCount; i++) {
      const goldAffinity = rng();
      for (let s = 0; s < segmentsPerTracer; s++) {
        const fHead = 1 - s / segmentsPerTracer;
        const fTail = 1 - (s + 1) / segmentsPerTracer;
        fadeAttr[ptr] = fHead;
        fadeAttr[ptr + 1] = fTail;
        goldAttr[ptr] = goldAffinity;
        goldAttr[ptr + 1] = goldAffinity;
        ptr += 2;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
    geo.setAttribute('aTrailFade', new THREE.BufferAttribute(fadeAttr, 1));
    geo.setAttribute('aTrailGold', new THREE.BufferAttribute(goldAttr, 1));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0.35 },
        uGold: { value: 0.5 },
        uSilence: { value: 0 },
      },
      vertexShader: TRAIL_VERTEX_SHADER,
      fragmentShader: TRAIL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.mesh = new THREE.LineSegments(geo, this.material);
    this.mesh.frustumCulled = false;
  }

  public bindParticleBuffers(buffers: ParticleTargetBuffers, particleCount: number): void {
    this.buffers = buffers;
    const stride = Math.max(1, Math.floor(particleCount / this.tracerCount));
    for (let i = 0; i < this.tracerCount; i++) {
      this.tracerIndices[i] = Math.min(particleCount - 1, i * stride);
    }
    this.initializedHistory = false;
  }

  public resetHistory(): void {
    this.initializedHistory = false;
  }

  public update(p: TrailUpdateParams): void {
    if (!this.buffers) return;

    const {
      simTime,
      weights,
      metamorphosis,
      collapseFactor,
      silenceFactor,
      glyph2027Factor,
      energyLevel,
      goldTint,
      fieldIntensity,
    } = p;

    // Trail brightness swells organically during active metamorphoses and Chronos/Gravitas motion
    const targetOpacity =
      (0.11 +
        metamorphosis.intensity * 0.42 +
        weights[5] * 0.22 +
        weights[2] * 0.20 +
        weights[6] * 0.16 +
        collapseFactor * 0.28) *
      (0.45 + energyLevel * 0.55) *
      (1 - glyph2027Factor * 0.78) *
      (1 - silenceFactor * 0.99);

    this.material.uniforms.uOpacity.value = Math.max(0, Math.min(0.58, targetOpacity));
    this.material.uniforms.uGold.value = goldTint;
    this.material.uniforms.uSilence.value = silenceFactor;
    this.mesh.visible = targetOpacity > 0.004;
    if (!this.mesh.visible) return;

    const buf = this.buffers;
    const hist = this.history;
    const steps = this.historySteps;
    const segs = steps - 1;
    const out = this.linePositions;

    const w0 = weights[0];
    const w1 = weights[1];
    const w2 = weights[2];
    const w3 = weights[3];
    const w4 = weights[4];
    const w5 = weights[5];
    const w6 = weights[6];

    const transEnv = metamorphosis.intensity * (1 - glyph2027Factor);
    const kind = metamorphosis.kind;
    const tProg = metamorphosis.progress;
    const cPow = Math.pow(collapseFactor, 1.65);
    const maxSegSq = 2.4 * 2.4;

    let outPtr = 0;

    for (let i = 0; i < this.tracerCount; i++) {
      const pid = this.tracerIndices[i];
      const o = pid * 3;
      const m = pid * 4;
      const phase = buf.meta[m + 1];
      const tier = buf.meta[m + 2];

      // Blended base position across all 7 forces
      let x =
        buf.solaris[o] * w0 +
        buf.lunaria[o] * w1 +
        buf.gravitas[o] * w2 +
        buf.nihil[o] * w3 +
        buf.quanta[o] * w4 +
        buf.chronos[o] * w5 +
        buf.genesis[o] * w6;
      let y =
        buf.solaris[o + 1] * w0 +
        buf.lunaria[o + 1] * w1 +
        buf.gravitas[o + 1] * w2 +
        buf.nihil[o + 1] * w3 +
        buf.quanta[o + 1] * w4 +
        buf.chronos[o + 1] * w5 +
        buf.genesis[o + 1] * w6;
      let z =
        buf.solaris[o + 2] * w0 +
        buf.lunaria[o + 2] * w1 +
        buf.gravitas[o + 2] * w2 +
        buf.nihil[o + 2] * w3 +
        buf.quanta[o + 2] * w4 +
        buf.chronos[o + 2] * w5 +
        buf.genesis[o + 2] * w6;

      // Mirror primary orbital & metamorphosis kinematics so ribbons trace true paths
      const rXZ = Math.max(0.9, Math.hypot(x, z));
      const orbitalAng =
        simTime * (0.28 * w0 + 0.18 * w1 + (2.4 / Math.pow(rXZ, 0.72)) * w2);
      if (Math.abs(orbitalAng) > 1e-4) {
        const c = Math.cos(orbitalAng);
        const s = Math.sin(orbitalAng);
        const nx = x * c - z * s;
        const nz = x * s + z * c;
        x = nx;
        z = nz;
      }

      if (w5 > 0.01) {
        const band = Math.floor(tier * 6);
        const dir = band % 2 === 0 ? 1 : -1;
        const a = (simTime * 0.55 + Math.sin(simTime * Math.PI) * 0.08) * dir * (0.35 + band * 0.11) * w5;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const nx = x * c - y * s;
        const ny = x * s + y * c;
        x = nx;
        y = ny;
      }

      if (transEnv > 0.01 && kind >= 0) {
        const delay = ((tier * 0.65 + phase * 0.35) % 1) * 0.44;
        const lp = Math.max(0, Math.min(1, (tProg - delay) / 0.56));
        const smoothLp = lp * lp * (3 - 2 * lp);
        const bell = Math.sin(smoothLp * Math.PI) * transEnv;
        const r = Math.max(0.5, Math.hypot(x, y, z));

        if (kind === 0 || kind === 5 || kind === 6) {
          const twist = bell * (kind === 5 ? 2.4 : kind === 6 ? 2.2 : 1.7);
          const c = Math.cos(twist);
          const s = Math.sin(twist);
          const nx = x * c - z * s;
          const nz = x * s + z * c;
          x = nx;
          z = nz;
          const radialPulse = kind === 5 ? 1 + bell * 0.25 : kind === 6 ? 1 - bell * 0.22 : 1 + bell * 0.12;
          x *= radialPulse;
          y *= radialPulse;
          z *= radialPulse;
        } else if (kind === 1 || kind === 2) {
          const vortex = bell * (kind === 2 ? 3.0 : 2.1);
          const c = Math.cos(vortex);
          const s = Math.sin(vortex);
          const nx = x * c - z * s;
          const nz = x * s + z * c;
          x = nx;
          z = nz;
          if (kind === 2) {
            const targetScale = (3.55 / r) * 0.42 + 0.58;
            const sPull = 1 + (targetScale - 1) * bell;
            x *= sPull;
            y *= sPull;
            z *= sPull;
          } else {
            y *= 1 - bell * 0.35;
          }
        } else if (kind === 3) {
          const wave = Math.sin(r * 2.4 - tProg * 12.56 + phase * 6.28) * bell * 1.15 * fieldIntensity;
          x += (x / r) * wave;
          y += (y / r) * wave;
          z += (z / r) * wave;
        } else if (kind === 4) {
          z *= 1 - bell * 0.55;
        }
      }

      if (cPow > 0.001) {
        const sw = cPow * (4.8 + phase * 4.5);
        const c = Math.cos(sw);
        const s = Math.sin(sw);
        const nx = x * c - z * s;
        const nz = x * s + z * c;
        const sc = 1 - cPow * 0.97;
        x = nx * sc;
        y = y * sc;
        z = nz * sc;
      }

      if (glyph2027Factor > 0.01) {
        x += (buf.glyph2027[o] - x) * glyph2027Factor;
        y += (buf.glyph2027[o + 1] - y) * glyph2027Factor;
        z += (buf.glyph2027[o + 2] - z) * glyph2027Factor;
      }

      // Shift history ring for tracer i (re-seed tracer cleanly if a large spatial jump occurred)
      const baseH = i * steps * 3;
      const jumpDx = x - hist[baseH];
      const jumpDy = y - hist[baseH + 1];
      const jumpDz = z - hist[baseH + 2];
      const largeJump = !this.initializedHistory || jumpDx * jumpDx + jumpDy * jumpDy + jumpDz * jumpDz > maxSegSq;

      if (largeJump) {
        for (let s = 0; s < steps; s++) {
          const ho = baseH + s * 3;
          hist[ho] = x;
          hist[ho + 1] = y;
          hist[ho + 2] = z;
        }
      } else {
        for (let s = steps - 1; s > 0; s--) {
          const dst = baseH + s * 3;
          const src = baseH + (s - 1) * 3;
          hist[dst] = hist[src];
          hist[dst + 1] = hist[src + 1];
          hist[dst + 2] = hist[src + 2];
        }
        hist[baseH] = x;
        hist[baseH + 1] = y;
        hist[baseH + 2] = z;
      }

      // Emit line segments from history chain, suppressing any stray oversized chords
      for (let s = 0; s < segs; s++) {
        const a = baseH + s * 3;
        const b = baseH + (s + 1) * 3;
        const dx = hist[a] - hist[b];
        const dy = hist[a + 1] - hist[b + 1];
        const dz = hist[a + 2] - hist[b + 2];
        if (dx * dx + dy * dy + dz * dz > maxSegSq) {
          out[outPtr] = hist[a];
          out[outPtr + 1] = hist[a + 1];
          out[outPtr + 2] = hist[a + 2];
          out[outPtr + 3] = hist[a];
          out[outPtr + 4] = hist[a + 1];
          out[outPtr + 5] = hist[a + 2];
        } else {
          out[outPtr] = hist[a];
          out[outPtr + 1] = hist[a + 1];
          out[outPtr + 2] = hist[a + 2];
          out[outPtr + 3] = hist[b];
          out[outPtr + 4] = hist[b + 1];
          out[outPtr + 5] = hist[b + 2];
        }
        outPtr += 6;
      }
    }

    this.initializedHistory = true;
    const attr = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

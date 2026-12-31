import {
  CELESTIAL_FORCES,
  type ForceId,
  type ForceWeights,
  type MetamorphosisKind,
  type MetamorphosisState,
} from './types';

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-7) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-7) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Evaluates a 1D cubic Bézier curve with endpoints (0,0) and (1,1)
 * and control points (x1, y1), (x2, y2). Used for bespoke organic transition pacing.
 */
export function cubicBezierEase(t: number, y1: number, y2: number): number {
  const u = clamp01(t);
  const inv = 1 - u;
  return 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u;
}

export interface TransitionChoreographySpec {
  kind: MetamorphosisKind;
  name: string;
  y1: number;
  y2: number;
}

export const METAMORPHOSIS_SPECS: Record<Exclude<MetamorphosisKind, -1>, TransitionChoreographySpec> = {
  0: { kind: 0, name: 'Thermal Crystallization', y1: 0.14, y2: 0.92 },
  1: { kind: 1, name: 'Crystalline Fracture', y1: 0.28, y2: 0.86 },
  2: { kind: 2, name: 'Event Horizon Extinction', y1: 0.08, y2: 0.84 },
  3: { kind: 3, name: 'Harmonic Disturbance', y1: 0.22, y2: 0.94 },
  4: { kind: 4, name: 'Astral Decoherence Lock', y1: 0.16, y2: 0.88 },
  5: { kind: 5, name: 'Escapement Unfurling', y1: 0.34, y2: 0.92 },
  6: { kind: 6, name: 'Orbital Ignition', y1: 0.18, y2: 0.96 },
};

/**
 * Resolves which of the 7 signature metamorphoses connects `fromIndex` -> `toIndex`.
 * Adjacent cyclic pairs map directly to their bespoke choreography; non-adjacent pairs
 * adopt the destination's arrival signature so every transition retains rich spatial form.
 */
export function resolveMetamorphosisKind(fromIndex: number, toIndex: number): MetamorphosisKind {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return -1;
  if ((fromIndex + 1) % 7 === toIndex) {
    return fromIndex as MetamorphosisKind;
  }
  return ((toIndex + 6) % 7) as MetamorphosisKind;
}

export function formatMetamorphosisLabel(
  fromIndex: number,
  toIndex: number,
  kind: MetamorphosisKind,
  active: boolean
): string {
  if (!active || fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
    return 'EQUILIBRIUM';
  }
  const fromName = CELESTIAL_FORCES[fromIndex]?.name ?? 'FORCE';
  const toName = CELESTIAL_FORCES[toIndex]?.name ?? 'FORCE';
  if (kind >= 0) {
    return `${fromName} → ${toName}`;
  }
  return `SYNTHESIS · ${toName}`;
}

export function forcesToWeights(activeForces: ForceId[]): ForceWeights {
  const out: ForceWeights = [0, 0, 0, 0, 0, 0, 0];
  if (activeForces.length === 0) {
    out[0] = 1;
    return out;
  }
  const w = 1 / activeForces.length;
  for (const id of activeForces) {
    const meta = CELESTIAL_FORCES.find((f) => f.id === id);
    if (meta) out[meta.index] += w;
  }
  return out;
}

export function dominantForceIndex(weights: ForceWeights): number {
  let best = 0;
  let maxW = weights[0];
  for (let i = 1; i < 7; i++) {
    if (weights[i] > maxW) {
      maxW = weights[i];
      best = i;
    }
  }
  return best;
}

/**
 * Reusable stateful metamorphosis controller for Exploration Mode.
 * - Preserves exact normalized progress when transition duration changes mid-flight (zero jump).
 * - Preserves BOTH particle weights AND shader deformation state across mid-flight interruptions
 *   via a dual-channel crossfade (previous morph decays smoothly while the new morph rises from 0).
 * - Maintains continuity when combining multiple forces simultaneously.
 */
export class MetamorphosisController {
  private currentWeights: ForceWeights;
  private fromWeights: ForceWeights;
  private targetWeights: ForceWeights;

  private fromIndex: number;
  private toIndex: number;
  private kind: MetamorphosisKind = -1;
  private elapsed = 0;
  private duration = 3.2;
  private active = false;

  // Dual-channel deformation carry-over for exact zero-snap mid-flight interruptions
  private prevKind: MetamorphosisKind = -1;
  private prevProgress = 0;
  private prevInitialIntensity = 0;
  private prevDecayElapsed = 0;
  private readonly prevDecayDuration = 0.72;

  constructor(initialForces: ForceId[] = ['solaris'], durationSec = 3.2) {
    const initW = forcesToWeights(initialForces);
    this.currentWeights = [...initW] as ForceWeights;
    this.fromWeights = [...initW] as ForceWeights;
    this.targetWeights = [...initW] as ForceWeights;
    const dom = dominantForceIndex(initW);
    this.fromIndex = dom;
    this.toIndex = dom;
    this.duration = Math.max(0.4, Math.min(10.0, durationSec));
  }

  /**
   * Adjusts transition duration safely at any moment.
   * When a metamorphosis is active, rescales `elapsed` to preserve exact normalized progress `rawT`,
   * guaranteeing zero jump in weights, progress, or shader deformation.
   */
  public setDuration(durationSec: number): void {
    const nextDuration = Math.max(0.4, Math.min(10.0, durationSec));
    if (this.active && this.duration > 1e-4) {
      const currentRawT = clamp01(this.elapsed / this.duration);
      this.elapsed = currentRawT * nextDuration;
    }
    this.duration = nextDuration;
  }

  public getWeights(): ForceWeights {
    return this.currentWeights;
  }

  /**
   * Retargets smoothly from the current live interpolated state without snapping.
   * Safe to call repeatedly while an existing metamorphosis is mid-flight or during multi-force synthesis.
   */
  public setTargetForces(activeForces: ForceId[], durationSec?: number): void {
    const nextTarget = forcesToWeights(activeForces);

    // Check if target is already identical
    let diff = 0;
    for (let i = 0; i < 7; i++) {
      diff += Math.abs(nextTarget[i] - this.targetWeights[i]);
    }
    if (diff < 1e-4) {
      if (durationSec !== undefined) this.setDuration(durationSec);
      return;
    }

    // Snapshot live state BEFORE updating duration or target so deformation carries smoothly
    const liveState = this.getState();
    if (liveState.intensity >= liveState.prevIntensity && liveState.intensity > 0.008) {
      this.prevKind = liveState.kind;
      this.prevProgress = liveState.progress;
      this.prevInitialIntensity = liveState.intensity;
      this.prevDecayElapsed = 0;
    } else if (liveState.prevIntensity > 0.008) {
      // Carry forward the still-decaying channel if interrupted again almost immediately
      this.prevKind = liveState.prevKind;
      this.prevProgress = liveState.prevProgress;
      this.prevInitialIntensity = liveState.prevIntensity;
      this.prevDecayElapsed = 0;
    } else {
      this.prevKind = -1;
      this.prevProgress = 0;
      this.prevInitialIntensity = 0;
      this.prevDecayElapsed = this.prevDecayDuration;
    }

    if (durationSec !== undefined) {
      this.duration = Math.max(0.4, Math.min(10.0, durationSec));
    }

    // Snapshot live interpolated weights as the new origin (guarantees exact 0 weight jump)
    this.fromWeights = [...this.currentWeights] as ForceWeights;
    this.targetWeights = nextTarget;

    const currentDom = dominantForceIndex(this.currentWeights);
    // When combining multiple forces, identify the newly emphasized force for organic choreography
    let targetBest = dominantForceIndex(nextTarget);
    if (activeForces.length > 1) {
      let maxGain = -1;
      for (let i = 0; i < 7; i++) {
        const gain = nextTarget[i] - this.currentWeights[i];
        if (gain > maxGain) {
          maxGain = gain;
          targetBest = i;
        }
      }
    }

    this.fromIndex = currentDom;
    this.toIndex = targetBest;
    this.kind = resolveMetamorphosisKind(this.fromIndex, this.toIndex);
    this.elapsed = 0;
    this.active = true;
  }

  /**
   * Syncs immediately without transition (used only when entering Exploration from Cinematic
   * so the universe continues seamlessly from the exact live Cinematic weights!).
   */
  public snapToLiveWeights(weights: ForceWeights): void {
    const copy = [...weights] as ForceWeights;
    this.currentWeights = copy;
    this.fromWeights = [...copy] as ForceWeights;
    this.targetWeights = [...copy] as ForceWeights;
    const dom = dominantForceIndex(copy);
    this.fromIndex = dom;
    this.toIndex = dom;
    this.kind = -1;
    this.active = false;
    this.elapsed = 0;
    this.prevKind = -1;
    this.prevProgress = 0;
    this.prevInitialIntensity = 0;
    this.prevDecayElapsed = this.prevDecayDuration;
  }

  public step(dtSec: number): { weights: ForceWeights; state: MetamorphosisState } {
    const dt = Math.max(0, dtSec);

    if (this.prevInitialIntensity > 0) {
      this.prevDecayElapsed = Math.min(this.prevDecayDuration, this.prevDecayElapsed + dt);
      if (this.prevDecayElapsed >= this.prevDecayDuration) {
        this.prevInitialIntensity = 0;
        this.prevKind = -1;
      }
    }

    if (!this.active) {
      return { weights: this.currentWeights, state: this.getState() };
    }

    this.elapsed = Math.min(this.duration, this.elapsed + dt);
    const rawT = clamp01(this.elapsed / Math.max(0.001, this.duration));
    const easedT = this.evaluateEase(rawT);

    let sum = 0;
    for (let i = 0; i < 7; i++) {
      const w = this.fromWeights[i] + (this.targetWeights[i] - this.fromWeights[i]) * easedT;
      this.currentWeights[i] = w;
      sum += w;
    }
    if (sum > 1e-6) {
      for (let i = 0; i < 7; i++) this.currentWeights[i] /= sum;
    }

    if (rawT >= 1) {
      this.active = false;
      this.fromIndex = this.toIndex;
      this.fromWeights = [...this.targetWeights] as ForceWeights;
    }

    return { weights: this.currentWeights, state: this.getState() };
  }

  private evaluateEase(rawT: number): number {
    if (this.kind !== -1) {
      const spec = METAMORPHOSIS_SPECS[this.kind];
      return cubicBezierEase(smootherstep(0, 1, rawT), spec.y1, spec.y2);
    }
    return smootherstep(0, 1, rawT);
  }

  private computePrevIntensity(): number {
    if (this.prevInitialIntensity <= 0 || this.prevKind === -1) return 0;
    const u = clamp01(this.prevDecayElapsed / this.prevDecayDuration);
    return this.prevInitialIntensity * (1 - smootherstep(0, 1, u));
  }

  public getState(): MetamorphosisState {
    const prevIntensity = this.computePrevIntensity();

    if (!this.active) {
      return {
        active: prevIntensity > 0.005,
        fromIndex: this.toIndex,
        toIndex: this.toIndex,
        kind: -1,
        progress: 1,
        intensity: 0,
        prevKind: prevIntensity > 0.005 ? this.prevKind : -1,
        prevProgress: this.prevProgress,
        prevIntensity,
        label: 'EQUILIBRIUM',
      };
    }

    const rawT = clamp01(this.elapsed / Math.max(0.001, this.duration));
    const easedT = this.evaluateEase(rawT);
    // Smooth bell starting cleanly at exactly 0 on rawT = 0 -> guarantees zero deformation pop!
    const intensity = clamp01(Math.sin(easedT * Math.PI));

    return {
      active: true,
      fromIndex: this.fromIndex,
      toIndex: this.toIndex,
      kind: this.kind,
      progress: easedT,
      intensity,
      prevKind: prevIntensity > 0.005 ? this.prevKind : -1,
      prevProgress: this.prevProgress,
      prevIntensity,
      label: formatMetamorphosisLabel(this.fromIndex, this.toIndex, this.kind, true),
    };
  }
}

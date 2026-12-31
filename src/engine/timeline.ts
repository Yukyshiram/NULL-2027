import {
  clamp01,
  formatMetamorphosisLabel,
  resolveMetamorphosisKind,
  smootherstep,
  smoothstep,
} from './metamorphosis';
import {
  CELESTIAL_FORCES,
  CINEMATIC_DURATION_SEC,
  CINEMATIC_PHASES,
  type ForceMetadata,
  type ForceWeights,
  type MetamorphosisKind,
  type MetamorphosisState,
  type PhaseSpec,
  type TimelineState,
  type Vec3Tuple,
} from './types';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

/**
 * Resolves the active cinematic phase for an arbitrary elapsed timestamp.
 * Timestamps beyond CINEMATIC_DURATION_SEC continue eternally in Phase 7.
 */
export function getPhaseAtTime(elapsedSec: number): PhaseSpec {
  const t = Math.max(0, elapsedSec);
  for (let i = 0; i < CINEMATIC_PHASES.length; i++) {
    const phase = CINEMATIC_PHASES[i];
    if (t < phase.endSec || i === CINEMATIC_PHASES.length - 1) {
      return phase;
    }
  }
  return CINEMATIC_PHASES[CINEMATIC_PHASES.length - 1];
}

function normalizeWeights(raw: number[]): ForceWeights {
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += Math.max(0, raw[i]);
  if (sum <= 1e-6) {
    return [0, 0, 0, 0, 0, 0, 1];
  }
  return [
    Math.max(0, raw[0]) / sum,
    Math.max(0, raw[1]) / sum,
    Math.max(0, raw[2]) / sum,
    Math.max(0, raw[3]) / sum,
    Math.max(0, raw[4]) / sum,
    Math.max(0, raw[5]) / sum,
    Math.max(0, raw[6]) / sum,
  ];
}

function blendWeights(a: ForceWeights, b: ForceWeights, t: number): ForceWeights {
  const u = clamp01(t);
  return [
    lerp(a[0], b[0], u),
    lerp(a[1], b[1], u),
    lerp(a[2], b[2], u),
    lerp(a[3], b[3], u),
    lerp(a[4], b[4], u),
    lerp(a[5], b[5], u),
    lerp(a[6], b[6], u),
  ];
}

function findDominantForce(weights: ForceWeights): ForceMetadata {
  let bestIndex = 0;
  let bestWeight = weights[0];
  for (let i = 1; i < 7; i++) {
    if (weights[i] > bestWeight) {
      bestWeight = weights[i];
      bestIndex = i;
    }
  }
  return CELESTIAL_FORCES[bestIndex];
}

// Awakening force timeline stations: each force dwells and then continuously morphs into the next
const AWAKENING_STATIONS = [
  11.8, // 0: Solaris
  17.2, // 1: Lunaria
  22.6, // 2: Gravitas
  28.0, // 3: Nihil
  33.4, // 4: Quanta
  38.8, // 5: Chronos
  44.4, // 6: Genesis
] as const;

/**
 * Computes continuous C2 force weights and active artistic metamorphosis metadata
 * during the Phase 2 Awakening cycle (Solaris -> Lunaria -> Gravitas -> Nihil -> Quanta -> Chronos -> Genesis).
 */
function evaluateAwakeningCycle(t: number): {
  weights: ForceWeights;
  metamorphosis: MetamorphosisState;
} {
  // Before Solaris peak: hold Solaris ready for smooth crossfade in from Phase 1
  if (t <= AWAKENING_STATIONS[0]) {
    return {
      weights: [1, 0, 0, 0, 0, 0, 0],
      metamorphosis: {
        active: false,
        fromIndex: 0,
        toIndex: 0,
        kind: -1,
        progress: 1,
        intensity: 0,
        prevKind: -1,
        prevProgress: 0,
        prevIntensity: 0,
        label: 'EQUILIBRIUM',
      },
    };
  }

  // After Genesis peak: hold Genesis ready for smooth crossfade into Phase 3 Alignment
  const lastIdx = AWAKENING_STATIONS.length - 1;
  if (t >= AWAKENING_STATIONS[lastIdx]) {
    return {
      weights: [0, 0, 0, 0, 0, 0, 1],
      metamorphosis: {
        active: false,
        fromIndex: 6,
        toIndex: 6,
        kind: -1,
        progress: 1,
        intensity: 0,
        prevKind: -1,
        prevProgress: 0,
        prevIntensity: 0,
        label: 'EQUILIBRIUM',
      },
    };
  }

  // Find active station segment [i, i+1]
  let seg = 0;
  for (let i = 0; i < lastIdx; i++) {
    if (t >= AWAKENING_STATIONS[i] && t < AWAKENING_STATIONS[i + 1]) {
      seg = i;
      break;
    }
  }

  const t0 = AWAKENING_STATIONS[seg];
  const t1 = AWAKENING_STATIONS[seg + 1];
  const span = t1 - t0;
  // Brief 16% dwell at each pure force peak, then 68% rich continuous metamorphosis between forces
  const morphStart = t0 + span * 0.16;
  const morphEnd = t1 - span * 0.16;
  const progress = smootherstep(morphStart, morphEnd, t);

  const raw = [0, 0, 0, 0, 0, 0, 0];
  raw[seg] = 1 - progress;
  raw[seg + 1] = progress;

  const intensity = Math.sin(progress * Math.PI);
  const active = intensity > 0.015;
  const kind = resolveMetamorphosisKind(seg, seg + 1);

  return {
    weights: normalizeWeights(raw),
    metamorphosis: {
      active,
      fromIndex: seg,
      toIndex: seg + 1,
      kind: active ? kind : -1,
      progress,
      intensity,
      prevKind: -1,
      prevProgress: 0,
      prevIntensity: 0,
      label: formatMetamorphosisLabel(seg, seg + 1, kind, active),
    },
  };
}

/**
 * Evaluates the infinite Phase 7 Eternity cycle, looping continuously through all 7 forces
 * including Genesis -> Solaris (kind = 6) so the cosmos transforms endlessly without ever popping.
 */
function evaluateEternityCycle(t: number): {
  weights: ForceWeights;
  metamorphosis: MetamorphosisState;
} {
  const cycleStart = 80.5;
  const stepSec = 9.0; // 9s per force -> 63s full eternal cycle
  const local = Math.max(0, t - cycleStart);
  // Start Eternity on Genesis (index 6) so its entry seamlessly continues Phase 6 Rebirth,
  // then transitions Genesis -> Solaris (kind 6) -> Lunaria (0) -> ... infinitely!
  const stepFloat = local / stepSec;
  const stepInt = Math.floor(stepFloat);
  const frac = stepFloat - stepInt;

  const fromIdx = (6 + stepInt) % 7;
  const toIdx = (fromIdx + 1) % 7;
  const progress = smootherstep(0.22, 0.88, frac);

  const raw = [0, 0, 0, 0, 0, 0, 0];
  const prevNeighbor = (fromIdx + 6) % 7;
  const nextNeighbor = (toIdx + 1) % 7;
  // Exact boundary-matched ambient harmony (C2 continuous across every 9s eternal cycle step)
  raw[prevNeighbor] += 0.04 * (1 - progress);
  raw[fromIdx] += (1 - progress) + 0.04 * progress;
  raw[toIdx] += progress + 0.04 * (1 - progress);
  raw[nextNeighbor] += 0.04 * progress;

  const intensity = Math.sin(progress * Math.PI);
  const active = intensity > 0.015;
  const kind = resolveMetamorphosisKind(fromIdx, toIdx);

  return {
    weights: normalizeWeights(raw),
    metamorphosis: {
      active,
      fromIndex: fromIdx,
      toIndex: toIdx,
      kind: active ? kind : -1,
      progress,
      intensity,
      prevKind: -1,
      prevProgress: 0,
      prevIntensity: 0,
      label: formatMetamorphosisLabel(fromIdx, toIdx, kind, active),
    },
  };
}

/**
 * Pure C1/C2 continuous choreographer for the 86-second cinematic ritual + infinite Phase 7 Eternity.
 * Eliminates all unintended discontinuities at phase boundaries (9.5s, 47.5s, 59.5s, 68.5s, 69.2s, 80.5s)
 * via overlapping smootherstep stage envelopes while preserving the intentional dramatic Rebirth ignition at 69.2s.
 */
export function evaluateCinematicTimeline(elapsedSec: number): TimelineState {
  const t = Math.max(0, elapsedSec);
  const phase = getPhaseAtTime(t);
  const phaseDuration = Math.max(0.001, phase.endSec - phase.startSec);
  const phaseProgress =
    phase.id === 7
      ? clamp01((t - phase.startSec) / 16)
      : clamp01((t - phase.startSec) / phaseDuration);

  // -------------------------------------------------------------------------
  // 1. CONTINUOUS FORCE WEIGHTS (Zero piecewise jumps across any boundary!)
  // -------------------------------------------------------------------------
  const wDying: ForceWeights = [0.02, 0.44, 0.04, 0.42, 0.0, 0.08, 0.0];
  const awakening = evaluateAwakeningCycle(t);
  const wAlign: ForceWeights = [0.16, 0.14, 0.14, 0.07, 0.13, 0.21, 0.15];
  const wCollapse: ForceWeights = [0.24, 0.04, 0.34, 0.20, 0.04, 0.05, 0.09];
  const wVoid: ForceWeights = [0.08, 0.04, 0.16, 0.50, 0.02, 0.04, 0.16];
  const wRebirth: ForceWeights = [0.19, 0.16, 0.03, 0.02, 0.04, 0.14, 0.42];
  const eternity = evaluateEternityCycle(t);

  // Overlapping C2 smootherstep crossfade envelopes centered around phase boundaries
  const bDyingToAwaken = smootherstep(6.2, 11.4, t);    // Smooth across 9.5s (Zero Solaris jump!)
  const bAwakenToAlign = smootherstep(44.8, 50.2, t);   // Smooth across 47.5s (Zero Genesis drop!)
  const bAlignToCollapse = smootherstep(57.2, 62.4, t); // Smooth across 59.5s
  const bCollapseToVoid = smootherstep(66.2, 68.55, t); // Smooth across 68.5s (Zero Nihil pop!)
  const bVoidToRebirth = smootherstep(69.18, 72.4, t);  // Smooth out of 69.2s rebirth expansion
  const bRebirthToEternity = smootherstep(78.2, 84.2, t); // Smooth across 80.5s (Zero Eternity jump!)

  let forceWeights = blendWeights(wDying, awakening.weights, bDyingToAwaken);
  forceWeights = blendWeights(forceWeights, wAlign, bAwakenToAlign);
  forceWeights = blendWeights(forceWeights, wCollapse, bAlignToCollapse);
  forceWeights = blendWeights(forceWeights, wVoid, bCollapseToVoid);
  forceWeights = blendWeights(forceWeights, wRebirth, bVoidToRebirth);
  forceWeights = blendWeights(forceWeights, eternity.weights, bRebirthToEternity);
  forceWeights = normalizeWeights(forceWeights);

  const dominantForce = findDominantForce(forceWeights);

  // Active metamorphosis state (blends cleanly in Phase 2 Awakening, Phase 1->2 ignition, and Phase 7 Eternity)
  let metamorphosis: MetamorphosisState = {
    active: false,
    fromIndex: dominantForce.index,
    toIndex: dominantForce.index,
    kind: -1,
    progress: 1,
    intensity: 0,
    prevKind: -1,
    prevProgress: 0,
    prevIntensity: 0,
    label: 'EQUILIBRIUM',
  };

  if (t >= 6.2 && t < 11.4) {
    // Dying Universe -> Solaris Ignition (kind 6)
    const p = bDyingToAwaken;
    const inten = Math.sin(p * Math.PI) * 0.85;
    metamorphosis = {
      active: inten > 0.02,
      fromIndex: 6,
      toIndex: 0,
      kind: inten > 0.02 ? 6 : -1,
      progress: p,
      intensity: inten,
      prevKind: -1,
      prevProgress: 0,
      prevIntensity: 0,
      label: inten > 0.02 ? 'VOID → SOLARIS' : 'EQUILIBRIUM',
    };
  } else if (t >= 11.4 && t < 46.8) {
    metamorphosis = awakening.metamorphosis;
  } else if (t >= 46.8 && t < 51.5) {
    // Genesis -> Alignment Convergence (gentle filament bloom)
    const p = smootherstep(46.8, 51.5, t);
    const inten = Math.sin(p * Math.PI) * 0.55;
    metamorphosis = {
      active: inten > 0.02,
      fromIndex: 6,
      toIndex: 5,
      kind: inten > 0.02 ? 5 : -1,
      progress: p,
      intensity: inten,
      prevKind: -1,
      prevProgress: 0,
      prevIntensity: 0,
      label: inten > 0.02 ? 'GENESIS → ALIGNMENT' : 'EQUILIBRIUM',
    };
  } else if (t >= 78.2) {
    const etBlend = bRebirthToEternity;
    metamorphosis = {
      ...eternity.metamorphosis,
      intensity: eternity.metamorphosis.intensity * etBlend,
      active: eternity.metamorphosis.active && etBlend > 0.05,
    };
  }

  // -------------------------------------------------------------------------
  // 2. CONTINUOUS STRUCTURAL ENVELOPES
  // -------------------------------------------------------------------------
  const dyingFragmentation = 1 - smootherstep(1.5, 11.8, t);
  const alignmentFactor =
    smootherstep(45.5, 52.5, t) * (1 - smootherstep(58.5, 63.5, t));

  // Collapse grows smoothly through Phase 4 and holds maximum compression into the brink of silence,
  // releasing smoothly as Rebirth expands out of the singularity
  const collapseFactor =
    smootherstep(58.8, 68.25, t) * (1 - smootherstep(69.18, 70.6, t));

  // Phase 5: Exact 0.7s silence envelope (68.5s -> 69.2s) with smooth micro-ramps (no harsh click)
  const silenceFactor =
    smootherstep(68.22, 68.55, t) * (1 - smootherstep(69.16, 69.36, t));

  // Phase 6: Symmetrical multi-wave rebirth expansion (intentionally dramatic right after 69.2s)
  const rebirthExpansion =
    smootherstep(69.18, 71.8, t) * (1 - 0.35 * smootherstep(79.5, 86.0, t));

  // 2027 3D Sculpture assembly: emerges cleanly after rebirth wave, holds monumental clarity, dissolves in Phase 7
  const glyphIn = smootherstep(70.7, 73.6, t);
  const glyphOut = 1 - smootherstep(79.4, 84.2, t);
  const glyph2027Factor = clamp01(glyphIn * glyphOut);

  const eternityFactor = smootherstep(79.5, 86.0, t);

  // -------------------------------------------------------------------------
  // 3. CONTINUOUS TIME DILATION (Zero abrupt jumps — including Chronos freeze/reverse!)
  // -------------------------------------------------------------------------
  let timeDilation = lerp(0.38, 0.92, smootherstep(0.0, 11.2, t));
  // Smooth Chronos signature inside Phase 2 (briefly slows, reverses smoothly, then accelerates)
  const chronosFreeze = Math.exp(-Math.pow((t - 38.6) / 0.65, 2));
  const chronosReverse = Math.exp(-Math.pow((t - 39.85) / 0.72, 2));
  const chronosAccel = Math.exp(-Math.pow((t - 41.35) / 0.85, 2));
  timeDilation = timeDilation * (1 - 0.85 * chronosFreeze) - 1.95 * chronosReverse + 1.15 * chronosAccel;

  // Phase 4 slow-down -> Phase 5 near-stillness -> Phase 6 dramatic expansion -> Phase 7 calm drift
  const slowDown4 = smootherstep(58.8, 68.1, t) * (1 - smootherstep(69.18, 70.0, t));
  timeDilation = lerp(timeDilation, 0.08, slowDown4);
  timeDilation = lerp(timeDilation, 0.01, silenceFactor);

  const rebirthSurge = Math.exp(-Math.pow((t - 69.85) / 1.1, 2));
  const postRebirthCalm = smootherstep(70.8, 74.5, t);
  timeDilation = lerp(timeDilation, 0.68, postRebirthCalm * (1 - eternityFactor));
  timeDilation = lerp(timeDilation, 0.82, eternityFactor);
  timeDilation += rebirthSurge * 1.15 * (1 - silenceFactor);

  // -------------------------------------------------------------------------
  // 4. CONTINUOUS ENERGY, FIELD INTENSITY, GOLD TINT & BLOOM
  // -------------------------------------------------------------------------
  const baseEnergy =
    lerp(0.18, 0.56, smootherstep(0.0, 11.5, t)) +
    0.22 * smootherstep(11.5, 48.0, t) +
    0.20 * alignmentFactor +
    0.28 * collapseFactor;

  // Nihil subtly deepens negative space; rebirth ignites dramatically right at 69.2s
  const nihilDamp = 1 - 0.34 * forceWeights[3] * (1 - collapseFactor);
  const rebirthFlash =
    smootherstep(69.18, 69.48, t) * Math.exp(-Math.pow(Math.max(0, t - 69.48) / 1.45, 2)) * 0.58;
  const postRebirthBase = lerp(0.86, 0.74 + 0.10 * Math.sin(Math.max(0, t - 80.5) * 0.22), eternityFactor);

  const preSilenceEnergy = baseEnergy * nihilDamp;
  const blendedEnergy = lerp(preSilenceEnergy, postRebirthBase, smootherstep(69.18, 71.5, t));
  const energyLevel = Math.max(
    0.008,
    (blendedEnergy + rebirthFlash) * (1 - silenceFactor * 0.988)
  );

  // Field intensity swells gently during metamorphoses so intermediate curl/fracture choreography breathes
  const fieldIntensity =
    (0.88 + 0.28 * metamorphosis.intensity + 0.22 * alignmentFactor) *
    (1 - 0.55 * glyph2027Factor);

  const goldTint = clamp01(
    forceWeights[0] * 0.95 +
      forceWeights[2] * 0.44 +
      forceWeights[5] * 0.65 +
      forceWeights[6] * 0.72 +
      glyph2027Factor * 0.55 +
      alignmentFactor * 0.35
  );

  const bloomIntensity =
    clamp01(0.30 + energyLevel * 0.50 + rebirthFlash * 0.35) * (1 - silenceFactor * 0.985);

  // -------------------------------------------------------------------------
  // 5. CONTINUOUS CAMERA CHOREOGRAPHY (Zero pops at 68.5s, 69.2s, or 80.5s!)
  // -------------------------------------------------------------------------
  const camera = evaluateCinematicCamera(
    t,
    forceWeights,
    alignmentFactor,
    collapseFactor,
    glyph2027Factor,
    eternityFactor
  );

  return {
    elapsedSec: t,
    normalizedProgress: clamp01(t / CINEMATIC_DURATION_SEC),
    phase,
    phaseProgress,
    dominantForce,
    forceWeights,
    metamorphosis,
    dyingFragmentation,
    alignmentFactor,
    collapseFactor,
    silenceFactor,
    rebirthExpansion,
    glyph2027Factor,
    eternityFactor,
    timeDilation,
    energyLevel,
    fieldIntensity,
    goldTint,
    bloomIntensity,
    cameraPosition: camera.position,
    cameraTarget: camera.target,
    cameraFov: camera.fov,
    cameraRoll: camera.roll,
  };
}

function evaluateCinematicCamera(
  t: number,
  weights: ForceWeights,
  alignmentFactor: number,
  collapseFactor: number,
  glyph2027Factor: number,
  eternityFactor: number
): { position: Vec3Tuple; target: Vec3Tuple; fov: number; roll: number } {
  // Base continuous orbital journey across Phases 1 -> 4
  const orbitAngle = t * 0.14 - 0.55;
  const dyingPullIn = smootherstep(0, 11.0, t);
  const gravApproach = weights[2] * (1 - collapseFactor);
  const lunariaLift = weights[1];
  const chronosAxial = weights[5];

  let radius = lerp(26.2, 19.0, dyingPullIn);
  radius += -gravApproach * 7.2 + lunariaLift * 2.1 - chronosAxial * 1.4;
  radius = lerp(radius, 24.4, alignmentFactor);
  radius = lerp(radius, 12.6, collapseFactor);

  let height = lerp(4.0, 2.1 * Math.sin(t * 0.21), dyingPullIn);
  height += lunariaLift * 3.8 - gravApproach * 1.1 + chronosAxial * 1.2;
  height = lerp(height, 4.2 * Math.sin(t * 0.15), alignmentFactor);
  height = lerp(height, 0.12, collapseFactor);

  const orbitalPos: Vec3Tuple = {
    x: Math.sin(orbitAngle) * radius,
    y: height,
    z: Math.cos(orbitAngle) * radius,
  };

  // Frontal architectural rebirth axis (camera glides onto exact symmetric front axis during Phase 4->5
  // so 00:00:00 Rebirth and monumental 2027 sculpture frame dead-center with majestic parallax)
  const rebirthAxisBlend = smootherstep(63.2, 68.35, t) * (1 - smootherstep(79.4, 85.2, t));
  const rebirthPullBack = smootherstep(69.2, 74.2, t);
  const frontalDist = lerp(12.6, 21.4, rebirthPullBack);
  const frontalDrift = Math.sin((t - 69.2) * 0.16) * 0.09 * rebirthPullBack * (1 - glyph2027Factor * 0.6);
  const frontalPos: Vec3Tuple = {
    x: Math.sin(frontalDrift) * frontalDist,
    y: Math.sin((t - 69.2) * 0.14) * 0.42 * rebirthPullBack * (1 - glyph2027Factor * 0.5),
    z: Math.cos(frontalDrift) * frontalDist,
  };

  // Serene infinite Phase 7 Eternity orbital drift (starts smoothly from the frontal Z axis at t=80.5)
  const et = Math.max(0, t - 79.4);
  const etAngle = et * 0.102;
  const etRadius = 21.4 + Math.sin(et * 0.11) * 2.8;
  const eternityPos: Vec3Tuple = {
    x: Math.sin(etAngle) * etRadius,
    y: Math.sin(et * 0.15) * 3.6,
    z: Math.cos(etAngle) * etRadius,
  };

  let position = lerpVec3(orbitalPos, frontalPos, rebirthAxisBlend);
  position = lerpVec3(position, eternityPos, eternityFactor);

  // Continuous FOV across all phases (breathes wide on 00:00:00 rebirth wave, settles majestically for 2027)
  let fov = lerp(42.5, 46.0, dyingPullIn) + gravApproach * 10.0 - lunariaLift * 3.2;
  fov = lerp(fov, 49.5, alignmentFactor);
  fov = lerp(fov, 39.2, collapseFactor);
  const rebirthFov =
    lerp(40.2, 43.8, rebirthPullBack) +
    Math.exp(-Math.pow((t - 69.75) / 1.45, 2)) * 9.0 * smootherstep(69.18, 69.45, t);
  fov = lerp(fov, rebirthFov, rebirthAxisBlend);
  fov = lerp(fov, 45.0, eternityFactor);

  // Continuous roll
  let roll = Math.sin(t * 0.14) * 0.05 + gravApproach * 0.07;
  roll *= 1 - rebirthAxisBlend;
  roll = lerp(roll, Math.sin(et * 0.08) * 0.03, eternityFactor);

  return {
    position,
    target: {
      x: 0,
      y: collapseFactor * 0.04 * (1 - glyph2027Factor),
      z: 0,
    },
    fov,
    roll,
  };
}

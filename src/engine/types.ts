export type ExperienceMode = 'cinematic' | 'exploration' | 'code';

export type ForceId =
  | 'solaris'
  | 'lunaria'
  | 'gravitas'
  | 'nihil'
  | 'quanta'
  | 'chronos'
  | 'genesis';

export type QualityTier = 'auto' | 'high' | 'balanced' | 'lite';

export type ParticleInteractionMode = 'attract' | 'repel' | 'orbit';

export interface ForceMetadata {
  id: ForceId;
  index: number;
  roman: string;
  name: string;
  epithet: string;
  accentHex: string;
  shaderTag: string;
}

export const CELESTIAL_FORCES: readonly ForceMetadata[] = [
  {
    id: 'solaris',
    index: 0,
    roman: 'I',
    name: 'SOLARIS',
    epithet: 'Birth of Stellar Fire',
    accentHex: '#E8B866',
    shaderTag: 'SOLARIS_CORONA_CURL',
  },
  {
    id: 'lunaria',
    index: 1,
    roman: 'II',
    name: 'LUNARIA',
    epithet: 'Architecture of Silence',
    accentHex: '#DDE3EC',
    shaderTag: 'LUNARIA_KEPLER_LATTICE',
  },
  {
    id: 'gravitas',
    index: 2,
    roman: 'III',
    name: 'GRAVITAS',
    epithet: 'Deformation of Reality',
    accentHex: '#C5A978',
    shaderTag: 'GRAVITAS_METRIC_LENS',
  },
  {
    id: 'nihil',
    index: 3,
    roman: 'IV',
    name: 'NIHIL',
    epithet: 'Absence of Existence',
    accentHex: '#B8BEC9',
    shaderTag: 'NIHIL_VOID_HORIZON',
  },
  {
    id: 'quanta',
    index: 4,
    roman: 'V',
    name: 'QUANTA',
    epithet: 'Uncertainty of Form',
    accentHex: '#C9D2E0',
    shaderTag: 'QUANTA_HARMONIC_WAVE',
  },
  {
    id: 'chronos',
    index: 5,
    roman: 'VI',
    name: 'CHRONOS',
    epithet: 'Machinery of Time',
    accentHex: '#D8B774',
    shaderTag: 'CHRONOS_ASTROLABE_ECHO',
  },
  {
    id: 'genesis',
    index: 6,
    roman: 'VII',
    name: 'GENESIS',
    epithet: 'Beginning of Everything',
    accentHex: '#F3D99E',
    shaderTag: 'GENESIS_SINGULARITY_WEB',
  },
] as const;

export type PhaseId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface PhaseSpec {
  id: PhaseId;
  roman: string;
  title: string;
  startSec: number;
  endSec: number;
}

export const CINEMATIC_DURATION_SEC = 86;

export const CINEMATIC_PHASES: readonly PhaseSpec[] = [
  { id: 1, roman: 'I', title: 'The Dying Universe', startSec: 0, endSec: 9.5 },
  { id: 2, roman: 'II', title: 'Awakening', startSec: 9.5, endSec: 47.5 },
  { id: 3, roman: 'III', title: 'Alignment', startSec: 47.5, endSec: 59.5 },
  { id: 4, roman: 'IV', title: 'The Final Second', startSec: 59.5, endSec: 68.5 },
  { id: 5, roman: 'V', title: 'Absolute Silence', startSec: 68.5, endSec: 69.2 },
  { id: 6, roman: 'VI', title: 'Rebirth', startSec: 69.2, endSec: 80.5 },
  { id: 7, roman: 'VII', title: 'Eternity', startSec: 80.5, endSec: CINEMATIC_DURATION_SEC },
] as const;

export type ForceWeights = [number, number, number, number, number, number, number];

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

/**
 * Identifies the active artistic metamorphosis between two celestial forces:
 * 0: Solaris -> Lunaria (thermal crystallization)
 * 1: Lunaria -> Gravitas (crystalline fracture -> accretion)
 * 2: Gravitas -> Nihil (inward spiral -> event horizon extinction)
 * 3: Nihil -> Quanta (void ripple -> harmonic propagation)
 * 4: Quanta -> Chronos (probability lock -> coaxial clockwork)
 * 5: Chronos -> Genesis (escapement unlock -> outward filament flow)
 * 6: Genesis -> Solaris (orbital convergence -> stellar ignition)
 * -1: Non-adjacent or multi-force synthesis
 */
export type MetamorphosisKind = -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface MetamorphosisState {
  active: boolean;
  fromIndex: number;
  toIndex: number;
  kind: MetamorphosisKind;
  progress: number;      // 0..1 smooth eased progress
  intensity: number;     // 0..1 bell curve peaking mid-transition
  prevKind: MetamorphosisKind;
  prevProgress: number;  // 0..1 frozen progress of interrupted morph fading out
  prevIntensity: number; // 0..1 decaying intensity of interrupted morph (zero-snap continuity)
  label: string;
}

export type MidnightSyncMode = 'off' | 'armed' | 'preview';

export interface RecordingConfig {
  requestedFps: 30 | 60;
  videoBitsPerSecond: number;
  fromBeginning: boolean;
}

export interface RecordingStatus {
  active: boolean;
  supported: boolean;
  requestedFps: 30 | 60;
  achievedFps: number;
  elapsedSec: number;
  hasAudioTrack: boolean;
  width: number;
  height: number;
  mimeType: string;
  error: string | null;
}

export interface TimelineState {
  elapsedSec: number;
  normalizedProgress: number;
  phase: PhaseSpec;
  phaseProgress: number;
  dominantForce: ForceMetadata;
  forceWeights: ForceWeights;
  metamorphosis: MetamorphosisState;
  dyingFragmentation: number;
  alignmentFactor: number;
  collapseFactor: number;
  silenceFactor: number;
  rebirthExpansion: number;
  glyph2027Factor: number;
  eternityFactor: number;
  timeDilation: number;
  energyLevel: number;
  fieldIntensity: number;
  goldTint: number;
  bloomIntensity: number;
  cameraPosition: Vec3Tuple;
  cameraTarget: Vec3Tuple;
  cameraFov: number;
  cameraRoll: number;
}

export interface ExplorationConfig {
  activeForces: ForceId[];
  combineMode: boolean;
  fieldIntensity: number;
  timeScale: number;
  transitionDuration: number;
  seed: number;
  interactionMode: ParticleInteractionMode;
  show2027Sculpture: boolean;
}

export interface SimulationEvent {
  id: number;
  timestampSec: number;
  code: string;
  detail: string;
}

export interface RuntimeTelemetry {
  frame: number;
  elapsedSec: number;
  phaseId: PhaseId;
  phaseRoman: string;
  phaseTitle: string;
  dominantForceId: ForceId;
  dominantForceName: string;
  activeForces: ForceId[];
  metamorphosisKind: MetamorphosisKind;
  metamorphosisLabel: string;
  metamorphosisProgress: number;
  metamorphosisIntensity: number;
  particleCount: number;
  drawCalls: number;
  frameTimeMs: number;
  fps: number;
  seed: number;
  timeScale: number;
  fieldIntensity: number;
  energyLevel: number;
  collapseFactor: number;
  glyph2027Factor: number;
  silenceFactor: number;
  isSoftwareGl: boolean;
  qualityTier: Exclude<QualityTier, 'auto'>;
  audioRms: number;
  frameHistory: number[];
  waveform: number[];
  events: SimulationEvent[];
}

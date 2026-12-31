import { createSeededRng, seededGaussian, seededRange } from '../engine/prng';
import { sampleGlyph2027Particles } from '../engine/glyph2027';

export interface ParticleTargetBuffers {
  solaris: Float32Array;
  lunaria: Float32Array;
  gravitas: Float32Array;
  nihil: Float32Array;
  quanta: Float32Array;
  chronos: Float32Array;
  genesis: Float32Array;
  glyph2027: Float32Array;
  meta: Float32Array; // vec4 per particle: size, phase, radialTier, goldAffinity
}

/**
 * Generates all 8 deterministic 3D mathematical particle configurations for `count` particles.
 * Every celestial force owns a distinct, unmistakable 3D geometric silhouette.
 */
export function buildParticleTargetBuffers(count: number, seed: number): ParticleTargetBuffers {
  const rng = createSeededRng(seed);

  const solaris = new Float32Array(count * 3);
  const lunaria = new Float32Array(count * 3);
  const gravitas = new Float32Array(count * 3);
  const nihil = new Float32Array(count * 3);
  const quanta = new Float32Array(count * 3);
  const chronos = new Float32Array(count * 3);
  const genesis = new Float32Array(count * 3);
  const meta = new Float32Array(count * 4);

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const m = i * 4;
    const u = i / count;

    // Shared particle optical metadata
    const sizeBase = rng() < 0.08 ? seededRange(rng, 2.2, 3.6) : seededRange(rng, 0.85, 2.05);
    meta[m] = sizeBase;
    meta[m + 1] = rng(); // phaseOffset
    meta[m + 2] = u;     // radialTier
    meta[m + 3] = rng(); // goldAffinity

    // ---------------------------------------------------------
    // I. SOLARIS — Stellar corona + magnetic prominence loops + coronal streamers
    // ---------------------------------------------------------
    {
      const branch = rng();
      if (branch < 0.50) {
        // Dense blazing photosphere & corona shell
        const theta = rng() * Math.PI * 2;
        const phi = Math.acos(seededRange(rng, -1, 1));
        const r = 2.4 + Math.pow(rng(), 1.8) * 3.8;
        solaris[o] = r * Math.sin(phi) * Math.cos(theta);
        solaris[o + 1] = r * Math.cos(phi);
        solaris[o + 2] = r * Math.sin(phi) * Math.sin(theta);
      } else if (branch < 0.82) {
        // 8 sweeping magnetic solar prominence arches
        const loopIdx = i % 8;
        const loopAzimuth = (loopIdx / 8) * Math.PI * 2 + seededRange(rng, -0.06, 0.06);
        const loopTilt = (loopIdx % 2 === 0 ? 1 : -1) * 0.52;
        const t = rng() * Math.PI;
        const archR = 3.2 + Math.sin(t) * 4.4;
        const lx = Math.cos(t) * 3.0;
        const ly = Math.sin(t) * archR;
        const lz = seededGaussian(rng) * 0.28;
        // Tilt & rotate into 3D corona
        const ty = ly * Math.cos(loopTilt) - lz * Math.sin(loopTilt);
        const tz = ly * Math.sin(loopTilt) + lz * Math.cos(loopTilt);
        solaris[o] = lx * Math.cos(loopAzimuth) - tz * Math.sin(loopAzimuth);
        solaris[o + 1] = ty;
        solaris[o + 2] = lx * Math.sin(loopAzimuth) + tz * Math.cos(loopAzimuth);
      } else {
        // Equatorial solar wind filaments
        const a = rng() * Math.PI * 2;
        const r = seededRange(rng, 5.2, 11.5);
        solaris[o] = Math.cos(a) * r;
        solaris[o + 1] = seededGaussian(rng) * 0.85;
        solaris[o + 2] = Math.sin(a) * r;
      }
    }

    // ---------------------------------------------------------
    // II. LUNARIA — Crystalline octahedral lattice & delicate Keplerian rings
    // ---------------------------------------------------------
    {
      const branch = rng();
      if (branch < 0.42) {
        // Dual nested octahedral crystalline wireframe edges
        const edges: Array<[number, number, number, number, number, number]> = [
          [0, 1, 0, 1, 0, 0], [0, 1, 0, -1, 0, 0], [0, 1, 0, 0, 0, 1], [0, 1, 0, 0, 0, -1],
          [0, -1, 0, 1, 0, 0], [0, -1, 0, -1, 0, 0], [0, -1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1],
          [1, 0, 0, 0, 0, 1], [0, 0, 1, -1, 0, 0], [-1, 0, 0, 0, 0, -1], [0, 0, -1, 1, 0, 0],
        ];
        const e = edges[i % edges.length];
        const scale = rng() < 0.55 ? 5.6 : 8.4;
        const t = rng();
        const jitter = 0.08;
        lunaria[o] = (e[0] + (e[3] - e[0]) * t) * scale + seededGaussian(rng) * jitter;
        lunaria[o + 1] = (e[1] + (e[4] - e[1]) * t) * scale + seededGaussian(rng) * jitter;
        lunaria[o + 2] = (e[2] + (e[5] - e[2]) * t) * scale + seededGaussian(rng) * jitter;
      } else {
        // 4 razor-fine tilted orbital trajectories
        const ringIdx = i % 4;
        const radii = [4.2, 6.4, 8.8, 11.2];
        const tilts = [0.22, -0.58, 0.92, -0.18];
        const r = radii[ringIdx] + seededGaussian(rng) * 0.09;
        const a = rng() * Math.PI * 2;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const tilt = tilts[ringIdx];
        lunaria[o] = x;
        lunaria[o + 1] = z * Math.sin(tilt) + seededGaussian(rng) * 0.05;
        lunaria[o + 2] = z * Math.cos(tilt);
      }
    }

    // ---------------------------------------------------------
    // III. GRAVITAS — Relativistic accretion spiral, photon ring & polar jets
    // ---------------------------------------------------------
    {
      const branch = rng();
      if (branch < 0.72) {
        // Warped logarithmic spiral accretion disk
        const r = 2.6 + Math.pow(rng(), 1.55) * 10.5;
        const arm = (i % 3) * ((Math.PI * 2) / 3);
        const theta = arm + Math.log(r) * 3.1 + seededGaussian(rng) * 0.42;
        const thickness = (0.14 + (r - 2.6) * 0.065) * seededGaussian(rng);
        // Gravitational funnel curvature near event horizon
        const funnelY = -2.4 / (r * 0.65);
        gravitas[o] = Math.cos(theta) * r;
        gravitas[o + 1] = thickness + funnelY * (rng() < 0.5 ? 1 : -1) * 0.45;
        gravitas[o + 2] = Math.sin(theta) * r;
      } else if (branch < 0.88) {
        // Vertical Einstein gravitational lensing halo ring
        const a = rng() * Math.PI * 2;
        const r = 3.25 + seededGaussian(rng) * 0.14;
        gravitas[o] = Math.cos(a) * r;
        gravitas[o + 1] = Math.sin(a) * r;
        gravitas[o + 2] = seededGaussian(rng) * 0.25;
      } else {
        // Collimated relativistic polar jets
        const sign = rng() < 0.5 ? 1 : -1;
        const h = 2.4 + Math.pow(rng(), 1.3) * 9.5;
        const spread = 0.18 + h * 0.085;
        const a = rng() * Math.PI * 2;
        gravitas[o] = Math.cos(a) * spread * rng();
        gravitas[o + 1] = sign * h;
        gravitas[o + 2] = Math.sin(a) * spread * rng();
      }
    }

    // ---------------------------------------------------------
    // IV. NIHIL — Absolute dark spherical void with luminous white boundary
    // ---------------------------------------------------------
    {
      const branch = rng();
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(seededRange(rng, -1, 1));
      if (branch < 0.52) {
        // Razor-thin event horizon boundary shell (r = 3.48)
        const r = 3.48 + seededGaussian(rng) * 0.045;
        nihil[o] = r * Math.sin(phi) * Math.cos(theta);
        nihil[o + 1] = r * Math.cos(phi);
        nihil[o + 2] = r * Math.sin(phi) * Math.sin(theta);
      } else if (branch < 0.78) {
        // Thin equatorial shadow meridian ring
        const r = 6.2 + seededGaussian(rng) * 0.12;
        nihil[o] = Math.cos(theta) * r;
        nihil[o + 1] = seededGaussian(rng) * 0.06;
        nihil[o + 2] = Math.sin(theta) * r;
      } else {
        // Dissolving fragments retreating into distant negative space
        const r = seededRange(rng, 6.8, 15.0);
        nihil[o] = r * Math.sin(phi) * Math.cos(theta);
        nihil[o + 1] = r * Math.cos(phi);
        nihil[o + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
    }

    // ---------------------------------------------------------
    // V. QUANTA — Spherical harmonic / Chladni interference probability clouds
    // ---------------------------------------------------------
    {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(seededRange(rng, -1, 1));
      const l = 3.0;
      const mFreq = 4.0;
      const harmonic = Math.abs(Math.sin(l * phi) * Math.cos(mFreq * theta));
      const shell = (i % 3) * 2.6 + 3.0;
      const r = shell + harmonic * 3.8 + seededGaussian(rng) * 0.18;
      quanta[o] = r * Math.sin(phi) * Math.cos(theta);
      quanta[o + 1] = r * Math.cos(phi);
      quanta[o + 2] = r * Math.sin(phi) * Math.sin(theta);
    }

    // ---------------------------------------------------------
    // VI. CHRONOS — Multilayered coaxial astronomical clock & vernier spokes
    // ---------------------------------------------------------
    {
      const branch = rng();
      if (branch < 0.68) {
        // 6 precise concentric clockwork rings in XY plane with subtle Z depth layers
        const ring = i % 6;
        const radii = [2.6, 4.1, 5.7, 7.4, 9.2, 10.8];
        const zLayers = [-0.9, 0.5, -0.35, 0.85, -0.65, 0.25];
        const r = radii[ring] + seededGaussian(rng) * 0.06;
        const a = rng() * Math.PI * 2;
        chronos[o] = Math.cos(a) * r;
        chronos[o + 1] = Math.sin(a) * r;
        chronos[o + 2] = zLayers[ring] + seededGaussian(rng) * 0.04;
      } else {
        // 12 radial astronomical hour spokes & escapement markers
        const spoke = i % 12;
        const angle = (spoke / 12) * Math.PI * 2;
        const r = seededRange(rng, 2.2, 10.9);
        chronos[o] = Math.cos(angle) * r + seededGaussian(rng) * 0.04;
        chronos[o + 1] = Math.sin(angle) * r + seededGaussian(rng) * 0.04;
        chronos[o + 2] = seededGaussian(rng) * 0.16;
      }
    }

    // ---------------------------------------------------------
    // VII. GENESIS — Expanding Fibonacci phyllotaxis & cosmic filament architecture
    // ---------------------------------------------------------
    {
      const branch = rng();
      if (branch < 0.65) {
        // 3D golden-spiral cosmic nebula blooming outward from singularity
        const idx = i + 0.5;
        const y = 1 - (idx / count) * 2;
        const radAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * idx;
        const shellR = 3.2 + Math.pow(u, 0.65) * 8.6;
        const filamentWave = 1.0 + 0.22 * Math.sin(theta * 5.0 + y * 6.0);
        genesis[o] = Math.cos(theta) * radAtY * shellR * filamentWave;
        genesis[o + 1] = y * shellR * filamentWave;
        genesis[o + 2] = Math.sin(theta) * radAtY * shellR * filamentWave;
      } else {
        // Grand symmetrical orbital meridian arcs
        const arcIdx = i % 6;
        const a = rng() * Math.PI * 2;
        const r = 7.8 + (arcIdx % 2) * 2.4 + seededGaussian(rng) * 0.12;
        const tiltX = (arcIdx / 6) * Math.PI;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * Math.cos(tiltX);
        const z = Math.sin(a) * r * Math.sin(tiltX);
        genesis[o] = x;
        genesis[o + 1] = y;
        genesis[o + 2] = z;
      }
    }
  }

  const glyph2027 = sampleGlyph2027Particles(count, seed);

  return {
    solaris,
    lunaria,
    gravitas,
    nihil,
    quanta,
    chronos,
    genesis,
    glyph2027,
    meta,
  };
}

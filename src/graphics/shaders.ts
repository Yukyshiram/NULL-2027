import type { ForceId, MetamorphosisKind } from '../engine/types';

export const GLSL_NOISE_LIB = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

vec3 curlNoise(vec3 p) {
  const float e = 0.12;
  float n1 = snoise(vec3(p.x, p.y + e, p.z));
  float n2 = snoise(vec3(p.x, p.y - e, p.z));
  float n3 = snoise(vec3(p.x, p.y, p.z + e));
  float n4 = snoise(vec3(p.x, p.y, p.z - e));
  float n5 = snoise(vec3(p.x + e, p.y, p.z));
  float n6 = snoise(vec3(p.x - e, p.y, p.z));
  float x = (n1 - n2) - (n3 - n4);
  float y = (n3 - n4) - (n5 - n6);
  float z = (n5 - n6) - (n1 - n2);
  return normalize(vec3(x, y, z) + vec3(1e-5));
}

mat2 rot2(float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, -s, s, c);
}
`;

export const PARTICLE_VERTEX_SHADER = /* glsl */ `
precision highp float;

attribute vec3 aPosSolaris;
attribute vec3 aPosLunaria;
attribute vec3 aPosGravitas;
attribute vec3 aPosNihil;
attribute vec3 aPosQuanta;
attribute vec3 aPosChronos;
attribute vec3 aPosGenesis;
attribute vec3 aPos2027;
attribute vec4 aMeta; // x: size, y: phaseOffset, z: radialTier, w: goldAffinity

uniform float uTime;
uniform float uSimTime;
uniform float uW[7];
uniform float uGlyph2027;
uniform float uCollapse;
uniform float uSilence;
uniform float uRebirth;
uniform float uDying;
uniform float uFieldIntensity;
uniform float uEnergy;
uniform float uPixelRatio;
uniform float uTransKind;          // -1 none, 0..6 bespoke metamorphosis signature
uniform float uTransProgress;      // 0..1 smooth eased progress
uniform float uTransIntensity;     // 0..1 bell envelope peaking mid-transition
uniform float uPrevTransKind;      // -1 none, 0..6 interrupted morph decaying smoothly
uniform float uPrevTransProgress;  // 0..1 frozen progress of interrupted morph
uniform float uPrevTransIntensity; // 0..1 decaying intensity (zero-snap interruption)
uniform vec3 uPointerPos;
uniform float uPointerStrength;
uniform float uPointerMode;

varying float vAlpha;
varying float vGold;
varying float vHot;
varying float vSpark;
varying float vVoidRim;

${GLSL_NOISE_LIB}

void applyMorphChannel(
  inout vec3 basePos,
  inout float transGoldMod,
  inout float transAlphaMod,
  inout float transHotMod,
  inout float voidRim,
  float kind,
  float prog,
  float transEnv,
  float phase,
  float tier,
  float activeField
) {
  if (transEnv <= 0.003 || kind < -0.5) return;

  float staggerDelay = fract(tier * 0.65 + phase * 0.35) * 0.44;
  float localP = smoothstep(staggerDelay, staggerDelay + 0.56, prog);
  float localBell = sin(localP * 3.1415926) * transEnv;
  if (localBell <= 0.002) return;

  vec3 radDir = normalize(basePos + vec3(1e-4));
  vec3 tangent = normalize(cross(radDir, vec3(0.0, 1.0, 0.15)) + vec3(1e-4));

  if (kind < 0.5) {
    // 0: SOLARIS -> LUNARIA — Thermal Crystallization
    float unwindAngle = localBell * (1.55 + (1.0 - tier) * 1.1);
    basePos.xz = rot2(unwindAngle) * basePos.xz;
    basePos += tangent * localBell * 1.45 * activeField;
    basePos += radDir * localBell * (0.6 + sin(phase * 12.56) * 0.45);
    transGoldMod -= localP * 0.65 * transEnv;
    transHotMod += localBell * 0.35;
  } else if (kind < 1.5) {
    // 1: LUNARIA -> GRAVITAS — Crystalline Fracture & Gravitational Capture
    vec3 fault = curlNoise(basePos * 0.42 + vec3(phase * 4.0, uSimTime * 0.25, 0.0));
    float shatter = localBell * (1.9 + phase * 1.4) * activeField;
    basePos += (fault * 1.35 + radDir * 0.65) * shatter;
    basePos.xz = rot2(localBell * (2.2 / max(1.2, length(basePos.xz))) * 2.4) * basePos.xz;
    basePos.y *= mix(1.0, 0.62, localBell * 0.7);
    transHotMod += localBell * 0.48;
    transGoldMod += localBell * 0.32;
  } else if (kind < 2.5) {
    // 2: GRAVITAS -> NIHIL — Event Horizon Collapse & Exterior Extinction
    float r = length(basePos);
    float vortex = localBell * (2.6 + 2.8 / max(1.2, r));
    basePos.xz = rot2(vortex) * basePos.xz;
    basePos = mix(basePos, radDir * 3.55, localBell * 0.42);
    float extinction = smoothstep(3.6, 11.5, r) * localBell;
    transAlphaMod *= mix(1.0, 0.24, extinction);
    voidRim = max(voidRim, exp(-abs(r - 3.6) * 1.8) * localBell * 1.15);
    transGoldMod -= localBell * 0.55;
  } else if (kind < 3.5) {
    // 3: NIHIL -> QUANTA — Void Disturbance & Outward Harmonic Propagation
    float r = length(basePos);
    float waveFront = sin(r * 2.4 - prog * 12.56 + phase * 6.2831);
    float harmonicSplit = cos(atan(basePos.z, basePos.x) * 4.0 + uSimTime * 2.2);
    basePos += radDir * (waveFront * 1.35 + harmonicSplit * 0.65) * localBell * activeField;
    basePos.y += sin(r * 1.6 + phase * 9.42) * 0.95 * localBell;
    voidRim = max(voidRim, abs(waveFront) * localBell * 0.65);
    transHotMod += abs(waveFront) * localBell * 0.42;
  } else if (kind < 4.5) {
    // 4: QUANTA -> CHRONOS — Decoherence & Coaxial Ring Alignment
    float rXY = length(basePos.xy);
    float quantR = (floor(rXY / 1.75) + 0.5) * 1.75;
    vec2 dirXY = basePos.xy / max(0.01, rXY);
    basePos.xy = mix(basePos.xy, dirXY * quantR, localBell * 0.68);
    basePos.xy = rot2(localBell * (mod(floor(tier * 6.0), 2.0) < 0.5 ? 1.1 : -1.1)) * basePos.xy;
    basePos.z *= mix(1.0, 0.35, localBell * 0.72);
    transGoldMod += localBell * 0.42;
  } else if (kind < 5.5) {
    // 5: CHRONOS -> GENESIS — Escapement Unlock & Helical Filament Unfurling
    float ribbonTwist = localBell * (1.8 + tier * 2.6);
    basePos.xy = rot2(ribbonTwist) * basePos.xy;
    basePos.yz = rot2(localBell * 0.95 * (phase - 0.5)) * basePos.yz;
    vec3 unfurl = curlNoise(basePos * 0.2 + vec3(0.0, 0.0, uSimTime * 0.35));
    basePos += (radDir * 1.85 + unfurl * 1.25) * localBell * activeField;
    transGoldMod += localBell * 0.58;
    transHotMod += localBell * 0.42;
  } else {
    // 6: GENESIS -> SOLARIS — Orbital Convergence & Stellar Ignition
    float converge = localBell * (2.1 + (1.0 - tier) * 1.6);
    basePos.xz = rot2(converge) * basePos.xz;
    basePos.yz = rot2(localBell * 0.75) * basePos.yz;
    basePos *= mix(1.0, 0.74, localBell * 0.55);
    basePos += curlNoise(basePos * 0.28 + uSimTime * 0.4) * localBell * 1.1;
    transGoldMod += localBell * 0.85;
    transHotMod += localBell * 0.75;
  }
}

void main() {
  float phase = aMeta.y;
  float tier  = aMeta.z;
  float glyphMask = smoothstep(0.0, 1.0, uGlyph2027);
  float activeField = uFieldIntensity * (1.0 - glyphMask * 0.88);
  float transEnv = uTransIntensity * (1.0 - glyphMask);
  float prevTransEnv = uPrevTransIntensity * (1.0 - glyphMask);

  // 1. Spatially staggered local transition wave so particles transform progressively
  float staggerDelay = fract(tier * 0.65 + phase * 0.35) * 0.44;
  float localP = smoothstep(staggerDelay, staggerDelay + 0.56, uTransProgress);
  float localBell = sin(localP * 3.1415926) * transEnv;

  float w0 = uW[0];
  float w1 = uW[1];
  float w2 = uW[2];
  float w3 = uW[3];
  float w4 = uW[4];
  float w5 = uW[5];
  float w6 = uW[6];

  if (transEnv > 0.005 && uTransKind >= -0.5) {
    float shift = (localP - uTransProgress) * transEnv * 0.65;
    if (uTransKind < 0.5) {
      float m = clamp(w1 + shift, 0.0, w0 + w1);
      w0 = (w0 + w1) - m; w1 = m;
    } else if (uTransKind < 1.5) {
      float m = clamp(w2 + shift, 0.0, w1 + w2);
      w1 = (w1 + w2) - m; w2 = m;
    } else if (uTransKind < 2.5) {
      float m = clamp(w3 + shift, 0.0, w2 + w3);
      w2 = (w2 + w3) - m; w3 = m;
    } else if (uTransKind < 3.5) {
      float m = clamp(w4 + shift, 0.0, w3 + w4);
      w3 = (w3 + w4) - m; w4 = m;
    } else if (uTransKind < 4.5) {
      float m = clamp(w5 + shift, 0.0, w4 + w5);
      w4 = (w4 + w5) - m; w5 = m;
    } else if (uTransKind < 5.5) {
      float m = clamp(w6 + shift, 0.0, w5 + w6);
      w5 = (w5 + w6) - m; w6 = m;
    } else {
      float m = clamp(w0 + shift, 0.0, w6 + w0);
      w6 = (w6 + w0) - m; w0 = m;
    }
  }

  vec3 basePos =
      aPosSolaris  * w0 +
      aPosLunaria  * w1 +
      aPosGravitas * w2 +
      aPosNihil    * w3 +
      aPosQuanta   * w4 +
      aPosChronos  * w5 +
      aPosGenesis  * w6;

  // 2. Per-force procedural real-time kinematics (curlNoise strictly gated for GPU efficiency)
  if (w0 > 0.012) {
    vec3 cn = curlNoise(basePos * 0.24 + vec3(uSimTime * 0.32, -uSimTime * 0.19, phase));
    float flare = sin(uSimTime * 1.6 + phase * 6.2831) * 0.5 + 0.5;
    basePos += cn * (0.85 + flare * 0.95) * w0 * activeField;
    basePos.xz = rot2(uSimTime * (0.28 - tier * 0.12) * w0) * basePos.xz;
  }

  if (w1 > 0.008) {
    float ang = uSimTime * (0.14 + (1.0 - tier) * 0.18) * w1;
    basePos.xz = rot2(ang) * basePos.xz;
    basePos.y += sin(uSimTime * 0.7 + phase * 12.56) * 0.16 * w1 * activeField;
  }

  if (w2 > 0.008) {
    float r = max(0.9, length(basePos.xz));
    float omega = (2.6 / pow(r, 0.72)) * uSimTime * w2;
    basePos.xz = rot2(omega) * basePos.xz;
    float lensLift = exp(-r * 0.28) * sin(atan(basePos.z, basePos.x) * 2.0 + uSimTime) * 1.35;
    basePos.y += lensLift * w2 * activeField;
  }

  float voidRim = 0.0;
  if (w3 > 0.012) {
    float r = length(basePos);
    float horizon = 3.45;
    float edgeBand = exp(-abs(r - horizon) * 2.8);
    voidRim = edgeBand * w3;
    if (r < horizon) {
      basePos = normalize(basePos + vec3(0.001)) * mix(r, horizon + 0.08, w3);
    }
    vec3 drift = curlNoise(basePos * 0.18 + vec3(0.0, uSimTime * 0.14, 0.0));
    basePos += drift * (1.0 - edgeBand) * 0.9 * w3 * activeField;
  }

  if (w4 > 0.008) {
    float stateFlip = smoothstep(-0.2, 0.2, sin(uSimTime * 1.15 + floor(phase * 5.0)));
    float wave = sin(basePos.x * 0.95 + uSimTime * 1.8) *
                 cos(basePos.y * 0.95 - uSimTime * 1.4) *
                 sin(basePos.z * 0.95 + uSimTime * 1.2);
    vec3 harmonicShift = normalize(basePos + vec3(1e-4)) * (wave * 1.45 + (stateFlip - 0.5) * 0.9);
    basePos += harmonicShift * w4 * activeField;
  }

  if (w5 > 0.008) {
    float ringBand = floor(tier * 6.0);
    float dir = mod(ringBand, 2.0) < 0.5 ? 1.0 : -1.0;
    float stepped = uSimTime * 0.55 + sin(uSimTime * 3.14159) * 0.08;
    basePos.xy = rot2(stepped * dir * (0.35 + ringBand * 0.11) * w5) * basePos.xy;
  }

  if (w6 > 0.012) {
    float breath = 1.0 + sin(uSimTime * 0.75 - tier * 3.2) * 0.12 * activeField;
    basePos *= mix(1.0, breath, w6);
    vec3 genCurl = curlNoise(basePos * 0.22 + vec3(uSimTime * 0.16));
    basePos += genCurl * 0.48 * w6 * activeField;
  }

  // 3. DUAL-CHANNEL BESPOKE METAMORPHOSIS CHOREOGRAPHY (zero-snap on mid-flight interruption)
  float transGoldMod = 0.0;
  float transAlphaMod = 1.0;
  float transHotMod = 0.0;

  if (prevTransEnv > 0.004 && uPrevTransKind >= -0.5) {
    applyMorphChannel(
      basePos, transGoldMod, transAlphaMod, transHotMod, voidRim,
      uPrevTransKind, uPrevTransProgress, prevTransEnv, phase, tier, activeField
    );
  }
  if (transEnv > 0.004 && uTransKind >= -0.5) {
    applyMorphChannel(
      basePos, transGoldMod, transAlphaMod, transHotMod, voidRim,
      uTransKind, uTransProgress, transEnv, phase, tier, activeField
    );
  }

  // 4. Phase 1 Dying Universe fragmentation
  if (uDying > 0.004) {
    vec3 frag = curlNoise(basePos * 0.15 + phase * 3.0);
    basePos += frag * uDying * 2.6;
    basePos *= mix(1.0, 1.20, uDying);
  }

  // 5. Phase 4 Collapse into blinding central singularity
  if (uCollapse > 0.001) {
    float cPow = pow(uCollapse, 1.65);
    float swirl = cPow * (4.8 + phase * 4.5);
    basePos.xz = rot2(swirl) * basePos.xz;
    basePos.xy = rot2(swirl * 0.42) * basePos.xy;
    basePos *= mix(1.0, 0.018, cPow);
  }

  // 6. Phase 6 Rebirth & 3D "2027" Monumental Morph (continuous smoothstep silence gating)
  vec3 pos2027 = aPos2027;
  pos2027.z += sin(uTime * 1.4 + phase * 18.84) * 0.08;
  pos2027.y += cos(uTime * 0.9 + phase * 12.56) * 0.03;

  float waveExpand = mix(0.05, 1.0, smoothstep(0.0, 1.0, max(uRebirth, 1.0 - uSilence)));
  vec3 pos = mix(basePos, pos2027, glyphMask);

  float lockSwirl = glyphMask * (1.0 - glyphMask) * 4.0;
  pos.xz = rot2(lockSwirl * (0.6 + phase * 0.8)) * pos.xz;
  pos *= mix(1.0, waveExpand, smoothstep(0.0, 0.14, uSilence));

  // 7. Interactive 3D Pointer Field
  if (abs(uPointerStrength) > 0.001) {
    vec3 toPtr = uPointerPos - pos;
    float d = length(toPtr);
    float falloff = exp(-d * 0.24) * abs(uPointerStrength);
    vec3 dir = toPtr / max(0.25, d);
    if (uPointerMode < 0.5) {
      pos += dir * falloff * 2.4;
    } else if (uPointerMode < 1.5) {
      pos -= dir * falloff * 2.8;
    } else {
      vec3 tang = normalize(cross(dir, vec3(0.0, 1.0, 0.25)) + vec3(0.001));
      pos += (tang * 2.2 + dir * 0.45) * falloff;
    }
  }

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  float dist = max(1.0, -mvPosition.z);

  float morphEnergy = max(localBell, prevTransEnv * 0.6);
  float sizeScale = aMeta.x * (0.68 + uCollapse * 0.45 + glyphMask * 0.14 + voidRim * 0.32 + morphEnergy * 0.22);
  gl_PointSize = clamp((sizeScale * 84.0 * uPixelRatio) / dist, 1.0, 11.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthFade = smoothstep(54.0, 7.0, dist);
  float twinkle = 0.72 + 0.28 * sin(uTime * 2.3 + phase * 31.4159);

  float solarGold = w0 * 0.95 + w5 * 0.52 + w6 * 0.62 + w2 * 0.35;
  vGold = clamp(solarGold * (0.45 + 0.55 * aMeta.w) + glyphMask * (0.42 + 0.48 * aMeta.w) + transGoldMod, 0.0, 1.0);
  vHot = clamp(w0 * 0.72 + uCollapse * 0.95 + glyphMask * 0.52 + voidRim * 0.78 + transHotMod, 0.0, 1.0);
  vSpark = twinkle * step(0.84, aMeta.w);
  vVoidRim = voidRim;

  float baseAlpha = (0.24 + 0.36 * uEnergy) * depthFade * twinkle * transAlphaMod;
  baseAlpha *= mix(1.0, 0.22 + voidRim * 1.35, w3 * (1.0 - glyphMask));
  baseAlpha = mix(baseAlpha, 0.56 * depthFade * (0.78 + 0.22 * twinkle), glyphMask);
  baseAlpha *= (1.0 - uSilence * 0.992);

  vAlpha = clamp(baseAlpha, 0.0, 0.92);
}
`;

export const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying float vAlpha;
varying float vGold;
varying float vHot;
varying float vSpark;
varying float vVoidRim;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float d = length(uv);
  if (d > 0.5) discard;

  float core = exp(-d * d * 48.0);
  float halo = exp(-d * d * 11.5) * 0.30;
  float crossSpike = exp(-abs(uv.x) * 34.0) * exp(-abs(uv.y) * 6.5)
                   + exp(-abs(uv.y) * 34.0) * exp(-abs(uv.x) * 6.5);
  float shape = core + halo + crossSpike * vSpark * 0.24;

  vec3 silverWhite = vec3(0.84, 0.88, 0.95);
  vec3 warmGold    = vec3(0.92, 0.72, 0.38);
  vec3 hotCore     = vec3(1.0, 0.96, 0.88);
  vec3 pureWhite   = vec3(1.0, 1.0, 1.0);

  vec3 col = mix(silverWhite, warmGold, vGold);
  col = mix(col, hotCore, core * (0.48 + 0.42 * vHot));
  col = mix(col, pureWhite, clamp(vVoidRim * 0.85, 0.0, 1.0));

  float alpha = clamp(shape * vAlpha, 0.0, 0.95);
  if (alpha < 0.004) discard;

  gl_FragColor = vec4(col * (0.88 + core * 0.58), alpha);
}
`;

export const CORE_VERTEX_SHADER = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uTurbulence;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

${GLSL_NOISE_LIB}

void main() {
  vLocalPos = position;
  float n = snoise(position * 1.65 + vec3(uTime * 0.45, -uTime * 0.3, uTime * 0.22));
  vec3 displaced = position + normal * n * 0.065 * uTurbulence;
  vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = worldPos.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const CORE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uSolaris;
uniform float uNihil;
uniform float uGravitas;
uniform float uCollapse;
uniform float uSilence;
uniform float uEnergy;
uniform float uOpacity;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

${GLSL_NOISE_LIB}

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float ndv = clamp(dot(normalize(vNormal), viewDir), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.8);
  float sharpRim = pow(1.0 - ndv, 6.5);

  float n1 = snoise(vLocalPos * 2.2 + vec3(uTime * 0.38, -uTime * 0.22, 0.0));
  float n2 = snoise(vLocalPos * 5.2 - vec3(0.0, uTime * 0.55, uTime * 0.34));
  float n3 = snoise(vLocalPos * 10.5 + vec3(uTime * 0.7, 0.0, -uTime * 0.4));
  float ridge = 1.0 - abs(n2);
  float plasma = clamp((n1 * 0.5 + ridge * 0.35 + n3 * 0.15) * 0.55 + 0.45, 0.0, 1.0);

  vec3 sunspot = vec3(0.18, 0.09, 0.03);
  vec3 ember   = vec3(0.76, 0.42, 0.11);
  vec3 gold    = vec3(1.0, 0.82, 0.42);
  vec3 white   = vec3(1.0, 0.98, 0.92);

  vec3 solarColor = mix(sunspot, ember, smoothstep(0.18, 0.52, plasma));
  solarColor = mix(solarColor, gold, smoothstep(0.46, 0.82, plasma));
  solarColor = mix(solarColor, white, pow(plasma, 3.2) * 0.95 + fresnel * 1.15);

  float darkCoreMask = clamp(uNihil * 1.15 + uGravitas * 0.88, 0.0, 1.0);
  vec3 voidColor = vec3(0.004, 0.004, 0.006) + vec3(0.96, 0.97, 1.0) * sharpRim * (1.8 + uNihil * 1.1);
  voidColor += vec3(0.92, 0.76, 0.46) * pow(1.0 - ndv, 4.6) * uGravitas * 1.35;

  vec3 silverCore = vec3(0.06, 0.07, 0.09) + vec3(0.86, 0.90, 0.97) * fresnel * 1.4;

  vec3 base = mix(silverCore, solarColor, clamp(uSolaris * 1.15 + uCollapse * 0.9, 0.0, 1.0));
  vec3 finalColor = mix(base, voidColor, darkCoreMask * (1.0 - uCollapse * 0.85));

  finalColor = mix(finalColor, white * 2.2, pow(uCollapse, 2.2));
  finalColor *= (0.34 + uEnergy * 0.92) * (1.0 - uSilence * 0.995);

  float alpha = clamp(mix(0.94, 1.0, darkCoreMask) * uOpacity * (1.0 - uSilence * 0.99), 0.0, 1.0);
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(finalColor, alpha);
}
`;

export const ACCRETION_VERTEX_SHADER = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vPos;
void main() {
  vUv = uv;
  vPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const ACCRETION_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uOpacity;
uniform float uGold;
uniform float uSilence;
varying vec2 vUv;
varying vec3 vPos;

${GLSL_NOISE_LIB}

void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  if (r < 0.24 || r > 1.0) discard;

  float angle = atan(p.y, p.x);
  float spiral = angle + 4.8 / max(0.25, r) - uTime * 0.72;
  float n = snoise(vec3(cos(spiral) * r * 3.0, sin(spiral) * r * 3.0, uTime * 0.22));
  float streaks = smoothstep(-0.25, 0.75, n);

  float ringBands = smoothstep(0.92, 1.0, sin(r * 58.0)) * 0.35;
  float innerRim = exp(-abs(r - 0.28) * 24.0) * 1.4;
  float radialFade = smoothstep(0.24, 0.34, r) * smoothstep(1.0, 0.42, r);
  float doppler = 0.75 + 0.38 * cos(angle - 0.8);

  vec3 silver = vec3(0.84, 0.88, 0.94);
  vec3 gold   = vec3(0.93, 0.74, 0.40);
  vec3 col = mix(silver, gold, uGold * (0.5 + 0.5 * radialFade));
  col += vec3(1.0, 0.96, 0.88) * innerRim * 0.85;

  float alpha = (streaks * 0.55 + ringBands + innerRim * 0.7) * radialFade * doppler * uOpacity * (1.0 - uSilence);
  if (alpha < 0.004) discard;

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
}
`;

export const FILAMENT_VERTEX_SHADER = /* glsl */ `
precision highp float;
attribute float aLineProgress;
varying float vProgress;
void main() {
  vProgress = aLineProgress;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const FILAMENT_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uOpacity;
uniform float uGold;
uniform float uSilence;
varying float vProgress;

void main() {
  float pulseA = exp(-pow(fract(vProgress - uTime * 0.38) - 0.5, 2.0) * 42.0);
  float pulseB = exp(-pow(fract(vProgress + uTime * 0.24) - 0.5, 2.0) * 28.0);
  float endFade = sin(vProgress * 3.1415926);

  vec3 silver = vec3(0.78, 0.82, 0.90);
  vec3 gold   = vec3(0.95, 0.78, 0.45);
  vec3 col = mix(silver, gold, uGold) * (0.45 + pulseA * 1.45 + pulseB * 0.75);

  float alpha = (0.14 + pulseA * 0.72 + pulseB * 0.32) * endFade * uOpacity * (1.0 - uSilence);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
}
`;

export const TRAIL_VERTEX_SHADER = /* glsl */ `
precision highp float;
attribute float aTrailFade; // 1.0 at head, 0.0 at tail
attribute float aTrailGold;
varying float vFade;
varying float vGold;
void main() {
  vFade = aTrailFade;
  vGold = aTrailGold;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const TRAIL_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
uniform float uOpacity;
uniform float uGold;
uniform float uSilence;
varying float vFade;
varying float vGold;

void main() {
  vec3 silver = vec3(0.84, 0.88, 0.96);
  vec3 gold   = vec3(0.96, 0.79, 0.46);
  vec3 col = mix(silver, gold, clamp(uGold * 0.65 + vGold * 0.45, 0.0, 1.0));
  float alpha = pow(vFade, 1.8) * uOpacity * (1.0 - uSilence);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col * (0.85 + vFade * 0.65), clamp(alpha, 0.0, 0.9));
}
`;

export const FORCE_SHADER_EXCERPTS: Record<ForceId, { filename: string; code: string }> = {
  solaris: {
    filename: 'solaris_corona.glsl',
    code: `// I. SOLARIS — 3D curl plasma field
vec3 cn = curlNoise(basePos * 0.24
  + vec3(uSimTime * 0.32, -uSimTime * 0.19, ph));
float flare = 0.5 + 0.5 * sin(uSimTime * 1.6);
basePos += cn * (0.85 + flare * 0.95) * w0;`,
  },
  lunaria: {
    filename: 'lunaria_kepler.glsl',
    code: `// II. LUNARIA — Keplerian orbital shells
float ang = uSimTime * (0.14 + (1.0 - tier) * 0.18);
basePos.xz = rot2(ang * w1) * basePos.xz;
basePos.y += sin(uSimTime * 0.7 + ph * 12.56) * 0.16;`,
  },
  gravitas: {
    filename: 'gravitas_metric.glsl',
    code: `// III. GRAVITAS — Relativistic metric warp
float r = max(0.9, length(basePos.xz));
float omega = (2.6 / pow(r, 0.72)) * uSimTime;
basePos.xz = rot2(omega * w2) * basePos.xz;
basePos.y += exp(-r * 0.28) * 1.35 * w2;`,
  },
  nihil: {
    filename: 'nihil_horizon.glsl',
    code: `// IV. NIHIL — Event horizon boundary
float r = length(basePos);
float edge = exp(-abs(r - 3.45) * 2.8);
if (r < 3.45) {
  basePos = normalize(basePos) * mix(r, 3.53, w3);
}`,
  },
  quanta: {
    filename: 'quanta_harmonic.glsl',
    code: `// V. QUANTA — Harmonic interference wave
float wave = sin(basePos.x * 0.95 + uSimTime * 1.8)
           * cos(basePos.y * 0.95 - uSimTime * 1.4)
           * sin(basePos.z * 0.95 + uSimTime * 1.2);
basePos += normalize(basePos) * wave * 1.45 * w4;`,
  },
  chronos: {
    filename: 'chronos_astrolabe.glsl',
    code: `// VI. CHRONOS — Coaxial escapement rings
float band = floor(tier * 6.0);
float dir = mod(band, 2.0) < 0.5 ? 1.0 : -1.0;
float stepT = uSimTime * 0.55 + sin(uSimTime * 3.14) * 0.08;
basePos.xy = rot2(stepT * dir * w5) * basePos.xy;`,
  },
  genesis: {
    filename: 'genesis_singularity.glsl',
    code: `// VII. GENESIS — Expansion & 2027 morph
float breath = 1.0 + sin(uSimTime * 0.75 - tier * 3.2) * 0.12;
basePos *= mix(1.0, breath, w6);
vec3 pos = mix(basePos, aPos2027,
  smoothstep(0.0, 1.0, uGlyph2027));`,
  },
};

export const METAMORPHOSIS_SHADER_EXCERPTS: Record<
  Exclude<MetamorphosisKind, -1>,
  { filename: string; code: string }
> = {
  0: {
    filename: 'morph_thermal_crystal.glsl',
    code: `// MORPH I→II — Solar cooling & crystal unwind
float unwind = localBell * (1.55 + (1.0 - tier) * 1.1);
basePos.xz = rot2(unwind) * basePos.xz;
basePos += tangent * localBell * 1.45;
vGold = clamp(vGold - localP * 0.65 * transEnv, 0., 1.);`,
  },
  1: {
    filename: 'morph_crystal_fracture.glsl',
    code: `// MORPH II→III — Lattice fracture into accretion
vec3 fault = curlNoise(basePos * 0.42 + ph * 4.0);
basePos += (fault * 1.35 + radDir * 0.65) * shatter;
basePos.xz = rot2(localBell * 2.4 / r) * basePos.xz;
basePos.y *= mix(1.0, 0.62, localBell * 0.7);`,
  },
  2: {
    filename: 'morph_horizon_collapse.glsl',
    code: `// MORPH III→IV — Inward spiral & light extinction
float vortex = localBell * (2.6 + 2.8 / max(1.2, r));
basePos.xz = rot2(vortex) * basePos.xz;
basePos = mix(basePos, radDir * 3.55, localBell * 0.42);
vAlpha *= mix(1.0, 0.24, smoothstep(3.6, 11.5, r));`,
  },
  3: {
    filename: 'morph_void_harmonics.glsl',
    code: `// MORPH IV→V — Void ripple & harmonic bloom
float wave = sin(r * 2.4 - uTransProgress * 12.56);
float split = cos(atan(basePos.z, basePos.x) * 4.0);
basePos += radDir * (wave * 1.35 + split * 0.65) * localBell;`,
  },
  4: {
    filename: 'morph_decoherence_lock.glsl',
    code: `// MORPH V→VI — Quantum collapse to astral rings
float quantR = (floor(rXY / 1.75) + 0.5) * 1.75;
basePos.xy = mix(basePos.xy, dirXY * quantR, localBell * 0.68);
basePos.z *= mix(1.0, 0.35, localBell * 0.72);`,
  },
  5: {
    filename: 'morph_escapement_unfurl.glsl',
    code: `// MORPH VI→VII — Escapement unlock & ribbon shear
float twist = localBell * (1.8 + tier * 2.6);
basePos.xy = rot2(twist) * basePos.xy;
basePos += (radDir * 1.85 + unfurl * 1.25) * localBell;`,
  },
  6: {
    filename: 'morph_orbital_ignition.glsl',
    code: `// MORPH VII→I — Orbital convergence & core ignition
float conv = localBell * (2.1 + (1.0 - tier) * 1.6);
basePos.xz = rot2(conv) * basePos.xz;
basePos *= mix(1.0, 0.74, localBell * 0.55);`,
  },
};

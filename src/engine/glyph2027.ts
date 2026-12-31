import { createSeededRng, seededRange } from './prng';

export interface Segment3D {
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
}

export interface Glyph2027GeometryData {
  segments: Segment3D[];
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  };
}

interface Polyline2D {
  points: Array<[number, number]>;
}

/**
 * Architectural geometric vector strokes for the numerals "2 0 2 7".
 * Designed with refined celestial-observatory proportions (monoline + subtle faceted curves)
 * so the 3D particle cloud and luminous wireframe core read unmistakably in WebGL space.
 */
function buildDigitPolylines(): Polyline2D[] {
  const polylines: Polyline2D[] = [];

  const arc = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    startRad: number,
    endRad: number,
    steps: number
  ): Array<[number, number]> => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const a = startRad + ((endRad - startRad) * i) / steps;
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    return pts;
  };

  const addTwo = (ox: number) => {
    const topArc = arc(ox, 1.12, 1.18, 1.18, Math.PI * 0.92, -Math.PI * 0.14, 18);
    const diag: Array<[number, number]> = [
      topArc[topArc.length - 1],
      [ox - 1.22, -2.25],
      [ox + 1.28, -2.25],
    ];
    polylines.push({ points: topArc });
    polylines.push({ points: diag });
    // Subtle architectural serif finial on baseline
    polylines.push({
      points: [
        [ox + 1.28, -2.25],
        [ox + 1.28, -1.92],
      ],
    });
  };

  const addZero = (ox: number) => {
    // Refined vertical astronomical ellipse with an inner hairline meridian
    const outer = arc(ox, 0.0, 1.28, 2.28, 0, Math.PI * 2, 36);
    polylines.push({ points: outer });
    // Subtle diagonal celestial slash / core echo inside 0
    polylines.push({
      points: [
        [ox - 0.56, -0.88],
        [ox + 0.56, 0.88],
      ],
    });
  };

  const addSeven = (ox: number) => {
    polylines.push({
      points: [
        [ox - 1.26, 2.26],
        [ox + 1.26, 2.26],
        [ox - 0.42, -2.28],
      ],
    });
    // Minimal architectural crossbar accent
    polylines.push({
      points: [
        [ox - 0.28, 0.12],
        [ox + 0.72, 0.12],
      ],
    });
  };

  // Horizontal layout centered around X = 0 (total width ~12.4 units)
  addTwo(-4.95);
  addZero(-1.65);
  addTwo(1.65);
  addSeven(4.95);

  return polylines;
}

/**
 * Produces 3D structural line segments for the luminous spine of the 2027 sculpture.
 */
export function buildGlyph2027Structure(): Glyph2027GeometryData {
  const polylines = buildDigitPolylines();
  const segments: Segment3D[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const poly of polylines) {
    for (let i = 0; i < poly.points.length - 1; i++) {
      const [x1, y1] = poly.points[i];
      const [x2, y2] = poly.points[i + 1];
      minX = Math.min(minX, x1, x2);
      maxX = Math.max(maxX, x1, x2);
      minY = Math.min(minY, y1, y2);
      maxY = Math.max(maxY, y1, y2);
      // Front & rear architectural relief planes for genuine 3D parallax
      segments.push({ x1, y1, z1: 0.24, x2, y2, z2: 0.24 });
      segments.push({ x1, y1, z1: -0.24, x2, y2, z2: -0.24 });
    }
  }

  // Subtle horizontal astronomical meridian rails framing 2027
  segments.push({ x1: -7.4, y1: 3.15, z1: 0, x2: 7.4, y2: 3.15, z2: 0 });
  segments.push({ x1: -7.4, y1: -3.15, z1: 0, x2: 7.4, y2: -3.15, z2: 0 });

  return {
    segments,
    bounds: { minX, maxX, minY, maxY },
  };
}

/**
 * Samples `count` volumetric 3D particle target coordinates forming "2027" plus
 * concentric ceremonial orbital dust halos so the entire particle universe participates.
 */
export function sampleGlyph2027Particles(count: number, seed: number): Float32Array {
  const rng = createSeededRng(seed ^ 0x2027);
  const polylines = buildDigitPolylines();

  interface WeightedSeg {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    cumLen: number;
  }

  const weighted: WeightedSeg[] = [];
  let totalLen = 0;

  for (const poly of polylines) {
    for (let i = 0; i < poly.points.length - 1; i++) {
      const [x1, y1] = poly.points[i];
      const [x2, y2] = poly.points[i + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len > 1e-4) {
        totalLen += len;
        weighted.push({ x1, y1, x2, y2, cumLen: totalLen });
      }
    }
  }

  const out = new Float32Array(count * 3);
  const glyphCount = Math.floor(count * 0.72);

  for (let i = 0; i < count; i++) {
    const o = i * 3;
    if (i < glyphCount) {
      // Sample uniformly by arc length along the 2027 strokes
      const target = rng() * totalLen;
      let lo = 0;
      let hi = weighted.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (weighted[mid].cumLen < target) lo = mid + 1;
        else hi = mid;
      }
      const seg = weighted[lo];
      const u = rng();
      const bx = seg.x1 + (seg.x2 - seg.x1) * u;
      const by = seg.y1 + (seg.y2 - seg.y1) * u;

      // Sculptural beveled cross-section so digits have crisp architectural precision + 3D depth
      const spreadXY = rng() < 0.84 ? seededRange(rng, -0.075, 0.075) : seededRange(rng, -0.16, 0.16);
      const spreadY = rng() < 0.84 ? seededRange(rng, -0.075, 0.075) : seededRange(rng, -0.16, 0.16);
      const depthZ = seededRange(rng, -0.44, 0.44);

      out[o] = bx + spreadXY;
      out[o + 1] = by + spreadY;
      out[o + 2] = depthZ;
    } else {
      // Remaining 28% form an architectural celestial astrolabe halo encircling 2027
      const tier = (i - glyphCount) % 3;
      const angle = rng() * Math.PI * 2;
      if (tier === 0) {
        const r = 8.4 + seededRange(rng, -0.22, 0.22);
        out[o] = Math.cos(angle) * r;
        out[o + 1] = Math.sin(angle) * r * 0.76;
        out[o + 2] = seededRange(rng, -0.35, 0.35);
      } else if (tier === 1) {
        const r = 10.6 + seededRange(rng, -0.6, 0.6);
        out[o] = Math.cos(angle) * r;
        out[o + 1] = Math.sin(angle) * r * 0.34;
        out[o + 2] = Math.sin(angle * 2) * 2.4 + seededRange(rng, -0.4, 0.4);
      } else {
        // Distant deep-field stars framing the sculpture
        const r = seededRange(rng, 11.5, 22.0);
        const phi = Math.acos(seededRange(rng, -1, 1));
        out[o] = r * Math.sin(phi) * Math.cos(angle);
        out[o + 1] = r * Math.cos(phi);
        out[o + 2] = r * Math.sin(phi) * Math.sin(angle) - 3.0;
      }
    }
  }

  return out;
}

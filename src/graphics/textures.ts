import * as THREE from 'three';

/**
 * Generates an intricate procedural astrolabe degree & mathematical symbol ring texture
 * mapped onto concentric orbital rings. Zero external image dependencies.
 */
export function createAstrolabeRingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Fine concentric engraved orbital hairlines
  const radii = [486, 468, 434, 428, 396, 368];
  radii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle =
      idx % 2 === 0 ? 'rgba(234, 236, 239, 0.55)' : 'rgba(212, 175, 106, 0.38)';
    ctx.lineWidth = idx === 0 || idx === 3 ? 2 : 1;
    ctx.stroke();
  });

  // 360 degree precision vernier ticks
  for (let deg = 0; deg < 360; deg++) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMed = deg % 10 === 0;
    const isMinor = deg % 2 === 0;
    if (!isMinor) continue;

    const rOuter = 484;
    const rInner = isMajor ? 440 : isMed ? 454 : 470;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.strokeStyle = isMajor
      ? 'rgba(242, 213, 155, 0.92)'
      : isMed
      ? 'rgba(234, 236, 239, 0.65)'
      : 'rgba(234, 236, 239, 0.28)';
    ctx.lineWidth = isMajor ? 2.4 : isMed ? 1.4 : 0.85;
    ctx.stroke();
  }

  // Ancient mathematical & astronomical symbols placed along orbital stations
  const glyphs = [
    'Φ', '00°', 'Ω', '30°', 'Σ', '60°', 'Δ', '90°',
    'π', '120°', '∞', '150°', '∇', '180°', 'Θ', '210°',
    'Λ', '240°', 'Ψ', '270°', 'Ξ', '300°', '⊗', '330°',
  ];

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < glyphs.length; i++) {
    const angle = (i / glyphs.length) * Math.PI * 2;
    const r = 412;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    ctx.rotate(angle + Math.PI / 2);
    const isSymbol = i % 2 === 0;
    ctx.font = isSymbol
      ? '400 22px "Cormorant Garamond", Georgia, serif'
      : '300 13px "JetBrains Mono", monospace';
    ctx.fillStyle = isSymbol
      ? 'rgba(242, 213, 155, 0.88)'
      : 'rgba(234, 236, 239, 0.68)';
    ctx.fillText(glyphs[i], 0, 0);
    ctx.restore();
  }

  // Subtle geometric chord triangles along inner band
  ctx.strokeStyle = 'rgba(234, 236, 239, 0.14)';
  ctx.lineWidth = 1;
  for (let k = 0; k < 12; k++) {
    const a1 = (k / 12) * Math.PI * 2;
    const a2 = ((k + 5) / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a1) * 394, cy + Math.sin(a1) * 394);
    ctx.lineTo(cx + Math.cos(a2) * 394, cy + Math.sin(a2) * 394);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a fine procedural brushed-metal bump/roughness map for astronomical rings.
 */
export function createBrushedMetalMap(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = 112 + Math.floor(Math.sin(y * 1.7) * 16 + ((y * 37) % 19));
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

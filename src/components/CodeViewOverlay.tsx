import { useEffect, useRef } from 'react';
import { formatSeedHex } from '../engine/prng';
import type { RuntimeTelemetry } from '../engine/types';
import { FORCE_SHADER_EXCERPTS, METAMORPHOSIS_SHADER_EXCERPTS } from '../graphics/shaders';

interface CodeViewOverlayProps {
  telemetry: RuntimeTelemetry;
}

/**
 * Exhibition Creative-Coding Installation Frame.
 * Positions genuine runtime telemetry, live frame-time/audio waveform graphs,
 * real simulation event log, and authentic active GLSL shader excerpts along the
 * outer perimeter while leaving the central 3D artwork completely unobstructed.
 */
export function CodeViewOverlay({ telemetry }: CodeViewOverlayProps) {
  const perfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render genuine frame-time performance graph
  useEffect(() => {
    const canvas = perfCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Baseline 16.6ms (60fps) guide line
    ctx.strokeStyle = 'rgba(234,236,239,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const y60 = h - (16.6 / 45) * h;
    ctx.moveTo(0, y60);
    ctx.lineTo(w, y60);
    ctx.stroke();

    const hist = telemetry.frameHistory;
    if (hist.length < 2) return;

    ctx.strokeStyle = '#D4AF6A';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let i = 0; i < hist.length; i++) {
      const x = (i / (hist.length - 1)) * w;
      const clamped = Math.min(45, Math.max(0.5, hist[i]));
      const y = h - (clamped / 45) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }, [telemetry.frameHistory]);

  // Render real-time audio waveform (or energy modulation curve when silent)
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(234,236,239,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    const samples = telemetry.waveform;
    ctx.strokeStyle = '#EAECEF';
    ctx.lineWidth = 1.1;
    ctx.beginPath();

    if (samples.length > 4) {
      for (let i = 0; i < samples.length; i++) {
        const x = (i / (samples.length - 1)) * w;
        const y = h * 0.5 - samples[i] * h * 0.9;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    } else {
      // Genuine silent flatline when audio is muted/uninitialized
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
    }
    ctx.stroke();
  }, [telemetry.waveform, telemetry.frame]);

  const isMorphKernelActive =
    telemetry.metamorphosisKind >= 0 && telemetry.metamorphosisIntensity > 0.14;
  const shaderExcerpt = isMorphKernelActive
    ? METAMORPHOSIS_SHADER_EXCERPTS[telemetry.metamorphosisKind as Exclude<typeof telemetry.metamorphosisKind, -1>]
    : FORCE_SHADER_EXCERPTS[telemetry.dominantForceId];

  return (
    <div
      data-testid="code-view-overlay"
      className="fixed inset-0 z-10 pointer-events-none font-mono-tech text-[10px] leading-[1.55] text-[#EAECEF]/75"
    >
      {/* Subtle architectural viewport registration hairlines framing the central artwork */}
      <div className="hidden lg:block fixed inset-6 border border-[#EAECEF]/8 pointer-events-none" />

      {/* Top-Left Perimeter: Core Simulation State */}
      <aside className="fixed top-16 left-4 sm:left-8 w-[240px] sm:w-[270px] bg-[#050508]/78 border border-[#EAECEF]/10 p-3 space-y-2">
        <div className="flex items-center justify-between text-[#D4AF6A] tracking-[0.16em] border-b border-[#EAECEF]/10 pb-1.5">
          <span>RUNTIME TELEMETRY</span>
          <span>F:{String(telemetry.frame).padStart(6, '0')}</span>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-[#EAECEF]/45">PHASE</dt>
          <dd className="text-right text-[#EAECEF] truncate">
            {telemetry.phaseRoman} · {telemetry.phaseTitle}
          </dd>

          <dt className="text-[#EAECEF]/45">ELAPSED</dt>
          <dd className="text-right">{telemetry.elapsedSec.toFixed(2)}s</dd>

          <dt className="text-[#EAECEF]/45">ACTIVE FORCE</dt>
          <dd className="text-right text-[#F2D59B]">{telemetry.dominantForceName}</dd>

          <dt className="text-[#EAECEF]/45">MORPH</dt>
          <dd className="text-right text-[#EAECEF] whitespace-nowrap">
            {telemetry.metamorphosisIntensity > 0.04
              ? `${telemetry.metamorphosisLabel} ${Math.round(telemetry.metamorphosisProgress * 100)}%`
              : 'EQUILIBRIUM'}
          </dd>

          <dt className="text-[#EAECEF]/45">PARTICLES</dt>
          <dd className="text-right">{telemetry.particleCount.toLocaleString()}</dd>

          <dt className="text-[#EAECEF]/45">DRAW CALLS</dt>
          <dd className="text-right">{telemetry.drawCalls}</dd>

          <dt className="text-[#EAECEF]/45">FRAME TIME</dt>
          <dd className="text-right">{telemetry.frameTimeMs.toFixed(2)} ms</dd>

          <dt className="text-[#EAECEF]/45">FRAME RATE</dt>
          <dd className="text-right">{telemetry.fps} FPS</dd>

          <dt className="text-[#EAECEF]/45">SEED</dt>
          <dd className="text-right">{formatSeedHex(telemetry.seed)}</dd>

          <dt className="text-[#EAECEF]/45">TIME SCALE</dt>
          <dd className="text-right">{telemetry.timeScale.toFixed(2)}×</dd>

          <dt className="text-[#EAECEF]/45">FIELD / ENERGY</dt>
          <dd className="text-right">
            {telemetry.fieldIntensity.toFixed(2)} / {telemetry.energyLevel.toFixed(2)}
          </dd>
        </dl>
      </aside>

      {/* Top-Right Perimeter: Authentic Live GLSL Shader Excerpt */}
      <aside className="hidden md:block fixed top-16 right-4 sm:right-8 w-[340px] lg:w-[390px] bg-[#050508]/78 border border-[#EAECEF]/10 p-3">
        <div className="flex items-center justify-between text-[#D4AF6A] tracking-[0.14em] border-b border-[#EAECEF]/10 pb-1.5 mb-2">
          <span>{isMorphKernelActive ? 'METAMORPHOSIS KERNEL' : 'ACTIVE GLSL KERNEL'}</span>
          <span className="text-[#EAECEF]/50">{shaderExcerpt.filename}</span>
        </div>
        <pre className="text-[10px] leading-[1.48] text-[#EAECEF]/80 overflow-x-auto whitespace-pre null-scroll">
          <code>{shaderExcerpt.code}</code>
        </pre>
        <div className="mt-2 pt-1.5 border-t border-[#EAECEF]/10 flex items-center justify-between text-[#EAECEF]/45">
          <span>BACKEND: {telemetry.isSoftwareGl ? 'SOFTWARE GL' : 'WEBGL2 GPU'}</span>
          <span>TIER: {telemetry.qualityTier.toUpperCase()}</span>
        </div>
      </aside>

      {/* Bottom-Left Perimeter: Compact Live Frame-Time & Audio Waveform Graphs */}
      <aside className="hidden sm:block fixed bottom-24 left-4 sm:left-8 w-[270px] bg-[#050508]/78 border border-[#EAECEF]/10 p-3 space-y-2.5">
        <div>
          <div className="flex items-center justify-between text-[#EAECEF]/50 mb-1">
            <span>CPU FRAME TIMING (ms)</span>
            <span className="text-[#D4AF6A]">{telemetry.frameTimeMs.toFixed(1)} ms</span>
          </div>
          <canvas
            ref={perfCanvasRef}
            width={244}
            height={36}
            className="w-full h-9 bg-[#030305] border border-[#EAECEF]/8"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-[#EAECEF]/50 mb-1">
            <span>AUDIO SIGNAL (RMS)</span>
            <span>{telemetry.audioRms.toFixed(3)}</span>
          </div>
          <canvas
            ref={waveCanvasRef}
            width={244}
            height={32}
            className="w-full h-8 bg-[#030305] border border-[#EAECEF]/8"
          />
        </div>
      </aside>

      {/* Bottom-Right Perimeter: Genuine Simulation Event Stream */}
      <aside className="hidden lg:block fixed bottom-24 right-8 w-[340px] bg-[#050508]/78 border border-[#EAECEF]/10 p-3">
        <div className="flex items-center justify-between text-[#D4AF6A] tracking-[0.14em] border-b border-[#EAECEF]/10 pb-1.5 mb-1.5">
          <span>SIMULATION EVENTS</span>
          <span className="text-[#EAECEF]/45">LIVE</span>
        </div>
        <ul className="space-y-1 max-h-[108px] overflow-hidden">
          {telemetry.events.slice(0, 5).map((ev) => (
            <li key={ev.id} className="flex items-baseline gap-2 truncate">
              <span className="text-[#EAECEF]/35 shrink-0">
                {ev.timestampSec.toFixed(1).padStart(5, '0')}s
              </span>
              <span className="text-[#D4AF6A] shrink-0">{ev.code}</span>
              <span className="text-[#EAECEF]/75 truncate">{ev.detail}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

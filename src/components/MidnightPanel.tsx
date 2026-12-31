import { useEffect, useState } from 'react';
import { Moon, Play, RotateCcw, X } from 'lucide-react';
import {
  computeMidnightStatus,
  computeMidnightSyncTimeline,
  REBIRTH_IMPACT_SEC,
  type MidnightStatus,
} from '../engine/midnight';
import type { MidnightSyncMode } from '../engine/types';

interface MidnightPanelProps {
  open: boolean;
  onClose: () => void;
  syncMode: MidnightSyncMode;
  previewTargetMs: number | null;
  onToggleArmed: () => void;
  onStartPreview: (leadSeconds: number) => void;
  onStopSync: () => void;
}

function formatMsClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const tenths = Math.floor((clamped % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function MidnightPanel({
  open,
  onClose,
  syncMode,
  previewTargetMs,
  onToggleArmed,
  onStartPreview,
  onStopSync,
}: MidnightPanelProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [status, setStatus] = useState<MidnightStatus>(() => computeMidnightStatus(new Date()));

  useEffect(() => {
    if (!open && syncMode === 'off') return;
    const id = window.setInterval(() => {
      const n = Date.now();
      setNowMs(n);
      setStatus(computeMidnightStatus(new Date(n)));
    }, 100);
    return () => window.clearInterval(id);
  }, [open, syncMode]);

  if (!open) return null;

  const isPreview = syncMode === 'preview' && previewTargetMs !== null;
  const previewEval = isPreview ? computeMidnightSyncTimeline(nowMs, previewTargetMs) : null;
  const armedEval =
    syncMode === 'armed' ? computeMidnightSyncTimeline(nowMs, status.targetTimestampMs) : null;

  const displayClock = isPreview
    ? previewEval?.stage === 'arrived'
      ? '00:00.0'
      : formatMsClock(previewEval?.remainingMs ?? 0)
    : status.hasArrivedInWindow
    ? '00:00:00'
    : status.formattedClock;

  const statusLine = isPreview
    ? previewEval?.stage === 'arrived'
      ? 'MIDNIGHT PREVIEW · 00:00:00 REBIRTH ACTIVE'
      : 'PREVIEW LOCKED TO WALL-CLOCK REBIRTH'
    : syncMode === 'armed'
    ? armedEval?.stage === 'countdown-sync'
      ? 'SYNCHRONIZED TO 00:00:00 REBIRTH IMPACT'
      : armedEval?.stage === 'arrived'
      ? 'MIDNIGHT REACHED — 2027 REBIRTH ACTIVE'
      : `ARMED · LAUNCHES ${REBIRTH_IMPACT_SEC.toFixed(1)}S BEFORE 00:00:00`
    : status.isPost2027
    ? `LOCAL TIME · NEXT SYNC JAN 1, ${status.targetYear}`
    : 'LOCAL TIME · JAN 1, 2027 · 00:00:00';

  return (
    <section
      aria-label="Midnight Synchronization"
      className="fixed top-18 right-4 sm:right-7 z-25 w-[min(340px,calc(100vw-2rem))] bg-[#07070B]/94 border border-[#D4AF6A]/40 p-4 pointer-events-auto"
    >
      <div className="flex items-center justify-between border-b border-[#EAECEF]/10 pb-2.5">
        <span className="flex items-center gap-1.5 text-[10px] font-mono-tech tracking-[0.2em] uppercase text-[#D4AF6A]">
          <Moon className="w-3.5 h-3.5" />
          <span>Midnight Protocol · {isPreview ? 'Preview' : status.targetYear}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Midnight Panel"
          className="text-[#EAECEF]/50 hover:text-[#EAECEF] transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="py-4 text-center">
        <div className="font-mono-tech text-2xl sm:text-3xl tracking-[0.12em] text-[#EAECEF]">
          {displayClock}
        </div>
        <p className="mt-1.5 text-[10px] font-mono-tech tracking-[0.1em] text-[#EAECEF]/55">
          {statusLine}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onToggleArmed}
          aria-pressed={syncMode === 'armed'}
          className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 border text-[10px] font-mono-tech tracking-[0.16em] uppercase transition-colors cursor-pointer ${
            syncMode === 'armed'
              ? 'border-[#D4AF6A] bg-[#D4AF6A]/22 text-[#F2D59B]'
              : 'border-[#EAECEF]/20 bg-transparent text-[#EAECEF]/80 hover:border-[#D4AF6A]/65 hover:text-[#F2D59B]'
          }`}
        >
          <Moon className="w-3.5 h-3.5" />
          <span>{syncMode === 'armed' ? 'Midnight Sync Armed' : 'Arm Midnight Sync'}</span>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              onStartPreview(14);
              onClose();
            }}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 border border-[#D4AF6A]/60 bg-[#D4AF6A]/12 text-[#F2D59B] text-[10px] font-mono-tech tracking-[0.12em] uppercase hover:bg-[#D4AF6A]/22 transition-colors cursor-pointer"
          >
            <Play className="w-3 h-3" />
            <span>Preview T-14s</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onStartPreview(REBIRTH_IMPACT_SEC);
              onClose();
            }}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 border border-[#EAECEF]/18 text-[#EAECEF]/75 text-[10px] font-mono-tech tracking-[0.12em] uppercase hover:border-[#D4AF6A]/55 hover:text-[#F2D59B] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Full 69s Sync</span>
          </button>
        </div>

        {syncMode !== 'off' && (
          <button
            type="button"
            onClick={onStopSync}
            className="w-full py-1.5 text-[10px] font-mono-tech tracking-[0.14em] uppercase text-[#EAECEF]/50 hover:text-[#EAECEF] transition-colors cursor-pointer"
          >
            Return To Free Playback
          </button>
        )}
      </div>
    </section>
  );
}

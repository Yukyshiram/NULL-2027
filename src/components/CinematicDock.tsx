import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import { CINEMATIC_DURATION_SEC, CINEMATIC_PHASES, type RuntimeTelemetry } from '../engine/types';

interface CinematicDockProps {
  telemetry: RuntimeTelemetry;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (seconds: number) => void;
  volume: number;
  onVolumeChange: (volume: number) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  visible: boolean;
  onHoverChange?: (hovering: boolean) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function CinematicDock({
  telemetry,
  isPlaying,
  onTogglePlay,
  onRestart,
  onSeek,
  volume,
  onVolumeChange,
  collapsed,
  onToggleCollapse,
  visible,
  onHoverChange,
}: CinematicDockProps) {
  const seekVal = Math.min(CINEMATIC_DURATION_SEC, telemetry.elapsedSec);

  return (
    <div
      onPointerEnter={() => onHoverChange?.(true)}
      onPointerLeave={() => onHoverChange?.(false)}
      className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(860px,94vw)] flex flex-col items-center transition-opacity duration-500 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Subtle collapse toggle attached to top edge of dock */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Show Controls' : 'Hide Controls'}
        className="flex items-center gap-1.5 px-3 py-1 bg-[#07070B]/85 border border-b-0 border-[#EAECEF]/12 text-[10px] font-mono-tech tracking-[0.16em] uppercase text-[#EAECEF]/60 hover:text-[#EAECEF] transition-colors cursor-pointer"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3 h-3" />
            <span>Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3 h-3" />
            <span>Hide</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="w-full bg-[#07070B]/88 border border-[#EAECEF]/12 px-4 sm:px-5 py-3 flex flex-col gap-2.5">
          {/* Phase caption & chapter jump row */}
          <div className="flex items-center justify-between gap-4 text-[11px] font-mono-tech">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-[#D4AF6A] tracking-[0.14em] shrink-0">
                PHASE {telemetry.phaseRoman}
              </span>
              <span aria-hidden="true" className="text-[#EAECEF]/25">
                ·
              </span>
              <span className="text-[#EAECEF]/85 tracking-[0.08em] truncate">
                {telemetry.phaseTitle}
              </span>
            </div>

            <div className="hidden md:flex items-center gap-3 text-[10px] tracking-[0.12em] text-[#EAECEF]/45 shrink-0">
              {CINEMATIC_PHASES.map((ph) => {
                const isCurrent = telemetry.phaseId === ph.id;
                return (
                  <button
                    key={ph.id}
                    type="button"
                    onClick={() => onSeek(ph.startSec + (ph.id === 6 ? 3.5 : 0.2))}
                    aria-label={`Jump to Phase ${ph.roman}: ${ph.title}`}
                    className={`transition-colors cursor-pointer whitespace-nowrap ${
                      isCurrent ? 'text-[#F2D59B]' : 'hover:text-[#EAECEF]'
                    }`}
                  >
                    {ph.roman}
                  </button>
                );
              })}
            </div>

            <div className="text-[#EAECEF]/65 tracking-[0.1em] shrink-0">
              {formatClock(telemetry.elapsedSec)}
              <span className="text-[#EAECEF]/30"> / {formatClock(CINEMATIC_DURATION_SEC)}</span>
            </div>
          </div>

          {/* Seekable timeline & transport controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause Sequence' : 'Play Sequence'}
              className="p-2 border border-[#EAECEF]/15 text-[#EAECEF] hover:border-[#D4AF6A]/65 hover:text-[#F2D59B] transition-colors cursor-pointer shrink-0"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onRestart}
              aria-label="Restart Sequence"
              title="Restart"
              className="p-2 border border-[#EAECEF]/15 text-[#EAECEF]/70 hover:text-[#EAECEF] hover:border-[#EAECEF]/35 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            {/* Timeline scrubber with phase boundary ticks */}
            <div className="relative flex-1 flex items-center h-6">
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-[#EAECEF]/15 pointer-events-none" />
              <div
                className="absolute left-0 top-1/2 -translate-y-1/2 h-px bg-[#D4AF6A]/85 pointer-events-none"
                style={{ width: `${(seekVal / CINEMATIC_DURATION_SEC) * 100}%` }}
              />
              {CINEMATIC_PHASES.slice(1).map((ph) => (
                <div
                  key={ph.id}
                  className="absolute top-1/2 -translate-y-1/2 w-px h-2 bg-[#EAECEF]/25 pointer-events-none"
                  style={{ left: `${(ph.startSec / CINEMATIC_DURATION_SEC) * 100}%` }}
                />
              ))}
              <input
                type="range"
                aria-label="Cinematic Timeline"
                min={0}
                max={CINEMATIC_DURATION_SEC}
                step={0.1}
                value={seekVal}
                onChange={(e) => onSeek(parseFloat(e.target.value))}
                className="null-slider relative z-10 w-full h-5"
              />
            </div>

            {/* Compact volume slider on desktop */}
            <div className="hidden sm:flex items-center gap-2 shrink-0 pl-2 border-l border-[#EAECEF]/10">
              <label htmlFor="cinematic-vol" className="text-[10px] font-mono-tech text-[#EAECEF]/45">
                VOL
              </label>
              <input
                id="cinematic-vol"
                type="range"
                aria-label="Audio Volume"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="null-slider w-16"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

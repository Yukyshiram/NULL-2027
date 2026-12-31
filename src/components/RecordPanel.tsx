import { Circle, RotateCcw, Square, Video, X } from 'lucide-react';
import type { RecordingConfig, RecordingStatus } from '../engine/types';

interface RecordPanelProps {
  open: boolean;
  onClose: () => void;
  config: RecordingConfig;
  onConfigChange: (next: RecordingConfig) => void;
  status: RecordingStatus;
  audioActive: boolean;
  onStartRecording: (fromBeginning: boolean) => void;
  onStopRecording: () => void;
}

const BITRATE_OPTIONS = [
  { label: '6 Mbps', bps: 6_000_000 },
  { label: '12 Mbps', bps: 12_000_000 },
  { label: '20 Mbps', bps: 20_000_000 },
] as const;

function formatRecTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function RecordPanel({
  open,
  onClose,
  config,
  onConfigChange,
  status,
  audioActive,
  onStartRecording,
  onStopRecording,
}: RecordPanelProps) {
  if (!open) return null;

  return (
    <section
      aria-label="Audiovisual WebM Recording"
      className="fixed top-18 right-4 sm:right-7 z-25 w-[min(336px,calc(100vw-2rem))] bg-[#07070B]/94 border border-[#EAECEF]/18 p-4 pointer-events-auto font-mono-tech text-[11px]"
    >
      <div className="flex items-center justify-between border-b border-[#EAECEF]/10 pb-2.5">
        <span className="flex items-center gap-1.5 text-[10px] tracking-[0.2em] uppercase text-[#D4AF6A]">
          <Video className="w-3.5 h-3.5" />
          <span>WebM Capture</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Recording Panel"
          className="text-[#EAECEF]/50 hover:text-[#EAECEF] transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {!status.supported ? (
        <p className="py-4 text-[#EAECEF]/65 leading-relaxed">
          WebM canvas capture is not supported in this browser. PNG screenshot export remains available.
        </p>
      ) : (
        <div className="pt-3 space-y-3">
          {/* FPS Selection */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] tracking-[0.14em] text-[#EAECEF]/50 uppercase">
              Target FPS
            </span>
            <div className="flex items-center gap-1">
              {([30, 60] as const).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  disabled={status.active}
                  onClick={() => onConfigChange({ ...config, requestedFps: fps })}
                  aria-pressed={config.requestedFps === fps}
                  className={`px-2.5 py-1 text-[10px] tracking-[0.1em] border transition-colors cursor-pointer disabled:opacity-50 ${
                    config.requestedFps === fps
                      ? 'border-[#D4AF6A]/75 bg-[#D4AF6A]/15 text-[#F2D59B]'
                      : 'border-[#EAECEF]/14 text-[#EAECEF]/65 hover:text-[#EAECEF]'
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>

          {/* Bitrate Selection */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] tracking-[0.14em] text-[#EAECEF]/50 uppercase">
              Bitrate
            </span>
            <div className="flex items-center gap-1">
              {BITRATE_OPTIONS.map((opt) => (
                <button
                  key={opt.bps}
                  type="button"
                  disabled={status.active}
                  onClick={() => onConfigChange({ ...config, videoBitsPerSecond: opt.bps })}
                  aria-pressed={config.videoBitsPerSecond === opt.bps}
                  className={`px-2 py-1 text-[10px] tracking-[0.06em] border transition-colors cursor-pointer disabled:opacity-50 ${
                    config.videoBitsPerSecond === opt.bps
                      ? 'border-[#D4AF6A]/75 bg-[#D4AF6A]/15 text-[#F2D59B]'
                      : 'border-[#EAECEF]/14 text-[#EAECEF]/65 hover:text-[#EAECEF]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Honest Resolution, Audio Track & Live Achieved FPS Status */}
          <div className="border-t border-b border-[#EAECEF]/10 py-2 space-y-1 text-[10px] text-[#EAECEF]/65">
            <div className="flex items-center justify-between">
              <span className="text-[#EAECEF]/45">CANVAS</span>
              <span>
                {status.width > 0 ? `${status.width} × ${status.height}` : 'LIVE VIEWPORT'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#EAECEF]/45">AUDIO TRACK</span>
              <span className={audioActive ? 'text-[#F2D59B]' : 'text-[#EAECEF]/45'}>
                {audioActive ? 'PROCEDURAL STEREO ON' : 'VIDEO ONLY (UNMUTE FOR AUDIO)'}
              </span>
            </div>
            {status.active && (
              <div className="flex items-center justify-between text-[#F2D59B] pt-0.5">
                <span>REC {formatRecTime(status.elapsedSec)}</span>
                <span>
                  REQ {status.requestedFps} / ACT{' '}
                  {status.achievedFps > 0 ? status.achievedFps.toFixed(1) : '—'} FPS
                </span>
              </div>
            )}
          </div>

          {status.error && (
            <p className="text-[10px] text-[#F2D59B]/90 leading-snug">{status.error}</p>
          )}

          {/* Action Buttons */}
          {status.active ? (
            <button
              type="button"
              onClick={onStopRecording}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border border-[#D4AF6A] bg-[#D4AF6A]/18 text-[#F2D59B] text-[10px] tracking-[0.16em] uppercase hover:bg-[#D4AF6A]/28 transition-colors cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop &amp; Save WebM</span>
            </button>
          ) : (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => onStartRecording(false)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 border border-[#D4AF6A]/65 bg-[#D4AF6A]/12 text-[#F2D59B] text-[10px] tracking-[0.16em] uppercase hover:bg-[#D4AF6A]/22 transition-colors cursor-pointer"
              >
                <Circle className="w-3 h-3 fill-current" />
                <span>Record Live</span>
              </button>
              <button
                type="button"
                onClick={() => onStartRecording(true)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 border border-[#EAECEF]/18 text-[#EAECEF]/80 text-[10px] tracking-[0.14em] uppercase hover:border-[#D4AF6A]/55 hover:text-[#F2D59B] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Record From 00:00</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

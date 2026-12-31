import { Camera, EyeOff, Maximize2, Minimize2, Moon, Video, Volume2, VolumeX } from 'lucide-react';
import type { ExperienceMode, MidnightSyncMode, RuntimeTelemetry } from '../engine/types';

interface TopBarProps {
  mode: ExperienceMode;
  onModeChange: (mode: ExperienceMode) => void;
  telemetry: RuntimeTelemetry;
  midnightOpen: boolean;
  midnightSyncMode: MidnightSyncMode;
  onToggleMidnight: () => void;
  muted: boolean;
  audioUnlocked: boolean;
  onToggleMute: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onCaptureScreenshot: () => void;
  recordPanelOpen: boolean;
  isRecording: boolean;
  onToggleRecordPanel: () => void;
  onEnterPresentation: () => void;
  visible: boolean;
  onHoverChange?: (hovering: boolean) => void;
}

export function TopBar({
  mode,
  onModeChange,
  telemetry,
  midnightOpen,
  midnightSyncMode,
  onToggleMidnight,
  muted,
  audioUnlocked,
  onToggleMute,
  isFullscreen,
  onToggleFullscreen,
  onCaptureScreenshot,
  recordPanelOpen,
  isRecording,
  onToggleRecordPanel,
  onEnterPresentation,
  visible,
  onHoverChange,
}: TopBarProps) {
  const modes: Array<{ id: ExperienceMode; label: string; shortLabel: string }> = [
    { id: 'cinematic', label: 'Cinematic', shortLabel: 'Cinema' },
    { id: 'exploration', label: 'Exploration', shortLabel: 'Explore' },
    { id: 'code', label: 'Code View', shortLabel: 'Code' },
  ];

  const midnightActive = midnightOpen || midnightSyncMode !== 'off';

  return (
    <header
      onPointerEnter={() => onHoverChange?.(true)}
      onPointerLeave={() => onHoverChange?.(false)}
      className={`fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-7 py-3 sm:py-4 transition-opacity duration-500 pointer-events-none ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Left: Minimal exhibition title & active phase/force as unboxed text */}
      <div className="flex items-baseline gap-2.5 sm:gap-4 min-w-0 pointer-events-auto">
        <span className="font-display text-base sm:text-xl tracking-[0.18em] sm:tracking-[0.22em] text-[#EAECEF] whitespace-nowrap shrink-0">
          <span className="sm:hidden">N:27</span>
          <span className="hidden sm:inline">NULL:2027</span>
        </span>
        <span
          aria-hidden="true"
          className="hidden md:inline text-[#EAECEF]/25 text-xs select-none"
        >
          /
        </span>
        <span className="hidden md:inline text-[11px] font-mono-tech tracking-[0.14em] text-[#EAECEF]/65 truncate">
          {telemetry.phaseRoman} · {telemetry.dominantForceName}
        </span>
      </div>

      {/* Center: Mode Switcher (fits cleanly on mobile 390px without clipping) */}
      <nav
        aria-label="Experience mode"
        className="flex items-center gap-0.5 sm:gap-1.5 px-1 sm:px-1.5 py-1 bg-[#07070B]/88 border border-[#EAECEF]/14 pointer-events-auto shrink-0"
      >
        {modes.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onModeChange(m.id)}
              aria-label={m.label}
              aria-pressed={active}
              className={`px-2 sm:px-3.5 py-1.5 text-[10px] sm:text-[11px] tracking-[0.1em] sm:tracking-[0.14em] uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#EAECEF]/14 text-[#F2D59B]'
                  : 'text-[#EAECEF]/65 hover:text-[#EAECEF]'
              }`}
            >
              <span className="sm:hidden">{m.shortLabel}</span>
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Quiet functional utility actions */}
      <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
        <button
          type="button"
          onClick={onToggleMidnight}
          aria-label="Toggle Midnight Mode"
          aria-pressed={midnightActive}
          title="Midnight Synchronization"
          className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 sm:py-2 border text-[11px] font-mono-tech tracking-[0.12em] uppercase transition-colors cursor-pointer whitespace-nowrap ${
            midnightActive
              ? 'border-[#D4AF6A]/75 bg-[#D4AF6A]/15 text-[#F2D59B]'
              : 'border-[#EAECEF]/14 bg-[#07070B]/85 text-[#EAECEF]/75 hover:text-[#EAECEF] hover:border-[#EAECEF]/30'
          }`}
        >
          <Moon className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">
            {midnightSyncMode === 'armed'
              ? 'Sync On'
              : midnightSyncMode === 'preview'
              ? 'Preview'
              : 'Midnight'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted || !audioUnlocked ? 'Enable Sound' : 'Mute Sound'}
          title={muted || !audioUnlocked ? 'Enable Sound' : 'Mute Sound'}
          className="p-1.5 sm:p-2 border border-[#EAECEF]/14 bg-[#07070B]/85 text-[#EAECEF]/75 hover:text-[#EAECEF] hover:border-[#EAECEF]/30 transition-colors cursor-pointer"
        >
          {muted || !audioUnlocked ? (
            <VolumeX className="w-3.5 h-3.5" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 text-[#D4AF6A]" />
          )}
        </button>

        <button
          type="button"
          onClick={onCaptureScreenshot}
          aria-label="Export High-Resolution Screenshot"
          title="Export PNG Screenshot"
          className="hidden sm:inline-flex p-2 border border-[#EAECEF]/14 bg-[#07070B]/85 text-[#EAECEF]/75 hover:text-[#EAECEF] hover:border-[#EAECEF]/30 transition-colors cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleRecordPanel}
          aria-label="Audiovisual WebM Recording"
          aria-pressed={recordPanelOpen || isRecording}
          title={isRecording ? 'Recording Active — Open Controls' : 'Audiovisual WebM Recording'}
          className={`hidden sm:inline-flex p-2 border transition-colors cursor-pointer ${
            isRecording
              ? 'border-[#D4AF6A] bg-[#D4AF6A]/22 text-[#F2D59B]'
              : recordPanelOpen
              ? 'border-[#D4AF6A]/65 bg-[#0A0A0F]/90 text-[#F2D59B]'
              : 'border-[#EAECEF]/14 bg-[#07070B]/85 text-[#EAECEF]/75 hover:text-[#EAECEF] hover:border-[#EAECEF]/30'
          }`}
        >
          <Video className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onEnterPresentation}
          aria-label="Enter Presentation Mode"
          title="Hide All Controls (P)"
          className="hidden md:inline-flex p-2 border border-[#EAECEF]/14 bg-[#07070B]/85 text-[#EAECEF]/75 hover:text-[#EAECEF] hover:border-[#EAECEF]/30 transition-colors cursor-pointer"
        >
          <EyeOff className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
          className="hidden sm:inline-flex p-2 border border-[#EAECEF]/14 bg-[#07070B]/85 text-[#EAECEF]/75 hover:text-[#EAECEF] hover:border-[#EAECEF]/30 transition-colors cursor-pointer"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </header>
  );
}

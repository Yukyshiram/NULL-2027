import { Eye } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SoundEngine } from './audio/SoundEngine';
import { CinematicDock } from './components/CinematicDock';
import { CodeViewOverlay } from './components/CodeViewOverlay';
import { EntryCurtain } from './components/EntryCurtain';
import { ExplorationDock } from './components/ExplorationDock';
import { MidnightPanel } from './components/MidnightPanel';
import { RecordPanel } from './components/RecordPanel';
import { TopBar } from './components/TopBar';
import {
  computeMidnightStatus,
  computeMidnightSyncTimeline,
  createMidnightPreviewTarget,
} from './engine/midnight';
import type {
  ExperienceMode,
  ExplorationConfig,
  ForceId,
  MidnightSyncMode,
  QualityTier,
  RecordingConfig,
  RecordingStatus,
  RuntimeTelemetry,
} from './engine/types';
import { CELESTIAL_FORCES } from './engine/types';
import { UniverseEngine } from './graphics/UniverseEngine';

const INITIAL_TELEMETRY: RuntimeTelemetry = {
  frame: 0,
  elapsedSec: 0,
  phaseId: 1,
  phaseRoman: 'I',
  phaseTitle: 'The Dying Universe',
  dominantForceId: 'solaris',
  dominantForceName: 'SOLARIS',
  activeForces: ['solaris'],
  metamorphosisKind: -1,
  metamorphosisLabel: 'EQUILIBRIUM',
  metamorphosisProgress: 0,
  metamorphosisIntensity: 0,
  particleCount: 18000,
  drawCalls: 0,
  frameTimeMs: 16.6,
  fps: 60,
  seed: 2027,
  timeScale: 1.0,
  fieldIntensity: 1.0,
  energyLevel: 0.25,
  collapseFactor: 0,
  glyph2027Factor: 0,
  silenceFactor: 0,
  isSoftwareGl: false,
  qualityTier: 'balanced',
  audioRms: 0,
  frameHistory: [],
  waveform: [],
  events: [],
};

const INITIAL_RECORDING_STATUS: RecordingStatus = {
  active: false,
  supported: true,
  requestedFps: 30,
  achievedFps: 0,
  elapsedSec: 0,
  hasAudioTrack: false,
  width: 0,
  height: 0,
  mimeType: '',
  error: null,
};

function readInitialQueryParams(): {
  autostart: boolean;
  mode: ExperienceMode;
  startSec: number | null;
  presentation: boolean;
} {
  if (typeof window === 'undefined') {
    return { autostart: false, mode: 'cinematic', startSec: null, presentation: false };
  }
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const rawMode = params.get('mode');
  const mode: ExperienceMode =
    rawMode === 'exploration' || rawMode === 'code' ? rawMode : 'cinematic';
  const rawT = params.get('t');
  const parsedT = rawT !== null ? Number(rawT) : NaN;
  const startSec = Number.isFinite(parsedT) && parsedT >= 0 ? parsedT : null;
  const presentation = params.get('present') === '1';
  return { autostart, mode, startSec, presentation };
}

export default function App() {
  const initialQuery = useRef(readInitialQueryParams()).current;

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<UniverseEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const presentHintTimerRef = useRef<number | null>(null);
  const chromeHoverRef = useRef(false);

  const [entered, setEntered] = useState(initialQuery.autostart);
  const [mode, setMode] = useState<ExperienceMode>(initialQuery.mode);
  const [isPlaying, setIsPlaying] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [controlsIdleHidden, setControlsIdleHidden] = useState(false);
  const [presentationMode, setPresentationMode] = useState(initialQuery.presentation);
  const [presentHintVisible, setPresentHintVisible] = useState(false);

  const [midnightOpen, setMidnightOpen] = useState(false);
  const [midnightSyncMode, setMidnightSyncMode] = useState<MidnightSyncMode>('off');
  const [previewTargetMs, setPreviewTargetMs] = useState<number | null>(null);

  const [recordPanelOpen, setRecordPanelOpen] = useState(false);
  const [recordingConfig, setRecordingConfig] = useState<RecordingConfig>({
    requestedFps: 30,
    videoBitsPerSecond: 12_000_000,
    fromBeginning: false,
  });
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>(INITIAL_RECORDING_STATUS);

  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.65);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const [qualityTier, setQualityTier] = useState<QualityTier>('auto');
  const [explorationConfig, setExplorationConfig] = useState<ExplorationConfig>({
    activeForces: ['solaris'],
    combineMode: false,
    fieldIntensity: 1.0,
    timeScale: 1.0,
    transitionDuration: 3.2,
    seed: 2027,
    interactionMode: 'attract',
    show2027Sculpture: false,
  });

  const [telemetry, setTelemetry] = useState<RuntimeTelemetry>(INITIAL_TELEMETRY);

  // Mount WebGL2 UniverseEngine & SoundEngine once (never torn down by React HUD updates)
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const sound = new SoundEngine();
    soundRef.current = sound;

    let engine: UniverseEngine | null = null;
    try {
      engine = new UniverseEngine(mountEl, {
        onTelemetry: (snap) => {
          setTelemetry(snap);
        },
        onAudioFrame: (frame) => {
          sound.update(frame);
        },
        getAudioSample: () => sound.getLiveSample(),
      });
      engineRef.current = engine;
      setRecordingStatus(engine.getRecordingStatus());

      if (initialQuery.mode !== 'cinematic') {
        engine.setMode(initialQuery.mode);
      }
      if (initialQuery.startSec !== null) {
        engine.seekTo(initialQuery.startSec);
      }
    } catch {
      setWebglError('WebGL2 hardware or software context is unavailable in this browser.');
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
      sound.dispose();
      soundRef.current = null;
    };
  }, [initialQuery.mode, initialQuery.startSec]);

  // Monitor armed/preview midnight wall-clock state (automatically transitions UI to Cinematic at T-69.2s)
  useEffect(() => {
    if (midnightSyncMode === 'off') return;
    const id = window.setInterval(() => {
      const targetMs =
        midnightSyncMode === 'preview'
          ? previewTargetMs
          : computeMidnightStatus(new Date()).targetTimestampMs;
      if (targetMs === null) return;
      const ev = computeMidnightSyncTimeline(Date.now(), targetMs);
      if (ev.stage === 'countdown-sync' || ev.stage === 'arrived') {
        setMode((prev) => {
          if (prev === 'exploration') {
            engineRef.current?.setMode('cinematic');
            return 'cinematic';
          }
          return prev;
        });
        setIsPlaying(true);
      } else if (ev.stage === 'post') {
        setMidnightSyncMode('off');
        setPreviewTargetMs(null);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [midnightSyncMode, previewTargetMs]);

  // Refresh live recording status readout while panel is open or recording is active
  useEffect(() => {
    if (!recordPanelOpen && !recordingStatus.active) return;
    const update = () => {
      if (engineRef.current) {
        setRecordingStatus(engineRef.current.getRecordingStatus());
      }
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [recordPanelOpen, recordingStatus.active]);

  // Sync fullscreen document state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Auto-hide controls during idle Cinematic playback
  const bumpControlsActivity = useCallback(() => {
    setControlsIdleHidden(false);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    if (
      mode === 'cinematic' &&
      entered &&
      isPlaying &&
      !midnightOpen &&
      !recordPanelOpen &&
      !chromeHoverRef.current
    ) {
      idleTimerRef.current = window.setTimeout(() => {
        if (!chromeHoverRef.current) {
          setControlsIdleHidden(true);
        }
      }, 10000);
    }
  }, [mode, entered, isPlaying, midnightOpen, recordPanelOpen]);

  const handleChromeHoverChange = useCallback(
    (hovering: boolean) => {
      chromeHoverRef.current = hovering;
      bumpControlsActivity();
    },
    [bumpControlsActivity]
  );

  useEffect(() => {
    bumpControlsActivity();
    const onActivity = () => bumpControlsActivity();
    window.addEventListener('pointermove', onActivity, { passive: true });
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('touchstart', onActivity, { passive: true });
    window.addEventListener('focusin', onActivity);
    window.addEventListener('keydown', onActivity);
    return () => {
      window.removeEventListener('pointermove', onActivity);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('touchstart', onActivity);
      window.removeEventListener('focusin', onActivity);
      window.removeEventListener('keydown', onActivity);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [bumpControlsActivity]);

  const handleEnterPresentation = useCallback(() => {
    setMidnightOpen(false);
    setRecordPanelOpen(false);
    setPresentationMode(true);
    setPresentHintVisible(true);
    if (presentHintTimerRef.current !== null) {
      window.clearTimeout(presentHintTimerRef.current);
    }
    presentHintTimerRef.current = window.setTimeout(() => {
      setPresentHintVisible(false);
    }, 2400);
  }, []);

  const handleExitPresentation = useCallback(() => {
    setPresentationMode(false);
    setPresentHintVisible(false);
    setControlsIdleHidden(false);
  }, []);

  const handleEnter = useCallback(async (targetMode: ExperienceMode, withAudio: boolean) => {
    setEntered(true);
    setMode(targetMode);
    engineRef.current?.setMode(targetMode);
    if (targetMode === 'cinematic') {
      engineRef.current?.restartCinematic();
      setIsPlaying(true);
    }
    if (withAudio && soundRef.current) {
      const ok = await soundRef.current.unlock();
      setAudioUnlocked(ok);
      setMuted(!ok);
      soundRef.current.setMuted(!ok);
    } else {
      setMuted(true);
      soundRef.current?.setMuted(true);
    }
  }, []);

  const handleModeChange = useCallback((nextMode: ExperienceMode) => {
    setMode(nextMode);
    engineRef.current?.setMode(nextMode);
    setControlsIdleHidden(false);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      engineRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleRestart = useCallback(() => {
    setMidnightSyncMode('off');
    setPreviewTargetMs(null);
    engineRef.current?.setMidnightSync('off', null);
    setIsPlaying(true);
    engineRef.current?.restartCinematic();
  }, []);

  const handleSeek = useCallback((seconds: number) => {
    if (midnightSyncMode !== 'off') {
      setMidnightSyncMode('off');
      setPreviewTargetMs(null);
      engineRef.current?.setMidnightSync('off', null);
    }
    engineRef.current?.seekTo(seconds);
  }, [midnightSyncMode]);

  const handleToggleMidnightArmed = useCallback(async () => {
    if (midnightSyncMode === 'armed') {
      setMidnightSyncMode('off');
      setPreviewTargetMs(null);
      engineRef.current?.setMidnightSync('off', null);
      return;
    }
    const status = computeMidnightStatus(new Date());
    setMidnightSyncMode('armed');
    setPreviewTargetMs(null);
    engineRef.current?.setMidnightSync('armed', status.targetTimestampMs);
    if (!audioUnlocked && soundRef.current && !muted) {
      const ok = await soundRef.current.unlock();
      setAudioUnlocked(ok);
    }
  }, [midnightSyncMode, audioUnlocked, muted]);

  const handleStartMidnightPreview = useCallback(
    async (leadSeconds: number) => {
      const targetMs = createMidnightPreviewTarget(Date.now(), leadSeconds);
      setEntered(true);
      setMode('cinematic');
      setIsPlaying(true);
      setMidnightSyncMode('preview');
      setPreviewTargetMs(targetMs);
      engineRef.current?.setMode('cinematic');
      engineRef.current?.setMidnightSync('preview', targetMs);
      if (!audioUnlocked && soundRef.current && !muted) {
        const ok = await soundRef.current.unlock();
        setAudioUnlocked(ok);
      }
    },
    [audioUnlocked, muted]
  );

  const handleStopMidnightSync = useCallback(() => {
    setMidnightSyncMode('off');
    setPreviewTargetMs(null);
    engineRef.current?.setMidnightSync('off', null);
  }, []);

  const handleExplorationChange = useCallback((next: ExplorationConfig) => {
    setExplorationConfig(next);
    engineRef.current?.setExplorationConfig(next);
  }, []);

  const handleQualityChange = useCallback((tier: QualityTier) => {
    setQualityTier(tier);
    engineRef.current?.setQualityTier(tier);
  }, []);

  const handleToggleMute = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    if (!audioUnlocked) {
      const ok = await sound.unlock();
      setAudioUnlocked(ok);
      setMuted(!ok);
      sound.setMuted(!ok);
      return;
    }
    const nextMuted = !muted;
    setMuted(nextMuted);
    sound.setMuted(nextMuted);
  }, [audioUnlocked, muted]);

  const handleVolumeChange = useCallback(
    (v: number) => {
      setVolume(v);
      soundRef.current?.setVolume(v);
      if (v > 0 && muted) {
        setMuted(false);
        soundRef.current?.setMuted(false);
      }
    },
    [muted]
  );

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleCaptureScreenshot = useCallback(() => {
    const dataUrl = engineRef.current?.captureScreenshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `NULL-2027-frame-${telemetry.frame}.png`;
    link.click();
  }, [telemetry.frame]);

  const handleStartRecording = useCallback(
    (fromBeginning: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (fromBeginning) {
        setMode('cinematic');
        setMidnightSyncMode('off');
        setPreviewTargetMs(null);
        setIsPlaying(true);
      }
      const audioStream = soundRef.current?.getAudioStream() ?? null;
      const nextStatus = engine.startRecording(
        { ...recordingConfig, fromBeginning },
        audioStream,
        ({ blobUrl, filename }) => {
          setRecordingStatus(engine.getRecordingStatus());
          const link = document.createElement('a');
          link.href = blobUrl;
          link.download = filename;
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
        }
      );
      setRecordingStatus(nextStatus);
    },
    [recordingConfig]
  );

  const handleStopRecording = useCallback(() => {
    engineRef.current?.stopRecording();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'Escape') {
        if (presentationMode) {
          handleExitPresentation();
        } else if (midnightOpen || recordPanelOpen) {
          setMidnightOpen(false);
          setRecordPanelOpen(false);
        }
      } else if ((e.key === 'p' || e.key === 'P') && entered) {
        if (presentationMode) handleExitPresentation();
        else handleEnterPresentation();
      } else if ((e.key === 'c' || e.key === 'C') && entered) {
        handleModeChange(mode === 'code' ? 'cinematic' : 'code');
      } else if ((e.key === 'm' || e.key === 'M') && entered) {
        void handleToggleMute();
      } else if (e.code === 'Space' && entered && mode !== 'exploration') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if ((e.key === 'r' || e.key === 'R') && mode !== 'exploration') {
        handleRestart();
      } else if (e.key === 'f' || e.key === 'F') {
        handleToggleFullscreen();
      } else if (mode === 'exploration' && e.key >= '1' && e.key <= '7') {
        const idx = Number(e.key) - 1;
        const targetForce: ForceId | undefined = CELESTIAL_FORCES[idx]?.id;
        if (targetForce) {
          handleExplorationChange({
            ...explorationConfig,
            activeForces: [targetForce],
          });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    entered,
    mode,
    presentationMode,
    midnightOpen,
    recordPanelOpen,
    explorationConfig,
    handleModeChange,
    handleToggleMute,
    handleEnterPresentation,
    handleExitPresentation,
    handleTogglePlay,
    handleRestart,
    handleToggleFullscreen,
    handleExplorationChange,
  ]);

  // Phase 5 Absolute Silence & Presentation Mode suppress all UI for pure unobstructed artwork
  const isAbsoluteSilence = mode !== 'exploration' && telemetry.silenceFactor > 0.35;
  const showChrome =
    entered &&
    !presentationMode &&
    !isAbsoluteSilence &&
    !(mode === 'cinematic' && controlsIdleHidden);

  const audioActiveForRecording = Boolean(audioUnlocked && !muted && soundRef.current?.isActive());

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#030305]"
      data-mode={mode}
      data-phase={telemetry.phaseId}
      data-force={telemetry.dominantForceId}
      data-entered={entered ? 'true' : 'false'}
      data-presentation={presentationMode ? 'true' : 'false'}
      data-midnight-sync={midnightSyncMode}
    >
      {/* Dedicated isolated WebGL canvas container (double-click restores controls in presentation mode) */}
      <div
        ref={canvasMountRef}
        onDoubleClick={() => {
          if (presentationMode) handleExitPresentation();
        }}
        className="fixed inset-0 w-full h-full z-0"
        aria-label="NULL:2027 Real-Time 3D Generative Artwork"
      />

      {/* Graceful fallback if WebGL is unavailable */}
      {webglError && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#030305] px-6 text-center">
          <h1 className="font-display text-4xl tracking-[0.24em] text-[#EAECEF]">NULL:2027</h1>
          <p className="mt-4 max-w-md text-xs font-mono-tech text-[#EAECEF]/65">{webglError}</p>
        </div>
      )}

      {/* Minimal Entry Curtain over live running 3D artwork */}
      {!entered && !webglError && <EntryCurtain onEnter={handleEnter} />}

      {/* Distraction-free Presentation Mode: whisper-quiet restore trigger + 2.4s fading hint */}
      {entered && presentationMode && !isAbsoluteSilence && (
        <>
          {presentHintVisible && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 bg-[#07070B]/80 border border-[#EAECEF]/12 text-[10px] font-mono-tech tracking-[0.18em] uppercase text-[#EAECEF]/70">
              Press P, Esc, or Double-Click To Restore Controls
            </div>
          )}
          <button
            type="button"
            onClick={handleExitPresentation}
            aria-label="Restore Interface Controls"
            title="Restore Controls (P or Esc)"
            className="fixed top-4 right-5 z-30 p-2 bg-[#07070B]/75 border border-[#EAECEF]/18 text-[#EAECEF]/75 opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity duration-300 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </>
      )}

      {/* Top exhibition chrome */}
      {entered && !presentationMode && (
        <TopBar
          mode={mode}
          onModeChange={handleModeChange}
          telemetry={telemetry}
          midnightOpen={midnightOpen}
          midnightSyncMode={midnightSyncMode}
          onToggleMidnight={() => {
            setRecordPanelOpen(false);
            setMidnightOpen((o) => !o);
          }}
          muted={muted}
          audioUnlocked={audioUnlocked}
          onToggleMute={handleToggleMute}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onCaptureScreenshot={handleCaptureScreenshot}
          recordPanelOpen={recordPanelOpen}
          isRecording={recordingStatus.active}
          onToggleRecordPanel={() => {
            setMidnightOpen(false);
            setRecordPanelOpen((o) => !o);
          }}
          onEnterPresentation={handleEnterPresentation}
          visible={showChrome}
          onHoverChange={handleChromeHoverChange}
        />
      )}

      {/* Midnight wall-clock synchronization panel */}
      {entered && !presentationMode && (
        <MidnightPanel
          open={midnightOpen}
          onClose={() => setMidnightOpen(false)}
          syncMode={midnightSyncMode}
          previewTargetMs={previewTargetMs}
          onToggleArmed={handleToggleMidnightArmed}
          onStartPreview={handleStartMidnightPreview}
          onStopSync={handleStopMidnightSync}
        />
      )}

      {/* Synchronized audiovisual WebM capture panel */}
      {entered && !presentationMode && (
        <RecordPanel
          open={recordPanelOpen}
          onClose={() => setRecordPanelOpen(false)}
          config={recordingConfig}
          onConfigChange={setRecordingConfig}
          status={recordingStatus}
          audioActive={audioActiveForRecording}
          onStartRecording={handleStartRecording}
          onStopRecording={handleStopRecording}
        />
      )}

      {/* Code View peripheral telemetry & live GLSL kernel frame */}
      {entered && !presentationMode && mode === 'code' && !isAbsoluteSilence && (
        <CodeViewOverlay telemetry={telemetry} />
      )}

      {/* Bottom collapsible control docks */}
      {entered && !presentationMode && (mode === 'cinematic' || mode === 'code') && (
        <CinematicDock
          telemetry={telemetry}
          isPlaying={isPlaying}
          onTogglePlay={handleTogglePlay}
          onRestart={handleRestart}
          onSeek={handleSeek}
          volume={volume}
          onVolumeChange={handleVolumeChange}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          visible={showChrome}
          onHoverChange={handleChromeHoverChange}
        />
      )}

      {entered && !presentationMode && mode === 'exploration' && (
        <ExplorationDock
          config={explorationConfig}
          onChange={handleExplorationChange}
          qualityTier={qualityTier}
          onQualityChange={handleQualityChange}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          metamorphosisLabel={telemetry.metamorphosisLabel}
          metamorphosisProgress={telemetry.metamorphosisProgress}
          metamorphosisIntensity={telemetry.metamorphosisIntensity}
        />
      )}
    </main>
  );
}

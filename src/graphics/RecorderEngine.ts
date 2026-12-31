import type { RecordingConfig, RecordingStatus } from '../engine/types';

export interface RecorderEnvironment {
  mediaRecorderCtor?: typeof MediaRecorder;
  mediaStreamCtor?: typeof MediaStream;
  createObjectURL?: (blob: Blob) => string;
  now?: () => number;
}

const PREFERRED_MIME_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
] as const;

export function selectSupportedWebmMimeType(
  mediaRecorderCtor: typeof MediaRecorder | undefined = typeof MediaRecorder !== 'undefined'
    ? MediaRecorder
    : undefined
): string | null {
  if (!mediaRecorderCtor) return null;
  if (typeof mediaRecorderCtor.isTypeSupported !== 'function') {
    return 'video/webm';
  }
  for (const candidate of PREFERRED_MIME_TYPES) {
    try {
      if (mediaRecorderCtor.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore probe error and try next codec
    }
  }
  return null;
}

export function isCanvasRecordingSupported(
  canvas: Pick<HTMLCanvasElement, 'captureStream'> | null | undefined,
  env: RecorderEnvironment = {}
): boolean {
  const mr = env.mediaRecorderCtor ?? (typeof MediaRecorder !== 'undefined' ? MediaRecorder : undefined);
  return Boolean(mr && canvas && typeof canvas.captureStream === 'function' && selectSupportedWebmMimeType(mr));
}

/**
 * Synchronized audiovisual WebM recorder combining live WebGL canvas video tracks
 * with the procedural Web Audio MediaStreamAudioDestinationNode.
 * Tracks actual achieved render FPS independently from requested FPS (30/60) and
 * cleanly releases all streams/tracks on stop or disposal.
 */
export class RecorderEngine {
  private mediaRecorder: MediaRecorder | null = null;
  private combinedStream: MediaStream | null = null;
  private canvasStream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private active = false;
  private startMs = 0;
  private renderedFrames = 0;
  private requestedFps: 30 | 60 = 30;
  private hasAudioTrack = false;
  private width = 0;
  private height = 0;
  private mimeType = '';
  private lastError: string | null = null;
  private readonly env: RecorderEnvironment;

  constructor(env: RecorderEnvironment = {}) {
    this.env = env;
  }

  public start(
    canvas: HTMLCanvasElement,
    audioStream: MediaStream | null,
    config: RecordingConfig,
    onComplete: (result: { blobUrl: string; filename: string; achievedFps: number; elapsedSec: number }) => void
  ): RecordingStatus {
    if (this.active) {
      return this.getStatus(canvas);
    }

    const mrCtor =
      this.env.mediaRecorderCtor ?? (typeof MediaRecorder !== 'undefined' ? MediaRecorder : undefined);
    const msCtor =
      this.env.mediaStreamCtor ?? (typeof MediaStream !== 'undefined' ? MediaStream : undefined);
    const nowFn = this.env.now ?? (() => performance.now());

    if (!mrCtor || typeof canvas.captureStream !== 'function') {
      this.lastError = 'Browser does not support Canvas MediaRecorder WebM capture.';
      return this.getStatus(canvas);
    }

    const chosenMime = selectSupportedWebmMimeType(mrCtor);
    if (!chosenMime) {
      this.lastError = 'No compatible WebM codec is supported by this browser.';
      return this.getStatus(canvas);
    }

    try {
      this.canvasStream = canvas.captureStream(config.requestedFps);
      const tracks: MediaStreamTrack[] = [...this.canvasStream.getVideoTracks()];
      const audioTracks = audioStream ? audioStream.getAudioTracks().filter((t) => t.readyState === 'live') : [];
      if (audioTracks.length > 0) {
        tracks.push(...audioTracks);
      }

      this.combinedStream = msCtor ? new msCtor(tracks) : this.canvasStream;
      this.chunks = [];
      this.requestedFps = config.requestedFps;
      this.hasAudioTrack = audioTracks.length > 0;
      this.width = canvas.width;
      this.height = canvas.height;
      this.mimeType = chosenMime;
      this.lastError = null;
      this.startMs = nowFn();
      this.renderedFrames = 0;

      const options: MediaRecorderOptions = {
        mimeType: chosenMime,
        videoBitsPerSecond: config.videoBitsPerSecond,
        ...(this.hasAudioTrack ? { audioBitsPerSecond: 192_000 } : {}),
      };

      const recorder = new mrCtor(this.combinedStream, options);
      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        this.lastError = 'Recording interrupted by encoder error.';
        this.cleanupStreams();
        this.active = false;
      };

      recorder.onstop = () => {
        const elapsedSec = Math.max(0.1, (nowFn() - this.startMs) / 1000);
        const achievedFps = Number((this.renderedFrames / elapsedSec).toFixed(1));
        const blob = new Blob(this.chunks, { type: chosenMime });
        const createUrl = this.env.createObjectURL ?? ((b: Blob) => URL.createObjectURL(b));
        const blobUrl = createUrl(blob);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `NULL-2027-${this.width}x${this.height}-${this.requestedFps}req-${stamp}.webm`;

        this.cleanupStreams();
        this.chunks = [];
        this.mediaRecorder = null;
        this.active = false;
        onComplete({ blobUrl, filename, achievedFps, elapsedSec });
      };

      this.mediaRecorder = recorder;
      this.active = true;
      recorder.start(250);
    } catch (err) {
      this.cleanupStreams();
      this.mediaRecorder = null;
      this.active = false;
      this.lastError = err instanceof Error ? err.message : 'Unable to initialize audiovisual recording.';
    }

    return this.getStatus(canvas);
  }

  public notifyFrameRendered(): void {
    if (this.active) {
      this.renderedFrames++;
    }
  }

  public stop(): boolean {
    if (!this.active || !this.mediaRecorder) return false;
    try {
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
        return true;
      }
    } catch {
      this.cleanupStreams();
      this.active = false;
    }
    return false;
  }

  private cleanupStreams(): void {
    // Only stop the canvas capture tracks; never stop the live SoundEngine audio destination track
    if (this.canvasStream) {
      for (const track of this.canvasStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track cleanup error
        }
      }
    }
    this.canvasStream = null;
    this.combinedStream = null;
  }

  public getStatus(canvas?: Pick<HTMLCanvasElement, 'width' | 'height' | 'captureStream'> | null): RecordingStatus {
    const nowFn = this.env.now ?? (() => performance.now());
    const elapsedSec = this.active ? Math.max(0, (nowFn() - this.startMs) / 1000) : 0;
    const achievedFps =
      this.active && elapsedSec >= 0.25
        ? Number((this.renderedFrames / elapsedSec).toFixed(1))
        : 0;

    return {
      active: this.active,
      supported: isCanvasRecordingSupported(canvas, this.env),
      requestedFps: this.requestedFps,
      achievedFps,
      elapsedSec,
      hasAudioTrack: this.hasAudioTrack,
      width: canvas?.width ?? this.width,
      height: canvas?.height ?? this.height,
      mimeType: this.mimeType,
      error: this.lastError,
    };
  }

  public dispose(): void {
    if (this.active && this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.onstop = null;
        this.mediaRecorder.stop();
      } catch {
        // Ignore teardown error
      }
    }
    this.cleanupStreams();
    this.chunks = [];
    this.mediaRecorder = null;
    this.active = false;
  }
}

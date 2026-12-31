import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeededRng, formatSeedHex, normalizeSeed } from './prng';
import { evaluateCinematicTimeline, getPhaseAtTime } from './timeline';
import { buildGlyph2027Structure, sampleGlyph2027Particles } from './glyph2027';
import { MetamorphosisController, resolveMetamorphosisKind } from './metamorphosis';
import {
  MIDNIGHT_ARRIVAL_WINDOW_MS,
  REBIRTH_IMPACT_SEC,
  computeMidnightStatus,
  computeMidnightSyncTimeline,
  createMidnightPreviewTarget,
} from './midnight';
import {
  RecorderEngine,
  isCanvasRecordingSupported,
  selectSupportedWebmMimeType,
} from '../graphics/RecorderEngine';

test('deterministic PRNG produces identical sequences for identical seeds', () => {
  const rngA = createSeededRng(2027);
  const rngB = createSeededRng(2027);
  const rngC = createSeededRng(4096);

  const seqA = Array.from({ length: 12 }, () => rngA());
  const seqB = Array.from({ length: 12 }, () => rngB());
  const seqC = Array.from({ length: 12 }, () => rngC());

  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
  assert.equal(normalizeSeed(0), 2027);
  assert.equal(formatSeedHex(2027), '0x0007EB');
});

test('cinematic timeline visits all 7 phases in sequence and preserves exact 0.7s silence', () => {
  assert.equal(getPhaseAtTime(2).id, 1);
  assert.equal(getPhaseAtTime(25).id, 2);
  assert.equal(getPhaseAtTime(52).id, 3);
  assert.equal(getPhaseAtTime(64).id, 4);
  assert.equal(getPhaseAtTime(68.85).id, 5);
  assert.equal(getPhaseAtTime(75).id, 6);
  assert.equal(getPhaseAtTime(84).id, 7);
  assert.equal(getPhaseAtTime(240).id, 7); // Eternity continues indefinitely

  // Verify Phase 5 silence window drops energy near zero
  const silenceState = evaluateCinematicTimeline(68.85);
  assert.equal(silenceState.phase.id, 5);
  assert.ok(silenceState.silenceFactor > 0.95);
  assert.ok(silenceState.energyLevel < 0.05);

  // Verify Phase 6 rebirth assembles the 3D 2027 sculpture
  const rebirthState = evaluateCinematicTimeline(75.5);
  assert.equal(rebirthState.phase.id, 6);
  assert.ok(rebirthState.glyph2027Factor > 0.95);

  // Verify force weights remain normalized across the timeline
  for (const t of [0, 12, 23, 39, 53, 66, 68.85, 74, 95]) {
    const state = evaluateCinematicTimeline(t);
    const weightSum = state.forceWeights.reduce((acc, w) => acc + w, 0);
    assert.ok(Math.abs(weightSum - 1.0) < 1e-4, `weightSum at t=${t} was ${weightSum}`);
  }
});

test('timeline eliminates verified discontinuities across all phase boundaries and dense sweep', () => {
  const auditedBoundaries = [9.5, 47.5, 59.5, 68.5, 69.2, 80.5];
  for (const b of auditedBoundaries) {
    const before = evaluateCinematicTimeline(b - 0.02);
    const after = evaluateCinematicTimeline(b + 0.02);
    let maxWeightDelta = 0;
    for (let i = 0; i < 7; i++) {
      maxWeightDelta = Math.max(maxWeightDelta, Math.abs(after.forceWeights[i] - before.forceWeights[i]));
    }
    const camDist = Math.hypot(
      after.cameraPosition.x - before.cameraPosition.x,
      after.cameraPosition.y - before.cameraPosition.y,
      after.cameraPosition.z - before.cameraPosition.z
    );
    assert.ok(
      maxWeightDelta < 0.03,
      `Discontinuous force weight jump at ${b}s: maxDelta=${maxWeightDelta.toFixed(4)}`
    );
    assert.ok(
      camDist < 0.35,
      `Discontinuous camera jump at ${b}s: dist=${camDist.toFixed(4)}`
    );
    assert.ok(
      Math.abs(after.fieldIntensity - before.fieldIntensity) < 0.05,
      `Discontinuous fieldIntensity jump at ${b}s`
    );
  }

  // Dense 0.05s sweep from 0s to 125s (including Eternity infinite cycle)
  const seenKinds = new Set<number>();
  let prev = evaluateCinematicTimeline(0);
  for (let step = 1; step <= 2500; step++) {
    const t = step * 0.05;
    const cur = evaluateCinematicTimeline(t);

    if (cur.metamorphosis.active && cur.metamorphosis.kind >= 0 && cur.metamorphosis.intensity > 0.35) {
      seenKinds.add(cur.metamorphosis.kind);
    }

    let maxW = 0;
    for (let i = 0; i < 7; i++) {
      maxW = Math.max(maxW, Math.abs(cur.forceWeights[i] - prev.forceWeights[i]));
    }
    assert.ok(maxW < 0.04, `Weight discontinuity at t=${t.toFixed(2)}s: delta=${maxW.toFixed(4)}`);

    const camStep = Math.hypot(
      cur.cameraPosition.x - prev.cameraPosition.x,
      cur.cameraPosition.y - prev.cameraPosition.y,
      cur.cameraPosition.z - prev.cameraPosition.z
    );
    assert.ok(camStep < 0.65, `Camera jump at t=${t.toFixed(2)}s: step=${camStep.toFixed(4)}`);

    const inRebirthIgnition = t >= 69.15 && t <= 70.1;
    const inSilenceDrop = t >= 68.2 && t <= 68.7;
    if (!inRebirthIgnition && !inSilenceDrop) {
      assert.ok(
        Math.abs(cur.energyLevel - prev.energyLevel) < 0.09,
        `Energy jump at t=${t.toFixed(2)}s: delta=${Math.abs(cur.energyLevel - prev.energyLevel).toFixed(4)}`
      );
      assert.ok(
        Math.abs(cur.bloomIntensity - prev.bloomIntensity) < 0.08,
        `Bloom jump at t=${t.toFixed(2)}s`
      );
    }

    prev = cur;
  }

  // Verify all 7 bespoke metamorphoses (including 6: Genesis -> Solaris in Eternity) occur
  for (let k = 0; k < 7; k++) {
    assert.ok(seenKinds.has(k), `Expected metamorphosis kind ${k} to occur across timeline`);
  }
});

test('MetamorphosisController preserves exact weights and dual-channel deformation across mid-flight interruptions', () => {
  // Cyclic transition kind mapping
  for (let i = 0; i < 7; i++) {
    assert.equal(resolveMetamorphosisKind(i, (i + 1) % 7), i);
  }

  const ctrl = new MetamorphosisController(['solaris'], 3.0);
  ctrl.setTargetForces(['lunaria'], 3.0);

  let prevW = [...ctrl.getWeights()];
  let peakIntensity = 0;
  for (let i = 0; i < 24; i++) {
    // Advance 1.2s (40% of 3.0s) in 50ms steps
    const { weights, state } = ctrl.step(0.05);
    peakIntensity = Math.max(peakIntensity, state.intensity);
    assert.equal(state.kind, 0);
    let maxStep = 0;
    for (let j = 0; j < 7; j++) {
      maxStep = Math.max(maxStep, Math.abs(weights[j] - prevW[j]));
    }
    assert.ok(maxStep < 0.06, `Large step during Solaris->Lunaria: ${maxStep}`);
    prevW = [...weights];
  }
  assert.ok(peakIntensity > 0.7, 'Expected strong mid-transition intensity');

  // Interrupt mid-flight at 40% and redirect to Gravitas
  const beforeInterruptW = [...ctrl.getWeights()];
  const beforeState = ctrl.getState();
  ctrl.setTargetForces(['gravitas'], 2.4);

  const immediateW = ctrl.getWeights();
  let immediateJump = 0;
  for (let j = 0; j < 7; j++) {
    immediateJump = Math.max(immediateJump, Math.abs(immediateW[j] - beforeInterruptW[j]));
  }
  assert.equal(immediateJump, 0, 'Mid-flight interruption must preserve exact live weights (zero snap)');

  // Verify exact dual-channel deformation hand-off (zero visual pop!)
  const afterInterruptState = ctrl.getState();
  assert.equal(afterInterruptState.prevKind, beforeState.kind, 'Previous morph kind must carry over');
  assert.equal(afterInterruptState.prevProgress, beforeState.progress, 'Previous morph progress must carry over');
  assert.ok(
    Math.abs(afterInterruptState.prevIntensity - beforeState.intensity) < 1e-6,
    'Previous morph intensity must match exact pre-interrupt intensity'
  );
  assert.equal(afterInterruptState.intensity, 0, 'New morph channel must start cleanly at 0 intensity');

  // Step forward and confirm prevIntensity decays monotonically to 0 while new intensity rises smoothly
  let lastPrevInt = afterInterruptState.prevIntensity;
  for (let i = 0; i < 16; i++) {
    const { state } = ctrl.step(0.05);
    assert.ok(state.prevIntensity <= lastPrevInt + 1e-6, 'Carry-over deformation must decay monotonically');
    lastPrevInt = state.prevIntensity;
  }
  assert.equal(lastPrevInt, 0, 'Carry-over deformation must finish decaying cleanly');

  // Run to completion and verify convergence on Gravitas
  for (let i = 0; i < 50; i++) {
    ctrl.step(0.05);
  }
  const finalW = ctrl.getWeights();
  assert.ok(Math.abs(finalW[2] - 1.0) < 1e-4, `Expected Gravitas=1.0, got ${finalW[2]}`);
  assert.equal(ctrl.getState().active, false);
});

test('changing transition duration mid-flight produces zero jump in weights, progress, or intensity', () => {
  const ctrl = new MetamorphosisController(['gravitas'], 4.0);
  ctrl.setTargetForces(['nihil'], 4.0);

  // Advance 1.6s (40% of 4.0s)
  for (let i = 0; i < 32; i++) {
    ctrl.step(0.05);
  }
  const weightsBefore = [...ctrl.getWeights()];
  const stateBefore = ctrl.getState();

  // Dramatically shorten duration mid-flight (4.0s -> 1.2s)
  ctrl.setDuration(1.2);
  const weightsAfterShorten = [...ctrl.getWeights()];
  const stateAfterShorten = ctrl.getState();
  assert.deepEqual(weightsAfterShorten, weightsBefore);
  assert.ok(Math.abs(stateAfterShorten.progress - stateBefore.progress) < 1e-9);
  assert.ok(Math.abs(stateAfterShorten.intensity - stateBefore.intensity) < 1e-9);

  // Lengthen duration mid-flight (1.2s -> 6.5s)
  ctrl.setDuration(6.5);
  const stateAfterLengthen = ctrl.getState();
  assert.ok(Math.abs(stateAfterLengthen.progress - stateBefore.progress) < 1e-9);
  assert.ok(Math.abs(stateAfterLengthen.intensity - stateBefore.intensity) < 1e-9);

  // Next tiny step advances smoothly with zero spike
  const { weights: nextW } = ctrl.step(0.05);
  let maxDelta = 0;
  for (let i = 0; i < 7; i++) {
    maxDelta = Math.max(maxDelta, Math.abs(nextW[i] - weightsBefore[i]));
  }
  assert.ok(maxDelta < 0.025, `Expected tiny smooth step after duration change, got ${maxDelta}`);
});

test('multi-force Combine synthesis transitions remain normalized and continuous', () => {
  const ctrl = new MetamorphosisController(['solaris'], 2.4);
  ctrl.setTargetForces(['solaris', 'quanta', 'chronos'], 2.4);

  let prevW = [...ctrl.getWeights()];
  for (let i = 0; i < 55; i++) {
    const { weights } = ctrl.step(0.05);
    const sum = weights.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1.0) < 1e-5, `Combine weights drifted from 1.0: ${sum}`);
    for (let j = 0; j < 7; j++) {
      assert.ok(Math.abs(weights[j] - prevW[j]) < 0.06, 'Abrupt jump during Combine morph');
    }
    prevW = [...weights];
  }

  const settled = ctrl.getWeights();
  assert.ok(Math.abs(settled[0] - 1 / 3) < 1e-3);
  assert.ok(Math.abs(settled[4] - 1 / 3) < 1e-3);
  assert.ok(Math.abs(settled[5] - 1 / 3) < 1e-3);
});

test('3D 2027 glyph structure and particle sampler produce finite symmetric coordinates', () => {
  const structure = buildGlyph2027Structure();
  assert.ok(structure.segments.length > 80);
  assert.ok(structure.bounds.minX < -5 && structure.bounds.maxX > 5);

  const particlesA = sampleGlyph2027Particles(500, 2027);
  const particlesB = sampleGlyph2027Particles(500, 2027);
  assert.equal(particlesA.length, 1500);
  assert.deepEqual(particlesA, particlesB);

  for (let i = 0; i < particlesA.length; i++) {
    assert.ok(Number.isFinite(particlesA[i]), `non-finite coordinate at ${i}`);
  }
});

test('midnight wall-clock sync aligns Rebirth Impact (69.2s) to exact 00:00:00 and recovers from throttling', () => {
  const before = computeMidnightStatus(new Date(2026, 11, 31, 23, 59, 30, 0));
  assert.equal(before.targetYear, 2027);
  assert.equal(before.seconds, 30);
  assert.equal(before.isWithinFinalMinute, true);
  assert.equal(before.isWithinSequenceWindow, true);
  assert.equal(before.hasArrivedInWindow, false);

  const arrived = computeMidnightStatus(new Date(2027, 0, 1, 0, 0, 5, 0));
  assert.equal(arrived.targetYear, 2027);
  assert.equal(arrived.hasArrivedInWindow, true);
  assert.equal(arrived.remainingMs, 0);

  const post = computeMidnightStatus(new Date(2027, 5, 15, 12, 0, 0, 0));
  assert.equal(post.isPost2027, true);
  assert.equal(post.targetYear, 2028);

  // Wall-clock sync timeline checks against Jan 1, 2027 00:00:00.000
  const midnightMs = new Date(2027, 0, 1, 0, 0, 0, 0).getTime();

  // T-120s -> standby
  const standby = computeMidnightSyncTimeline(midnightMs - 120_000, midnightMs);
  assert.equal(standby.stage, 'standby');
  assert.equal(standby.timelineSec, null);
  assert.ok(Math.abs(standby.secUntilLaunch - (120 - REBIRTH_IMPACT_SEC)) < 1e-3);

  // T-69.2s -> Phase 1 starts at 0.0s
  const launch = computeMidnightSyncTimeline(midnightMs - REBIRTH_IMPACT_SEC * 1000, midnightMs);
  assert.equal(launch.stage, 'countdown-sync');
  assert.ok(Math.abs((launch.timelineSec ?? -1) - 0.0) < 1e-6);

  // T-0.7s -> Phase 5 Absolute Silence starts at 68.5s
  const silenceStart = computeMidnightSyncTimeline(midnightMs - 700, midnightMs);
  assert.equal(silenceStart.stage, 'countdown-sync');
  assert.ok(Math.abs((silenceStart.timelineSec ?? -1) - 68.5) < 1e-6);

  // Exact 00:00:00.000 -> Phase 6 Rebirth Impact at exact 69.2s!
  const exactMidnight = computeMidnightSyncTimeline(midnightMs, midnightMs);
  assert.equal(exactMidnight.stage, 'arrived');
  assert.equal(exactMidnight.timelineSec, REBIRTH_IMPACT_SEC);
  assert.equal(evaluateCinematicTimeline(exactMidnight.timelineSec!).phase.id, 6);

  // Simulated tab throttle recovery: jump 25 seconds of wall-clock time without intermediate frames
  const afterThrottle = computeMidnightSyncTimeline(midnightMs + 4400, midnightMs);
  assert.equal(afterThrottle.stage, 'arrived');
  assert.ok(Math.abs((afterThrottle.timelineSec ?? 0) - 73.6) < 1e-6);
  assert.ok(evaluateCinematicTimeline(afterThrottle.timelineSec!).glyph2027Factor > 0.9);

  // After arrival window -> returns to normal free playback
  const postSync = computeMidnightSyncTimeline(midnightMs + MIDNIGHT_ARRIVAL_WINDOW_MS + 5000, midnightMs);
  assert.equal(postSync.stage, 'post');
  assert.equal(postSync.timelineSec, null);

  // Preview target helper
  const now = 1_700_000_000_000;
  const previewTarget = createMidnightPreviewTarget(now, 14);
  assert.equal(previewTarget - now, 14_000);
});

test('RecorderEngine handles unsupported browsers, 30/60 FPS tracking, A+V muxing, and clean disposal', () => {
  // 1. Unsupported browser graceful fallback
  assert.equal(selectSupportedWebmMimeType(undefined), null);
  assert.equal(isCanvasRecordingSupported(null, { mediaRecorderCtor: undefined }), false);

  const unsupportedRec = new RecorderEngine({ mediaRecorderCtor: undefined });
  const dummyCanvas = { width: 1920, height: 1080 } as HTMLCanvasElement;
  const unsupportedStatus = unsupportedRec.start(
    dummyCanvas,
    null,
    { requestedFps: 60, videoBitsPerSecond: 12_000_000, fromBeginning: false },
    () => {}
  );
  assert.equal(unsupportedStatus.active, false);
  assert.equal(unsupportedStatus.supported, false);
  assert.ok(unsupportedStatus.error && unsupportedStatus.error.length > 0);

  // 2. Full A+V recording lifecycle with mock MediaRecorder & wall-clock
  let fakeNow = 1000;
  let videoTrackStopped = false;
  let audioTrackStopped = false;

  const mockVideoTrack = {
    kind: 'video',
    readyState: 'live',
    stop: () => {
      videoTrackStopped = true;
    },
  } as unknown as MediaStreamTrack;

  const mockAudioTrack = {
    kind: 'audio',
    readyState: 'live',
    stop: () => {
      audioTrackStopped = true;
    },
  } as unknown as MediaStreamTrack;

  const mockCanvasStream = {
    getVideoTracks: () => [mockVideoTrack],
    getTracks: () => [mockVideoTrack],
  } as unknown as MediaStream;

  const mockAudioStream = {
    getAudioTracks: () => [mockAudioTrack],
  } as unknown as MediaStream;

  let capturedTracks: MediaStreamTrack[] = [];
  class MockMediaStream {
    public tracks: MediaStreamTrack[];
    constructor(tracks: MediaStreamTrack[] = []) {
      this.tracks = tracks;
      capturedTracks = tracks;
    }
  }

  let capturedOptions: MediaRecorderOptions | undefined;
  class MockMediaRecorder {
    public state: RecordingState = 'inactive';
    public ondataavailable: ((ev: BlobEvent) => void) | null = null;
    public onstop: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    static isTypeSupported(mime: string) {
      return mime === 'video/webm;codecs=vp9,opus';
    }
    constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
      capturedOptions = options;
    }
    start() {
      this.state = 'recording';
      this.ondataavailable?.({ data: new Blob(['chunk-1'], { type: 'video/webm' }) } as BlobEvent);
    }
    stop() {
      this.state = 'inactive';
      this.onstop?.();
    }
  }

  const mockCanvas = {
    width: 1440,
    height: 900,
    captureStream: (_fps?: number) => mockCanvasStream,
  } as unknown as HTMLCanvasElement;

  const engine = new RecorderEngine({
    mediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
    mediaStreamCtor: MockMediaStream as unknown as typeof MediaStream,
    createObjectURL: () => 'blob:null-2027-test',
    now: () => fakeNow,
  });

  assert.equal(
    isCanvasRecordingSupported(mockCanvas, {
      mediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
    }),
    true
  );

  const completedResults: Array<{
    blobUrl: string;
    filename: string;
    achievedFps: number;
    elapsedSec: number;
  }> = [];
  const started = engine.start(
    mockCanvas,
    mockAudioStream,
    { requestedFps: 60, videoBitsPerSecond: 12_000_000, fromBeginning: false },
    (res) => {
      completedResults.push(res);
    }
  );

  assert.equal(started.active, true);
  assert.equal(started.requestedFps, 60);
  assert.equal(started.hasAudioTrack, true);
  assert.equal(started.mimeType, 'video/webm;codecs=vp9,opus');
  assert.equal(capturedTracks.length, 2, 'Should mux both canvas video and Web Audio tracks');
  assert.equal(capturedOptions?.videoBitsPerSecond, 12_000_000);

  // Simulate 2.0 seconds of rendering at 45 actual FPS (distinct from 60 requested FPS!)
  for (let f = 0; f < 90; f++) {
    engine.notifyFrameRendered();
  }
  fakeNow += 2000;

  const midStatus = engine.getStatus(mockCanvas);
  assert.equal(midStatus.requestedFps, 60);
  assert.equal(midStatus.achievedFps, 45);
  assert.equal(midStatus.elapsedSec, 2);

  assert.equal(engine.stop(), true);
  assert.equal(completedResults.length, 1);
  const completedResult = completedResults[0];
  assert.equal(completedResult.blobUrl, 'blob:null-2027-test');
  assert.equal(completedResult.achievedFps, 45);
  assert.ok(completedResult.filename.includes('1440x900-60req'));
  assert.equal(videoTrackStopped, true, 'Canvas capture video track must be stopped on cleanup');
  assert.equal(audioTrackStopped, false, 'Live Web Audio destination track must NOT be stopped on cleanup');

  // Verify idle state after stop
  assert.equal(engine.getStatus(mockCanvas).active, false);
});

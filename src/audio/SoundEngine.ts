import type { ForceId, ForceWeights } from '../engine/types';

export interface AudioFrameInput {
  elapsedSec: number;
  energyLevel: number;
  silenceFactor: number;
  collapseFactor: number;
  glyph2027Factor: number;
  dominantForce: ForceId;
  forceWeights: ForceWeights;
  metamorphosisIntensity: number;
  timeDilation: number;
  isPlaying: boolean;
}

const FORCE_BASE_FREQS_BY_INDEX: readonly [number, number, number][] = [
  [55.0, 110.0, 164.81],   // 0 Solaris — A1, A2, E3 warm radiant fifth
  [65.41, 196.0, 293.66],  // 1 Lunaria — C2, G3, D4 crystalline open fifth
  [41.2, 82.41, 116.54],   // 2 Gravitas — E1, E2, Bb2 deep gravitational tritone tension
  [36.71, 73.42, 110.0],   // 3 Nihil — D1, D2, A2 hollow dark void
  [73.42, 164.81, 246.94], // 4 Quanta — D2, E3, B3 suspended harmonic cluster
  [55.0, 130.81, 196.0],   // 5 Chronos — A1, C3, G3 architectural clockwork minor 7th
  [65.41, 130.81, 196.0],  // 6 Genesis — C2, C3, G3 monumental harmonic triad
];

/**
 * 100% Procedural Web Audio API Celestial Sound Engine.
 * Initializes strictly after an intentional user gesture.
 * Features:
 * - Continuous 7-force weighted spectral interpolation (zero pitch stepping)
 * - Master DynamicsCompressor limiter preventing clipping during rebirth impact
 * - Subtle stereo spatial shimmer atmosphere & pre-midnight progressive tension
 * - Deliberate near-total silence in Phase 5 followed by warm stereo rebirth impact
 * - Live MediaStreamAudioDestinationNode tap for synchronized WebM audiovisual recording
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private envGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private shimmerGain: GainNode | null = null;
  private shimmerPan: StereoPannerNode | null = null;
  private tensionGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timeDomainBuf: Float32Array<ArrayBuffer> | null = null;

  private oscSub: OscillatorNode | null = null;
  private oscMid: OscillatorNode | null = null;
  private oscHigh: OscillatorNode | null = null;
  private oscDetune: OscillatorNode | null = null;
  private oscTension: OscillatorNode | null = null;
  private noiseGain: GainNode | null = null;
  private reverbSendGain: GainNode | null = null;

  private initialized = false;
  private muted = false;
  private volume = 0.65;
  private lastChronosTick = -1;
  private rebirthTriggered = false;

  public async unlock(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.initialized) {
      try {
        this.ctx = new AudioCtx();
        this.buildGraph(this.ctx);
        this.initialized = true;
      } catch {
        return false;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    return true;
  }

  private createSyntheticReverb(ctx: AudioContext): ConvolverNode {
    const convolver = ctx.createConvolver();
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * 3.4);
    const impulse = ctx.createBuffer(2, length, rate);

    // Gently low-pass smoothed stereo hall impulse for warm, non-harsh spatial depth
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 3.0);
        const white = Math.random() * 2 - 1;
        prev = prev * 0.42 + white * 0.58;
        data[i] = prev * decay * 0.36;
      }
    }
    convolver.buffer = impulse;
    return convolver;
  }

  private buildGraph(ctx: AudioContext): void {
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    // Gentle master limiter guarantees zero digital clipping even during Rebirth peak
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -6.0;
    this.limiter.knee.value = 12.0;
    this.limiter.ratio.value = 10.0;
    this.limiter.attack.value = 0.005;
    this.limiter.release.value = 0.18;

    this.envGain = ctx.createGain();
    this.envGain.gain.value = 0.0001;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.timeDomainBuf = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));

    const reverb = this.createSyntheticReverb(ctx);
    this.reverbSendGain = ctx.createGain();
    this.reverbSendGain.gain.value = 0.42;
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.68;

    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 280;
    this.droneFilter.Q.value = 1.9;

    // 5-voice harmonic drone, shimmer & pre-midnight tension stack
    this.oscSub = ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 55;

    this.oscMid = ctx.createOscillator();
    this.oscMid.type = 'triangle';
    this.oscMid.frequency.value = 110;

    this.oscDetune = ctx.createOscillator();
    this.oscDetune.type = 'sawtooth';
    this.oscDetune.frequency.value = 55.28;

    this.oscHigh = ctx.createOscillator();
    this.oscHigh.type = 'sine';
    this.oscHigh.frequency.value = 220;

    this.oscTension = ctx.createOscillator();
    this.oscTension.type = 'sine';
    this.oscTension.frequency.value = 165;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.30;
    const midGain = ctx.createGain();
    midGain.gain.value = 0.12;
    const detuneGain = ctx.createGain();
    detuneGain.gain.value = 0.048;

    this.shimmerGain = ctx.createGain();
    this.shimmerGain.gain.value = 0.065;

    this.tensionGain = ctx.createGain();
    this.tensionGain.gain.value = 0.0001;

    if (typeof ctx.createStereoPanner === 'function') {
      this.shimmerPan = ctx.createStereoPanner();
      this.shimmerPan.pan.value = 0;
    }

    // Softly filtered cosmic air noise texture
    const noiseLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) nd[i] = Math.random() * 2 - 1;
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 480;
    noiseFilter.Q.value = 3.0;

    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0.012;

    this.oscSub.connect(subGain).connect(this.droneFilter);
    this.oscMid.connect(midGain).connect(this.droneFilter);
    this.oscDetune.connect(detuneGain).connect(this.droneFilter);
    this.oscTension.connect(this.tensionGain).connect(this.droneFilter);

    if (this.shimmerPan) {
      this.oscHigh.connect(this.shimmerGain).connect(this.shimmerPan).connect(this.droneFilter);
    } else {
      this.oscHigh.connect(this.shimmerGain).connect(this.droneFilter);
    }
    noiseSrc.connect(noiseFilter).connect(this.noiseGain).connect(this.droneFilter);

    this.droneFilter.connect(this.envGain);
    this.envGain.connect(dryGain).connect(this.masterGain);
    this.envGain.connect(reverb).connect(this.reverbSendGain).connect(this.masterGain);

    this.masterGain.connect(this.limiter);
    this.limiter.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // MediaStreamAudioDestinationNode tap for synchronized WebM recording
    if (typeof ctx.createMediaStreamDestination === 'function') {
      this.recordDest = ctx.createMediaStreamDestination();
      this.limiter.connect(this.recordDest);
    }

    this.oscSub.start();
    this.oscMid.start();
    this.oscDetune.start();
    this.oscHigh.start();
    this.oscTension.start();
    noiseSrc.start();
  }

  public getAudioStream(): MediaStream | null {
    if (!this.initialized || !this.recordDest || !this.isActive() || this.muted) {
      return null;
    }
    return this.recordDest.stream;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, now, 0.08);
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain && !this.muted) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.volume, now, 0.06);
    }
  }

  public isActive(): boolean {
    return this.initialized && this.ctx?.state === 'running';
  }

  public update(frame: AudioFrameInput): void {
    if (!this.initialized || !this.ctx || !this.envGain || !this.droneFilter) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const w = frame.forceWeights;
    const morph = Math.max(0, Math.min(1, frame.metamorphosisIntensity));

    // Continuous weighted harmonic voice pitch across all 7 celestial forces (zero discrete jump)
    let fSub = 0;
    let fMid = 0;
    let fHigh = 0;
    let wSum = 0;
    for (let i = 0; i < 7; i++) {
      const wi = w[i];
      wSum += wi;
      fSub += FORCE_BASE_FREQS_BY_INDEX[i][0] * wi;
      fMid += FORCE_BASE_FREQS_BY_INDEX[i][1] * wi;
      fHigh += FORCE_BASE_FREQS_BY_INDEX[i][2] * wi;
    }
    if (wSum > 1e-4) {
      fSub /= wSum;
      fMid /= wSum;
      fHigh /= wSum;
    } else {
      fSub = 55;
      fMid = 110;
      fHigh = 164.81;
    }

    // Progressive tension lift before midnight (Phase 4) + graceful post-2027 harmonic release
    const collapseLift = 1 + frame.collapseFactor * 0.48;
    const postRelease = frame.elapsedSec > 74.0 ? Math.min(1, (frame.elapsedSec - 74.0) / 10.0) : 0;
    const highOctaveLift = 1 + frame.glyph2027Factor * 0.88 * (1 - postRelease * 0.25);

    this.oscSub?.frequency.setTargetAtTime(fSub * collapseLift, now, 0.26);
    this.oscMid?.frequency.setTargetAtTime(fMid * collapseLift, now, 0.26);
    this.oscDetune?.frequency.setTargetAtTime(
      fSub * (1.0045 + morph * 0.007) * collapseLift,
      now,
      0.26
    );
    this.oscHigh?.frequency.setTargetAtTime(fHigh * highOctaveLift, now, 0.30);

    // Subtle rising tension fifth voice only during Phase 4 compression (vanishes cleanly in silence)
    if (this.oscTension && this.tensionGain) {
      const tensionFreq = fMid * (1.5 + frame.collapseFactor * 0.55);
      this.oscTension.frequency.setTargetAtTime(tensionFreq, now, 0.18);
      const tensionAmp = frame.collapseFactor * frame.collapseFactor * 0.095 * (1 - frame.silenceFactor);
      this.tensionGain.gain.setTargetAtTime(Math.max(0.0001, tensionAmp), now, 0.14);
    }

    // Gentle stereo atmospheric motion on the shimmer layer
    if (this.shimmerPan) {
      const pan = Math.sin(frame.elapsedSec * 0.23) * (0.28 + morph * 0.14);
      this.shimmerPan.pan.setTargetAtTime(pan, now, 0.35);
    }

    // Filter breathes open during energy/morph/tension swells and settles softly after 2027
    const targetCutoff =
      150 +
      frame.energyLevel * 880 +
      morph * 420 +
      frame.collapseFactor * 1450 +
      frame.glyph2027Factor * 640 * (1 - postRelease * 0.22);
    this.droneFilter.frequency.setTargetAtTime(Math.min(3900, targetCutoff), now, 0.16);

    if (this.shimmerGain) {
      const shimmerLvl =
        0.036 +
        frame.glyph2027Factor * 0.135 +
        w[1] * 0.082 +
        w[4] * 0.048 +
        morph * 0.038;
      this.shimmerGain.gain.setTargetAtTime(shimmerLvl, now, 0.24);
    }

    if (this.noiseGain) {
      const airLvl =
        0.008 +
        frame.collapseFactor * 0.068 +
        frame.energyLevel * 0.02 +
        morph * 0.026;
      this.noiseGain.gain.setTargetAtTime(airLvl, now, 0.16);
    }

    // Subtle reverb expansion after 2027 rebirth for atmospheric release into Eternity
    if (this.reverbSendGain) {
      const wetTarget = 0.38 + frame.glyph2027Factor * 0.16 + postRelease * 0.10;
      this.reverbSendGain.gain.setTargetAtTime(wetTarget, now, 0.45);
    }

    // Master envelope: deliberate near-total silence during Phase 5 or when paused
    const inSilence = frame.silenceFactor > 0.35;
    const targetEnv = !frame.isPlaying
      ? 0.0001
      : inSilence
      ? 0.0001
      : Math.max(0.055, Math.min(0.84, 0.15 + frame.energyLevel * 0.58));
    this.envGain.gain.setTargetAtTime(targetEnv, now, inSilence ? 0.032 : 0.18);

    // Trigger monumental rebirth harmonic chime + sub impact at Phase 6 entry (69.2s)
    // Allows graceful recovery up to 71.2s if a browser tab wakes up slightly past 00:00:00
    if (frame.elapsedSec >= 69.2 && frame.elapsedSec < 71.2 && !this.rebirthTriggered) {
      this.rebirthTriggered = true;
      this.triggerRebirthImpact();
    } else if (frame.elapsedSec < 68.0) {
      this.rebirthTriggered = false;
    }

    // Restrained, organic Chronos escapement impulse (soft alternating accents, never repetitive)
    const chronosW = w[5];
    if (frame.isPlaying && chronosW > 0.38 && frame.silenceFactor < 0.18) {
      const tickIdx = Math.floor(frame.elapsedSec * 1.5);
      if (tickIdx !== this.lastChronosTick) {
        this.lastChronosTick = tickIdx;
        this.triggerClockImpulse(Math.abs(frame.timeDilation), chronosW, tickIdx % 2 === 0);
      }
    }
  }

  private triggerRebirthImpact(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Warm sub-bass expansion sweeping 114Hz -> 34Hz (routed through master limiter)
    const boomOsc = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(114, now);
    boomOsc.frequency.exponentialRampToValueAtTime(34, now + 2.6);
    boomGain.gain.setValueAtTime(0.001, now);
    boomGain.gain.linearRampToValueAtTime(0.52, now + 0.045);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
    boomOsc.connect(boomGain).connect(this.masterGain);
    boomOsc.start(now);
    boomOsc.stop(now + 3.9);

    // Luminous cathedral rebirth chord (C3, G3, C4, G4, D5, E5, B5) with stereo spread & long atmospheric release
    const chord = [130.81, 196.0, 261.63, 392.0, 587.33, 659.25, 987.77];
    const pans = [0, -0.25, 0.25, -0.42, 0.42, -0.58, 0.58];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.058 / (1 + i * 0.24), now + 0.38 + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 6.8);

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = pans[i] ?? 0;
        osc.connect(gain).connect(panner).connect(this.masterGain!);
      } else {
        osc.connect(gain).connect(this.masterGain!);
      }
      osc.start(now + i * 0.045);
      osc.stop(now + 7.0);
    });
  }

  private triggerClockImpulse(speed: number, chronosWeight = 1, accented = true): void {
    if (!this.ctx || !this.masterGain || speed < 0.18) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const amp = (accented ? 0.026 : 0.015) * Math.max(0.15, Math.min(1, chronosWeight));
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accented ? 1080 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.038);
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Samples live waveform and RMS directly from Web Audio AnalyserNode for Code View.
   */
  public getLiveSample(): { rms: number; waveform: number[] } {
    if (!this.analyser || !this.timeDomainBuf || !this.isActive() || this.muted) {
      return { rms: 0, waveform: [] };
    }
    this.analyser.getFloatTimeDomainData(this.timeDomainBuf);
    let sumSq = 0;
    const out: number[] = [];
    const stride = 2;
    for (let i = 0; i < this.timeDomainBuf.length; i += stride) {
      const v = this.timeDomainBuf[i];
      sumSq += v * v;
      out.push(v);
    }
    const rms = Math.sqrt(sumSq / Math.max(1, out.length));
    return { rms, waveform: out };
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.recordDest = null;
    this.initialized = false;
  }
}

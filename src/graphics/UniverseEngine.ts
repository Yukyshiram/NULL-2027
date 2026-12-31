import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  MetamorphosisController,
  dominantForceIndex,
} from '../engine/metamorphosis';
import { computeMidnightSyncTimeline } from '../engine/midnight';
import { evaluateCinematicTimeline } from '../engine/timeline';
import {
  CELESTIAL_FORCES,
  type ExperienceMode,
  type ExplorationConfig,
  type ForceId,
  type ForceWeights,
  type MetamorphosisState,
  type MidnightSyncMode,
  type PhaseId,
  type QualityTier,
  type RecordingConfig,
  type RecordingStatus,
  type RuntimeTelemetry,
  type SimulationEvent,
} from '../engine/types';
import { CelestialMachinery } from './celestialMachinery';
import { EnergyTrailSystem } from './energyTrails';
import { buildParticleTargetBuffers } from './particleTargets';
import { RecorderEngine } from './RecorderEngine';
import { PARTICLE_FRAGMENT_SHADER, PARTICLE_VERTEX_SHADER } from './shaders';

export interface EngineCallbacks {
  onTelemetry: (snapshot: RuntimeTelemetry) => void;
  onPhaseChange?: (phaseId: PhaseId, forceId: ForceId) => void;
  onAudioFrame?: (params: {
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
  }) => void;
  getAudioSample?: () => { rms: number; waveform: number[] };
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

function particleCountForTier(tier: Exclude<QualityTier, 'auto'>): number {
  if (tier === 'high') return 26000;
  if (tier === 'balanced') return 18000;
  return 11000;
}

function resolveAutoTier(isSoftwareGl: boolean): Exclude<QualityTier, 'auto'> {
  if (isSoftwareGl) return 'balanced';
  const mobile = typeof window !== 'undefined' && window.innerWidth < 768;
  return mobile ? 'balanced' : 'high';
}

export class UniverseEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  public readonly isSoftwareGl: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer | null = null;
  private readonly bloomPass: UnrealBloomPass | null = null;
  private readonly envTarget: THREE.WebGLRenderTarget;

  private readonly machinery: CelestialMachinery;
  private readonly trails: EnergyTrailSystem;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly corePoint: THREE.PointLight;
  private particles: THREE.Points | null = null;
  private particleMaterial: THREE.ShaderMaterial;
  private starfield: THREE.Points;

  private mode: ExperienceMode = 'cinematic';
  private isPlaying = true;
  private elapsedSec = 0;
  private simTime = 0;
  private frameCount = 0;

  private explorationConfig: ExplorationConfig = {
    activeForces: ['solaris'],
    combineMode: false,
    fieldIntensity: 1.0,
    timeScale: 1.0,
    transitionDuration: 3.2,
    seed: 2027,
    interactionMode: 'attract',
    show2027Sculpture: false,
  };

  private qualityPreference: QualityTier = 'auto';
  private activeQualityTier: Exclude<QualityTier, 'auto'>;
  private currentParticleCount = 0;

  // Dedicated metamorphosis controller & live state continuity across modes
  private readonly metamorphosisController = new MetamorphosisController(['solaris'], 3.2);
  private lastLiveWeights: ForceWeights = [0.68, 0, 0, 0.32, 0, 0, 0];
  private smoothGlyph2027 = 0;
  private smoothFieldIntensity = 1.0;

  // Pointer 3D ray-plane interaction
  private readonly pointerNdc = new THREE.Vector2(99, 99);
  private readonly pointerWorld = new THREE.Vector3(0, 0, 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly interactionPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private pointerActive = false;
  private pointerStrength = 0;

  // Timing & telemetry ring buffers
  private rafId = 0;
  private destroyed = false;
  private lastPerfMs = performance.now();
  private lastTelemetryEmitMs = 0;
  private fpsSmoothed = 60;
  private frameTimeSmoothed = 16.6;
  private readonly frameHistory: number[] = new Array(48).fill(16.6);
  private readonly events: SimulationEvent[] = [];
  private nextEventId = 1;
  private lastPhaseId: PhaseId = 1;
  private lastForceId: ForceId = 'solaris';
  private lastMorphLabel = 'EQUILIBRIUM';

  // Midnight wall-clock synchronization state
  private midnightSyncMode: MidnightSyncMode = 'off';
  private midnightTargetMs: number | null = null;
  private midnightSyncedLaunched = false;

  // Audiovisual WebM recorder & container resize observer
  private readonly recorder = new RecorderEngine();
  private resizeObserver: ResizeObserver | null = null;

  // Scratch vectors, colors & per-frame parameter objects (zero GC in loop)
  private readonly _camPosTarget = new THREE.Vector3();
  private readonly _camLookTarget = new THREE.Vector3();
  private readonly _camDir = new THREE.Vector3();
  private readonly _origin = new THREE.Vector3(0, 0, 0);
  private readonly _colGoldLight = new THREE.Color(0xf6d89c);
  private readonly _colSilverLight = new THREE.Color(0xdce6f7);
  private readonly _idleMetamorphosis: MetamorphosisState = {
    active: false,
    fromIndex: 0,
    toIndex: 0,
    kind: -1,
    progress: 0,
    intensity: 0,
    prevKind: -1,
    prevProgress: 0,
    prevIntensity: 0,
    label: 'EQUILIBRIUM',
  };
  private readonly _machineryParams = {
    time: 0,
    simTime: 0,
    weights: [1, 0, 0, 0, 0, 0, 0] as ForceWeights,
    metamorphosis: this._idleMetamorphosis,
    dyingFragmentation: 0,
    alignmentFactor: 0,
    collapseFactor: 0,
    silenceFactor: 0,
    glyph2027Factor: 0,
    energyLevel: 0,
    goldTint: 0,
    fieldIntensity: 1,
  };
  private readonly _trailParams = {
    simTime: 0,
    weights: [1, 0, 0, 0, 0, 0, 0] as ForceWeights,
    metamorphosis: this._idleMetamorphosis,
    collapseFactor: 0,
    silenceFactor: 0,
    glyph2027Factor: 0,
    energyLevel: 0,
    goldTint: 0,
    fieldIntensity: 1,
  };
  private readonly _audioFrame = {
    elapsedSec: 0,
    energyLevel: 0,
    silenceFactor: 0,
    collapseFactor: 0,
    glyph2027Factor: 0,
    dominantForce: 'solaris' as ForceId,
    forceWeights: [1, 0, 0, 0, 0, 0, 0] as ForceWeights,
    metamorphosisIntensity: 0,
    timeDilation: 1,
    isPlaying: true,
  };

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.activeQualityTier = resolveAutoTier(this.isSoftwareGl);

    // 1. Renderer setup following Three.js skill & software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setClearColor(0x030305, 1);

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'universe-canvas');
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Horizon-matched Fog & Studio RoomEnvironment IBL
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030305);
    this.scene.fog = new THREE.FogExp2(0x030305, 0.0145);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    // 3. Camera & Exploration OrbitControls
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 220);
    this.camera.position.set(0, 2.2, 21.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 6.5;
    this.controls.maxDistance = 42.0;
    this.controls.enabled = false;

    // 4. Warm/Cool 3-Point Celestial Lighting Rig (continuously modulated per frame)
    this.keyLight = new THREE.DirectionalLight(0xf6d89c, 2.15);
    this.keyLight.position.set(14, 18, 12);
    this.scene.add(this.keyLight);

    const hemiFill = new THREE.HemisphereLight(0xcfdaf0, 0x16141a, 0.72);
    this.scene.add(hemiFill);

    this.rimLight = new THREE.DirectionalLight(0xdce6f7, 1.35);
    this.rimLight.position.set(-16, -8, -14);
    this.scene.add(this.rimLight);

    this.corePoint = new THREE.PointLight(0xebbd70, 2.4, 38, 1.4);
    this.corePoint.position.set(0, 0, 0);
    this.scene.add(this.corePoint);

    // 5. Procedural Multi-Part Astronomical Machinery & Persistent Energy Trails
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.machinery = new CelestialMachinery(maxAniso);
    this.scene.add(this.machinery.root);

    this.trails = new EnergyTrailSystem(this.explorationConfig.seed);
    this.scene.add(this.trails.mesh);

    // 6. GPU-Driven Particle Field with Dual-Channel 7 Bespoke Metamorphosis Kinematics
    this.particleMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSimTime: { value: 0 },
        uW: { value: [1, 0, 0, 0, 0, 0, 0] },
        uTransKind: { value: -1 },
        uTransProgress: { value: 0 },
        uTransIntensity: { value: 0 },
        uPrevTransKind: { value: -1 },
        uPrevTransProgress: { value: 0 },
        uPrevTransIntensity: { value: 0 },
        uGlyph2027: { value: 0 },
        uCollapse: { value: 0 },
        uSilence: { value: 0 },
        uRebirth: { value: 0 },
        uDying: { value: 0 },
        uFieldIntensity: { value: 1.0 },
        uEnergy: { value: 0.7 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uPointerPos: { value: new THREE.Vector3(0, 0, 0) },
        uPointerStrength: { value: 0 },
        uPointerMode: { value: 0 },
      },
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.rebuildParticles(
      particleCountForTier(this.activeQualityTier),
      this.explorationConfig.seed
    );

    // 7. Deep-Space Background Starfield
    this.starfield = this.createDeepStarfield();
    this.scene.add(this.starfield);

    // 8. Selective Post-Processing Bloom on hardware GPUs (skipped on software WebGL for speed)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)),
        0.58,
        0.48,
        0.42
      );
      this.composer.addPass(this.bloomPass);
      this.renderer.compile(this.scene, this.camera);
    }

    // Event listeners & ResizeObserver for crisp fullscreen/viewport sync
    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeave);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.pushEvent('BOOT', `ENGINE ONLINE · ${this.currentParticleCount.toLocaleString()} PARTICLES`);
    this.startLoop();
  }

  private createDeepStarfield(): THREE.Points {
    const count = 1800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 46 + Math.random() * 88;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const warm = Math.random() > 0.78;
      const lum = 0.25 + Math.random() * 0.55;
      colors[i * 3] = lum * (warm ? 1.0 : 0.88);
      colors[i * 3 + 1] = lum * (warm ? 0.88 : 0.91);
      colors[i * 3 + 2] = lum * (warm ? 0.66 : 0.98);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Points(geo, mat);
  }

  public rebuildParticles(count: number, seed: number): void {
    if (this.particles) {
      this.scene.remove(this.particles);
      this.particles.geometry.dispose();
    }

    const buffers = buildParticleTargetBuffers(count, seed);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(buffers.solaris, 3));
    geo.setAttribute('aPosSolaris', new THREE.BufferAttribute(buffers.solaris, 3));
    geo.setAttribute('aPosLunaria', new THREE.BufferAttribute(buffers.lunaria, 3));
    geo.setAttribute('aPosGravitas', new THREE.BufferAttribute(buffers.gravitas, 3));
    geo.setAttribute('aPosNihil', new THREE.BufferAttribute(buffers.nihil, 3));
    geo.setAttribute('aPosQuanta', new THREE.BufferAttribute(buffers.quanta, 3));
    geo.setAttribute('aPosChronos', new THREE.BufferAttribute(buffers.chronos, 3));
    geo.setAttribute('aPosGenesis', new THREE.BufferAttribute(buffers.genesis, 3));
    geo.setAttribute('aPos2027', new THREE.BufferAttribute(buffers.glyph2027, 3));
    geo.setAttribute('aMeta', new THREE.BufferAttribute(buffers.meta, 4));

    this.particles = new THREE.Points(geo, this.particleMaterial);
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);
    this.currentParticleCount = count;
    this.trails.bindParticleBuffers(buffers, count);
  }

  private pushEvent(code: string, detail: string): void {
    this.events.unshift({
      id: this.nextEventId++,
      timestampSec: this.elapsedSec,
      code,
      detail,
    });
    if (this.events.length > 8) this.events.pop();
  }

  public setMode(mode: ExperienceMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.controls.enabled = mode === 'exploration';
    if (mode === 'exploration') {
      // Preserve live camera & smoothly morph from the exact live Cinematic weights
      this.metamorphosisController.snapToLiveWeights(this.lastLiveWeights);
      this.metamorphosisController.setTargetForces(
        this.explorationConfig.activeForces,
        this.explorationConfig.transitionDuration
      );
      this.controls.update();
    }
    this.pushEvent('MODE', `SWITCHED TO ${mode.toUpperCase()}`);
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.pushEvent('TRANSPORT', playing ? 'SEQUENCE PLAYING' : 'SEQUENCE PAUSED');
  }

  public seekTo(seconds: number): void {
    this.elapsedSec = Math.max(0, seconds);
    this.trails.resetHistory();
    this.pushEvent('SEEK', `TIMELINE -> ${this.elapsedSec.toFixed(1)}S`);
  }

  public restartCinematic(): void {
    this.elapsedSec = 0;
    this.simTime = 0;
    this.isPlaying = true;
    this.trails.resetHistory();
    this.pushEvent('RESET', 'PROTOCOL RESTARTED AT 00.0S');
  }

  public setMidnightSync(mode: MidnightSyncMode, targetTimestampMs: number | null): void {
    this.midnightSyncMode = mode;
    this.midnightTargetMs = targetTimestampMs;
    this.midnightSyncedLaunched = false;

    if (mode === 'off' || targetTimestampMs === null) {
      this.pushEvent('MIDNIGHT', 'FREE PLAYBACK RESTORED');
      return;
    }

    if (mode === 'preview') {
      this.mode = 'cinematic';
      this.controls.enabled = false;
      this.isPlaying = true;
      const ev = computeMidnightSyncTimeline(Date.now(), targetTimestampMs);
      if (ev.timelineSec !== null) {
        this.elapsedSec = ev.timelineSec;
      }
      this.trails.resetHistory();
      this.pushEvent('MIDNIGHT', 'WALL-CLOCK PREVIEW ACTIVE');
    } else {
      this.pushEvent('MIDNIGHT', 'LOCAL MIDNIGHT SYNC ARMED');
    }
  }

  public triggerRebirthSequence(): void {
    this.mode = 'cinematic';
    this.controls.enabled = false;
    this.elapsedSec = 65.2;
    this.isPlaying = true;
    this.trails.resetHistory();
    this.pushEvent('MIDNIGHT', 'SYNCHRONIZED REBIRTH TRIGGERED');
  }

  public setExplorationConfig(config: ExplorationConfig): void {
    const seedChanged = config.seed !== this.explorationConfig.seed;
    const prevForces = this.explorationConfig.activeForces.join(',');
    this.explorationConfig = { ...config };
    this.metamorphosisController.setDuration(config.transitionDuration);

    if (seedChanged) {
      this.rebuildParticles(this.currentParticleCount, config.seed);
      this.pushEvent('SEED', `REGENERATED UNIVERSE #${config.seed}`);
    }
    if (prevForces !== config.activeForces.join(',')) {
      this.metamorphosisController.setTargetForces(
        config.activeForces,
        config.transitionDuration
      );
      this.pushEvent('FORCE', config.activeForces.map((f) => f.toUpperCase()).join(' + '));
    }
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityPreference = tier;
    const resolved = tier === 'auto' ? resolveAutoTier(this.isSoftwareGl) : tier;
    if (resolved !== this.activeQualityTier) {
      this.activeQualityTier = resolved;
      this.rebuildParticles(particleCountForTier(resolved), this.explorationConfig.seed);
      this.pushEvent('QUALITY', `TIER ${resolved.toUpperCase()} (${this.currentParticleCount})`);
    }
  }

  public captureScreenshot(): string {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const url = this.renderer.domElement.toDataURL('image/png');
    this.pushEvent('CAPTURE', 'HIGH-RES PNG EXPORTED');
    return url;
  }

  public startRecording(
    config: RecordingConfig,
    audioStream: MediaStream | null,
    onComplete: (result: { blobUrl: string; filename: string; achievedFps: number; elapsedSec: number }) => void
  ): RecordingStatus {
    if (config.fromBeginning) {
      this.mode = 'cinematic';
      this.controls.enabled = false;
      this.midnightSyncMode = 'off';
      this.midnightTargetMs = null;
      this.restartCinematic();
    }
    const status = this.recorder.start(this.renderer.domElement, audioStream, config, (res) => {
      this.pushEvent(
        'RECORD',
        `SAVED WEBM (${res.elapsedSec.toFixed(1)}S · ${res.achievedFps.toFixed(1)} ACT FPS)`
      );
      onComplete(res);
    });
    if (status.active) {
      this.pushEvent(
        'RECORD',
        `WEBM REC ${status.requestedFps} REQ FPS · ${status.hasAudioTrack ? 'A+V' : 'VIDEO'}`
      );
    } else if (status.error) {
      this.pushEvent('RECORD', status.error.toUpperCase());
    }
    return status;
  }

  public stopRecording(): boolean {
    const stopped = this.recorder.stop();
    if (stopped) {
      this.pushEvent('RECORD', 'FINALIZING WEBM STREAM');
    }
    return stopped;
  }

  public getRecordingStatus(): RecordingStatus {
    return this.recorder.getStatus(this.renderer.domElement);
  }

  private handleResize = (): void => {
    if (this.destroyed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.particleMaterial.uniforms.uPixelRatio.value = dpr;

    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(width / 2), Math.floor(height / 2));
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerActive = true;
  };

  private handlePointerLeave = (): void => {
    this.pointerActive = false;
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.pushEvent('WEBGL', 'CONTEXT LOST — AWAITING RECOVERY');
  };

  private handleContextRestored = (): void => {
    this.pushEvent('WEBGL', 'CONTEXT RESTORED');
  };

  private startLoop(): void {
    this.lastPerfMs = performance.now();
    this.tick();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.rafId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.destroyed) return;

    const nowMs = performance.now();
    const rawDtSec = Math.min(0.12, Math.max(0.001, (nowMs - this.lastPerfMs) / 1000));
    this.lastPerfMs = nowMs;

    const frameStartMs = performance.now();
    this.frameCount++;

    // Update 3D pointer projection on camera-facing plane through origin
    this.camera.getWorldDirection(this._camDir);
    this.interactionPlane.setFromNormalAndCoplanarPoint(this._camDir.negate(), this._origin);
    if (this.pointerActive) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      this.raycaster.ray.intersectPlane(this.interactionPlane, this.pointerWorld);
    }

    const targetPtrStrength =
      this.pointerActive && this.mode === 'exploration'
        ? 1.0
        : this.pointerActive
        ? 0.25
        : 0.0;
    this.pointerStrength = THREE.MathUtils.damp(this.pointerStrength, targetPtrStrength, 5.5, rawDtSec);

    let weights: ForceWeights;
    let metamorphosis: MetamorphosisState;
    let dominantForceId: ForceId;
    let phaseId: PhaseId;
    let phaseRoman: string;
    let phaseTitle: string;
    let dying = 0;
    let alignment = 0;
    let collapse = 0;
    let silence = 0;
    let rebirth = 1;
    let glyph2027 = 0;
    let energy = 0.78;
    let goldTint = 0.5;
    let timeScale = 1.0;
    let fieldIntensity = 1.0;
    let bloomStrength = 0.56;

    if (this.mode === 'exploration') {
      // Exploration Mode: user-driven continuous metamorphosis, time scale & OrbitControls
      timeScale = this.explorationConfig.timeScale;
      this.smoothFieldIntensity = THREE.MathUtils.damp(
        this.smoothFieldIntensity,
        this.explorationConfig.fieldIntensity,
        6.0,
        rawDtSec
      );
      fieldIntensity = this.smoothFieldIntensity;
      this.simTime += rawDtSec * timeScale;

      const stepped = this.metamorphosisController.step(rawDtSec);
      weights = stepped.weights;
      metamorphosis = stepped.state;
      dominantForceId = CELESTIAL_FORCES[dominantForceIndex(weights)].id;

      const active = this.explorationConfig.activeForces;
      this.smoothGlyph2027 = THREE.MathUtils.damp(
        this.smoothGlyph2027,
        this.explorationConfig.show2027Sculpture ? 1 : 0,
        3.5,
        rawDtSec
      );
      glyph2027 = this.smoothGlyph2027;
      alignment = active.length > 2 ? 0.68 : 0.15;
      energy =
        (0.72 + metamorphosis.intensity * 0.16) *
        (0.65 + 0.35 * fieldIntensity) *
        (1 - weights[3] * 0.35);
      goldTint =
        weights[0] * 0.95 +
        weights[2] * 0.42 +
        weights[5] * 0.68 +
        weights[6] * 0.75 +
        glyph2027 * 0.55;
      bloomStrength = 0.46 + energy * 0.34 + metamorphosis.intensity * 0.12;

      phaseId = 2;
      phaseRoman = 'EXP';
      phaseTitle = metamorphosis.active
        ? metamorphosis.label
        : active.length > 1
        ? `Synthesis (${active.length} Forces)`
        : CELESTIAL_FORCES.find((f) => f.id === dominantForceId)?.epithet ?? 'Exploration';

      this.controls.update();
    } else {
      // Wall-clock Midnight Synchronization: auto-launches at T-69.2s & recovers cleanly from tab throttling
      if (this.midnightSyncMode !== 'off' && this.midnightTargetMs !== null) {
        const syncEval = computeMidnightSyncTimeline(Date.now(), this.midnightTargetMs);
        if (syncEval.stage === 'countdown-sync' || syncEval.stage === 'arrived') {
          if (!this.midnightSyncedLaunched) {
            this.midnightSyncedLaunched = true;
            this.isPlaying = true;
            this.trails.resetHistory();
            this.pushEvent('MIDNIGHT', 'WALL-CLOCK REBIRTH LOCK ENGAGED');
          }
          const targetSec = syncEval.timelineSec ?? this.elapsedSec;
          if (Math.abs(targetSec - this.elapsedSec) > 0.65) {
            // Recovered from browser tab throttle or sleep -> clear trail streaks cleanly
            this.trails.resetHistory();
          }
          this.elapsedSec = targetSec;
        } else if (syncEval.stage === 'post') {
          this.midnightSyncMode = 'off';
          this.midnightTargetMs = null;
          this.midnightSyncedLaunched = false;
        } else if (this.isPlaying) {
          this.elapsedSec += rawDtSec;
        }
      } else if (this.isPlaying) {
        this.elapsedSec += rawDtSec;
      }

      const tl = evaluateCinematicTimeline(this.elapsedSec);
      timeScale = tl.timeDilation;
      if (this.isPlaying) {
        this.simTime += rawDtSec * tl.timeDilation;
      }

      weights = tl.forceWeights;
      metamorphosis = tl.metamorphosis;
      dominantForceId = tl.dominantForce.id;
      phaseId = tl.phase.id;
      phaseRoman = tl.phase.roman;
      phaseTitle = tl.phase.title;
      dying = tl.dyingFragmentation;
      alignment = tl.alignmentFactor;
      collapse = tl.collapseFactor;
      silence = tl.silenceFactor;
      rebirth = tl.rebirthExpansion;
      glyph2027 = tl.glyph2027Factor;
      energy = tl.energyLevel;
      fieldIntensity = tl.fieldIntensity;
      goldTint = tl.goldTint;
      bloomStrength = tl.bloomIntensity;

      // Smooth exponential camera choreography
      this._camPosTarget.set(tl.cameraPosition.x, tl.cameraPosition.y, tl.cameraPosition.z);
      this._camLookTarget.set(tl.cameraTarget.x, tl.cameraTarget.y, tl.cameraTarget.z);
      const dampRate = this.isSoftwareGl ? 10.0 : 3.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this._camPosTarget.x, dampRate, rawDtSec);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this._camPosTarget.y, dampRate, rawDtSec);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this._camPosTarget.z, dampRate, rawDtSec);
      this.camera.lookAt(this._camLookTarget);
      this.camera.rotation.z += tl.cameraRoll;

      if (Math.abs(this.camera.fov - tl.cameraFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, tl.cameraFov, 2.8, rawDtSec);
        this.camera.updateProjectionMatrix();
      }
    }

    // Record live weights for seamless mode hand-off
    for (let i = 0; i < 7; i++) this.lastLiveWeights[i] = weights[i];

    // Continuous lighting envelope synchronized with celestial metamorphosis
    const lightMask = 1 - silence * 0.99;
    this.keyLight.color.lerpColors(this._colSilverLight, this._colGoldLight, Math.min(1, goldTint));
    this.keyLight.intensity = (1.15 + energy * 1.25 + metamorphosis.intensity * 0.28) * lightMask;
    this.rimLight.intensity = (0.78 + (weights[1] + weights[4]) * 0.72 + metamorphosis.intensity * 0.24) * lightMask;
    this.corePoint.color.lerpColors(this._colSilverLight, this._colGoldLight, Math.min(1, goldTint * 1.1));
    this.corePoint.intensity =
      (1.1 + energy * 1.85 + weights[0] * 1.1 - weights[3] * 0.9) * lightMask;

    // Track discrete phase, force & metamorphosis transitions for real Event Log
    if (phaseId !== this.lastPhaseId) {
      this.lastPhaseId = phaseId;
      this.pushEvent(`PHASE ${phaseRoman}`, phaseTitle.toUpperCase());
      this.callbacks.onPhaseChange?.(phaseId, dominantForceId);
    } else if (dominantForceId !== this.lastForceId) {
      this.lastForceId = dominantForceId;
      this.pushEvent('FORCE', `DOMINANT -> ${dominantForceId.toUpperCase()}`);
      this.callbacks.onPhaseChange?.(phaseId, dominantForceId);
    }
    if (metamorphosis.active && metamorphosis.label !== this.lastMorphLabel) {
      this.lastMorphLabel = metamorphosis.label;
      this.pushEvent('MORPH', metamorphosis.label);
    } else if (!metamorphosis.active && this.lastMorphLabel !== 'EQUILIBRIUM') {
      this.lastMorphLabel = 'EQUILIBRIUM';
    }

    // Update GPU Particle Uniforms (dual-channel morph guarantees zero-snap mid-flight interruption)
    const u = this.particleMaterial.uniforms;
    u.uTime.value = nowMs * 0.001;
    u.uSimTime.value = this.simTime;
    const wArr = u.uW.value as number[];
    for (let i = 0; i < 7; i++) wArr[i] = weights[i];
    u.uTransKind.value = metamorphosis.kind;
    u.uTransProgress.value = metamorphosis.progress;
    u.uTransIntensity.value = metamorphosis.intensity;
    u.uPrevTransKind.value = metamorphosis.prevKind;
    u.uPrevTransProgress.value = metamorphosis.prevProgress;
    u.uPrevTransIntensity.value = metamorphosis.prevIntensity;
    u.uGlyph2027.value = glyph2027;
    u.uCollapse.value = collapse;
    u.uSilence.value = silence;
    u.uRebirth.value = rebirth;
    u.uDying.value = dying;
    u.uFieldIntensity.value = fieldIntensity;
    u.uEnergy.value = energy;
    u.uPointerPos.value.copy(this.pointerWorld);
    u.uPointerStrength.value = this.pointerStrength;
    u.uPointerMode.value =
      this.explorationConfig.interactionMode === 'attract'
        ? 0
        : this.explorationConfig.interactionMode === 'repel'
        ? 1
        : 2;

    // Update Procedural Astronomical Machinery (continuous opacity & construction, zero-alloc)
    const mp = this._machineryParams;
    mp.time = nowMs * 0.001;
    mp.simTime = this.simTime;
    mp.weights = weights;
    mp.metamorphosis = metamorphosis;
    mp.dyingFragmentation = dying;
    mp.alignmentFactor = alignment;
    mp.collapseFactor = collapse;
    mp.silenceFactor = silence;
    mp.glyph2027Factor = glyph2027;
    mp.energyLevel = energy;
    mp.goldTint = goldTint;
    mp.fieldIntensity = fieldIntensity;
    this.machinery.update(mp);

    // Update Persistent Luminous Energy Trails (zero-alloc)
    const tp = this._trailParams;
    tp.simTime = this.simTime;
    tp.weights = weights;
    tp.metamorphosis = metamorphosis;
    tp.collapseFactor = collapse;
    tp.silenceFactor = silence;
    tp.glyph2027Factor = glyph2027;
    tp.energyLevel = energy;
    tp.goldTint = goldTint;
    tp.fieldIntensity = fieldIntensity;
    this.trails.update(tp);

    // Subtle deep-field star parallax & silence blackout
    this.starfield.rotation.y = this.simTime * 0.008;
    const starMat = this.starfield.material as THREE.PointsMaterial;
    starMat.opacity = 0.62 * (1 - silence * 0.96);

    // Update procedural audio engine continuously from forceWeights & metamorphosis swell
    if (this.callbacks.onAudioFrame) {
      const af = this._audioFrame;
      af.elapsedSec = this.elapsedSec;
      af.energyLevel = energy;
      af.silenceFactor = silence;
      af.collapseFactor = collapse;
      af.glyph2027Factor = glyph2027;
      af.dominantForce = dominantForceId;
      af.forceWeights = weights;
      af.metamorphosisIntensity = metamorphosis.intensity;
      af.timeDilation = timeScale;
      af.isPlaying = this.isPlaying || this.mode === 'exploration';
      this.callbacks.onAudioFrame(af);
    }

    // Render pass (Composer + Bloom on GPU; direct render on software WebGL)
    if (this.composer && this.bloomPass && !this.isSoftwareGl) {
      this.bloomPass.strength = bloomStrength;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.recorder.notifyFrameRendered();

    // Genuine frame timing metrics
    const frameDurationMs = Math.max(0.1, performance.now() - frameStartMs);
    this.frameTimeSmoothed = this.frameTimeSmoothed * 0.88 + frameDurationMs * 0.12;
    const instantFps = 1 / rawDtSec;
    this.fpsSmoothed = this.fpsSmoothed * 0.9 + Math.min(144, instantFps) * 0.1;

    this.frameHistory.push(Number(this.frameTimeSmoothed.toFixed(2)));
    if (this.frameHistory.length > 48) this.frameHistory.shift();

    // Throttle React telemetry updates to <= 8 Hz so UI never burdens the render loop
    if (nowMs - this.lastTelemetryEmitMs >= 125) {
      this.lastTelemetryEmitMs = nowMs;
      const audio = this.callbacks.getAudioSample?.() ?? { rms: 0, waveform: [] };
      const domMeta = CELESTIAL_FORCES.find((f) => f.id === dominantForceId) ?? CELESTIAL_FORCES[0];

      this.callbacks.onTelemetry({
        frame: this.frameCount,
        elapsedSec: this.elapsedSec,
        phaseId,
        phaseRoman,
        phaseTitle,
        dominantForceId,
        dominantForceName: domMeta.name,
        activeForces:
          this.mode === 'exploration'
            ? [...this.explorationConfig.activeForces]
            : [dominantForceId],
        metamorphosisKind: metamorphosis.kind,
        metamorphosisLabel: metamorphosis.label,
        metamorphosisProgress: metamorphosis.progress,
        metamorphosisIntensity: metamorphosis.intensity,
        particleCount: this.currentParticleCount,
        drawCalls: this.renderer.info.render.calls,
        frameTimeMs: this.frameTimeSmoothed,
        fps: Math.round(this.fpsSmoothed),
        seed: this.explorationConfig.seed,
        timeScale,
        fieldIntensity,
        energyLevel: energy,
        collapseFactor: collapse,
        glyph2027Factor: glyph2027,
        silenceFactor: silence,
        isSoftwareGl: this.isSoftwareGl,
        qualityTier: this.activeQualityTier,
        audioRms: audio.rms,
        frameHistory: [...this.frameHistory],
        waveform: audio.waveform,
        events: [...this.events],
      });
    }

    // Pace loop properly on software WebGL via afterDraw(tick)
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.rafId);

    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.recorder.dispose();
    this.controls.dispose();
    this.machinery.dispose();
    this.trails.dispose();
    if (this.particles) {
      this.particles.geometry.dispose();
    }
    this.particleMaterial.dispose();
    this.starfield.geometry.dispose();
    (this.starfield.material as THREE.Material).dispose();
    this.envTarget.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

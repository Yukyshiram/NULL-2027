<div align="center">

# NULL:2027
### The Rebirth Protocol

*Seven celestial forces. One dying universe. A new beginning.*

[![Built with Google AI Studio](https://img.shields.io/badge/Built%20with-Google%20AI%20Studio-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://aistudio.google.com/)
[![Gemini Neon](https://img.shields.io/badge/Gemini-Neon-8E75B2?style=for-the-badge)](https://aistudio.google.com/)
[![Live demo](https://img.shields.io/badge/Experience-Live%20Demo-C6A15B?style=for-the-badge)](https://null-2027.ai.studio/)

[**Enter the experience →**](https://null-2027.ai.studio/)

**v1.0.0 · December 31, 2026**

<br />

<img src="docs/screenshots/rebirth-2027.png" alt="NULL:2027 — Monumental 2027 particle sculpture framed by concentric astronomical rings in Presentation Mode" width="100%" />

</div>

---

## About

**NULL:2027 — The Rebirth Protocol** is a personal creative coding project celebrating the end of 2026 and the beginning of 2027.

It is an interactive, real-time audiovisual artwork in which an ancient cosmos collapses, passes through a brief silence, and emerges as a new universe. Seven distinct celestial forces transform continuously through procedural geometry, GPU-driven particle effects, custom GLSL shaders, cinematic camera movement, and synthesized Web Audio.

The artwork is rendered live in the browser rather than played back as a prerecorded video.

## Built with Google AI Studio

This project was designed and developed in [**Google AI Studio**](https://aistudio.google.com/) using Gemini Neon in Build mode. The workflow combined human creative direction, iterative prompting, visual refinement, and AI-assisted code generation and review.

AI is used during development, not during playback. The resulting experience is entirely client-side and does not require a Gemini API key, backend server, or runtime AI inference.

This is an independent personal project, not an official Google product.

## Experience the seven forces

| Celestial force | Visual identity |
| --- | --- |
| **SOLARIS** | Stellar plasma, magnetic prominence arches, and luminous solar geometry. |
| **LUNARIA** | Silver crystalline octahedra and delicate orbital observatory trajectories. |
| **GRAVITAS** | Relativistic accretion spirals and artistic gravitational distortion. |
| **NIHIL** | Negative space, a dark cosmic core, and a sharp luminous horizon. |
| **QUANTA** | Harmonic shells and interference-inspired particle structures. |
| **CHRONOS** | Astronomical clockwork and time-manipulated orbital geometry. |
| **GENESIS** | Expanding filaments and the emergence of the monumental `2027` sculpture. |

Each force features its own procedural geometry and shader behavior. Dedicated metamorphosis choreographies, spatially staggered particles, and luminous trails connect them into a continuous visual experience.

These phenomena are artistic interpretations, not physically validated simulations.

<div align="center">

| Solaris · Stellar Corona | Lunaria · Crystalline Lattice | Gravitas · Accretion Singularity |
| :---: | :---: | :---: |
| ![Solaris stellar plasma and prominence arches](docs/screenshots/solaris-corona.png) | ![Lunaria silver crystalline octahedra and rings](docs/screenshots/lunaria-crystals.png) | ![Gravitas black-hole singularity and accretion spiral](docs/screenshots/gravitas-singularity.png) |

</div>

## Experience modes

- **Cinematic:** An 86-second (`01:26`) choreographed cosmic ritual spanning seven phases—*The Dying Universe*, *Awakening*, *Alignment*, *The Final Second*, *Absolute Silence*, *Rebirth*, and *Eternity*—before continuing indefinitely in *Eternity*.
- **Exploration:** Orbit the scene freely, adjust field intensity and time scale, combine multiple forces, configure metamorphosis duration without visual jumps, and regenerate particle configurations using deterministic seeds.
- **Midnight Sync:** Explicitly arm the New Year's Eve celebration to align Phase VI (*Rebirth*, at `69.2s`) with exact local midnight (`00:00:00`) using the device's wall clock. Short (`T-14s`) and full (`69s`) rehearsal previews are built in.
- **Presentation:** Hide all interface elements for an uninterrupted audiovisual exhibition (`P`, `Esc`, double-click the canvas, or hover the top-right corner to restore controls).
- **Code View:** Inspect live rendering telemetry, draw calls, active GLSL metamorphosis kernels, transition progress, audio waveforms, and simulation events.

For the midnight celebration, keep the browser in the foreground, prevent device sleep, and enable audio in advance. Display and audio timing depend on device, browser, and system-clock accuracy.

<div align="center">

| Exploration Mode · Live Metamorphosis | Midnight Protocol · Wall-Clock Sync |
| :---: | :---: |
| ![Exploration Mode with seven celestial forces and metamorphosis controls](docs/screenshots/exploration-mode.png) | ![Midnight Synchronization panel during Phase IV compression](docs/screenshots/midnight-sync.png) |

| Code View · Telemetry & GLSL Kernel | WebM Capture · Synchronized Recording |
| :---: | :---: |
| ![Code View showing runtime telemetry, frame timing, GLSL kernel, and event log](docs/screenshots/code-view.png) | ![Audiovisual WebM recording panel with FPS and bitrate presets](docs/screenshots/record-capture.png) |

</div>

## Audiovisual capture

- Export PNG screenshots directly from the WebGL canvas.
- Record WebM video combined with the procedural Web Audio mix, where supported.
- Choose requested capture targets of `30` or `60 FPS` and video bitrates of `6`, `12`, or `20 Mbps`.
- Record live or restart the cinematic sequence from `00:00`.
- Monitor actual achieved render FPS separately from the requested capture rate.

Actual encoded frame rate and codec support depend on the browser and hardware.

## Technology stack

| Technology | Role |
| --- | --- |
| [Google AI Studio](https://aistudio.google.com/) · Gemini Neon | AI-assisted development |
| [React 19](https://react.dev/) | User interface and experience controls |
| [TypeScript](https://www.typescriptlang.org/) | Application and simulation architecture |
| [Three.js](https://threejs.org/) · WebGL2 | Real-time 3D graphics and post-processing |
| GLSL | Custom particle kinematics and procedural VFX |
| [Tailwind CSS v4](https://tailwindcss.com/) | Minimalist exhibition interface styling |
| [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) | Original procedural sound synthesis |
| [MediaRecorder API](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder) | Synchronized audiovisual WebM capture |
| [Vite](https://vite.dev/) | Development server and static production bundling |

## Run locally

Use a recent Node.js version (Node 20+ recommended) compatible with Vite 8.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in a modern WebGL2-capable browser. No API key or environment secret is required.

### Verify and build

```bash
npm run lint     # TypeScript type checking (tsc --noEmit)
npm test         # Deterministic timeline, metamorphosis, midnight sync, and recorder unit tests
npm run build    # Static production bundle in dist/
npm run preview  # Preview the production build locally
```

The production build is generated in `dist/` and can be deployed to any static web host.

The `v1.0.0` codebase passes TypeScript checking, production compilation, and all nine automated unit tests covering deterministic PRNG seeds, timeline continuity across phase boundaries, mid-flight metamorphosis duration changes and retargeting, multi-force synthesis, wall-clock midnight synchronization, and recorder lifecycle logic. Recorder unit tests use simulated browser media interfaces; real-world capture performance depends on the target device and browser.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / pause playback (Cinematic & Code View) |
| `R` | Restart the cinematic sequence |
| `1` – `7` | Select a celestial force in Exploration Mode |
| `C` | Toggle Code View |
| `P` | Toggle Presentation Mode |
| `H` | Collapse / expand bottom control dock |
| `M` | Mute / unmute audio |
| `F` | Toggle fullscreen |
| `Esc` | Exit Presentation Mode or close an open panel |

## License

Apache-2.0, as specified in the project.

---

<div align="center">

*The universe ends. The silence arrives. Something new begins.*

[**NULL:2027 — Live experience**](https://null-2027.ai.studio/)

Made with Google AI Studio · Created for the end of 2026

</div>
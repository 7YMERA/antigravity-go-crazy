# HELIOSTAT — World Bible & Engineering Specification

> **An original interactive 3D celestial horology observatory & playable acoustic automaton.**
> Built from scratch with Three.js + Vite + procedural GLSL + Web Audio DSP.

---

## 1. Core Metaphor & First-3-Seconds Interactivity

**HELIOSTAT** is a monumental brass-and-travertine celestial machine suspended above a reflective mercury-gold basin inside an open-air stone observatory canyon.

Within the first 3 seconds, the visitor can physically manipulate the machine:
- **Sweep the cursor** across the brass astrolabe shell to trigger a real **3-Pass Depth-Eraser X-Ray Cutaway**, peeling back the outer armor to expose the glowing incandescent solar prism inside while warping the surrounding 3D orbital plexus.
- **Click any brass ring (or press `Space` / tap Strike)** to physically impulse the horological gears, fire clock-synced harmonic arcs across the crystalline shield, and sound a synthesized bronze-bell harmonic interval.
- **Scroll (or use Arrows / Chapter dock)** to fly smoothly through 5 chapters on an invertible piecewise-weighted ride curve with zero-drift interactive rest zones.
- **Drag the live Solstice / Eclipse Vernier Split** (or hold `C` / "Hold: Eclipse") to cleave the live 3D WebGL framebuffer into two simultaneous physical lighting epochs via `renderer.setScissor`.
- **Align all 4 concentric rings into the Meridian Gate** to achieve **100% Syzygy Lock**, shifting the harmonics, light shafts, and zenith bloom into full resonance.

---

## 2. Original Visual Grammar (Zero-Clone Identity)

- **Aesthetic lineage:** Sunlit Italian travertine & volcanic basalt architecture + 17th-century brass armillary instruments + architectural draftsmanship. **Zero purple or magenta.**
- **Light-first default (`Solstice`):** Warm alabaster travertine atmosphere, architectural `dFdx/dFdy` 3-tone shading, burnished brass speculars, golden-mercury planar mirror water.
- **Dark counter-epoch (`Eclipse`):** Deep charred obsidian vault, glowing cinnabar-vermilion & oxidized-verdigris thermal contours, radiant solar corona bloom.
- **5-Token Colour System:**
  1. `--bg-surface`: `#F2EAE0` (Solstice Travertine) / `#110F0D` (Eclipse Obsidian)
  2. `--ink-primary`: `#1C1915` (Basalt Ink) / `#F4EFE6` (Alabaster Ink)
  3. `--accent-vermilion`: `#C84628` (Kiln Cinnabar — focal marker, alignment gate, thermal peak)
  4. `--metal-brass`: `#B5863C` (Burnished Astrolabe Brass)
  5. `--patina-verdigris`: `#2C7A6C` (Oxidized Copper — harmonic lock & resonance confirmation)
- **Typography Pairing (bundled locally via `@fontsource`, zero external network requests):**
  - Display Serif: `Fraunces` (sculptural optical serif for architectural headers and chapter numerals)
  - Technical Mono: `IBM Plex Mono` (precision telemetry, degree Vernier readouts, keyboard hints)
- **UI Discipline:** Zero emojis (crisp outline SVG icons only), `>= 44 px` tap targets, mobile bottom dock, non-blocking transparent HUD scrims.

---

## 3. Hard Performance Budgets

| Metric | Budget | Implementation |
| :--- | :--- | :--- |
| Draw calls (single epoch) | `< 65` (target `< 40`) | Merged procedural geometries (`mergeGeometries` + integer `aMatId`), `InstancedMesh` monoliths & gear teeth |
| Draw calls (live split-wipe) | `< 130` (hard cap `< 180`) | Dual `setScissor` pass over shared minimal-draw scene |
| Device Pixel Ratio | `1.0` mobile / `1.5` desktop | Clamped in `stage.js` resize handler |
| MSAA | `0` mobile / `2` HiDPI / `4` standard | Configured on `HalfFloatType` main render target |
| Bloom Pyramid | `4` levels mobile / `5` desktop | Dual-filter Kawase pyramid with mandatory NaN/Inf clamp (`< 1e4`, max `24.0`) |
| Frame Allocations | `0` inside `requestAnimationFrame` | All `Vector3`, `Color`, `Matrix4`, `Quaternion` scratch objects allocated at module scope |
| Offscreen / Hidden GPU | `0%` | `IntersectionObserver` + `document.visibilitychange` loop gate |

---

## 4. Pure State Contract & Factor Precedence

Canonical state is driven by:
- Normalized scroll progress `p ∈ [0, 1]` mapped via invertible piecewise `WEIGHT` buffer (`toP` / `toScroll`) with `CRUISE` idle drift (`0` in interactive rest bands) and `GUIDE` autopilot transitions.
- 4 interactive ring angles (`ringAngles[0..3]`), velocities (`ringVel[0..3]`), and target harmonic conjunction state (`syzygy ∈ [0, 1]`).
- 5 declarative Observatory Presets (`calibration`, `equinox`, `perigee`, `eclipse`, `syzygy`).

**Strict Epoch / Split Factor Precedence:**
1. Active Split Vernier Slider (`splitRatio ∈ (0.01, 0.99)`)
2. Intro Gate Lock (pre-entry reveal)
3. Active `"Hold: Eclipse"` override (`holdEclipse`)
4. Selected Observatory Preset / Theme Toggle / Chapter Progress (`p`)

---

## 5. Audio Plan (Gesture-Gated Procedural Web Audio DSP)

- **Zero external MP3 bloat, zero clicks, zero autoplay before user gesture.**
- 3 phase-locked procedural synthesis stems generated into seamless looping `AudioBuffer`s at boot (solar harmonic drone, sub-bass pendulum pulse, crystalline upper overtone shimmer) with wall-clock exponential band cross-fades (`1 - exp(-dt / 1.2)`).
- Tactile foley: physical FM/additive bronze-bell ring strikes (tuned to a resonant Dorian/Lydian fifths chord), mechanical brass ratchet clicks on ring alignment, scroll-velocity pitch-bent air/gear bed, and `-0.005` hysteresis on chapter-crossing chimes.
- Always `cancelScheduledValues(t)` before `setTargetAtTime`, `>= 0.12s` fade-out before stopping any source, silent during `window.__sceneWarmup`.

---

## 6. Verification Contract

- **Static & Syntax:** `node --check src/**/*.js src/**/*.mjs` + custom static checks (zero forbidden purple/magenta hex, zero emoji, zero privacy leaks) + `npm run build` (`0` errors).
- **Math Oracle (`tools/oracle.mjs`):** Samples `720` points along `cameraPose(s)` verifying:
  - Max view turn rate `<= 420 deg / unit scroll`
  - Max angular acceleration `<= 14,000`
  - Corridor radial/monotonic reversals `=== 0`
  - Basin floor (`y >= 2.2`), outer colonnade clearance, and central astrolabe envelope clearance (`0` collisions).
- **Visual QA (`tools/verify.mjs`):** Headless Playwright Chromium with SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`) serving built `dist/`:
  - Asserts `0` `pageerror`, `0` console errors, `0` HTTP `>= 400`, `0` broken images, `0` horizontal overflow (`scrollWidth <= innerWidth + 1`).
  - Deterministic `?debug` & `?shot` hooks (`window.__stage`) capture Desktop (`1300×800`) and Mobile (`390×844`) across:
    1. Opening Threshold (Solstice daylight)
    2. Escapement Close-Up + Active 3-Pass X-Ray Cutaway
    3. Resonance Engine Drone-HUD + 3D Telemetry Pins
    4. Live `setScissor` Split-Wipe (50% Solstice / 50% Eclipse)
    5. Full Eclipse Dark Epoch / Zenith Syzygy Lock
  - Every screenshot is visually inspected before ship.

## Meridian Trial extension

Keep the original five chapters as the entry point. The trial lets the visitor operate the same brass instrument by hand. Entering suspends the chapter drive and saves the free-running ring state. Exiting reconnects that drive at its former position. Each turn advances one of six detents, and later trials add linked gears. A red prism meets a stationary brass sight, turning turquoise at zero. All four paths conduct light to the crystal and engage the existing X-ray cutaway.

The three minimum scores are 5, 8 and 11. Check every possible state with the reverse search oracle. Inspect both layouts in daylight and eclipse, verify that instant alignment cannot bypass the puzzle and that players can always return to the observatory.

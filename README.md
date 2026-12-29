# HELIOSTAT

**An interactive 3D brass-and-travertine celestial horology observatory & playable acoustic automaton**, built with vanilla Three.js, procedural GLSL shaders, Web Audio DSP synthesis, and Vite.

![HELIOSTAT Live Solstice/Eclipse Split-Wipe](docs/screenshots/hero-split-wipe.png)

---

## Visual Showcase (Captured in Headless Chromium + SwiftShader)

| Solstice Daylight Threshold | 3-Pass X-Ray Core Cutaway |
| :---: | :---: |
| ![Solstice Threshold](docs/screenshots/solstice-threshold.png) | ![X-Ray Cutaway](docs/screenshots/xray-cutaway.png) |

| Eclipse Zenith Syzygy Lock | Mobile Portrait (`390×844`) Live Split |
| :---: | :---: |
| ![Eclipse Syzygy](docs/screenshots/eclipse-syzygy.png) | ![Mobile Split](docs/screenshots/mobile-split.png) |

---

## Meridian Trial

The observatory opens in its original five-chapter mode. Choose **Meridian trial** in the top bar to disengage the automatic drive. Drag the scene or use the left and right arrows to orbit. Click a physical hoop, use its dial or press 1–4 to advance it by 60°. Line up all four red prisms with their fixed sights at zero. A turquoise ray marks each alignment. Locking all four reveals the solar core.

![Meridian Trial in eclipse light](docs/screenshots/meridian-trial.png)

| Trial | Gear train | Minimum moves |
| --- | --- | --- |
| First light | Independent drives | 5 |
| Counterweight | Each stroke reverses the next gear by one step. The last gear turns alone. | 8 |
| Closed orbit | The final gear also reverses Azimuth by two steps. | 11 |

Use **Hint** (H) for the next move on a shortest path, **Undo** (U) to reverse a stroke, or **Restart** (R) to reset the current trial. **Back to observatory** (Esc) restores the chapter, ring positions, regime, split and pinned scanner. Light and sound controls stay available in both modes.

The solver in `src/engine/meridian.js` builds the complete graph of gear positions in reverse from the locked state. `src/engine/meridian-optics.js` mounts the sights, prisms and rays on the existing gimbals. The trial shares the observatory renderer, gear physics, X-ray and audio.

## What You Can Do

- **Sweep to X-Ray (`X` or hover core):** Peels open the faceted brass geodesic armor along an organic 4-octave FBM laser-rimmed aperture to reveal the incandescent octahedral solar crystal and nested gyroscopes inside, with a translucent front-lit ghost shell and zero-cost auto-sleep at rest.
- **Strike & Align the 4 Armillary Rings (Click rings, `Space`, or `AZIM`–`PREC` dock):** Impart kinetic impulse to the concentric brass rings and meshing involute spur gears, sounding synthesized bronze-bell harmonic intervals. Lock all four rings onto the meridian gate (`000°`) to trigger **100% Zenith Syzygy**.
- **Live 3D Solstice / Eclipse Split-Wipe (`V`, Chapter IV, or drag vernier handle):** Cleaves the live WebGL framebuffer via `renderer.setScissor` into two simultaneous physical lighting epochs — sunlit Roman travertine (`Solstice`) on the left and obsidian thermal contour space (`Eclipse`) on the right.
- **Hold to Invert Epoch (`C` or `Hold Eclipse`):** Temporarily flips the live 3D world into Eclipse thermal mode under strict factor precedence.
- **5 Observatory Regimes (`1`–`5`):** Switch between `Calibration`, `Equinox`, `Perigee Surge`, `Total Eclipse`, and `Syzygy Lock` with 3D-projected telemetry pins and phase-locked procedural Web Audio stems.

### Controls

| Input | Action |
| :--- | :--- |
| Scroll / `↑` `↓` / `W` `S` / Swipe | Navigate 5 observatory chapters on piecewise-weighted ride buffer |
| Hover core / `X` | Organic FBM X-Ray cutaway scanner (zero-cost auto-sleep when idle) |
| Click ring / `Space` / `L` | Strike ring toward meridian gate / Lock all 4 rings (`L`) |
| `1`–`5` | Switch observatory regime & ring choreography |
| `V` / Drag vernier bar | Toggle & scrub live `setScissor` Solstice/Eclipse split-wipe |
| Hold `C` | Hold-to-compare Eclipse thermal override |
| `T` | Switch Solstice (Light) / Eclipse (Dark) theme |
| `M` / `R` | Toggle gesture-gated procedural Web Audio / Reset observatory |

---

## Architecture

Engine code in `src/engine/` is 100% free of UI framework imports and communicates outward via lightweight callbacks.

```text
├── index.html
├── vite.config.js               # Splits Three.js vendor chunk
├── WORLD-BIBLE.md               # Visual grammar, budgets, state & QA contract
├── src/
│   ├── main.js                  # Boot, shader warm-up, visibility pause, ?debug/?shot hook
│   ├── engine/
│   │   ├── world-bounds.js      # Pure spatial constants & obstacle clearance (shared with oracle)
│   │   ├── glsl.js              # Single shared uniform bus G, noise, clock-synced HIT, dFdx/dFdy shading
│   │   ├── ride.js              # Invertible piecewise scroll buffer, zero-drift rest zones, GUIDE gate
│   │   ├── camera.js            # Pure tamed Hermite spline cameraPose(p) + portrait pullback
│   │   ├── geo-utils.js         # Geometry merger (aMatId), orientAndSmooth crease normals, spur gears
│   │   ├── livery.js            # Procedural Canvas2D astrolabe dial diffuse + emissive textures
│   │   ├── world-vault.js       # Procedural sky dome + 1-draw-call merged travertine vault & pylons
│   │   ├── world-orrery.js      # 4 interactive rings, spur gears, scannable armor, core, harmonic shield
│   │   ├── world-basin.js       # HalfFloat planar mirror reflection water basin with harmonic ripples
│   │   ├── world-sparks.js      # Zero-CPU clock-synced harmonic spark streams matching shield ripples
│   │   ├── world-plexus.js      # 26-node golden-spiral cursor-wake 3D orbital plexus shell
│   │   ├── xray.js              # FBM-warped cutaway aperture + translucent ghost shell + auto-sleep
│   │   ├── post.js              # HalfFloat HDR, NaN-safe Kawase bloom, glass loupe, warp, ACES, dither
│   │   ├── scenarios.js         # Declarative 5-regime table & 3D telemetry pin definitions
│   │   └── stage.js             # Master director, live setScissor split-wipe, factor precedence
│   ├── audio/
│   │   └── sound.js             # Gesture-gated 3-stem seamless procedural synth + bronze-bell foley
│   └── ui/
│       ├── hud.js / hud.css     # Solstice/Eclipse tokens, outline SVGs, >=44px controls, mobile dock
│       └── cursor.js / cursor.css # Bespoke brass reticle pointer (desktop fine-pointer only)
└── tools/
    ├── oracle.mjs               # Zero-browser 720-sample camera smoothness & clearance oracle
    ├── static-check.mjs         # Syntax, engine purity, zero-emoji/backdrop-filter/palette/privacy rules
    └── verify.mjs               # Headless Playwright + SwiftShader dual-viewport visual QA suite
```

---

## Run & Verify

```bash
npm install
npm run dev          # Local Vite dev server (http://127.0.0.1:5173)
npm run build        # Production bundle in dist/
npm run check:static # JS syntax, engine purity, palette, a11y/perf static rules
npm run oracle       # Camera clearance and all 3,888 gear positions
npm run verify       # Original chapters with Python Playwright and Chromium
npm run preview      # Serve dist on port 4173
URL=http://127.0.0.1:4173/ npm run verify:trial  # Separate terminal, Node Playwright
```

The trial suite uses /usr/bin/chromium if present. Otherwise set CHROMIUM to a browser executable or run `npx playwright install chromium`. The `?shot` flag freezes the render loop for deterministic frame capture. Use `?debug` alone for live interaction.

### Original Observatory Budgets & QA Results

- **Draw Calls:** `24–40` single-epoch / `48–64` live dual-epoch split-wipe (well below `< 110` / `< 180` ceiling). Meridian Trial captures used 49–64 calls.
- **Camera Oracle (720 samples × Desktop + Mobile):** `0` reversals, max turn rate `330.0°/u` (`<= 420°`), max angular acceleration `2,476` (`<= 14,000`), `0` collisions
- **Playwright + SwiftShader QA (`1300×800` Light + `390×844` Dark):** `0` `pageerror`, `0` console errors, `0` HTTP `>= 400`, `0` broken images, `0` horizontal overflow, `0` clipped HUD controls, `0` NaN bloom blowouts

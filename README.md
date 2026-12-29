# Lantern Vale

Write a wish, choose a woodblock print and let a paper lantern rise over a mountain lake. Drag across the scene to turn the lantern, push the distant lights and disturb the reflection. The journal lives in browser storage on this origin. Anyone sharing that browser profile can read, relight or delete its entries.

![Lantern Vale in Chromium at 1300 × 800](docs/screenshots/lantern-vale.png)

The original [Heliostat observatory](docs/heliostat.md) remains available at `/heliostat.html`. Both entry points build together with Vite.

## Run

Use Node 22 or 24. Run `npm ci` and `npm run dev`. For the production build run `npm run build`, then `npm run preview`.

## Controls

| Action | Pointer or keyboard |
| --- | --- |
| Start | Tap the lantern, choose Write a wish or press Space |
| Print | Use the side arrows or Left / Right outside the editor |
| Wind | Drag or press Up / Down outside the editor |
| Release | Choose Release lantern or press Enter in the editor |
| Cancel | Escape |
| Audio | Sound button or M |
| Reset | Light another or R outside the editor |

Sound is optional. Reduced motion stops ambient animation and sends wishes directly to the journal. Without WebGL2 the form and journal still work.

## Implementation

- `src/vale.js` coordinates input, storage, visibility and the four interaction states.
- `src/engine/vale/flight.js` contains normalized flight and framing math.
- `src/engine/vale/art.js` draws seeded terrain and ink wraps into local canvas textures.
- `src/engine/vale/world.js` builds the lathed shade, bamboo rings, fire, sparks, instanced sky lights and postprocessing passes.
- `src/engine/vale/shaders.js` shades paper folds and fibers, filters highlights and distorts the reflected scene before tone mapping.
- `src/audio/air.js` filters generated noise in response to wind and paper changes.

## Verify

Run `npm run check:static`, `npm run oracle` and `npm run build`. With the preview running on port 4173, run `npm run verify:vale`. Set CHROMIUM to a browser executable if needed, or install a local browser with `npx playwright install chromium`.

The runner saves eight PNGs in qa-shots, checks draw calls, page errors, requests, layout, persistence and reduced motion. Use `?debug&shot` to freeze time and `window.__stage.seek(0.48)` after submitting to inspect flight. The separate Heliostat suite uses `npm run verify` with Python Playwright.

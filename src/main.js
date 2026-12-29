import '@fontsource/fraunces/500.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './ui/hud.css';
import './ui/cursor.css';

import { createStage } from './engine/stage.js';
import { CHAPTERS } from './engine/ride.js';
import { SCENARIO_ORDER } from './engine/scenarios.js';
import { createSoundEngine } from './audio/sound.js';
import { createHud } from './ui/hud.js';
import { initCursor } from './ui/cursor.js';

const params = new URLSearchParams(window.location.search);
const isDebug = params.has('debug');
const isShot = params.has('shot');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const canvas = document.getElementById('stage-canvas');
const hudRoot = document.getElementById('hud-root');
const splashEl = document.getElementById('hs-splash');
const fallbackEl = document.getElementById('hs-fallback');

function supportsWebGL2() {
  try {
    const testCanvas = document.createElement('canvas');
    return Boolean(testCanvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

if (!supportsWebGL2()) {
  splashEl?.classList.add('is-hidden');
  fallbackEl?.classList.add('is-visible');
} else {
  const sound = createSoundEngine();
  const cursor = initCursor(reducedMotion || isShot);

  const stage = createStage(canvas, {
    reducedMotion,
    reference: isShot,
    preserveDrawingBuffer: isDebug || isShot,
    onRingStrike(ringIndex, locked) {
      sound.playRingBell(ringIndex, locked);
    },
    onSyzygyAchieved() {
      sound.playSyzygyChord();
    },
  });

  const hud = createHud(hudRoot, stage, sound);

  // Respect system dark preference ONLY when requested via ?theme=dark or dark colorScheme;
  // default remains Solstice Light Mode (owner rule).
  if (params.get('theme') === 'dark' || window.matchMedia('(prefers-color-scheme: dark)').matches) {
    hud.applyTheme(true, true);
  } else {
    hud.applyTheme(false, true);
  }

  // Wheel & touch scroll driving the invertible piecewise scroll buffer
  window.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      sound.unlock();
      hud.refreshSoundButton();
      const delta = Math.max(-140, Math.min(140, e.deltaY)) * 0.00058;
      stage.setScrollTarget(stage.state.scrollTarget + delta);
    },
    { passive: false }
  );

  // Touch vertical swipe for mobile scroll parity
  let touchStartY = 0;
  let touchMoved = false;
  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 1) {
        touchStartY = e.touches[0].clientY;
        touchMoved = false;
      }
    },
    { passive: true }
  );
  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length === 1) {
        const dy = touchStartY - e.touches[0].clientY;
        if (Math.abs(dy) > 4) touchMoved = true;
        touchStartY = e.touches[0].clientY;
        stage.setScrollTarget(stage.state.scrollTarget + dy * 0.0014);
      }
    },
    { passive: true }
  );

  // A drag orbits the trial instrument. Suppress a strike after dragging.
  let orbitX = null;
  let travel = 0;
  canvas.addEventListener('pointerdown', (e) => {
    travel = 0;
    touchMoved = false;
    if (!stage.state.trial) return;
    orbitX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('lostpointercapture', () => { orbitX = null; });

  // Pointer interaction on the 3D canvas (X-Ray hover, cursor-wake plexus, ring click-strike)
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (orbitX !== null && stage.state.trial) {
        const dx = e.clientX - orbitX;
        orbitX = e.clientX;
        travel += Math.abs(dx);
        stage.state.orbit -= dx * 5 / innerWidth;
        return;
      }
      const isTouch = e.pointerType === 'touch';
      stage.handlePointerMove(e.clientX, e.clientY, isTouch);
      if (stage.state.hoveredCore) {
        cursor.setLabel('X-RAY CORE');
        cursor.setActive(true);
      } else if (stage.state.hoveredRing >= 0) {
        cursor.setLabel(`STRIKE RING ${stage.state.hoveredRing + 1}`);
        cursor.setActive(true);
      } else {
        cursor.setLabel('');
      }
    },
    { passive: true }
  );

  canvas.addEventListener('click', (e) => {
    if (touchMoved || travel > 5) return;
    sound.unlock();
    const hit = stage.handlePointerClick(e.clientX, e.clientY);
    if (!hit && !stage.state.trial) {
      // Clicking open space gently impulses the next unaligned ring for effortless playability
      const nextUnaligned = stage.state.ringLocked.findIndex((l) => !l);
      if (nextUnaligned >= 0) stage.strikeRing(nextUnaligned, false);
    }
    hud.refreshSoundButton();
  });

  // Full keyboard parity (Arrows, W/S, 1-5 regimes, Space strike, X x-ray, C hold eclipse, V split, T theme, M mute, R reset)
  let nextStrikeIdx = 0;
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key.toLowerCase();
    if (e.code === 'Space' && e.target.closest('button')) return;
    if (stage.state.trial) {
      if (key === 'escape') document.getElementById('trial-toggle').click();
      else if (key === 'r') stage.resetExperience();
      else if (key === 'h') document.getElementById('hint').click();
      else if (key === 'u') stage.state.trial.undo();
      else if (key === 'arrowleft' || key === 'arrowright') stage.state.orbit += key === 'arrowleft' ? -0.15 : 0.15;
      else if (key >= '1' && key <= '4') {
        sound.unlock();
        stage.strikeRing(Number(key)-1);
      } else if (!['m', 'x', 't', 'c', 'v'].includes(key)) return;
      if (!['m', 'x', 't', 'c', 'v'].includes(key)) {
        e.preventDefault();
        hud.sync();
        return;
      }
    }

    if (e.key === 'ArrowDown' || key === 's') {
      e.preventDefault();
      sound.unlock();
      stage.setScrollTarget(stage.state.scrollTarget + 0.055);
    } else if (e.key === 'ArrowUp' || key === 'w') {
      e.preventDefault();
      sound.unlock();
      stage.setScrollTarget(stage.state.scrollTarget - 0.055);
    } else if (e.code === 'Space') {
      e.preventDefault();
      sound.unlock();
      stage.strikeRing(nextStrikeIdx, false);
      nextStrikeIdx = (nextStrikeIdx + 1) % 4;
    } else if (key === 'x') {
      sound.unlock();
      stage.toggleXrayPin();
      sound.playUiTick(700);
    } else if (key === 'c' && !e.repeat) {
      sound.unlock();
      stage.setHoldEclipse(true);
      sound.playUiTick(390);
    } else if (key === 'v') {
      sound.unlock();
      const sp = stage.resolveActiveSplit();
      if (sp > 0.02 && sp < 0.98) stage.setSplitRatio(0, true);
      else stage.setSplitRatio(0.5, true);
      sound.playUiTick(620);
    } else if (key === 't') {
      sound.unlock();
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      hud.applyTheme(!isDark, true);
      sound.playUiTick(520);
    } else if (key === 'l') {
      sound.unlock();
      stage.alignAllRings();
    } else if (key === 'm') {
      sound.toggleMute();
    } else if (key === 'r') {
      sound.unlock();
      stage.resetExperience();
      hud.applyTheme(false, true);
    } else if (key >= '1' && key <= '5') {
      sound.unlock();
      const id = SCENARIO_ORDER[Number(key) - 1];
      if (id) stage.setScenario(id);
      sound.playUiTick(580);
    }
    hud.refreshSoundButton();
  });

  window.addEventListener('keyup', (e) => {
    if (e.key.toLowerCase() === 'c') {
      stage.setHoldEclipse(false);
    }
  });

  window.addEventListener('resize', () => {
    stage.resize(window.innerWidth, window.innerHeight);
  });

  // 0% GPU pause when tab hidden or canvas scrolled offscreen
  let isVisible = true;
  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0] ? entries[0].isIntersecting : true;
    },
    { threshold: 0.01 }
  );
  io.observe(canvas);

  document.addEventListener('visibilitychange', () => {
    stage.state.paused = document.hidden;
  });

  // Silent shader warm-up sweep before dissolving splash
  stage.warmup();
  stage.step(0.016);
  hud.sync();

  // Deterministic ?debug / ?shot hook for Playwright + SwiftShader visual QA
  if (isDebug || isShot) {
    document.body.classList.add('is-shot');
    splashEl?.classList.add('is-hidden');
    window.__stage = {
      stage,
      hud,
      chapters: CHAPTERS,
      jump({ p, scenario, splitRatio, xray, dark, syzygy, time = 2.4 } = {}) {
        if (typeof dark === 'boolean') hud.applyTheme(dark, true);
        if (scenario) stage.setScenario(scenario);
        if (typeof p === 'number') stage.jumpToP(p);
        if (typeof splitRatio === 'number') {
          if (splitRatio <= 0.01) stage.setSplitRatio(0, true);
          else stage.setSplitRatio(splitRatio, true);
        } else {
          stage.clearExplicitSplit();
        }
        if (typeof xray === 'boolean') stage.toggleXrayPin(xray);
        if (syzygy) stage.alignAllRings();
        // Settle transient warp & epoch for razor-sharp deterministic inspection
        stage.state.warp = 0;
        stage.state.pulse = syzygy ? 0.35 : 0;
        stage.state.time = time;
        if (typeof dark === 'boolean') stage.state.epochSmooth = dark ? 1.0 : 0.0;
        // Run two steps so planar mirror and smoothed buffers settle cleanly
        stage.step(0.016);
        stage.step(0.016);
        hud.sync();
        return {
          p: stage.state.p,
          chapter: stage.state.chapter,
          drawCalls: stage.state.drawCalls,
          xrayActive: stage.state.xrayActive,
          syzygy: stage.state.syzygy,
          split: stage.resolveActiveSplit(),
        };
      },
    };
  } else {
    // Smooth GPU compositor reveal after brief settle
    setTimeout(() => {
      splashEl?.classList.add('is-hidden');
    }, 240);
  }

  let lastTs = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    if (stage.state.paused || !isVisible) {
      lastTs = now;
      return;
    }
    const dt = (now - lastTs) / 1000;
    lastTs = now;

    stage.step(dt);
    sound.update(Math.min(0.05, dt), stage.state);
    hud.sync();
  }
  if (!isShot) requestAnimationFrame(animate);
}

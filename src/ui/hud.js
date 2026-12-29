import { installTrial } from './meridian.js';
import { CHAPTERS } from '../engine/ride.js';
import { SCENARIOS, SCENARIO_ORDER } from '../engine/scenarios.js';

// Crisp outline SVG icons — ZERO emojis anywhere in product UI
const ICONS = {
  xray: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>`,
  split: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 2v20M8 10l-2 2 2 2M16 10l2 2-2 2"/></svg>`,
  eclipse: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M23 9l-6 6M17 9l6 6"/></svg>`,
  reset: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`,
  drag: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9 12l2 2 4-4"/></svg>`,
};

const RING_SHORT = ['AZIM', 'ECLP', 'MRDN', 'PREC'];

/**
 * Diegetic Architectural HUD, 3D-Projected Telemetry Pins, Live Split-Wipe Vernier Handle,
 * and Accessible Keyboard/Pointer Controls.
 */
export function createHud(container, stage, sound, callbacks = {}) {
  container.innerHTML = `
    <div class="hs-progress-rail" aria-hidden="true">
      <div class="hs-progress-fill" id="hs-progress-fill"></div>
    </div>

    <div class="hs-pins" id="hs-pins" aria-hidden="true"></div>

    <div class="hs-split-bar" id="hs-split-bar" role="slider" tabindex="0"
         aria-label="Solstice and Eclipse live 3D split divider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">
      <div class="hs-split-tags">
        <span class="hs-split-tag">SOLSTICE</span>
        <span class="hs-split-tag">ECLIPSE</span>
      </div>
      <div class="hs-split-knob">${ICONS.drag}</div>
    </div>

    <div class="hs-hud" id="main-controls">
      <header class="hs-topbar">
        <div class="hs-brand">
          <h1 class="hs-wordmark">HELIOSTAT</h1>
          <span class="hs-epoch-badge" id="hs-epoch-badge">SOLSTICE DAYLIGHT</span>
        </div>
        <div class="hs-actions">
          <button type="button" class="hs-btn is-accent" id="btn-xray" aria-pressed="false" title="Toggle 3-Pass X-Ray Cutaway (X)">
            ${ICONS.xray}<span>X-Ray</span>
          </button>
          <button type="button" class="hs-btn" id="btn-hold-eclipse" title="Hold to preview Eclipse thermal epoch (C)">
            ${ICONS.eclipse}<span class="hs-btn-label-desktop">Hold Eclipse</span>
          </button>
          <button type="button" class="hs-btn" aria-label="Split" id="btn-split" aria-pressed="false" title="Toggle Live 3D Split-Wipe (V)">
            ${ICONS.split}<span class="hs-btn-label-desktop">Split</span>
          </button>
          <button type="button" class="hs-btn" aria-label="Eclipse theme" id="btn-theme" aria-pressed="false" title="Switch Solstice / Eclipse Theme (T)">
            <span id="btn-theme-icon">${ICONS.eclipse}</span>
            <span class="hs-btn-label-desktop" id="btn-theme-label">Eclipse</span>
          </button>
          <button type="button" class="hs-btn" aria-label="Audio" id="btn-sound" aria-pressed="false" title="Toggle Procedural Audio (M)">
            <span id="btn-sound-icon">${ICONS.soundOff}</span>
            <span class="hs-btn-label-desktop" id="btn-sound-label">Audio</span>
          </button>
          <button type="button" class="hs-btn" id="btn-reset" title="Reset Observatory (R)" aria-label="Reset observatory">
            ${ICONS.reset}
          </button>
        </div>
      </header>

      <footer class="hs-bottom">
        <section class="hs-story" aria-live="polite">
          <div class="hs-chapter-eyebrow">
            <span id="hs-chap-num">CHAPTER I</span>
            <span aria-hidden="true">/</span>
            <span id="hs-chap-hint">SWEEP TO X-RAY · SCROLL TO ENTER</span>
          </div>
          <h2 class="hs-chapter-title" id="hs-chap-title">THE THRESHOLD</h2>
          <p class="hs-chapter-sub" id="hs-chap-sub">Sweep across the brass shell to X-ray the solar core.</p>
          <div class="hs-rings-bar" id="hs-rings-bar" aria-label="Interactive armillary ring alignment controls">
            ${RING_SHORT.map(
              (name, i) => `
              <button type="button" class="hs-ring-btn" data-ring="${i}" title="Strike or align ${name} ring">
                <span class="hs-ring-dot" aria-hidden="true"></span>
                <span class="hs-ring-name">${name}</span>
                <span class="hs-ring-deg" id="hs-ring-deg-${i}">000°</span>
              </button>`
            ).join('')}
            <button type="button" class="hs-btn is-good" id="btn-align-all" title="Lock all 4 rings into Syzygy (L)">
              ${ICONS.lock}<span>Align</span>
            </button>
          </div>
        </section>

        <section class="hs-deck" aria-label="Observatory telemetry and chapter controls">
          <div class="hs-metrics">
            <div class="hs-metric"><span class="hs-metric-k">FREQ</span><span class="hs-metric-v" id="m-freq">144.0 Hz</span></div>
            <div class="hs-metric"><span class="hs-metric-k">FLUX</span><span class="hs-metric-v" id="m-flux">1.24 r/s</span></div>
            <div class="hs-metric"><span class="hs-metric-k">ALT</span><span class="hs-metric-v" id="m-alt">54.2°</span></div>
            <div class="hs-metric"><span class="hs-metric-k">LOCK</span><span class="hs-metric-v" id="m-lock">0%</span></div>
          </div>

          <div class="hs-regimes" role="group" aria-label="Observatory regimes">
            ${SCENARIO_ORDER.map((id) => {
              const sc = SCENARIOS[id];
              const shortLabel = id === 'calibration' ? 'Calib' : id === 'perigee' ? 'Surge' : id === 'eclipse' ? 'Eclipse' : id === 'syzygy' ? 'Syzygy' : sc.label;
              return `<button type="button" class="hs-regime-btn${id === 'calibration' ? ' is-active' : ''}" data-scenario="${id}"><span class="hs-btn-label-desktop">${sc.label}</span><span class="hs-btn-label-mobile">${shortLabel}</span></button>`;
            }).join('')}
          </div>

          <nav class="hs-chapters" aria-label="Observatory chapters">
            ${CHAPTERS.map(
              (ch, i) => `<button type="button" class="hs-chap-btn${i === 0 ? ' is-active' : ''}" data-chap="${i}" title="${ch.title}">${ch.numeral}</button>`
            ).join('')}
          </nav>
        </section>
      </footer>
    </div>
  `;

  const elProgress = container.querySelector('#hs-progress-fill');
  const elEpochBadge = container.querySelector('#hs-epoch-badge');
  const elChapNum = container.querySelector('#hs-chap-num');
  const elChapHint = container.querySelector('#hs-chap-hint');
  const elChapTitle = container.querySelector('#hs-chap-title');
  const elChapSub = container.querySelector('#hs-chap-sub');
  const elPins = container.querySelector('#hs-pins');
  const elSplitBar = container.querySelector('#hs-split-bar');

  const btnXray = container.querySelector('#btn-xray');
  const btnHold = container.querySelector('#btn-hold-eclipse');
  const btnSplit = container.querySelector('#btn-split');
  const btnTheme = container.querySelector('#btn-theme');
  const btnThemeIcon = container.querySelector('#btn-theme-icon');
  const btnThemeLabel = container.querySelector('#btn-theme-label');
  const btnSound = container.querySelector('#btn-sound');
  const btnSoundIcon = container.querySelector('#btn-sound-icon');
  const btnSoundLabel = container.querySelector('#btn-sound-label');
  const btnReset = container.querySelector('#btn-reset');
  const btnAlignAll = container.querySelector('#btn-align-all');

  const mFreq = container.querySelector('#m-freq');
  const mFlux = container.querySelector('#m-flux');
  const mAlt = container.querySelector('#m-alt');
  const mLock = container.querySelector('#m-lock');

  const ringBtns = Array.from(container.querySelectorAll('.hs-ring-btn'));
  const ringDegEls = ringBtns.map((_, i) => container.querySelector(`#hs-ring-deg-${i}`));
  const regimeBtns = Array.from(container.querySelectorAll('.hs-regime-btn'));
  const chapBtns = Array.from(container.querySelectorAll('.hs-chap-btn'));

  // Create reusable 3D pin DOM nodes once (0 DOM allocations inside animation frame)
  const pinMap = new Map();

  let darkTheme = document.documentElement.getAttribute('data-theme') === 'dark';

  function applyTheme(isDark, syncEngine = true) {
    darkTheme = Boolean(isDark);
    document.documentElement.setAttribute('data-theme', darkTheme ? 'dark' : 'light');
    btnTheme.setAttribute('aria-pressed', String(darkTheme));
    btnThemeIcon.innerHTML = darkTheme ? ICONS.sun : ICONS.eclipse;
    btnThemeLabel.textContent = darkTheme ? 'Solstice' : 'Eclipse';
    if (syncEngine) stage.setThemeEpoch(darkTheme);
  }

  function refreshSoundButton() {
    const on = sound.isStarted() && !sound.isMuted();
    btnSound.setAttribute('aria-pressed', String(on));
    btnSound.classList.toggle('is-active', on);
    btnSoundIcon.innerHTML = on ? ICONS.soundOn : ICONS.soundOff;
    btnSoundLabel.textContent = on ? 'Live' : 'Audio';
  }

  // Bind controls
  btnXray.addEventListener('click', () => {
    sound.unlock();
    const active = stage.toggleXrayPin();
    btnXray.classList.toggle('is-active', active);
    btnXray.setAttribute('aria-pressed', String(active));
    sound.playUiTick(active ? 760 : 520);
    refreshSoundButton();
  });

  const holdStart = (e) => {
    e.preventDefault();
    sound.unlock();
    stage.setHoldEclipse(true);
    btnHold.classList.add('is-active');
    sound.playUiTick(380);
    refreshSoundButton();
  };
  const holdEnd = () => {
    stage.setHoldEclipse(false);
    btnHold.classList.remove('is-active');
  };
  btnHold.addEventListener('pointerdown', holdStart);
  window.addEventListener('pointerup', holdEnd);
  window.addEventListener('pointercancel', holdEnd);
  btnHold.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') holdStart(e);
  });
  btnHold.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') holdEnd();
  });

  btnSplit.addEventListener('click', () => {
    sound.unlock();
    const activeSplit = stage.resolveActiveSplit();
    if (activeSplit > 0.02 && activeSplit < 0.98) {
      stage.clearExplicitSplit();
      if (stage.state.p >= 0.72 && stage.state.p <= 0.88) {
        stage.setSplitRatio(0.0, true);
      }
    } else {
      stage.setSplitRatio(0.5, true);
    }
    sound.playUiTick(640);
    refreshSoundButton();
  });

  btnTheme.addEventListener('click', () => {
    sound.unlock();
    applyTheme(!darkTheme, true);
    sound.playUiTick(darkTheme ? 420 : 680);
    refreshSoundButton();
  });

  btnSound.addEventListener('click', () => {
    if (!sound.isStarted()) {
      sound.unlock();
      sound.setMuted(false);
    } else {
      sound.toggleMute();
    }
    refreshSoundButton();
  });

  btnReset.addEventListener('click', () => {
    sound.unlock();
    stage.resetExperience();
    applyTheme(false, true);
    sound.playUiTick(540);
    refreshSoundButton();
  });

  btnAlignAll.addEventListener('click', () => {
    sound.unlock();
    stage.alignAllRings();
    refreshSoundButton();
  });

  ringBtns.forEach((btn, i) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      stage.strikeRing(i, true);
      refreshSoundButton();
    });
  });

  regimeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      const id = btn.dataset.scenario;
      stage.setScenario(id);
      sound.playUiTick(580);
      refreshSoundButton();
    });
  });

  chapBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      const idx = Number(btn.dataset.chap);
      const ch = CHAPTERS[idx];
      if (ch) {
        stage.clearExplicitSplit();
        stage.jumpToP(ch.p);
        sound.playUiTick(490 + idx * 55);
      }
      refreshSoundButton();
    });
  });

  // Live draggable brass Split Vernier bar
  let draggingSplit = false;
  const updateSplitFromClientX = (clientX) => {
    const ratio = Math.min(0.94, Math.max(0.06, clientX / Math.max(window.innerWidth, 1)));
    stage.setSplitRatio(ratio, true);
  };
  elSplitBar.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sound.unlock();
    draggingSplit = true;
    elSplitBar.setPointerCapture?.(e.pointerId);
    updateSplitFromClientX(e.clientX);
  });
  window.addEventListener('pointermove', (e) => {
    if (!draggingSplit) return;
    updateSplitFromClientX(e.clientX);
  });
  window.addEventListener('pointerup', () => {
    draggingSplit = false;
  });
  elSplitBar.addEventListener('keydown', (e) => {
    const cur = stage.resolveActiveSplit() || 0.5;
    if (e.key === 'ArrowLeft') {
      stage.setSplitRatio(Math.max(0.06, cur - 0.05), true);
      e.preventDefault();
    } else if (e.key === 'ArrowRight') {
      stage.setSplitRatio(Math.min(0.94, cur + 0.05), true);
      e.preventDefault();
    }
  });

  const syncTrial = installTrial(container, stage, sound);
  let lastChapIdx = -1;
  let lastScenario = '';

  function sync() {
    syncTrial();
    const st = stage.state;
    const ch = CHAPTERS[st.chapter] || CHAPTERS[0];
    const sc = SCENARIOS[st.scenarioId] || SCENARIOS.calibration;

    elProgress.style.transform = `scaleX(${Math.max(0.015, st.p).toFixed(4)})`;

    const splitX = stage.resolveActiveSplit();
    const isSplit = splitX > 0.02 && splitX < 0.98;
    btnSplit.classList.toggle('is-active', isSplit);
    btnSplit.setAttribute('aria-pressed', String(isSplit));

    elSplitBar.classList.toggle('is-visible', isSplit);
    if (isSplit) {
      elSplitBar.style.transform = `translate3d(${(splitX * window.innerWidth).toFixed(1)}px, 0, 0)`;
      elSplitBar.setAttribute('aria-valuenow', String(Math.round(splitX * 100)));
    }

    elEpochBadge.textContent = isSplit
      ? `LIVE SPLIT ${Math.round(splitX * 100)}% / ${Math.round((1 - splitX) * 100)}%`
      : st.epochSmooth > 0.5
        ? 'ECLIPSE THERMAL'
        : 'SOLSTICE DAYLIGHT';

    btnXray.classList.toggle('is-active', st.xrayActive);
    btnXray.setAttribute('aria-pressed', String(st.xrayActive));

    if (st.chapter !== lastChapIdx) {
      lastChapIdx = st.chapter;
      elChapNum.textContent = `CHAPTER ${ch.numeral}`;
      elChapHint.textContent = ch.hint;
      elChapTitle.textContent = ch.title;
      elChapSub.textContent = ch.subtitle;
      chapBtns.forEach((b, i) => b.classList.toggle('is-active', i === st.chapter));
    }

    if (st.scenarioId !== lastScenario) {
      lastScenario = st.scenarioId;
      regimeBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.scenario === st.scenarioId));
    }

    if (st.trial) { refreshSoundButton(); return; }
    // Ring vernier readouts
    for (let i = 0; i < 4; i++) {
      ringDegEls[i].textContent = `${String(st.ringDegs[i]).padStart(3, '0')}°`;
      ringBtns[i].classList.toggle('is-locked', st.ringLocked[i]);
    }
    btnAlignAll.classList.toggle('is-active', st.syzygy > 0.95);

    // Live KPI telemetry
    mFreq.textContent = sc.metrics.freq;
    mFlux.textContent = `${st.flux.toFixed(2)} r/s`;
    mAlt.textContent = sc.metrics.altitude;
    mLock.textContent = `${Math.round(st.syzygy * 100)}%`;

    // 3D-to-DOM projected pins (mobile max 3 pins + top/bottom headline collision guard)
    const showPins = st.p >= 0.24 && st.p <= 0.96 && !isSplit;
    const isPhone = window.innerWidth <= 820;
    const maxPins = isPhone ? 2 : 4;
    const projected = stage.projectTelemetryPins();

    // Safe viewport exclusion box so pins never collide with topbar or bottom deck
    const minY = isPhone ? 68 : 78;
    const maxY = window.innerHeight - (isPhone ? 250 : 210);
    const padX = isPhone ? 74 : 96;

    let shown = 0;
    for (let i = 0; i < projected.length; i++) {
      const pin = projected[i];
      let el = pinMap.get(pin.id);
      if (!el) {
        el = document.createElement('button');
        el.type = 'button';
        el.className = 'sim-tag';
        el.innerHTML = `<span class="sim-tag-label"></span><span class="sim-tag-val"></span>`;
        el.addEventListener('click', () => {
          sound.unlock();
          if (pin.ringIndex >= 0) stage.strikeRing(pin.ringIndex, true);
          else stage.toggleXrayPin();
          refreshSoundButton();
        });
        elPins.appendChild(el);
        pinMap.set(pin.id, el);
      }

      const inBounds =
        showPins &&
        pin.visible &&
        shown < maxPins &&
        pin.x > padX &&
        pin.x < window.innerWidth - padX &&
        pin.y > minY &&
        pin.y < maxY;

      if (inBounds) {
        shown++;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.dataset.tone = pin.tone;
        el.querySelector('.sim-tag-label').textContent = pin.label;
        el.querySelector('.sim-tag-val').textContent = pin.value;
        el.style.transform = `translate3d(${Math.round(pin.x)}px, ${Math.round(pin.y)}px, 0) translate(-50%, -50%)`;
      } else {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
      }
    }

    if (callbacks.onSync) callbacks.onSync(st);
  }

  return {
    sync,
    applyTheme,
    refreshSoundButton,
  };
}

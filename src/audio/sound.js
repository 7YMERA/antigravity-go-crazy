/**
 * Gesture-gated procedural Web Audio DSP engine for HELIOSTAT.
 * - Zero autoplay before real pointer/key gesture
 * - 3 phase-locked seamlessly looped procedural stems started at identical AudioContext.currentTime
 * - Wall-clock exponential stem cross-fades (scroll-speed independent)
 * - Physical additive/FM bronze-bell ring strikes + detent clicks + scroll-velocity pitch bend
 * - Always calls cancelScheduledValues before setTargetAtTime; silent during window.__sceneWarmup
 */

const BELL_FREQS = [293.66, 440.0, 587.33, 739.99]; // D4, A4, D5, F#5 (open sunlit D major/Lydian)

function createSeamlessStemBuffer(ctx, durationSec, harmonics, lfoHz) {
  const sr = ctx.sampleRate;
  const len = Math.round(sr * durationSec);
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const phaseLoop = (i / len) * Math.PI * 2;
    const swell = 0.82 + 0.18 * Math.sin(phaseLoop * Math.max(1, Math.round(lfoHz * durationSec)));
    let sL = 0;
    let sR = 0;

    for (let h = 0; h < harmonics.length; h++) {
      const [freq, amp, detuneCents] = harmonics[h];
      // Quantize to integer cycles over durationSec for 100% seamless loop wraparound
      const cycles = Math.max(1, Math.round(freq * durationSec));
      const exactPhase = phaseLoop * cycles;
      const stereoOff = detuneCents * 0.012;
      sL += Math.sin(exactPhase + stereoOff) * amp;
      sR += Math.sin(exactPhase - stereoOff + 0.35) * amp;
    }

    L[i] = Math.tanh(sL * swell * 0.85) * 0.38;
    R[i] = Math.tanh(sR * swell * 0.85) * 0.38;
  }
  return buf;
}

export function createSoundEngine() {
  let ctx = null;
  let master = null;
  let muted = false;
  let started = false;

  const stems = {
    solar:  { src: null, gain: null, level: 0.0 },
    umbra:  { src: null, gain: null, level: 0.0 },
    syzygy: { src: null, gain: null, level: 0.0 },
    gear:   { src: null, gain: null, level: 0.0 },
  };

  let lastChapterP = -1;
  const chapterArmed = [true, true, true, true, true];
  const CHAPTER_TRIGGERS = [0.0, 0.22, 0.48, 0.72, 0.89];
  const HYSTERESIS = 0.005;

  function unlock() {
    if (window.__sceneWarmup) return;
    if (started && ctx) {
      if (ctx.state === 'suspended' && !muted) ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);

      const dur = 8.0; // exact 8s seamless harmonic loop
      const bufSolar = createSeamlessStemBuffer(ctx, dur, [
        [73.42, 0.42, 0],   // D2
        [146.83, 0.26, 2],  // D3
        [220.0, 0.16, -2],  // A3
        [369.99, 0.07, 3],  // F#4
      ], 0.25);

      const bufUmbra = createSeamlessStemBuffer(ctx, dur, [
        [55.0, 0.48, 0],    // A1 deep obsidian drone
        [110.0, 0.28, -3],  // A2
        [164.81, 0.18, 2],  // E3
        [277.18, 0.09, -4], // C#4
      ], 0.125);

      const bufSyzygy = createSeamlessStemBuffer(ctx, dur, [
        [293.66, 0.20, 2],  // D4
        [440.0, 0.18, -2],  // A4
        [587.33, 0.14, 3],  // D5
        [880.0, 0.08, -3],  // A5
      ], 0.5);

      const bufGear = createSeamlessStemBuffer(ctx, 4.0, [
        [98.0, 0.16, 1],
        [196.0, 0.11, -1],
        [294.0, 0.06, 2],
      ], 0.5);

      const t0 = ctx.currentTime + 0.04;
      const startStem = (key, buffer, initGain) => {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const g = ctx.createGain();
        g.gain.setValueAtTime(initGain, t0);
        src.connect(g);
        g.connect(master);
        src.start(t0);
        stems[key].src = src;
        stems[key].gain = g;
        stems[key].level = initGain;
      };

      // Phase-locked start at identical AudioContext.currentTime
      startStem('solar', bufSolar, 0.22);
      startStem('umbra', bufUmbra, 0.001);
      startStem('syzygy', bufSyzygy, 0.001);
      startStem('gear', bufGear, 0.001);

      if (!muted) {
        master.gain.cancelScheduledValues(t0);
        master.gain.setTargetAtTime(0.45, t0, 0.35);
      }
      started = true;
    } catch {
      started = false;
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(muted ? 0.0001 : 0.45, t, 0.06);
  }

  function toggleMute() {
    if (!started) unlock();
    setMuted(!muted);
    return muted;
  }

  /**
   * Synthesized physical bronze-bell harmonic strike (metallic partials + warm fundamental).
   */
  function playRingBell(ringIndex, locked = false) {
    if (window.__sceneWarmup || muted || !started || !ctx || !master) return;
    const now = ctx.currentTime;
    const base = BELL_FREQS[((ringIndex % 4) + 4) % 4];
    const partials = locked ? [1.0, 2.0, 2.756, 4.07] : [1.0, 2.756, 5.404];
    const amps = locked ? [0.22, 0.12, 0.08, 0.05] : [0.20, 0.09, 0.04];

    for (let i = 0; i < partials.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(base * partials[i], now);
      const decay = locked ? 2.1 / (i + 1) : 1.35 / (i + 1);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amps[i], now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + decay + 0.14); // >= 0.12s tail after fade
    }
  }

  /**
   * Radiant 4-note Syzygy chord arpeggio when all 4 brass rings lock on meridian.
   */
  function playSyzygyChord() {
    if (window.__sceneWarmup || muted || !started || !ctx || !master) return;
    for (let i = 0; i < 4; i++) {
      setTimeout(() => playRingBell(i, true), i * 110);
    }
  }

  /**
   * Subtle brass mechanical tick for regime switches / X-ray toggle.
   */
  function playUiTick(pitch = 620) {
    if (window.__sceneWarmup || muted || !started || !ctx || !master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.62, now + 0.09);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /**
   * Wall-clock exponential stem mixing + scroll-velocity pitch bend + hysteresis chapter chimes.
   */
  function update(dt, state) {
    if (!started || !ctx || muted || window.__sceneWarmup) return;
    const t = ctx.currentTime;
    const alpha = 1 - Math.exp(-dt / 1.1);

    const solarTarget = (1.0 - state.epochSmooth * 0.72) * 0.34;
    const umbraTarget = (0.06 + state.epochSmooth * 0.38) * 0.85;
    const syzygyTarget = state.syzygy * 0.32;
    const gearTarget = Math.min(0.22, state.flux * 0.035 + (state.pVel || 0) * 0.14);

    stems.solar.level += (solarTarget - stems.solar.level) * alpha;
    stems.umbra.level += (umbraTarget - stems.umbra.level) * alpha;
    stems.syzygy.level += (syzygyTarget - stems.syzygy.level) * alpha;
    stems.gear.level += (gearTarget - stems.gear.level) * Math.min(1, dt * 6);

    stems.solar.gain.gain.setTargetAtTime(Math.max(0.0001, stems.solar.level), t, 0.08);
    stems.umbra.gain.gain.setTargetAtTime(Math.max(0.0001, stems.umbra.level), t, 0.08);
    stems.syzygy.gain.gain.setTargetAtTime(Math.max(0.0001, stems.syzygy.level), t, 0.08);
    stems.gear.gain.gain.setTargetAtTime(Math.max(0.0001, stems.gear.level), t, 0.08);

    // Scroll-velocity pitch bend on the gear bed (1.0x -> 1.9x smoothed)
    const targetRate = 1.0 + Math.min(0.9, (state.scrollVel || 0) * 0.85 + state.flux * 0.08);
    stems.gear.src.playbackRate.setTargetAtTime(targetRate, t, 0.1);

    // Chapter crossing chimes with -0.005 hysteresis (zero wheel-jitter double-fires)
    if (lastChapterP >= 0) {
      for (let i = 1; i < CHAPTER_TRIGGERS.length; i++) {
        const trig = CHAPTER_TRIGGERS[i];
        if (state.p >= trig && chapterArmed[i]) {
          chapterArmed[i] = false;
          playUiTick(480 + i * 75);
        } else if (state.p < trig - HYSTERESIS) {
          chapterArmed[i] = true;
        }
      }
    }
    lastChapterP = state.p;
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    isMuted: () => muted || !started,
    isStarted: () => started,
    playRingBell,
    playSyzygyChord,
    playUiTick,
    update,
  };
}

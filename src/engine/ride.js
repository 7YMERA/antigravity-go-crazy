/**
 * Invertible piecewise scroll-weight buffer (toP / toScroll),
 * zero-drift interactive rest zones (CRUISE), and autopilot takeover gate (GUIDE).
 * Zero DOM dependencies — pure math usable by engine and oracles.
 */

export const CHAPTERS = Object.freeze([
  {
    id: 'threshold',
    numeral: 'I',
    title: 'THE THRESHOLD',
    subtitle: 'Sweep across the brass shell to X-ray the solar core.',
    p: 0.04,
    range: [0.0, 0.22],
    hint: 'SWEEP TO X-RAY · SCROLL TO ENTER',
  },
  {
    id: 'escapement',
    numeral: 'II',
    title: 'THE ESCAPEMENT',
    subtitle: 'Strike any brass ring or press Space to impulse the gears.',
    p: 0.34,
    range: [0.22, 0.48],
    hint: 'CLICK RINGS OR SPACE TO STRIKE · ALIGN NOTCHES',
  },
  {
    id: 'resonance',
    numeral: 'III',
    title: 'RESONANCE ENGINE',
    subtitle: 'Inspect live 3D telemetry nodes across 5 observatory regimes.',
    p: 0.58,
    range: [0.48, 0.72],
    hint: 'KEYS 1–5 SWITCH REGIME · CLICK NODES TO TUNE',
  },
  {
    id: 'bifurcation',
    numeral: 'IV',
    title: 'THE BIFURCATION',
    subtitle: 'Cleave Solstice daylight and Eclipse thermal space in real time.',
    p: 0.80,
    range: [0.72, 0.89],
    hint: 'DRAG VERNIER BAR OR HOLD C TO INVERT EPOCH',
  },
  {
    id: 'syzygy',
    numeral: 'V',
    title: 'ZENITH SYZYGY',
    subtitle: 'Bring all four vernier rings into meridian lock.',
    p: 0.96,
    range: [0.89, 1.0],
    hint: 'ALIGN ALL 4 RINGS FOR FULL HARMONIC LOCK',
  },
]);

// [upToP, weight] — weight > 1 grants extra wheel travel for tactile inspection zones
const WEIGHT = [
  [0.18, 1.1],
  [0.24, 1.6], // Archway approach & autopilot transition
  [0.46, 2.4], // Escapement interactive gear zone
  [0.70, 2.6], // Resonance Engine telemetry & regime simulator
  [0.88, 2.2], // Live setScissor Bifurcation split-wipe
  [1.0,  1.5], // Zenith Syzygy conjunction
];

const KEYS = [[0, 0]];
{
  let prevP = 0;
  let accS = 0;
  for (const [b, w] of WEIGHT) {
    accS += (b - prevP) * w;
    prevP = b;
    KEYS.push([b, accS]);
  }
  const total = KEYS[KEYS.length - 1][1];
  for (let i = 0; i < KEYS.length; i++) KEYS[i][1] /= total;
}

function seek(x, from, to) {
  const clamped = Math.min(1, Math.max(0, x));
  let i = 1;
  while (i < KEYS.length - 1 && clamped > KEYS[i][from]) i++;
  const a0 = KEYS[i - 1][from];
  const b0 = KEYS[i][from];
  const t = b0 > a0 ? (clamped - a0) / (b0 - a0) : 0;
  return KEYS[i - 1][to] + t * (KEYS[i][to] - KEYS[i - 1][to]);
}

export const toP = (scroll) => seek(scroll, 1, 0);
export const toScroll = (p) => seek(p, 0, 1);

/**
 * Idle cruise velocity in normalized p/sec.
 * Explicitly 0 across interactive rest zones so the observatory never drifts away
 * while the user is X-raying, clicking gears, inspecting telemetry, or sliding the split.
 */
export function cruiseRate(p) {
  if (p < 0.03) return 0.0045;
  if (p < 0.16) return 0.0; // Threshold X-Ray rest zone
  if (p < 0.24) return 0.008; // Gentle glide into Escapement
  if (p < 0.45) return 0.0; // Escapement interactive rest zone
  if (p < 0.52) return 0.006;
  if (p < 0.69) return 0.0; // Resonance Engine Drone-HUD rest zone
  if (p < 0.74) return 0.005;
  if (p < 0.87) return 0.0; // Split-Wipe interactive rest zone
  return 0.0;               // Zenith Syzygy playable alignment rest zone
}

/**
 * Autopilot takeover gate (GUIDE): crossing the Threshold portal plays on wall-clock time
 * so fast and slow scrollers experience the exact same archway reveal beat.
 */
export const GUIDE_GATE = Object.freeze({
  triggerLow: 0.175,
  triggerHigh: 0.195,
  targetP: 0.245,
  duration: 1.35,
});

export function chapterIndexAt(p) {
  for (let i = CHAPTERS.length - 1; i >= 0; i--) {
    if (p >= CHAPTERS[i].range[0]) return i;
  }
  return 0;
}

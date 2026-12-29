/**
 * Declarative 5-regime Observatory Simulator table & 3D telemetry pin definitions.
 * Single source of truth driving 3D ring speeds, epoch mood, KPIs, and 3D-to-DOM pins.
 */

export const SCENARIOS = Object.freeze({
  calibration: {
    id: 'calibration',
    key: '1',
    label: 'Calibration',
    epoch: 0.0,
    sunElev: 0.68,
    sunAzim: 0.52,
    ringBaseVel: [0.18, -0.14, 0.22, -0.10],
    status: 'Meridian verniers drifting freely in Solstice daylight.',
    metrics: { freq: '144.0 Hz', flux: '1.24 rad/s', altitude: '54.2°', phase: '38%' },
    tone: 'neutral',
  },
  equinox: {
    id: 'equinox',
    key: '2',
    label: 'Equinox',
    epoch: 0.0,
    sunElev: 0.42,
    sunAzim: 1.15,
    ringBaseVel: [0.34, -0.34, 0.17, -0.17],
    status: 'Counter-rotating ecliptic balance at golden solar angle.',
    metrics: { freq: '216.0 Hz', flux: '2.18 rad/s', altitude: '31.8°', phase: '64%' },
    tone: 'good',
  },
  perigee: {
    id: 'perigee',
    key: '3',
    label: 'Perigee Surge',
    epoch: 0.35,
    sunElev: 0.26,
    sunAzim: 1.72,
    ringBaseVel: [0.76, -0.62, 0.88, -0.54],
    status: 'High-torque escapement overdrive. Harmonic arcs spiking.',
    metrics: { freq: '324.0 Hz', flux: '4.86 rad/s', altitude: '18.4°', phase: '52%' },
    tone: 'warn',
  },
  eclipse: {
    id: 'eclipse',
    key: '4',
    label: 'Total Eclipse',
    epoch: 1.0,
    sunElev: 0.34,
    sunAzim: -0.65,
    ringBaseVel: [0.12, -0.16, 0.14, -0.09],
    status: 'Obsidian thermal mode active. Solar corona and contour scan engaged.',
    metrics: { freq: '108.0 Hz', flux: '0.88 rad/s', altitude: '24.6°', phase: '78%' },
    tone: 'warn',
  },
  syzygy: {
    id: 'syzygy',
    key: '5',
    label: 'Syzygy Lock',
    epoch: 0.18,
    sunElev: 0.82,
    sunAzim: 0.12,
    ringBaseVel: [0.0, 0.0, 0.0, 0.0],
    autoAlign: true,
    status: 'All four brass verniers locked on meridian. Full harmonic resonance.',
    metrics: { freq: '432.0 Hz', flux: '0.00 rad/s', altitude: '88.5°', phase: '100%' },
    tone: 'good',
  },
});

export const SCENARIO_ORDER = Object.freeze([
  'calibration',
  'equinox',
  'perigee',
  'eclipse',
  'syzygy',
]);

/**
 * 3D-to-DOM projected telemetry pins anchored to real observatory coordinates.
 * Mobile enforces max 3 visible pins + headline collision guard.
 */
export const TELEMETRY_PINS = Object.freeze([
  {
    id: 'core',
    label: 'SOLAR PRISM',
    ringIndex: -1,
    at: [0, 9.9, 0],
    priority: 1,
    valueFn: (st) => (st.xrayActive ? 'X-RAY OPEN' : `${Math.round(st.syzygy * 100)}% SYNC`),
    toneFn: (st) => (st.syzygy > 0.85 ? 'good' : st.xrayActive ? 'warn' : 'neutral'),
  },
  {
    id: 'ring-outer',
    label: 'PRECESSION',
    ringIndex: 3,
    at: [0, 7.8, 6.45],
    priority: 1,
    valueFn: (st) => `${st.ringDegs[3]}°`,
    toneFn: (st) => (st.ringLocked[3] ? 'good' : 'neutral'),
  },
  {
    id: 'escapement',
    label: 'ESCAPEMENT',
    ringIndex: 0,
    at: [3.6, 4.4, 0.2],
    priority: 2,
    valueFn: (st) => `${st.flux.toFixed(1)} r/s`,
    toneFn: (st) => (st.flux > 3.0 ? 'warn' : 'neutral'),
  },
  {
    id: 'pylon-ne',
    label: 'PYLON ARC I',
    ringIndex: 1,
    at: [13.86, 9.4, 13.86],
    priority: 3,
    valueFn: (st) => (st.epoch > 0.5 ? 'THERMAL' : 'NOMINAL'),
    toneFn: (st) => (st.epoch > 0.5 ? 'warn' : 'good'),
  },
]);

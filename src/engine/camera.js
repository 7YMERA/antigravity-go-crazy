/**
 * Pure cameraPose(p, outPos, outLook, aspect) built on Tamed Hermite Splines.
 * Zero Three.js or DOM imports so Node math oracles verify the exact production function.
 */

// [p, [x, y, z]] — Monotonic counter-clockwise orbital ascent around HELIOSTAT.
// Stays cleanly inside r in [10.6, 21.4], avoiding orrery (r=6.6), pylons (r=17.8 @ 45/135/225/315deg),
// and colonnade (r=22.8..27.2, with wide southern entry portal at z > 14, |x| < 6.4).
const POS_KEYS = [
  [0.00, [  0.0,  6.4,  21.4]], // I. Threshold portal — axial reflection shot
  [0.14, [  3.8,  6.7,  17.2]], // Entering the sunlit travertine basin
  [0.24, [  7.8,  7.2,  12.4]], // Clearing threshold into gallery corridor (r=14.6)
  [0.36, [ 11.4,  8.1,   4.8]], // II. Escapement close-up (r=12.4)
  [0.50, [ 12.2, 11.2,  -3.6]], // Climbing oblique toward Resonance Engine (r=12.7)
  [0.62, [ 10.4, 14.4,  -9.6]], // III. Resonance Engine Drone-HUD overlook (r=14.2)
  [0.78, [  2.6,  9.6, -13.6]], // IV. Bifurcation symmetrical split-wipe vista (r=13.8)
  [0.90, [ -5.8, 12.6, -12.8]], // Ascending western arc (r=14.1)
  [1.00, [-10.8, 16.4,  -8.4]], // V. Zenith Syzygy conjunction overlook (r=13.7)
];

const LOOK_KEYS = [
  [0.00, [ 0.0,  7.4,  0.0]],
  [0.14, [ 0.0,  7.6,  0.0]],
  [0.24, [ 0.0,  7.8,  0.0]],
  [0.36, [ 0.4,  7.9,  0.2]],
  [0.50, [ 0.0,  7.7,  0.0]],
  [0.62, [ 0.0,  7.0,  0.0]],
  [0.78, [ 0.0,  7.8,  0.0]],
  [0.90, [ 0.0,  7.9,  0.0]],
  [1.00, [ 0.0,  7.6,  0.0]],
];

/**
 * Compute tamed Hermite tangents per axis:
 * Same-sign slopes allow up to 2.6x the gentler slope (smooth glide);
 * sign changes clamp to 0.8x (zero overshoot, zero backward whip).
 */
function buildTamedTangents(keys) {
  const n = keys.length;
  const m = keys.map(() => [0, 0, 0]);

  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      if (i === 0) {
        m[i][k] = (keys[1][1][k] - keys[0][1][k]) / (keys[1][0] - keys[0][0]);
      } else if (i === n - 1) {
        m[i][k] = (keys[n - 1][1][k] - keys[n - 2][1][k]) / (keys[n - 1][0] - keys[n - 2][0]);
      } else {
        const dt0 = keys[i][0] - keys[i - 1][0];
        const dt1 = keys[i + 1][0] - keys[i][0];
        const a = (keys[i][1][k] - keys[i - 1][1][k]) / dt0;
        const b = (keys[i + 1][1][k] - keys[i][1][k]) / dt1;
        const avg = (a * dt1 + b * dt0) / (dt0 + dt1);
        const lim = Math.min(Math.abs(a), Math.abs(b)) * (a * b > 0 ? 2.6 : 0.8);
        m[i][k] = Math.max(-lim, Math.min(lim, avg));
      }
    }
  }
  return m;
}

const POS_TAN = buildTamedTangents(POS_KEYS);
const LOOK_TAN = buildTamedTangents(LOOK_KEYS);

function evalHermite(keys, tangents, p, out) {
  const clamped = Math.min(1, Math.max(0, p));
  let i = 1;
  while (i < keys.length - 1 && clamped > keys[i][0]) i++;

  const p0 = keys[i - 1][0];
  const p1 = keys[i][0];
  const h = p1 - p0;
  const t = h > 0 ? (clamped - p0) / h : 0;
  const t2 = t * t;
  const t3 = t2 * t;

  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  const k0 = keys[i - 1][1];
  const k1 = keys[i][1];
  const m0 = tangents[i - 1];
  const m1 = tangents[i];

  out.x = h00 * k0[0] + h10 * h * m0[0] + h01 * k1[0] + h11 * h * m1[0];
  out.y = h00 * k0[1] + h10 * h * m0[1] + h01 * k1[1] + h11 * h * m1[1];
  out.z = h00 * k0[2] + h10 * h * m0[2] + h01 * k1[2] + h11 * h * m1[2];
}

/**
 * Pure camera pose evaluator.
 * Adapts portrait phones (aspect < 0.85) by pulling back slightly and widening FOV
 * so the monumental Heliostat stays fully framed on 390x844 viewports.
 */
export function cameraPose(p, outPos, outLook, aspect = 1.625) {
  evalHermite(POS_KEYS, POS_TAN, p, outPos);
  evalHermite(LOOK_KEYS, LOOK_TAN, p, outLook);

  // Portrait pullback: pull radially outward slightly within safe corridor & lift slightly
  if (aspect < 0.85) {
    const portraitBlend = Math.min(1, (0.85 - aspect) / 0.4);
    const dx = outPos.x - outLook.x;
    const dz = outPos.z - outLook.z;
    const dist = Math.hypot(dx, dz) || 1;
    // Cap radial pullback so camera stays centered in the unobstructed gallery corridor
    const maxPull = Math.max(0, Math.min(1.8, 17.0 - Math.hypot(outPos.x, outPos.z)));
    const pull = maxPull * portraitBlend;
    outPos.x += (dx / dist) * pull;
    outPos.z += (dz / dist) * pull;
    outPos.y += 1.4 * portraitBlend;
  }
}

export function cameraFov(aspect = 1.625) {
  if (aspect < 0.85) {
    const t = Math.min(1, (0.85 - aspect) / 0.4);
    return 44 + 14 * t; // up to 58 deg on narrow phones
  }
  return 44;
}

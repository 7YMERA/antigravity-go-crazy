/**
 * Shared spatial constants for HELIOSTAT.
 * Zero Three.js or DOM dependencies so Node math oracles import this directly.
 */

export const ORRERY_CENTER = Object.freeze({ x: 0, y: 7.8, z: 0 });
export const ORRERY_ENVELOPE_R = 6.6;

export const RING_RADII = Object.freeze([3.1, 4.15, 5.2, 6.25]);

export const PEDESTAL_R = 4.4;
export const PEDESTAL_H = 2.2;

export const BASIN_Y = 0.0;
export const BASIN_R = 23.0;

export const COLONNADE_INNER_R = 22.8;
export const COLONNADE_OUTER_R = 27.2;
export const COLONNADE_COUNT = 16;
export const COLONNADE_HEIGHT = 17.5;

export const PYLON_R = 19.6;
export const PYLON_BODY_R = 1.1;
export const PYLON_HEIGHT = 11.4;
export const PYLON_ANGLES = Object.freeze([
  Math.PI * 0.25,
  Math.PI * 0.75,
  Math.PI * 1.25,
  Math.PI * 1.75,
]);

export const PYLONS = Object.freeze(
  PYLON_ANGLES.map((angle, index) => ({
    index,
    angle,
    x: Math.sin(angle) * PYLON_R,
    z: Math.cos(angle) * PYLON_R,
    radius: PYLON_BODY_R,
    height: PYLON_HEIGHT,
    emitterY: 8.9,
  }))
);

/**
 * Pure clearance test used by both the camera oracle and procedural prop placement.
 */
export function minObstacleClearance(x, y, z) {
  const dx = x - ORRERY_CENTER.x;
  const dy = y - ORRERY_CENTER.y;
  const dz = z - ORRERY_CENTER.z;
  const orreryDist = Math.hypot(dx, dy, dz) - ORRERY_ENVELOPE_R;

  let minPylon = Infinity;
  for (let i = 0; i < PYLONS.length; i++) {
    const py = PYLONS[i];
    const horiz = Math.hypot(x - py.x, z - py.z) - py.radius;
    const vert = y > py.height ? y - py.height : 0;
    const d = vert > 0 && horiz < 0 ? vert : Math.hypot(Math.max(0, horiz), vert);
    const signed = horiz < 0 && y <= py.height ? horiz : d;
    if (signed < minPylon) minPylon = signed;
  }

  const radial = Math.hypot(x, z);
  const inPortalGap = z > 14 && Math.abs(x) < 6.4;
  const colonnadeDist = inPortalGap
    ? 99
    : radial < COLONNADE_INNER_R
      ? COLONNADE_INNER_R - radial
      : radial > COLONNADE_OUTER_R
        ? radial - COLONNADE_OUTER_R
        : -Math.min(radial - COLONNADE_INNER_R, COLONNADE_OUTER_R - radial);

  const floorDist = y - BASIN_Y;
  return {
    orreryDist,
    minPylon,
    colonnadeDist,
    floorDist,
    minAll: Math.min(orreryDist, minPylon, colonnadeDist, floorDist),
  };
}

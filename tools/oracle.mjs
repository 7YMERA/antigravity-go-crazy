#!/usr/bin/env node
/**
 * Zero-browser headless math oracle for HELIOSTAT.
 * Verifies camera smoothness, zero orbital reversals, and zero spatial collisions
 * across both Desktop (1300x800) and Mobile Portrait (390x844) viewports.
 */

import { cameraPose } from '../src/engine/camera.js';
import { minObstacleClearance } from '../src/engine/world-bounds.js';
import { toP, toScroll } from '../src/engine/ride.js';

const SAMPLES = 720;
const MAX_TURN_DEG = 420;
const MAX_ANG_ACCEL = 14000;
const MIN_FLOOR_Y = 2.5;
const MIN_ORRERY_CLEAR = 2.4;
const MIN_PYLON_CLEAR = 1.8;
const MIN_COLONNADE_CLEAR = 0.8;

function normalize3(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

function checkInvertibility() {
  let maxErr = 0;
  for (let i = 0; i <= 200; i++) {
    const p = i / 200;
    const roundTrip = toP(toScroll(p));
    maxErr = Math.max(maxErr, Math.abs(roundTrip - p));
  }
  if (maxErr > 1e-6) {
    throw new Error(`Scroll buffer toP(toScroll(p)) non-invertible: maxErr=${maxErr}`);
  }
  return maxErr;
}

function runViewportOracle(label, aspect) {
  const dp = 1 / SAMPLES;
  const pos = { x: 0, y: 0, z: 0 };
  const look = { x: 0, y: 0, z: 0 };

  let prevDir = null;
  let prevRate = 0;
  let prevAngle = null;
  let reversals = 0;

  let maxTurnRate = 0;
  let maxAccel = 0;
  let minOrrery = Infinity;
  let minPylon = Infinity;
  let minColonnade = Infinity;
  let minFloor = Infinity;

  const violations = [];

  for (let i = 0; i <= SAMPLES; i++) {
    const p = i * dp;
    cameraPose(p, pos, look, aspect);

    const clearance = minObstacleClearance(pos.x, pos.y, pos.z);
    minOrrery = Math.min(minOrrery, clearance.orreryDist);
    minPylon = Math.min(minPylon, clearance.minPylon);
    minColonnade = Math.min(minColonnade, clearance.colonnadeDist);
    minFloor = Math.min(minFloor, clearance.floorDist);

    if (clearance.floorDist < MIN_FLOOR_Y) {
      violations.push(`[${label}] p=${p.toFixed(3)} floor clearance ${clearance.floorDist.toFixed(2)} < ${MIN_FLOOR_Y}`);
    }
    if (clearance.orreryDist < MIN_ORRERY_CLEAR) {
      violations.push(`[${label}] p=${p.toFixed(3)} orrery clearance ${clearance.orreryDist.toFixed(2)} < ${MIN_ORRERY_CLEAR}`);
    }
    if (clearance.minPylon < MIN_PYLON_CLEAR) {
      violations.push(`[${label}] p=${p.toFixed(3)} pylon clearance ${clearance.minPylon.toFixed(2)} < ${MIN_PYLON_CLEAR}`);
    }
    if (clearance.colonnadeDist < MIN_COLONNADE_CLEAR) {
      violations.push(`[${label}] p=${p.toFixed(3)} colonnade clearance ${clearance.colonnadeDist.toFixed(2)} < ${MIN_COLONNADE_CLEAR}`);
    }

    // Monotonic counter-clockwise orbital angle check (atan2(x, z) unwrapped)
    const rawAngle = Math.atan2(pos.x, pos.z);
    if (prevAngle !== null) {
      let dAngle = rawAngle - prevAngle;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;
      if (dAngle < -1e-4) {
        reversals++;
        violations.push(`[${label}] p=${p.toFixed(3)} orbital reversal dAngle=${dAngle.toFixed(5)}`);
      }
    }
    prevAngle = rawAngle;

    // Gaze direction turn rate & angular acceleration
    const dir = normalize3({
      x: look.x - pos.x,
      y: look.y - pos.y,
      z: look.z - pos.z,
    });

    if (prevDir) {
      const dot = Math.min(1, Math.max(-1, dir.x * prevDir.x + dir.y * prevDir.y + dir.z * prevDir.z));
      const dDeg = (Math.acos(dot) * 180) / Math.PI;
      const rate = dDeg / dp;
      maxTurnRate = Math.max(maxTurnRate, rate);
      if (i > 1) {
        const accel = Math.abs(rate - prevRate) / dp;
        maxAccel = Math.max(maxAccel, accel);
      }
      prevRate = rate;
    }
    prevDir = dir;
  }

  if (maxTurnRate > MAX_TURN_DEG) {
    violations.push(`[${label}] maxTurnRate ${maxTurnRate.toFixed(1)} > ${MAX_TURN_DEG}`);
  }
  if (maxAccel > MAX_ANG_ACCEL) {
    violations.push(`[${label}] maxAngAccel ${maxAccel.toFixed(1)} > ${MAX_ANG_ACCEL}`);
  }

  console.log(
    `[oracle:${label}] turn=${maxTurnRate.toFixed(1)}deg/u (<= ${MAX_TURN_DEG}) | ` +
    `accel=${maxAccel.toFixed(0)} (<= ${MAX_ANG_ACCEL}) | reversals=${reversals} | ` +
    `clear(orrery=${minOrrery.toFixed(2)}, pylon=${minPylon.toFixed(2)}, col=${minColonnade.toFixed(2)}, floor=${minFloor.toFixed(2)})`
  );

  return violations;
}

const invErr = checkInvertibility();
console.log(`[oracle:ride] scroll buffer round-trip error = ${invErr.toExponential(2)}`);

const allViolations = [
  ...runViewportOracle('desktop-1300x800', 1300 / 800),
  ...runViewportOracle('mobile-390x844', 390 / 844),
];

if (allViolations.length > 0) {
  console.error(`\nORACLE FAILED with ${allViolations.length} violations:`);
  for (const v of allViolations.slice(0, 20)) console.error('  -', v);
  process.exit(1);
}

console.log('\nORACLE PASSED: 0 camera reversals, smooth turn rates, 0 spatial collisions.');

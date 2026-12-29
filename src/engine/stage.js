import { createTrial } from './meridian.js';
import { mountOptics } from './meridian-optics.js';
import * as THREE from 'three';
import { G } from './glsl.js';
import { cameraPose, cameraFov } from './camera.js';
import { toP, toScroll, cruiseRate, GUIDE_GATE, chapterIndexAt } from './ride.js';
import { buildSkyDome, buildVault } from './world-vault.js';
import { buildOrrery, RING_NAMES } from './world-orrery.js';
import { buildMirrorBasin } from './world-basin.js';
import { buildHarmonicSparks } from './world-sparks.js';
import { buildOrbitalPlexus } from './world-plexus.js';
import { createXrayScanner } from './xray.js';
import { createPostPipeline } from './post.js';
import { SCENARIOS, TELEMETRY_PINS } from './scenarios.js';
import { ORRERY_CENTER } from './world-bounds.js';

// Module-scope scratch allocations — ZERO allocations inside requestAnimationFrame
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _mirrorPos = new THREE.Vector3();
const _mirrorLook = new THREE.Vector3();
const _rayNdc = new THREE.Vector2();
const _rayOrigin = new THREE.Vector3();
const _rayWorld = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _coreNdc = new THREE.Vector3();
const _coreUv = { x: 0.5, y: 0.5 };
const _loupeVec = new THREE.Vector4(0.5, 0.5, 0, 0);
const _planeNormal = new THREE.Vector3();
const _dragPlane = new THREE.Plane();
const _orreryPos = new THREE.Vector3(ORRERY_CENTER.x, ORRERY_CENTER.y, ORRERY_CENTER.z);

function normalizeAnglePi(a) {
  let x = ((a + Math.PI) % (Math.PI * 2));
  if (x < 0) x += Math.PI * 2;
  return x - Math.PI;
}

/**
 * Master Stage Director for HELIOSTAT.
 * Zero UI framework imports — communicates outward via lightweight callbacks.
 */
export function createStage(canvas, options = {}) {
  const reducedMotion = Boolean(options.reducedMotion);
  const onRingStrike = options.onRingStrike || (() => {});
  const onChapterCross = options.onChapterCross || (() => {});
  const onSyzygyAchieved = options.onSyzygyAchieved || (() => {});

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: Boolean(options.preserveDrawingBuffer),
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // ACES runs in post.js AFTER Kawase bloom
  renderer.autoClear = true;
  renderer.info.autoReset = false;

  const gl = renderer.getContext();
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const software = debugInfo && /swiftshader|llvmpipe/i.test(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL));
  const pixelLimit = () => software && !options.reference ? Math.sqrt(300000 / (width * height)) : Infinity;
  let width = window.innerWidth;
  let height = window.innerHeight;
  let isSmall = width <= 768;
  let dpr = Math.min(window.devicePixelRatio || 1, isSmall ? 1.0 : 1.5, pixelLimit());
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);

  const camera = new THREE.PerspectiveCamera(cameraFov(width / Math.max(height, 1)), width / Math.max(height, 1), 0.25, 260);
  const mirrorCam = new THREE.PerspectiveCamera(camera.fov, camera.aspect, 0.25, 260);

  const scene = new THREE.Scene();

  // Build modular 3D subsystems
  const skyDome = buildSkyDome();
  const vault = buildVault();
  const orrery = buildOrrery(vault.archMat);
  const updateOptics = mountOptics(orrery);
  const basin = buildMirrorBasin();
  const sparks = buildHarmonicSparks();
  const plexus = buildOrbitalPlexus();
  const xray = createXrayScanner();
  xray.bindTargets(orrery.armorShell);

  scene.add(skyDome);
  scene.add(vault.group);
  scene.add(orrery.root);
  scene.add(basin);
  scene.add(sparks);
  scene.add(plexus.group);

  const post = createPostPipeline(renderer, width, height, dpr, isSmall || (software && !options.reference));
  const raycaster = new THREE.Raycaster();

  // Canonical state
  const state = {
    trial: null,
    orbit: 0,
    time: 0,
    scrollTarget: 0.04,
    scrollSmooth: 0.04,
    p: toP(0.04),
    chapter: 0,
    scenarioId: 'calibration',
    themeEpoch: 0.0, // 0 = light Solstice default, 1 = dark Eclipse
    epochSmooth: 0.0,
    holdEclipse: false,
    splitRatio: 0.0, // > 0.02 && < 0.98 activates live setScissor dual-world split
    splitExplicit: false,
    introLocked: false,
    ringAngles: [0.85, -1.25, 1.72, -0.68],
    ringVel: [0.18, -0.14, 0.22, -0.10],
    ringLocked: [false, false, false, false],
    ringDegs: [49, 288, 99, 321],
    syzygy: 0,
    syzygyNotified: false,
    pulse: 0,
    warp: 0,
    xrayActive: false,
    hoveredRing: -1,
    hoveredCore: false,
    flux: 1.24,
    guideActive: false,
    guideT: 0,
    guideStartP: 0,
    guideConsumed: false,
    pointerUv: { x: 0.5, y: 0.5 },
    pointerActive: false,
    isTouch: false,
    paused: false,
    drawCalls: 0,
  };

  // Strict factor precedence for Epoch / Split-Wipe:
  // 1. Live Split Slider (explicit or chapter IV automatic reveal)
  // 2. Intro Gate Lock
  // 3. Active "Hold: Eclipse" button
  // 4. Scenario / Theme Epoch
  function resolveActiveSplit() {
    if (state.splitExplicit) return state.splitRatio;
    // Automatically reveal split-wipe during Chapter IV (Bifurcation: p in [0.73, 0.87])
    if (state.p >= 0.73 && state.p <= 0.87) {
      const enter = Math.min(1, (state.p - 0.73) / 0.045);
      const exit = Math.min(1, (0.87 - state.p) / 0.045);
      const env = Math.min(enter, exit);
      return 0.5 * env;
    }
    return 0.0;
  }

  function resolveTargetEpoch() {
    if (state.introLocked) return 0.0;
    if (state.holdEclipse) return 1.0;
    const sc = SCENARIOS[state.scenarioId] || SCENARIOS.calibration;
    // Theme toggle overrides daylight scenarios into Eclipse, or Eclipse scenario forces Eclipse
    return Math.max(state.themeEpoch, sc.epoch);
  }

  let saved;
  function startTrial(level = 0) {
    if (!state.trial) {
      saved = { ...state, pinned: xray.isPinned() };
      state.ringAngles = state.ringAngles.slice();
      state.ringVel = [0, 0, 0, 0];
      state.ringLocked = [false, false, false, false];
      state.orbit = 0.46;
      state.holdEclipse = false;
      setSplitRatio(0);
      state.scenarioId = 'calibration';
    }
    xray.setPinned(false);
    state.trial = createTrial(level);
    state.syzygyNotified = false;
    state.syzygy = 0;
    state.pulse = 0.45;
  }

  function leaveTrial() {
    if (!state.trial) return;
    const { pinned, ...original } = saved;
    Object.assign(state, original, { time: state.time, themeEpoch: state.themeEpoch, holdEclipse: false });
    xray.setPinned(pinned);
    saved = null;
  }

  function setScrollTarget(s) {
    if (state.trial) return;
    state.scrollTarget = Math.min(1, Math.max(0, s));
  }

  function jumpToP(targetP) {
    const clamped = Math.min(1, Math.max(0, targetP));
    const s = toScroll(clamped);
    state.scrollTarget = s;
    state.scrollSmooth = s;
    state.p = clamped;
    state.guideActive = false;
  }

  function setScenario(id) {
    if (state.trial || !SCENARIOS[id]) return;
    state.scenarioId = id;
    const sc = SCENARIOS[id];
    for (let i = 0; i < 4; i++) {
      state.ringVel[i] = sc.ringBaseVel[i];
    }
    state.pulse = Math.min(1, state.pulse + 0.55);
    state.warp = Math.min(1, state.warp + 0.35);
    if (sc.autoAlign) {
      alignAllRings();
    }
  }

  function setThemeEpoch(dark) {
    state.themeEpoch = dark ? 1.0 : 0.0;
  }

  function setHoldEclipse(active) {
    state.holdEclipse = Boolean(active);
  }

  function setSplitRatio(ratio, explicit = true) {
    state.splitRatio = Math.min(1, Math.max(0, ratio));
    state.splitExplicit = explicit;
  }

  function clearExplicitSplit() {
    state.splitExplicit = false;
    state.splitRatio = 0.0;
  }

  function toggleXrayPin(force) {
    const next = typeof force === 'boolean' ? force : !xray.isPinned();
    xray.setPinned(next);
    return next;
  }

  /**
   * Strike a brass ring: imparts angular impulse toward meridian lock if near gate,
   * or accelerates its kinetic chime spin; fires pulse + chromatic micro-warp + Web Audio bell.
   */
  function strikeRing(ringIndex, snapTowardMeridian = false) {
    const idx = ((ringIndex % 4) + 4) % 4;
    if (state.trial) {
      if (state.trial.solved) return;
      state.trial.advance(idx);
      state.pulse = 0.65;
      onRingStrike(idx, state.trial.dials[idx] === 0, RING_NAMES[idx]);
      return;
    }
    const err = normalizeAnglePi(state.ringAngles[idx]);
    if (snapTowardMeridian || Math.abs(err) < 0.72) {
      // Nudge cleanly into meridian alignment lock!
      state.ringAngles[idx] = 0;
      state.ringVel[idx] = 0;
      state.ringLocked[idx] = true;
    } else {
      // Kinetic chime impulse stepping smoothly toward zero meridian
      const dir = err > 0 ? -1 : 1;
      state.ringVel[idx] = dir * (1.85 + idx * 0.22);
      state.ringLocked[idx] = false;
    }
    state.pulse = Math.min(1.0, state.pulse + 0.85);
    state.warp = Math.min(0.9, state.warp + 0.42);
    onRingStrike(idx, state.ringLocked[idx], RING_NAMES[idx]);
  }

  function alignAllRings() {
    if (state.trial) return;
    for (let i = 0; i < 4; i++) {
      state.ringAngles[i] = 0;
      state.ringVel[i] = 0;
      state.ringLocked[i] = true;
    }
    state.pulse = 1.0;
    state.warp = 0.75;
    state.syzygy = 1.0;
    state.syzygyNotified = true;
    onSyzygyAchieved();
  }

  function resetExperience() {
    if (state.trial) return startTrial(state.trial.level);
    state.scenarioId = 'calibration';
    state.splitExplicit = false;
    state.splitRatio = 0;
    state.holdEclipse = false;
    state.ringAngles = [0.85, -1.25, 1.72, -0.68];
    state.ringVel = [0.18, -0.14, 0.22, -0.10];
    state.ringLocked = [false, false, false, false];
    state.syzygyNotified = false;
    state.guideConsumed = false;
    xray.setPinned(false);
    jumpToP(0.04);
  }

  function handlePointerMove(clientX, clientY, isTouch = false) {
    state.isTouch = isTouch;
    const uvX = clientX / Math.max(width, 1);
    const uvY = 1.0 - clientY / Math.max(height, 1);
    state.pointerUv.x = uvX;
    state.pointerUv.y = uvY;
    state.pointerActive = true;

    _rayNdc.set(uvX * 2 - 1, uvY * 2 - 1);
    raycaster.setFromCamera(_rayNdc, camera);

    // Intersect camera-facing plane through orrery center for Cursor-Wake 3D Plexus
    camera.getWorldDirection(_planeNormal).negate();
    _dragPlane.setFromNormalAndCoplanarPoint(_planeNormal, _orreryPos);
    if (raycaster.ray.intersectPlane(_dragPlane, _rayWorld)) {
      plexus.recordPointerWorld(_rayWorld, 0.016);
    }

    // Raycast armor shell & interactive rings
    const hits = raycaster.intersectObjects([orrery.armorShell, ...orrery.ringMeshes], false);
    state.hoveredCore = false;
    state.hoveredRing = -1;
    if (hits.length > 0) {
      const obj = hits[0].object;
      if (obj === orrery.armorShell) {
        state.hoveredCore = true;
      } else if (typeof obj.userData.ringIndex === 'number') {
        state.hoveredRing = obj.userData.ringIndex;
      }
    }

    xray.pushPointer(uvX, uvY, state.hoveredCore, 0.016);
  }

  function handlePointerClick(clientX, clientY) {
    const uvX = clientX / Math.max(width, 1);
    const uvY = 1.0 - clientY / Math.max(height, 1);
    _rayNdc.set(uvX * 2 - 1, uvY * 2 - 1);
    raycaster.setFromCamera(_rayNdc, camera);

    const hits = raycaster.intersectObjects([...orrery.ringMeshes, orrery.armorShell], false);
    if (hits.length > 0) {
      const obj = hits[0].object;
      if (typeof obj.userData.ringIndex === 'number') {
        strikeRing(obj.userData.ringIndex, false);
        return { kind: 'ring', index: obj.userData.ringIndex };
      }
      if (obj === orrery.armorShell) {
        const pinned = toggleXrayPin();
        state.pulse = Math.min(1, state.pulse + 0.45);
        return { kind: 'core', pinned };
      }
    }
    return null;
  }

  function projectTelemetryPins() {
    const out = [];
    for (let i = 0; i < TELEMETRY_PINS.length; i++) {
      const pin = TELEMETRY_PINS[i];
      _projVec.set(pin.at[0], pin.at[1], pin.at[2]).project(camera);
      const visible = _projVec.z <= 1.0 && _projVec.z >= -1.0;
      const px = (_projVec.x * 0.5 + 0.5) * width;
      const py = (-_projVec.y * 0.5 + 0.5) * height;
      out.push({
        id: pin.id,
        label: pin.label,
        ringIndex: pin.ringIndex,
        priority: pin.priority,
        x: px,
        y: py,
        visible,
        value: pin.valueFn(state),
        tone: pin.toneFn(state),
      });
    }
    return out;
  }

  /**
   * Silent shader warm-up sweep before splash fade-out so first scroll & X-Ray have zero jank.
   */
  function warmup() {
    window.__sceneWarmup = true;
    const saved = [];
    scene.traverse((obj) => {
      if (obj.isMesh || obj.isPoints || obj.isLineSegments) {
        saved.push([obj, obj.frustumCulled]);
        obj.frustumCulled = false;
      }
    });

    cameraPose(0.04, _camPos, _camLook, camera.aspect);
    camera.position.copy(_camPos);
    camera.lookAt(_camLook);
    camera.updateMatrixWorld(true);

    // Precompile main shaders + planar mirror + X-ray cutaway & ghost passes
    G.uEpoch.value = 0.0;
    renderer.setRenderTarget(post.main);
    renderer.clear();
    renderer.render(scene, camera);
    xray.setPinned(true);
    xray.update(0.016, { x: 0.5, y: 0.5 });
    renderer.render(scene, camera);
    xray.renderGhostPass(renderer, camera, orrery.armorShell);
    xray.setPinned(false);
    xray.update(10.0, { x: 0.5, y: 0.5 });

    renderer.setRenderTarget(null);
    for (let i = 0; i < saved.length; i++) {
      saved[i][0].frustumCulled = saved[i][1];
    }
    window.__sceneWarmup = false;
  }

  function resize(w, h) {
    width = Math.max(1, w);
    height = Math.max(1, h);
    isSmall = width <= 768;
    dpr = Math.min(window.devicePixelRatio || 1, isSmall ? 1.0 : 1.5, pixelLimit());
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);

    const aspect = width / height;
    camera.aspect = aspect;
    camera.fov = cameraFov(aspect);
    camera.updateProjectionMatrix();

    mirrorCam.aspect = aspect;
    mirrorCam.fov = camera.fov;
    mirrorCam.updateProjectionMatrix();

    post.resize(width, height, dpr);
  }

  function renderEpochPass(epochVal, scissorX, scissorW) {
    G.uEpoch.value = epochVal;
    const sc = SCENARIOS[state.scenarioId] || SCENARIOS.calibration;
    const elev = sc.sunElev * (1.0 - epochVal * 0.35) + state.syzygy * 0.14;
    const azim = sc.sunAzim + state.p * 0.45;
    G.uSun.value.set(
      Math.cos(azim) * Math.cos(elev),
      Math.max(0.14, Math.sin(elev)),
      Math.sin(azim) * Math.cos(elev)
    ).normalize();

    // Render HalfFloat planar reflection mirror (skip when high elevation fades reflection)
    const mirrorHigh = Math.min(1, Math.max(0, (camera.position.y - 16.5) / 6.0));
    G.uHigh.value = mirrorHigh;

    if (mirrorHigh < 0.95) {
      _mirrorPos.set(camera.position.x, -camera.position.y, camera.position.z);
      _mirrorLook.set(_camLook.x, -_camLook.y, _camLook.z);
      mirrorCam.position.copy(_mirrorPos);
      mirrorCam.up.set(0, -1, 0);
      mirrorCam.lookAt(_mirrorLook);
      mirrorCam.updateMatrixWorld(true);

      basin.visible = false;
      renderer.setScissorTest(false);
      renderer.setRenderTarget(post.mirror);
      renderer.clear();
      renderer.render(scene, mirrorCam);
      basin.visible = true;
    }

    // Main HDR scene pass (with optional live setScissor clip for dual-epoch split-wipe!)
    renderer.setRenderTarget(post.main);
    if (scissorW < post.main.width) {
      renderer.setScissorTest(true);
      renderer.setScissor(scissorX, 0, scissorW, post.main.height);
    } else {
      renderer.setScissorTest(false);
    }
    renderer.clear();
    renderer.render(scene, camera);

    // X-Ray Ghost Cutaway Shell pass (runs ONLY when active -> 0% cost at rest!)
    if (state.xrayActive) {
      xray.renderGhostPass(renderer, camera, orrery.armorShell);
    }
  }

  function step(rawDt) {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const animDt = reducedMotion ? dt * 0.15 : dt;
    state.time += animDt;
    G.uTime.value = state.time;

    // 1. Scroll ride buffer + idle cruise + GUIDE autopilot takeover
    const prevP = state.p;
    if (!state.trial && state.guideActive && !reducedMotion) {
      state.guideT += dt / GUIDE_GATE.duration;
      const t = Math.min(1, state.guideT);
      const ease = t * t * (3 - 2 * t);
      state.p = state.guideStartP + (GUIDE_GATE.targetP - state.guideStartP) * ease;
      state.scrollTarget = toScroll(state.p);
      state.scrollSmooth = state.scrollTarget;
      if (t >= 1) state.guideActive = false;
    } else if (!state.trial) {
      // Gentle idle cruise outside interactive rest zones
      if (!reducedMotion) {
        const cr = cruiseRate(state.p);
        if (cr > 0) {
          state.scrollTarget = Math.min(1, state.scrollTarget + cr * dt);
        }
      }
      const lerpK = 1 - Math.exp(-dt * (reducedMotion ? 16 : 7.5));
      state.scrollSmooth += (state.scrollTarget - state.scrollSmooth) * lerpK;
      state.p = toP(state.scrollSmooth);

      // Trigger GUIDE autopilot once on crossing Threshold archway
      if (!state.guideConsumed && !reducedMotion && state.p >= GUIDE_GATE.triggerLow && state.p <= GUIDE_GATE.triggerHigh && state.p > prevP) {
        state.guideActive = true;
        state.guideConsumed = true;
        state.guideT = 0;
        state.guideStartP = state.p;
        state.warp = Math.min(0.75, state.warp + 0.35);
      }
    }

    const pVel = Math.abs(state.p - prevP) / dt;
    G.uScrollVel.value += (Math.min(1, pVel * 2.4) - G.uScrollVel.value) * Math.min(1, dt * 8);

    const newChap = chapterIndexAt(state.p);
    if (newChap !== state.chapter) {
      state.chapter = newChap;
      onChapterCross(newChap, state.p);
    }

    // 2. Pure tamed Hermite camera pose
    if (state.trial) {
      const a = state.orbit;
      _camPos.set(15.6 * Math.sin(a), 14.4, 15.6 * Math.cos(a));
      _camLook.set(0, 6.8, 0);
    } else {
      cameraPose(state.p, _camPos, _camLook, camera.aspect);
    }
    const fov = state.trial ? Math.max(68, 360 / Math.PI * Math.atan(0.46 / camera.aspect)) : cameraFov(camera.aspect);
    if (camera.fov !== fov) {
      camera.fov = mirrorCam.fov = fov;
      camera.updateProjectionMatrix();
      mirrorCam.updateProjectionMatrix();
    }
    camera.position.copy(_camPos);
    camera.lookAt(_camLook);
    camera.updateMatrixWorld(true);
    G.uCamPos.value.copy(_camPos);

    // 3. Armillary ring physics, meridian lock detection & escapement gears
    const sc = SCENARIOS[state.scenarioId] || SCENARIOS.calibration;
    let lockedCount = 0;
    let fluxSum = 0;
    for (let i = 0; i < 4; i++) {
      if (state.trial) {
        const target = state.trial.dials[i] * Math.PI / 3;
        const delta = normalizeAnglePi(target - state.ringAngles[i]);
        const settled = reducedMotion || options.reference || Math.abs(delta) < 0.012;
        const step = settled ? delta : delta * (1 - Math.exp(-dt * 14));
        state.ringAngles[i] += step;
        state.ringVel[i] = settled ? 0 : step / dt;
        state.ringLocked[i] = settled && state.trial.dials[i] === 0;
      } else if (sc.autoAlign) {
        const err = normalizeAnglePi(state.ringAngles[i]);
        state.ringAngles[i] -= err * Math.min(1, dt * 5.0);
        state.ringVel[i] = 0;
        state.ringLocked[i] = Math.abs(err) < 0.14;
      } else if (state.ringLocked[i]) {
        const err = normalizeAnglePi(state.ringAngles[i]);
        state.ringAngles[i] -= err * Math.min(1, dt * 8.0);
      } else {
        // Gently damp impulse velocities back toward scenario baseline
        const baseV = reducedMotion ? sc.ringBaseVel[i] * 0.2 : sc.ringBaseVel[i];
        state.ringVel[i] += (baseV - state.ringVel[i]) * Math.min(1, dt * 1.4);
        state.ringAngles[i] += state.ringVel[i] * animDt;
        const err = Math.abs(normalizeAnglePi(state.ringAngles[i]));
        if (err < 0.16 && Math.abs(state.ringVel[i]) < 0.65) {
          // Subtle magnetic detent feedback near meridian
          state.ringAngles[i] *= Math.max(0.85, 1 - dt * 0.9);
        }
      }

      const normErr = Math.abs(normalizeAnglePi(state.ringAngles[i]));
      const aligned = state.ringLocked[i] || (!state.trial && normErr < 0.18);
      updateOptics(i, Boolean(state.trial), aligned);
      if (aligned) lockedCount++;
      fluxSum += Math.abs(state.ringVel[i]);

      // Convert to 0..359 deg readout
      let deg = Math.round(((state.ringAngles[i] * 180) / Math.PI) % 360);
      if (deg < 0) deg += 360;
      state.ringDegs[i] = deg;

      orrery.ringMeshes[i].rotation.y = state.ringAngles[i];
    }

    state.flux = fluxSum;
    const targetSyzygy = lockedCount / 4;
    state.syzygy += (targetSyzygy - state.syzygy) * Math.min(1, dt * 4.5);
    G.uSyzygy.value = state.syzygy;
    if (lockedCount === 4 && !state.syzygyNotified) {
      state.syzygyNotified = true;
      if (state.trial) {
        state.pulse = 1;
        xray.setPinned(true);
      }
      onSyzygyAchieved();
    } else if (lockedCount < 4) {
      if (state.trial && state.syzygyNotified) xray.setPinned(false);
      state.syzygyNotified = false;
    }

    // Rotate escapement spur gears cleanly in ratio (28:14 = 2:1 counter-rotation)
    const gearRate = (0.38 + fluxSum * 0.45) * animDt;
    orrery.gears.gearPrimary.rotation.y += gearRate;
    orrery.gears.gearPinionA.rotation.y -= gearRate * 2.0;
    orrery.gears.gearPinionB.rotation.y -= gearRate * 2.0;

    // Gentle hover & rotation of the protected solar core
    orrery.core.crystal.rotation.y = state.time * 0.55;
    orrery.core.crystal.rotation.x = Math.sin(state.time * 0.4) * 0.25;
    orrery.core.gyroA.rotation.z = state.time * 0.85;
    orrery.core.gyroB.rotation.y = -state.time * 1.1;
    orrery.armorShell.rotation.y = state.time * 0.12;

    // Plexus gently expands on arrival / syzygy
    plexus.uniforms.uExpand.value = 0.96 + state.syzygy * 0.12 + state.p * 0.08;
    plexus.recordPointerWorld(null, dt);

    // Decay transient pulse & chromatic zoom-warp
    state.pulse = Math.max(0, state.pulse - dt * 1.45);
    state.warp = Math.max(0, state.warp - dt * 1.85);
    G.uPulse.value = state.pulse;

    // Project solar core to screen UV for pinned X-ray mode
    _coreNdc.copy(_orreryPos).project(camera);
    _coreUv.x = _coreNdc.x * 0.5 + 0.5;
    _coreUv.y = _coreNdc.y * 0.5 + 0.5;
    state.xrayActive = xray.update(dt, _coreUv);

    // Epoch smoothing
    const targetEpoch = resolveTargetEpoch();
    state.epochSmooth += (targetEpoch - state.epochSmooth) * Math.min(1, dt * 6.5);

    // 4. Render Scene: Single Epoch OR Live setScissor Dual-Epoch Split-Wipe
    const splitX = resolveActiveSplit();
    renderer.info.reset();
    let calls = 0;

    if (splitX > 0.02 && splitX < 0.98) {
      const splitPx = Math.round(splitX * post.main.width);
      // Left half: Solstice Daylight (uEpoch = 0)
      renderEpochPass(0.0, 0, splitPx);
      calls += renderer.info.render.calls;
      renderer.info.reset();
      // Right half: Eclipse Obsidian Thermal (uEpoch = 1)
      renderEpochPass(1.0, splitPx, post.main.width - splitPx);
      calls += renderer.info.render.calls;
      // Restore mixed epoch value for bloom tinting
      G.uEpoch.value = 0.5;
    } else {
      const effEpoch = splitX >= 0.98 ? 1.0 : state.epochSmooth;
      renderEpochPass(effEpoch, 0, post.main.width);
      calls += renderer.info.render.calls;
    }

    state.drawCalls = calls;

    // 5. HalfFloat Kawase Bloom + Glass Loupe Lens + Chromatic Warp + ACES + Dither
    const loupeActive = !state.isTouch && !reducedMotion && state.pointerActive && !state.xrayActive;
    _loupeVec.set(
      state.pointerUv.x,
      state.pointerUv.y,
      loupeActive ? 0.048 : 0.0,
      loupeActive ? 0.72 : 0.0
    );

    const bloomStr = 0.24 + G.uEpoch.value * 0.22 + state.syzygy * 0.14 + state.pulse * 0.16;
    const activeWarp = reducedMotion ? 0 : state.warp;
    post.runBloomAndComposite(bloomStr, activeWarp, splitX > 0.02 && splitX < 0.98 ? splitX : -1.0, _loupeVec);
  }

  function dispose() {
    post.dispose();
    renderer.dispose();
  }

  return {
    state,
    step,
    warmup,
    resize,
    dispose,
    startTrial,
    leaveTrial,
    setScrollTarget,
    jumpToP,
    setScenario,
    setThemeEpoch,
    setHoldEclipse,
    setSplitRatio,
    clearExplicitSplit,
    toggleXrayPin,
    strikeRing,
    alignAllRings,
    resetExperience,
    handlePointerMove,
    handlePointerClick,
    projectTelemetryPins,
    resolveActiveSplit,
    getRendererInfo: () => ({ drawCalls: state.drawCalls, geometries: renderer.info.memory.geometries }),
  };
}

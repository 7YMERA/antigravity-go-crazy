import * as THREE from 'three';
import { G, GLSL_HASH_NOISE, GLSL_HIT_CLOCK, GLSL_ARCH_SHADE } from './glsl.js';
import {
  MAT_BASALT,
  MAT_BRASS,
  MAT_VERDIGRIS,
  MAT_EMBER,
  prepareTagged,
  mergeTagged,
  orientAndSmooth,
  buildSpurGearGeo,
  buildMachinedRingGeo,
} from './geo-utils.js';
import { ORRERY_CENTER, RING_RADII } from './world-bounds.js';

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function trs(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _p.set(x, y, z);
  _q.setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  _s.set(sx, sy, sz);
  return _m4.compose(_p, _q, _s).clone();
}

export const RING_NAMES = Object.freeze([
  'AZIMUTH RING',
  'ECLIPTIC RING',
  'MERIDIAN RING',
  'PRECESSION RING',
]);

// Base axial tilts for the 4 concentric armillary rings (aligned to meridian plane when angle == 0)
export const RING_TILTS = Object.freeze([
  { x: 0.12, z: 0.06 },
  { x: -0.44, z: 0.22 },
  { x: 0.58, z: -0.34 },
  { x: -0.26, z: -0.48 },
]);

/**
 * Build one complete interactive armillary ring as a single merged BufferGeometry:
 * chamfered brass hoop + inner spur-gear rack + vernier tick studs + vermilion alignment fin + verdigris counterweight.
 */
function buildArmillaryRingMesh(index, radius, sharedArchMat) {
  const parts = [];
  const add = (geo, matId, matrix) => {
    parts.push(prepareTagged(geo, matId, matrix));
    geo.dispose();
  };

  const width = 0.28 + (3 - index) * 0.04;
  const depth = 0.16 + (3 - index) * 0.025;

  // Main machined brass hoop
  add(buildMachinedRingGeo(radius, width, depth, 96), MAT_BRASS, trs(0, 0, 0));

  // Secondary recessed basalt track nested just inside the brass hoop
  add(buildMachinedRingGeo(radius - depth * 0.78, width * 0.48, depth * 0.36, 72), MAT_BASALT, trs(0, 0, 0));

  // Precision radial degree studs & spur teeth around the circumference
  const studCount = 24 + index * 8;
  for (let i = 0; i < studCount; i++) {
    const a = (i / studCount) * Math.PI * 2;
    const major = i % 6 === 0;
    const sx = Math.sin(a) * (radius + depth * 0.58);
    const sz = Math.cos(a) * (radius + depth * 0.58);
    add(
      new THREE.BoxGeometry(major ? 0.13 : 0.07, major ? width * 0.85 : width * 0.46, major ? 0.22 : 0.12),
      major ? MAT_VERDIGRIS : MAT_BRASS,
      trs(sx, 0, sz, 0, a, 0)
    );
  }

  // Prominent Vermilion Alignment Notch Fin at angle = 0 (+Z meridian marker!)
  add(new THREE.BoxGeometry(0.24, width * 1.65, 0.72), MAT_EMBER, trs(0, 0, radius + depth * 0.92));
  add(new THREE.OctahedronGeometry(0.24, 0), MAT_EMBER, trs(0, 0, radius + depth * 1.55));

  // Oxidized Verdigris counterweight prism at opposite pole (-Z)
  add(new THREE.BoxGeometry(0.32, width * 1.35, 0.52), MAT_VERDIGRIS, trs(0, 0, -(radius + depth * 0.82)));

  // Twin brass gimbal pins along +/-X
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.56, 10), MAT_BRASS, trs(radius - 0.18, 0, 0, 0, 0, Math.PI * 0.5));
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.56, 10), MAT_BRASS, trs(-(radius - 0.18), 0, 0, 0, 0, Math.PI * 0.5));

  const mesh = new THREE.Mesh(mergeTagged(parts), sharedArchMat);
  mesh.name = `orrery-ring-${index}`;
  mesh.userData.ringIndex = index;
  return mesh;
}

/**
 * Build the outer scannable Brass & Basalt Armor Cowl enclosing the solar core.
 * Tagged for the 3-Pass Depth-Eraser X-Ray Scanner so hovering peels it open to reveal
 * the protected incandescent solar core + live sky dome behind it.
 */
function buildScannableArmorShell(sharedArchMat) {
  const parts = [];
  const add = (geo, matId, matrix) => {
    parts.push(prepareTagged(geo, matId, matrix));
    geo.dispose();
  };

  // Faceted geodesic brass & basalt astrolabe casing (radius ~2.05)
  const hull = orientAndSmooth(new THREE.IcosahedronGeometry(2.04, 1), 16, 0, 0);
  add(hull, MAT_BRASS, trs(0, 0, 0));

  // Equatorial basalt armor belt & meridian ribs wrapping the shell
  const belt = new THREE.TorusGeometry(2.09, 0.15, 10, 48);
  belt.rotateX(Math.PI * 0.5);
  add(belt, MAT_BASALT, trs(0, 0, 0));

  const rib1 = new THREE.TorusGeometry(2.08, 0.10, 8, 48);
  add(rib1, MAT_BASALT, trs(0, 0, 0));

  const rib2 = new THREE.TorusGeometry(2.08, 0.10, 8, 48);
  rib2.rotateY(Math.PI * 0.5);
  add(rib2, MAT_VERDIGRIS, trs(0, 0, 0));

  // North & South brass finial cones
  add(new THREE.ConeGeometry(0.45, 0.95, 8), MAT_BRASS, trs(0, 2.38, 0));
  add(new THREE.ConeGeometry(0.45, 0.95, 8), MAT_BRASS, trs(0, -2.38, 0, Math.PI, 0, 0));

  const mesh = new THREE.Mesh(mergeTagged(parts), sharedArchMat);
  mesh.name = 'xray-armor-shell';
  mesh.userData.scannable = true;
  return mesh;
}

/**
 * Build the protected interior Solar Core (excluded from X-Ray erasure so it glows
 * 100% opaque and radiant inside the ghostly cutaway brass armor).
 */
function buildProtectedSolarCore() {
  const group = new THREE.Group();
  group.name = 'protected-solar-core';

  // Incandescent octahedral solar crystal
  const crystalGeo = new THREE.OctahedronGeometry(1.12, 1);
  const crystalMat = new THREE.ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      varying vec3 vNorm;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEpoch;
      uniform float uSyzygy;
      uniform float uPulse;
      uniform vec3 uCamPos;
      varying vec3 vNorm;
      varying vec3 vWorldPos;
      ${GLSL_HASH_NOISE}
      void main() {
        vec3 N = normalize(vNorm);
        vec3 V = normalize(uCamPos - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float fres = pow(1.0 - ndv, 2.2);
        float plasma = fbm4(N.xy * 4.5 + vec2(uTime * 0.65, -uTime * 0.4));

        // Molten amber-vermilion shifting toward radiant gold-verdigris at full syzygy
        vec3 coreHot = mix(vec3(2.8, 1.45, 0.55), vec3(1.6, 2.7, 2.25), uSyzygy * 0.72);
        vec3 coreRim = mix(vec3(1.9, 0.42, 0.14), vec3(0.32, 1.85, 1.55), uSyzygy * 0.85);
        vec3 col = mix(coreHot, coreRim, fres * 0.85 + plasma * 0.25);
        col *= 1.0 + uPulse * 0.65 + uEpoch * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  crystal.userData.noScan = true;
  group.add(crystal);

  // Twin nested glowing gyroscopic core rings inside the armor shell
  const gyroMat = new THREE.ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      varying vec3 vNorm;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSyzygy;
      uniform float uPulse;
      varying vec3 vNorm;
      void main() {
        vec3 base = mix(vec3(0.35, 1.45, 1.25), vec3(2.1, 1.55, 0.55), uSyzygy);
        gl_FragColor = vec4(base * (1.0 + uPulse * 0.5), 1.0);
      }
    `,
  });
  const gyroA = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.055, 8, 48), gyroMat);
  const gyroB = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.045, 8, 48), gyroMat);
  gyroB.rotation.x = Math.PI * 0.5;
  gyroA.userData.noScan = true;
  gyroB.userData.noScan = true;
  group.add(gyroA, gyroB);

  return { group, crystal, gyroA, gyroB };
}

/**
 * Crystalline Harmonic Shield at r = 2.74 running GLSL_HIT_CLOCK identically to world-sparks.js
 * so every incoming spark triggers a hexagonal flare ripple with ZERO CPU collision work.
 */
function buildHarmonicShield() {
  const geo = new THREE.IcosahedronGeometry(2.74, 3);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      varying vec3 vLocalDir;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEpoch;
      uniform float uSyzygy;
      uniform float uPulse;
      uniform float uXray;
      uniform vec3 uCamPos;
      varying vec3 vLocalDir;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      ${GLSL_HASH_NOISE}
      ${GLSL_HIT_CLOCK}

      void main() {
        vec3 N = normalize(vWorldNorm);
        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 D = normalize(vLocalDir);
        float fres = pow(max(0.0, 1.0 - abs(dot(N, V))), 2.8);

        // Subtle engraved spherical latitude/longitude harmonic grid
        float lat = abs(fract(D.y * 6.0) - 0.5);
        float lon = abs(fract(atan(D.z, D.x) / 6.2831853 * 12.0) - 0.5);
        float grid = (1.0 - smoothstep(0.0, 0.055, lat)) + (1.0 - smoothstep(0.0, 0.055, lon));
        grid = clamp(grid, 0.0, 1.0);

        // Evaluate 12 clock-synced spark impact ripples (identical clock+hash to world-sparks.js)
        float impactSum = 0.0;
        for (int i = 0; i < 12; i++) {
          float fi = float(i);
          float phase = fract(hitTurn(fi, uTime));
          // Impact occurs at phase near 0.0 (just wrapped from 1.0)
          float age = phase;
          float decay = exp(-age * 6.2);
          vec3 dir = hitDir(fi, uTime - age * 0.01);
          float ang = acos(clamp(dot(D, dir), -1.0, 1.0));
          float ringR = 0.06 + age * 0.55;
          float ripple = exp(-pow(abs(ang - ringR) * 16.0, 2.0)) * decay;
          float spot = exp(-ang * 10.0) * exp(-age * 11.0);
          impactSum += ripple * 1.15 + spot * 1.6;
        }

        vec3 amberCol = vec3(1.45, 0.62, 0.22);
        vec3 patinaCol = vec3(0.28, 1.35, 1.12);
        vec3 baseCol = mix(amberCol, patinaCol, uSyzygy * 0.78 + uXray * 0.22);

        float vis = fres * (0.14 + uEpoch * 0.22 + uSyzygy * 0.26 + uPulse * 0.35) + grid * (0.04 + uEpoch * 0.09 + uXray * 0.14);
        float energy = vis + impactSum * (0.65 + uEpoch * 0.65 + uPulse * 0.55);

        if (energy < 0.012) discard;
        gl_FragColor = vec4(baseCol * energy, clamp(energy, 0.0, 0.92));
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'harmonic-shield';
  mesh.userData.noScan = true;
  return mesh;
}

/**
 * Build the complete HELIOSTAT Orrery assembly centered at ORRERY_CENTER.
 */
export function buildOrrery(sharedArchMat) {
  const root = new THREE.Group();
  root.position.set(ORRERY_CENTER.x, ORRERY_CENTER.y, ORRERY_CENTER.z);
  root.name = 'heliostat-orrery';

  // 4 Interactive Concentric Armillary Rings nested inside tilted gimbal pivots
  const ringPivots = [];
  const ringMeshes = [];
  for (let i = 0; i < RING_RADII.length; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.set(RING_TILTS[i].x, 0, RING_TILTS[i].z);
    const mesh = buildArmillaryRingMesh(i, RING_RADII[i], sharedArchMat);
    pivot.add(mesh);
    root.add(pivot);
    ringPivots.push(pivot);
    ringMeshes.push(mesh);
  }

  // Stationary Vertical Meridian Gate Indicator Ring (shows the 0-deg target alignment notch!)
  const gateParts = [];
  const addGate = (g, id, m) => {
    gateParts.push(prepareTagged(g, id, m));
    g.dispose();
  };
  const meridianArc = new THREE.TorusGeometry(6.75, 0.075, 8, 72, Math.PI * 1.35);
  meridianArc.rotateY(Math.PI * 0.5);
  meridianArc.rotateX(-Math.PI * 0.175);
  addGate(meridianArc, MAT_BASALT, trs(0, 0, 0));
  // Fixed zenith & southern alignment pointer needles showing target lock line
  addGate(new THREE.ConeGeometry(0.18, 0.85, 6), MAT_EMBER, trs(0, 0, 6.92, -Math.PI * 0.5, 0, 0));
  addGate(new THREE.ConeGeometry(0.18, 0.85, 6), MAT_VERDIGRIS, trs(0, 6.85, 0, Math.PI, 0, 0));
  const meridianGate = new THREE.Mesh(mergeTagged(gateParts), sharedArchMat);
  meridianGate.name = 'meridian-gate';
  root.add(meridianGate);

  // Meshing Escapement Spur Gear Train beneath the central sphere (y = -3.8.. -2.6 in local space)
  const gearPrimary = new THREE.Mesh(
    prepareTagged(buildSpurGearGeo(2.35, 0.65, 28, 0.28), MAT_BRASS, trs(0, 0, 0, Math.PI * 0.5)),
    sharedArchMat
  );
  gearPrimary.position.set(0, -3.55, 0);
  gearPrimary.name = 'escapement-gear-main';

  const gearPinionA = new THREE.Mesh(
    prepareTagged(buildSpurGearGeo(1.22, 0.32, 14, 0.26), MAT_VERDIGRIS, trs(0, 0, 0, Math.PI * 0.5)),
    sharedArchMat
  );
  gearPinionA.position.set(3.45, -3.55, 0);
  gearPinionA.name = 'escapement-pinion-a';

  const gearPinionB = new THREE.Mesh(
    prepareTagged(buildSpurGearGeo(1.22, 0.32, 14, 0.26), MAT_BRASS, trs(0, 0, 0, Math.PI * 0.5)),
    sharedArchMat
  );
  gearPinionB.position.set(-3.45, -3.55, 0);
  gearPinionB.name = 'escapement-pinion-b';

  root.add(gearPrimary, gearPinionA, gearPinionB);

  // Outer Scannable Armor Shell + Protected Core + Clock-Synced Harmonic Shield
  const armorShell = buildScannableArmorShell(sharedArchMat);
  const core = buildProtectedSolarCore();
  const shield = buildHarmonicShield();
  root.add(armorShell, core.group, shield);

  return {
    root,
    ringPivots,
    ringMeshes,
    armorShell,
    core,
    shield,
    gears: { gearPrimary, gearPinionA, gearPinionB },
  };
}

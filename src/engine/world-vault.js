import * as THREE from 'three';
import { G, GLSL_HASH_NOISE, GLSL_ARCH_SHADE } from './glsl.js';
import {
  MAT_TRAVERTINE,
  MAT_BASALT,
  MAT_BRASS,
  MAT_VERDIGRIS,
  MAT_EMBER,
  prepareTagged,
  mergeTagged,
  orientAndSmooth,
} from './geo-utils.js';
import {
  BASIN_R,
  PEDESTAL_R,
  PEDESTAL_H,
  COLONNADE_INNER_R,
  COLONNADE_COUNT,
  COLONNADE_HEIGHT,
  PYLONS,
} from './world-bounds.js';
import { createAstrolabeDialTextures } from './livery.js';

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function trs(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  _p.set(x, y, z);
  _q.setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  _s.set(sx, sy, sz);
  return _m4.compose(_p, _q, _s).clone();
}

/**
 * Custom procedural sky dome (1 draw call).
 * Renders sunlit alabaster/travertine daylight in Solstice and charred bronze-obsidian
 * eclipse corona + fine stars in Eclipse. Exposed separately so the 3-Pass X-Ray
 * Scanner can re-render the live backdrop straight through punched depth holes.
 */
export function buildSkyDome() {
  const geo = new THREE.SphereGeometry(120, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEpoch;
      uniform float uSyzygy;
      uniform float uPulse;
      uniform vec3 uSun;
      varying vec3 vDir;
      ${GLSL_HASH_NOISE}

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.25, 1.0);
        float hPos = clamp(d.y, 0.0, 1.0);

        // Solstice sunlit travertine daylight sky (warm sand horizon -> crisp architectural azure-slate zenith)
        vec3 dayHorizon = vec3(0.92, 0.84, 0.72);
        vec3 dayMid = vec3(0.76, 0.75, 0.71);
        vec3 dayZenith = vec3(0.42, 0.52, 0.60);
        vec3 skyDay = mix(dayHorizon, dayMid, smoothstep(0.0, 0.28, hPos));
        skyDay = mix(skyDay, dayZenith, smoothstep(0.22, 0.85, hPos));

        // Soft drifting sunlit veil clouds
        vec2 cloudUv = d.xz / (max(d.y, 0.08) + 0.28) * 1.15 + vec2(uTime * 0.008, -uTime * 0.005);
        float clouds = smoothstep(0.46, 0.78, fbm4(cloudUv)) * smoothstep(0.02, 0.25, hPos) * (1.0 - smoothstep(0.75, 1.0, hPos));
        skyDay = mix(skyDay, vec3(1.02, 0.97, 0.90), clouds * 0.34);

        // Sun disc & warm aureole
        float sunDot = max(dot(d, normalize(uSun)), 0.0);
        float sunGlow = pow(sunDot, 12.0) * 0.38 + pow(sunDot, 90.0) * 0.85 + smoothstep(0.9965, 0.9992, sunDot) * 2.8;
        skyDay += vec3(1.08, 0.88, 0.58) * sunGlow;

        // Eclipse obsidian vault sky (charred basalt -> molten bronze umbra horizon -> glowing corona)
        vec3 nightHorizon = vec3(0.14, 0.085, 0.055);
        vec3 nightMid = vec3(0.055, 0.048, 0.044);
        vec3 nightZenith = vec3(0.022, 0.020, 0.019);
        vec3 skyNight = mix(nightHorizon, nightMid, smoothstep(0.0, 0.32, hPos));
        skyNight = mix(skyNight, nightZenith, smoothstep(0.26, 0.88, hPos));

        // Total Eclipse solar corona ring (dark inner disc + blazing amber/verdigris corona)
        float coronaRing = exp(-pow((sunDot - 0.992) * 110.0, 2.0)) * 2.4 + pow(sunDot, 22.0) * 0.55;
        float umbraDisc = smoothstep(0.9955, 0.9975, sunDot);
        vec3 coronaCol = mix(vec3(1.25, 0.48, 0.18), vec3(0.30, 0.95, 0.80), uSyzygy * 0.65);
        skyNight += coronaCol * coronaRing * (1.0 - umbraDisc * 0.85);

        // Subtle crisp starfield in upper eclipse vault
        vec2 starCell = floor(d.xz / (abs(d.y) + 0.35) * 95.0);
        float starH = h21(starCell);
        float star = smoothstep(0.9935, 0.999, starH) * smoothstep(0.12, 0.45, hPos);
        skyNight += vec3(0.95, 0.88, 0.76) * star * (0.6 + 0.4 * sin(uTime * 1.8 + starH * 40.0));

        // Lower reflection floor tone for below-horizon samples
        vec3 belowDay = vec3(0.76, 0.69, 0.58);
        vec3 belowNight = vec3(0.04, 0.035, 0.032);
        vec3 col = mix(skyDay, skyNight, uEpoch);
        col = mix(mix(belowDay, belowNight, uEpoch), col, smoothstep(-0.12, 0.02, h));

        // Harmonic pulse atmospheric shimmer
        col += mix(vec3(0.32, 0.16, 0.06), vec3(0.14, 0.46, 0.38), uSyzygy) * uPulse * 0.14 * (0.4 + uEpoch * 0.6);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/**
 * Shared architectural material decoding aMatId with dFdx/dFdy 3-tone shading & thermal contours.
 */
export function createArchitecturalMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      attribute float aMatId;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      varying float vMatId;
      void main() {
        vMatId = aMatId;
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
      uniform vec3 uSun;
      uniform vec3 uCamPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      varying float vMatId;
      ${GLSL_HASH_NOISE}
      ${GLSL_ARCH_SHADE}
      void main() {
        vec3 col = shadeArchitectural(vWorldPos, normalize(vWorldNorm), vMatId, uSun, uCamPos, uEpoch, uSyzygy, uPulse, uTime);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Build the entire monumental Observatory Vault (colonnade, oculus cornice, stepped basin rim,
 * central basalt pedestal, meridian cradles, and 4 harmonic tuning pylons) as ONE merged draw call
 * + ONE engraved Canvas2D astrolabe pedestal medallion.
 */
export function buildVault() {
  const parts = [];
  const add = (geo, matId, matrix) => {
    parts.push(prepareTagged(geo, matId, matrix));
    geo.dispose();
  };

  // 1. Stepped circular basin curb & outer travertine terrace
  add(new THREE.CylinderGeometry(BASIN_R + 4.8, BASIN_R + 5.2, 0.7, 64), MAT_TRAVERTINE, trs(0, -0.35, 0));
  const rimInner = new THREE.TorusGeometry(BASIN_R + 0.35, 0.42, 10, 72);
  rimInner.rotateX(Math.PI * 0.5);
  add(rimInner, MAT_BASALT, trs(0, 0.16, 0));

  const brassRim = new THREE.TorusGeometry(BASIN_R - 0.08, 0.09, 8, 72);
  brassRim.rotateX(Math.PI * 0.5);
  add(brassRim, MAT_BRASS, trs(0, 0.34, 0));

  // 2. Central stepped basalt & travertine pedestal
  add(new THREE.CylinderGeometry(PEDESTAL_R + 0.9, PEDESTAL_R + 1.4, 0.42, 48), MAT_TRAVERTINE, trs(0, 0.21, 0));
  add(new THREE.CylinderGeometry(PEDESTAL_R, PEDESTAL_R + 0.55, 0.78, 48), MAT_BASALT, trs(0, 0.81, 0));
  add(new THREE.CylinderGeometry(PEDESTAL_R - 0.55, PEDESTAL_R - 0.25, 0.65, 48), MAT_TRAVERTINE, trs(0, 1.52, 0));
  add(new THREE.CylinderGeometry(PEDESTAL_R - 1.1, PEDESTAL_R - 0.85, 0.36, 48), MAT_BRASS, trs(0, 2.02, 0));

  // 4 radial stone causeways / meridian ribs skimming the water surface
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5;
    add(
      new THREE.BoxGeometry(0.9, 0.22, BASIN_R - PEDESTAL_R - 0.6),
      MAT_TRAVERTINE,
      trs(Math.sin(a) * (PEDESTAL_R + 9.2), 0.08, Math.cos(a) * (PEDESTAL_R + 9.2), a)
    );
    add(
      new THREE.BoxGeometry(0.18, 0.28, BASIN_R - PEDESTAL_R - 0.4),
      MAT_BRASS,
      trs(Math.sin(a) * (PEDESTAL_R + 9.2), 0.11, Math.cos(a) * (PEDESTAL_R + 9.2), a)
    );
  }

  // 4 cantilevered sculpted brass/basalt meridian cradles rising from pedestal toward the orrery
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + Math.PI * 0.25;
    const cx = Math.sin(a) * 2.95;
    const cz = Math.cos(a) * 2.95;
    add(new THREE.BoxGeometry(0.42, 3.6, 0.65), MAT_BASALT, trs(cx, 3.25, cz, a, 1, 1, 1, -0.32, 0));
    add(new THREE.BoxGeometry(0.14, 3.7, 0.72), MAT_BRASS, trs(cx, 3.3, cz, a, 1, 1, 1, -0.32, 0));
  }

  // 3. Monumental Travertine Colonnade (16 piers leaving Southern Threshold Portal open at z > 14, |x| < 6.4)
  const colR = COLONNADE_INNER_R + 1.85;
  for (let i = 0; i < COLONNADE_COUNT; i++) {
    const a = (i / COLONNADE_COUNT) * Math.PI * 2;
    const px = Math.sin(a) * colR;
    const pz = Math.cos(a) * colR;

    // Leave the exact Southern Threshold archway completely unobstructed for camera entry
    if (pz > 16.0 && Math.abs(px) < 6.8) continue;

    // Plinth
    add(new THREE.BoxGeometry(2.6, 1.4, 2.6), MAT_BASALT, trs(px, 0.7, pz, a));
    // Fluted travertine monolithic shaft
    const shaft = orientAndSmooth(new THREE.CylinderGeometry(0.88, 1.08, COLONNADE_HEIGHT - 2.6, 12), 26, 0, 0);
    add(shaft, MAT_TRAVERTINE, trs(px, 1.4 + (COLONNADE_HEIGHT - 2.6) * 0.5, pz, a));
    // Brass collar band
    add(new THREE.CylinderGeometry(1.06, 1.06, 0.32, 16), MAT_BRASS, trs(px, COLONNADE_HEIGHT - 2.1, pz, a));
    // Capital block
    add(new THREE.BoxGeometry(2.5, 1.2, 2.5), MAT_TRAVERTINE, trs(px, COLONNADE_HEIGHT - 0.8, pz, a));
    // Verdigris lantern finial atop alternating piers
    if (i % 2 === 0) {
      add(new THREE.CylinderGeometry(0.22, 0.52, 1.4, 8), MAT_VERDIGRIS, trs(px, COLONNADE_HEIGHT + 0.5, pz, a));
      add(new THREE.OctahedronGeometry(0.28, 0), MAT_EMBER, trs(px, COLONNADE_HEIGHT + 1.35, pz, a));
    }
  }

  // Segmented Oculus Cornice Architrave crowning the colonnade (broken cleanly over the Southern Entry)
  const archSegs = 32;
  for (let i = 0; i < archSegs; i++) {
    const a = ((i + 0.5) / archSegs) * Math.PI * 2;
    const ax = Math.sin(a) * colR;
    const az = Math.cos(a) * colR;
    if (az > 21.5 && Math.abs(ax) < 6.4) continue;
    const chord = (2 * Math.PI * colR) / archSegs + 0.35;
    add(new THREE.BoxGeometry(chord, 1.45, 2.4), MAT_TRAVERTINE, trs(ax, COLONNADE_HEIGHT + 0.45, az, a));
    add(new THREE.BoxGeometry(chord, 0.24, 2.65), MAT_BRASS, trs(ax, COLONNADE_HEIGHT - 0.22, az, a));
  }

  // Elevated Gnomon Meridian Arch spanning East-West high above the dome (y = 21..25)
  const gnomon = new THREE.TorusGeometry(colR - 0.4, 0.32, 10, 48, Math.PI * 0.72);
  gnomon.rotateZ(Math.PI * 0.14);
  gnomon.rotateY(Math.PI * 0.15);
  add(gnomon, MAT_BRASS, trs(0, 12.2, 0));

  // 4. Four Sculpted Harmonic Tuning Pylons (emitters for the clock-synced GPU spark arcs)
  for (let i = 0; i < PYLONS.length; i++) {
    const py = PYLONS[i];
    const inwardA = py.angle + Math.PI;
    // Stepped basalt plinth
    add(new THREE.CylinderGeometry(1.02, 1.35, 1.2, 8), MAT_BASALT, trs(py.x, 0.6, py.z, py.angle));
    // Tapered travertine obelisk core
    const body = orientAndSmooth(new THREE.CylinderGeometry(0.46, 0.86, 7.2, 8), 20, 0, 0);
    add(body, MAT_TRAVERTINE, trs(py.x, 4.8, py.z, py.angle));
    // 3 Oxidized verdigris copper resonance rings around the pylon
    for (let r = 0; r < 3; r++) {
      const coil = new THREE.TorusGeometry(0.76 - r * 0.08, 0.11, 8, 24);
      coil.rotateX(Math.PI * 0.5);
      add(coil, MAT_VERDIGRIS, trs(py.x, 3.2 + r * 1.9, py.z));
    }
    // Twin brass tuning fork prongs & glowing vermilion crystal emitter at y = 8.9
    const dx = Math.cos(py.angle) * 0.36;
    const dz = -Math.sin(py.angle) * 0.36;
    add(new THREE.BoxGeometry(0.16, 2.5, 0.24), MAT_BRASS, trs(py.x + dx, 9.6, py.z + dz, inwardA));
    add(new THREE.BoxGeometry(0.16, 2.5, 0.24), MAT_BRASS, trs(py.x - dx, 9.6, py.z - dz, inwardA));
    add(new THREE.OctahedronGeometry(0.44, 0), MAT_EMBER, trs(py.x, py.emitterY, py.z));
  }

  const mergedGeo = mergeTagged(parts);
  const archMat = createArchitecturalMaterial();
  const vaultMesh = new THREE.Mesh(mergedGeo, archMat);
  vaultMesh.name = 'observatory-vault';

  // Engraved Canvas2D Astrolabe Medallion sitting cleanly atop the pedestal
  const { diffuse, emissive } = createAstrolabeDialTextures();
  const dialGeo = new THREE.CircleGeometry(PEDESTAL_R - 0.65, 64);
  dialGeo.rotateX(-Math.PI * 0.5);
  const dialMat = new THREE.ShaderMaterial({
    uniforms: {
      ...G,
      uDialDiff: { value: diffuse },
      uDialEmis: { value: emissive },
    },
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDialDiff;
      uniform sampler2D uDialEmis;
      uniform float uEpoch;
      uniform float uSyzygy;
      uniform float uPulse;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec3 d = texture2D(uDialDiff, vUv).rgb;
        vec3 e = texture2D(uDialEmis, vUv).rgb;
        vec3 dayCol = d * 0.96 + e * (0.18 + uPulse * 0.45);
        vec3 nightCol = d * 0.14 + e * (1.25 + uSyzygy * 0.85 + uPulse * 0.9);
        vec3 col = mix(dayCol, nightCol, uEpoch);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dialMesh = new THREE.Mesh(dialGeo, dialMat);
  dialMesh.position.set(0, PEDESTAL_H + 0.03, 0);
  dialMesh.name = 'astrolabe-dial';

  const group = new THREE.Group();
  group.add(vaultMesh);
  group.add(dialMesh);

  return { group, vaultMesh, dialMesh, archMat };
}

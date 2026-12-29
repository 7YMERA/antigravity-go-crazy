import * as THREE from 'three';
import { G, GLSL_HASH_NOISE, GLSL_HIT_CLOCK } from './glsl.js';
import { ORRERY_CENTER, PYLONS } from './world-bounds.js';

/**
 * Zero-CPU Clock-Synced Harmonic Spark Streams (1 draw call).
 * 12 bolts x 10 trailing beads = 120 GPU particles travelling along parabolic arcs
 * from the 4 Tuning Pylons to the exact hitDir(i, uTime) impact sites on the
 * crystalline astrolabe shield — 100% synchronized with world-orrery.js shield ripples.
 */
export function buildHarmonicSparks() {
  const BOLTS = 12;
  const TRAIL = 10;
  const total = BOLTS * TRAIL;

  const positions = new Float32Array(total * 3);
  const aBolt = new Float32Array(total);
  const aTail = new Float32Array(total);
  const aOrigin = new Float32Array(total * 3);

  let idx = 0;
  for (let b = 0; b < BOLTS; b++) {
    const py = PYLONS[b % PYLONS.length];
    for (let t = 0; t < TRAIL; t++) {
      positions[idx * 3] = 0;
      positions[idx * 3 + 1] = ORRERY_CENTER.y;
      positions[idx * 3 + 2] = 0;
      aBolt[idx] = b;
      aTail[idx] = t / TRAIL;
      aOrigin[idx * 3] = py.x;
      aOrigin[idx * 3 + 1] = py.emitterY;
      aOrigin[idx * 3 + 2] = py.z;
      idx++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aBolt', new THREE.BufferAttribute(aBolt, 1));
  geo.setAttribute('aTail', new THREE.BufferAttribute(aTail, 1));
  geo.setAttribute('aOrigin', new THREE.BufferAttribute(aOrigin, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      ...G,
      uCenter: { value: new THREE.Vector3(ORRERY_CENTER.x, ORRERY_CENTER.y, ORRERY_CENTER.z) },
      uShieldR: { value: 2.74 },
    },
    vertexShader: /* glsl */ `
      attribute float aBolt;
      attribute float aTail;
      attribute vec3 aOrigin;
      uniform float uTime;
      uniform float uPulse;
      uniform float uSyzygy;
      uniform vec3 uCenter;
      uniform float uShieldR;
      varying float vAlpha;
      varying float vTail;
      ${GLSL_HASH_NOISE}
      ${GLSL_HIT_CLOCK}

      void main() {
        float tHead = fract(hitTurn(aBolt, uTime));
        float lag = aTail * 0.12;
        float s = tHead - lag;
        float visible = step(0.0, s) * step(s, 0.995);

        vec3 targetDir = hitDir(aBolt, uTime);
        vec3 target = uCenter + targetDir * uShieldR;
        vec3 mid = mix(aOrigin, target, 0.5) + vec3(0.0, 2.8 + h11(aBolt * 9.3) * 2.2, 0.0);

        float u = clamp(s, 0.0, 1.0);
        float inv = 1.0 - u;
        vec3 pos = inv * inv * aOrigin + 2.0 * inv * u * mid + u * u * target;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        float sz = mix(11.0, 3.2, aTail) * (1.0 + uPulse * 0.45 + uSyzygy * 0.35);
        gl_PointSize = clamp(sz * (14.0 / max(-mv.z, 1.0)), 1.5, 22.0) * visible;
        vAlpha = visible * (1.0 - aTail) * smoothstep(0.0, 0.08, u);
        vTail = aTail;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uEpoch;
      uniform float uSyzygy;
      varying float vAlpha;
      varying float vTail;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float core = exp(-d * d * 18.0);
        vec3 colA = mix(vec3(1.85, 0.68, 0.24), vec3(0.35, 1.75, 1.48), uSyzygy * 0.85);
        vec3 colB = vec3(2.4, 2.1, 1.4);
        vec3 col = mix(colA, colB, (1.0 - vTail) * core);
        col *= mix(0.72, 1.35, uEpoch);
        gl_FragColor = vec4(col * vAlpha * core, vAlpha * core);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.name = 'harmonic-sparks';
  return points;
}

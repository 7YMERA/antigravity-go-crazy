import * as THREE from 'three';
import { G } from './glsl.js';
import { ORRERY_CENTER } from './world-bounds.js';

const TRAIL_LEN = 12;

/**
 * Cursor-Wake 3D Orbital Plexus Shell (2 draw calls: LineSegments + Points).
 * 24 deterministic golden-spiral nodes wrapping the Heliostat at r = 7.45,
 * displaced organically in the vertex shader by a 12-entry cursor wake ring buffer.
 */
export function buildOrbitalPlexus() {
  const NODE_COUNT = 26;
  const RADIUS = 7.45;
  const baseNodes = [];

  // Deterministic Fibonacci sphere seed
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < NODE_COUNT; i++) {
    const y = 1 - (i / (NODE_COUNT - 1)) * 1.65 - 0.12;
    const clampedY = Math.max(-0.78, Math.min(0.84, y));
    const r = Math.sqrt(Math.max(0.01, 1 - clampedY * clampedY));
    const theta = golden * i + 0.42;
    baseNodes.push(new THREE.Vector3(Math.cos(theta) * r * RADIUS, clampedY * RADIUS, Math.sin(theta) * r * RADIUS));
  }

  // Connect pairs within threshold (max 4 links per node)
  const degCount = new Uint8Array(NODE_COUNT);
  const edgePos = [];
  for (let i = 0; i < NODE_COUNT; i++) {
    for (let j = i + 1; j < NODE_COUNT; j++) {
      if (degCount[i] >= 4 || degCount[j] >= 4) continue;
      if (baseNodes[i].distanceTo(baseNodes[j]) <= 6.2) {
        edgePos.push(
          baseNodes[i].x, baseNodes[i].y, baseNodes[i].z,
          baseNodes[j].x, baseNodes[j].y, baseNodes[j].z
        );
        degCount[i]++;
        degCount[j]++;
      }
    }
  }

  const nodePos = new Float32Array(NODE_COUNT * 3);
  for (let i = 0; i < NODE_COUNT; i++) {
    nodePos[i * 3] = baseNodes[i].x;
    nodePos[i * 3 + 1] = baseNodes[i].y;
    nodePos[i * 3 + 2] = baseNodes[i].z;
  }

  // Trail uniforms updated at 0 allocations per frame
  const uTrailPos = Array.from({ length: TRAIL_LEN }, () => new THREE.Vector3(0, -100, 0));
  const uTrailVel = Array.from({ length: TRAIL_LEN }, () => new THREE.Vector3(0, 0, 0));
  const uTrailAge = new Float32Array(TRAIL_LEN).fill(10);

  const sharedPlexusUniforms = {
    ...G,
    uTrailPos: { value: uTrailPos },
    uTrailVel: { value: uTrailVel },
    uTrailAge: { value: uTrailAge },
    uExpand:   { value: 1.0 },
  };

  const displaceGLSL = /* glsl */ `
    uniform float uTime;
    uniform float uExpand;
    uniform vec3 uTrailPos[${TRAIL_LEN}];
    uniform vec3 uTrailVel[${TRAIL_LEN}];
    uniform float uTrailAge[${TRAIL_LEN}];

    vec3 displacedPos(vec3 baseLocal, out float wakeAmt) {
      float breath = 1.0 + 0.025 * sin(uTime * 0.9 + baseLocal.y * 0.6);
      vec3 p = baseLocal * uExpand * breath;
      // Gentle celestial rotation
      float a = uTime * 0.055;
      float ca = cos(a), sa = sin(a);
      p.xz = mat2(ca, -sa, sa, ca) * p.xz;

      vec3 worldP = (modelMatrix * vec4(p, 1.0)).xyz;
      vec3 push = vec3(0.0);
      wakeAmt = 0.0;
      for (int i = 0; i < ${TRAIL_LEN}; i++) {
        float age = uTrailAge[i];
        if (age < 1.2) {
          float fade = 1.0 - age / 1.2;
          float d = length(worldP - uTrailPos[i]);
          float infl = exp(-d * d * 0.14) * fade;
          push += uTrailVel[i] * infl * 1.15 + normalize(p + vec3(0.001)) * infl * 0.55;
          wakeAmt = max(wakeAmt, infl);
        }
      }
      return p + push;
    }
  `;

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
  const lineMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: sharedPlexusUniforms,
    vertexShader: /* glsl */ `
      varying float vWake;
      ${displaceGLSL}
      void main() {
        float wake;
        vec3 p = displacedPos(position, wake);
        vWake = wake;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uEpoch;
      uniform float uSyzygy;
      varying float vWake;
      void main() {
        vec3 dayCol = mix(vec3(0.54, 0.40, 0.18), vec3(0.84, 0.28, 0.14), clamp(vWake * 1.4, 0.0, 1.0));
        vec3 nightCol = mix(vec3(0.24, 0.78, 0.68), vec3(1.15, 0.58, 0.22), clamp(vWake * 1.4 + uSyzygy * 0.4, 0.0, 1.0));
        vec3 col = mix(dayCol, nightCol, uEpoch);
        float alpha = mix(0.16, 0.34, uEpoch) + vWake * 0.52 + uSyzygy * 0.18;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
      }
    `,
  });

  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3));
  const ptMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: sharedPlexusUniforms,
    vertexShader: /* glsl */ `
      varying float vWake;
      ${displaceGLSL}
      void main() {
        float wake;
        vec3 p = displacedPos(position, wake);
        vWake = wake;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((5.5 + wake * 8.5) * (14.0 / max(-mv.z, 1.0)), 2.0, 16.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uEpoch;
      uniform float uSyzygy;
      varying float vWake;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float ring = smoothstep(0.5, 0.18, d);
        vec3 col = mix(
          mix(vec3(0.68, 0.48, 0.18), vec3(0.24, 0.84, 0.74), uEpoch),
          vec3(1.25, 0.42, 0.18),
          clamp(vWake * 1.5, 0.0, 1.0)
        );
        col = mix(col, vec3(0.32, 1.15, 0.96), uSyzygy * 0.55);
        gl_FragColor = vec4(col, ring * (0.52 + vWake * 0.45));
      }
    `,
  });

  const group = new THREE.Group();
  group.position.set(ORRERY_CENTER.x, ORRERY_CENTER.y, ORRERY_CENTER.z);
  group.add(new THREE.LineSegments(lineGeo, lineMat));
  group.add(new THREE.Points(ptGeo, ptMat));
  group.name = 'orbital-plexus';

  let head = 0;
  let lastRecordPos = new THREE.Vector3(0, -100, 0);
  const _velTmp = new THREE.Vector3();

  function recordPointerWorld(worldPt, dt) {
    if (worldPt && worldPt.distanceTo(lastRecordPos) > 0.25) {
      _velTmp.subVectors(worldPt, lastRecordPos).clampLength(0, 3.5);
      uTrailPos[head].copy(worldPt);
      uTrailVel[head].copy(_velTmp);
      uTrailAge[head] = 0;
      lastRecordPos.copy(worldPt);
      head = (head + 1) % TRAIL_LEN;
    }
    for (let i = 0; i < TRAIL_LEN; i++) {
      uTrailAge[i] = Math.min(10, uTrailAge[i] + dt);
    }
  }

  return { group, recordPointerWorld, uniforms: sharedPlexusUniforms };
}

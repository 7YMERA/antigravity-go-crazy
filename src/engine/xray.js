import * as THREE from 'three';
import { G, GLSL_HASH_NOISE, GLSL_ARCH_SHADE } from './glsl.js';

const CAPSULE_NODES = 14;

const DS_MASK_GLSL = /* glsl */ `
uniform vec4 uXrayTrail[${CAPSULE_NODES}]; // xy = screen UV, z = radius, w = weight
uniform vec2 uRes;
uniform float uTime;
uniform float uXray;

float ds_mask(vec2 uv) {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2(uv.x * aspect, uv.y);
  // Organic 4-octave FBM silhouette warp
  float warp = (fbm4(p * 6.2 + vec2(uTime * 0.14, -uTime * 0.09)) - 0.5) * 0.072;

  float m = 0.0;
  for (int i = 0; i < ${CAPSULE_NODES}; i++) {
    vec4 nd = uXrayTrail[i];
    if (nd.w <= 0.002) continue;
    vec2 c = vec2(nd.x * aspect, nd.y);
    float d = length(p - c) + warp;
    float r = max(nd.z, 0.01);
    float local = smoothstep(r, r * 0.36, d) * nd.w;
    m = max(m, local);
  }
  return clamp(m * uXray, 0.0, 1.0);
}
`;

/**
 * 3-Pass Depth-Eraser & Cutaway X-Ray Scanner with Zero-Cost Auto-Sleep.
 *
 * When idle (energy < 0.008 and not pinned): armorShell uses its plain opaque material
 * with ZERO extra passes and ZERO discard overhead.
 *
 * When active:
 * - Base pass swaps armorShell to cutawayOpaqueMat, cleanly discarding fragments inside
 *   the FBM-warped cursor aperture (revealing the real live sky dome + 100% opaque glowing
 *   protected solar crystal & gyroscopes hovering inside with a blazing laser-cut edge!).
 * - Pass 2 (WebGL2 GLSL3 Depth Hole Punch) ensures gl_FragDepth = 0.999999 across the
 *   erased silhouette and re-renders the protected glowing core cleanly on top.
 * - Pass 3 renders the translucent two-sided brass blueprint ghost shell across the aperture.
 */
export function createXrayScanner() {
  const trail = Array.from({ length: CAPSULE_NODES }, () => new THREE.Vector4(0.5, 0.5, 0.0, 0.0));
  let head = 0;
  let energy = 0;
  let pinned = false;
  let lastUvX = 0.5;
  let lastUvY = 0.5;
  let velSmooth = 0;

  const sharedUniforms = {
    ...G,
    uXrayTrail: { value: trail },
  };

  // Active-state Armor Shell Material: shades identically to archMat outside the aperture,
  // draws a glowing cinnabar/verdigris melt rim along the cut lip, and cleanly discards inside!
  const cutawayOpaqueMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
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
      uniform float uEpoch;
      uniform float uSyzygy;
      uniform float uPulse;
      uniform vec3 uSun;
      uniform vec3 uCamPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      varying float vMatId;
      ${GLSL_HASH_NOISE}
      ${DS_MASK_GLSL}
      ${GLSL_ARCH_SHADE}
      void main() {
        vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
        float m = ds_mask(uv);
        if (m > 0.34) discard;
        vec3 col = shadeArchitectural(vWorldPos, normalize(vWorldNorm), vMatId, uSun, uCamPos, uEpoch, uSyzygy, uPulse, uTime);
        // Incandescent cutaway rim right along the laser-carved armor lip
        float rim = smoothstep(0.14, 0.34, m);
        vec3 rimCol = mix(vec3(2.2, 0.58, 0.16), vec3(0.32, 2.0, 1.65), uSyzygy);
        col = mix(col, rimCol, rim * 0.92);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // Pass 3: Translucent Front-Lit Cutaway Brass Blueprint Ghost Shell across the open aperture
  const ghostShellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uEpoch;
      uniform float uSyzygy;
      uniform vec3 uCamPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      ${GLSL_HASH_NOISE}
      ${DS_MASK_GLSL}

      void main() {
        vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
        float m = ds_mask(uv);
        if (m < 0.28) discard;

        vec3 N = normalize(vWorldNorm);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(uCamPos - vWorldPos);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.0);

        // Crisp holographic architectural scanlines + facet edges on the ghosted brass shell
        float scan = smoothstep(0.84, 0.97, abs(sin(vWorldPos.y * 16.0 - uTime * 2.5)));
        float lip = smoothstep(0.28, 0.38, m) * (1.0 - smoothstep(0.38, 0.58, m));

        vec3 rimCol = mix(vec3(2.0, 0.52, 0.16), vec3(0.30, 1.85, 1.52), uSyzygy);
        vec3 shellCol = mix(vec3(0.85, 0.64, 0.28), vec3(0.28, 1.15, 0.98), uEpoch * 0.6 + uSyzygy * 0.4);

        vec3 col = shellCol * (0.22 + fres * 1.1 + scan * 0.72) + rimCol * lip * 2.4;
        float alpha = gl_FrontFacing
          ? (0.08 + fres * 0.28 + scan * 0.22 + lip * 0.68) * smoothstep(0.28, 0.42, m)
          : (0.03 + lip * 0.20) * smoothstep(0.28, 0.42, m);

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
      }
    `,
  });

  const ghostScene = new THREE.Scene();
  let ghostMesh = null;
  let originalMat = null;
  let targetArmor = null;

  function bindTargets(armorShell) {
    targetArmor = armorShell;
    originalMat = armorShell.material;
    ghostMesh = new THREE.Mesh(armorShell.geometry, ghostShellMat);
    ghostMesh.matrixAutoUpdate = false;
    ghostScene.add(ghostMesh);
  }

  function pushPointer(uvX, uvY, isOverCore, dt) {
    const dist = Math.hypot(uvX - lastUvX, uvY - lastUvY);
    const vel = dt > 0.0001 ? Math.min(3.5, dist / dt) : 0;
    velSmooth += (vel - velSmooth) * Math.min(1, dt * 10);
    lastUvX = uvX;
    lastUvY = uvY;

    if (isOverCore || dist > 0.003) {
      const targetE = isOverCore ? 1.0 : Math.min(1.0, dist * 16.0);
      energy += (targetE - energy) * Math.min(1, dt * 14);
      const rad = (isOverCore ? 0.19 : 0.115) * (1.0 + Math.min(0.6, velSmooth * 0.22));
      trail[head].set(uvX, uvY, rad, 1.0);
      head = (head + 1) % CAPSULE_NODES;
    }
  }

  function setPinned(val) {
    pinned = Boolean(val);
    if (pinned) {
      energy = 1.0;
    } else {
      energy = 0.0;
      for (let i = 0; i < CAPSULE_NODES; i++) trail[i].w = 0.0;
    }
  }

  function update(dt, coreScreenUv) {
    if (pinned && coreScreenUv) {
      energy = 1.0;
      trail[0].set(coreScreenUv.x, coreScreenUv.y, 0.22, 1.0);
      trail[1].set(
        coreScreenUv.x + Math.cos(G.uTime.value * 1.4) * 0.022,
        coreScreenUv.y + Math.sin(G.uTime.value * 1.4) * 0.022,
        0.16,
        0.85
      );
      for (let i = 2; i < CAPSULE_NODES; i++) {
        trail[i].w = Math.max(0, trail[i].w - dt * 1.4);
      }
    } else {
      energy = Math.max(0, energy - dt * 0.65);
      for (let i = 0; i < CAPSULE_NODES; i++) {
        trail[i].w = Math.max(0, trail[i].w - dt * 0.9);
      }
    }

    let peak = 0;
    for (let i = 0; i < CAPSULE_NODES; i++) {
      if (trail[i].w > peak) peak = trail[i].w;
    }

    const effective = pinned ? 1.0 : Math.min(1.0, energy * Math.min(1.0, peak * 1.25));
    G.uXray.value = effective;
    const active = effective > 0.008;

    // Zero-cost auto-sleep: swap back to plain opaque archMat whenever scanner is asleep!
    if (targetArmor) {
      targetArmor.material = active ? cutawayOpaqueMat : originalMat;
    }
    return active;
  }

  function renderGhostPass(renderer, camera, armorShell) {
    if (!ghostMesh) return;
    armorShell.updateWorldMatrix(true, false);
    ghostMesh.matrixWorld.copy(armorShell.matrixWorld);
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(ghostScene, camera);
    renderer.autoClear = prevAutoClear;
  }

  return {
    bindTargets,
    pushPointer,
    setPinned,
    isPinned: () => pinned,
    update,
    renderGhostPass,
    cutawayOpaqueMat,
    ghostShellMat,
  };
}

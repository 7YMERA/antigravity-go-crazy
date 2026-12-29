import * as THREE from 'three';
import { G, GLSL_HASH_NOISE } from './glsl.js';
import { BASIN_R, BASIN_Y } from './world-bounds.js';

/**
 * Mercury-Gold Planar Mirror Basin (1 draw call).
 * Samples the inverted HalfFloat planar reflection target G.uMirror with harmonic concentric
 * ripples driven by ring strikes (uPulse) and alignment lock (uSyzygy).
 */
export function buildMirrorBasin() {
  const geo = new THREE.CircleGeometry(BASIN_R + 0.15, 72);
  geo.rotateX(-Math.PI * 0.5);

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec4 vClipPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vClipPos = projectionMatrix * viewMatrix * wp;
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEpoch;
      uniform float uSyzygy;
      uniform float uPulse;
      uniform float uHigh;
      uniform vec3 uSun;
      uniform vec3 uCamPos;
      uniform sampler2D uMirror;
      varying vec3 vWorldPos;
      varying vec4 vClipPos;
      ${GLSL_HASH_NOISE}

      void main() {
        float r = length(vWorldPos.xz);
        vec3 V = normalize(uCamPos - vWorldPos);

        // Concentric harmonic standing waves radiating from the central pedestal
        float wave1 = sin(r * 2.2 - uTime * 2.4) * (0.008 + uPulse * 0.022);
        float wave2 = sin(r * 4.6 - uTime * 3.8 + uSyzygy * 4.0) * (0.004 + uSyzygy * 0.009);
        float n = fbm4(vWorldPos.xz * 0.34 + vec2(uTime * 0.14, -uTime * 0.11)) - 0.5;
        vec2 radDir = vWorldPos.xz / max(r, 0.001);

        vec3 N = normalize(vec3(
          radDir.x * (wave1 + wave2) * 3.2 + n * 0.055,
          1.0,
          radDir.y * (wave1 + wave2) * 3.2 - n * 0.055
        ));

        // Planar reflection UV from clip space
        vec2 screenUv = (vClipPos.xy / max(vClipPos.w, 0.0001)) * 0.5 + 0.5;
        vec2 reflUv = clamp(screenUv + N.xz * 0.14, 0.002, 0.998);
        vec3 mirrorCol = texture2D(uMirror, reflUv).rgb;
        // Guard against any NaN in planar reflection sample
        mirrorCol = (mirrorCol.r + mirrorCol.g + mirrorCol.b < 1e4) ? min(mirrorCol, vec3(12.0)) : vec3(0.0);

        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 L = normalize(uSun);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 84.0);

        // Mercury-gold shallow basin floor tint (warm travertine-bronze in Solstice, deep obsidian-brass in Eclipse)
        vec3 bedDay = mix(vec3(0.62, 0.54, 0.43), vec3(0.82, 0.74, 0.62), smoothstep(4.0, 22.0, r));
        vec3 bedNight = mix(vec3(0.04, 0.036, 0.034), vec3(0.08, 0.06, 0.048), smoothstep(4.0, 22.0, r));
        vec3 bed = mix(bedDay, bedNight, uEpoch);

        // Subtle engraved brass caustic rings on the water surface
        float ringGlow = smoothstep(0.95, 0.995, abs(sin(r * 1.15 - uTime * 0.65))) * (0.14 + uPulse * 0.55 + uSyzygy * 0.45);
        vec3 causticTint = mix(vec3(0.98, 0.76, 0.36), vec3(0.28, 0.92, 0.78), uSyzygy * 0.8);

        float reflWeight = mix(0.42, 0.88, fres) * (1.0 - uHigh * 0.55);
        vec3 col = mix(bed, mirrorCol * mix(vec3(0.98, 0.93, 0.84), vec3(1.05, 0.96, 0.88), uEpoch), reflWeight);
        col += causticTint * ringGlow * mix(0.35, 1.15, uEpoch);
        col += mix(vec3(1.25, 1.02, 0.68), vec3(1.35, 0.58, 0.24), uEpoch) * spec * 1.4;

        // Clean darkened meniscus edge where water meets the stone curb
        float edgeShade = smoothstep(22.9, 21.6, r);
        col *= mix(0.72, 1.0, edgeShade);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = BASIN_Y + 0.02;
  mesh.name = 'mercury-mirror-basin';
  return mesh;
}

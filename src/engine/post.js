import * as THREE from 'three';
import { G, GLSL_HASH_NOISE } from './glsl.js';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const SAFE_SAMPLE = /* glsl */ `
vec3 safeSample(sampler2D t, vec2 uv) {
  vec3 c = texture2D(t, uv).rgb;
  return (c.r + c.g + c.b < 1e4) ? min(c, vec3(24.0)) : vec3(0.0);
}
`;

/**
 * Multi-buffer HalfFloat HDR Post-Processing Pipeline:
 * - Full-res HalfFloat main RT (MSAA 0 mobile / 2 HiDPI / 4 standard)
 * - Half-res HalfFloat planar mirror reflection RT exposed on G.uMirror
 * - 4/5-level dual-filter Kawase bloom pyramid with mandatory NaN/Inf guard
 * - Refractive Glass-Loupe cursor lens + 12-tap jittered chromatic zoom-warp
 * - ACES filmic tone mapping AFTER bloom + exact sRGB + per-pixel dither
 */
export function createPostPipeline(renderer, width, height, dpr, isSmall) {
  const levels = isSmall ? 4 : 5;
  const msaaSamples = isSmall ? 0 : dpr > 1.25 ? 2 : 4;

  const makeRT = (w, h, opts = {}) =>
    new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: Boolean(opts.depth),
      stencilBuffer: false,
      samples: opts.samples || 0,
    });

  const pw = Math.max(2, Math.floor(width * dpr));
  const ph = Math.max(2, Math.floor(height * dpr));

  const main = makeRT(pw, ph, { depth: true, samples: msaaSamples });
  const mirror = makeRT(Math.max(2, pw >> 1), Math.max(2, ph >> 1), { depth: true, samples: 0 });
  G.uMirror.value = mirror.texture;

  const down = [];
  const up = [];
  let bw = pw;
  let bh = ph;
  for (let i = 0; i < levels; i++) {
    bw = Math.max(2, bw >> 1);
    bh = Math.max(2, bh >> 1);
    down.push(makeRT(bw, bh));
    up.push(makeRT(bw, bh));
  }

  const fsGeo = new THREE.PlaneGeometry(2, 2);
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsScene = new THREE.Scene();
  const fsMesh = new THREE.Mesh(fsGeo, null);
  fsMesh.frustumCulled = false;
  fsScene.add(fsMesh);

  // 1. Prefilter: NaN-guarded soft-knee HDR bright pass
  const prefilterMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tSrc: { value: null },
      uTexel: { value: new THREE.Vector2(1 / pw, 1 / ph) },
      uThreshold: { value: 1.05 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSrc;
      uniform vec2 uTexel;
      uniform float uThreshold;
      varying vec2 vUv;
      ${SAFE_SAMPLE}
      void main() {
        vec2 o = uTexel * 1.0;
        vec3 c = safeSample(tSrc, vUv) * 0.4
          + safeSample(tSrc, vUv + vec2( o.x,  o.y)) * 0.15
          + safeSample(tSrc, vUv + vec2(-o.x,  o.y)) * 0.15
          + safeSample(tSrc, vUv + vec2( o.x, -o.y)) * 0.15
          + safeSample(tSrc, vUv + vec2(-o.x, -o.y)) * 0.15;
        float lum = max(c.r, max(c.g, c.b));
        float knee = 0.45;
        float soft = clamp(lum - uThreshold + knee, 0.0, 2.0 * knee);
        soft = (soft * soft) / (4.0 * knee + 1e-4);
        float contrib = max(soft, lum - uThreshold) / max(lum, 1e-4);
        gl_FragColor = vec4(c * contrib, 1.0);
      }
    `,
  });

  // 2. Kawase Downsample
  const downMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tSrc: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSrc;
      uniform vec2 uTexel;
      varying vec2 vUv;
      ${SAFE_SAMPLE}
      void main() {
        vec2 o = uTexel;
        vec3 sum = safeSample(tSrc, vUv) * 4.0;
        sum += safeSample(tSrc, vUv + vec2(-o.x, -o.y));
        sum += safeSample(tSrc, vUv + vec2( o.x, -o.y));
        sum += safeSample(tSrc, vUv + vec2(-o.x,  o.y));
        sum += safeSample(tSrc, vUv + vec2( o.x,  o.y));
        gl_FragColor = vec4(sum * 0.125, 1.0);
      }
    `,
  });

  // 3. Kawase Upsample (0.86 energy retention per level)
  const upMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tLow: { value: null },
      tHigh: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tLow;
      uniform sampler2D tHigh;
      uniform vec2 uTexel;
      varying vec2 vUv;
      ${SAFE_SAMPLE}
      void main() {
        vec2 o = uTexel;
        vec3 s = vec3(0.0);
        s += safeSample(tLow, vUv + vec2(-o.x * 2.0, 0.0));
        s += safeSample(tLow, vUv + vec2( o.x * 2.0, 0.0));
        s += safeSample(tLow, vUv + vec2(0.0, -o.y * 2.0));
        s += safeSample(tLow, vUv + vec2(0.0,  o.y * 2.0));
        s += safeSample(tLow, vUv + vec2(-o.x, -o.y)) * 2.0;
        s += safeSample(tLow, vUv + vec2( o.x, -o.y)) * 2.0;
        s += safeSample(tLow, vUv + vec2(-o.x,  o.y)) * 2.0;
        s += safeSample(tLow, vUv + vec2( o.x,  o.y)) * 2.0;
        vec3 hi = safeSample(tHigh, vUv);
        gl_FragColor = vec4(hi + (s / 12.0) * 0.86, 1.0);
      }
    `,
  });

  // 4. Final Composite: Glass-Loupe Cursor Lens + 12-Tap Chromatic Zoom-Warp + Bloom + ACES + Exact sRGB + Dither
  const compositeMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      ...G,
      tMain: { value: main.texture },
      tBloom: { value: up[0].texture },
      uBloomStrength: { value: 0.28 },
      uWarp: { value: 0.0 },
      uSplitX: { value: -1.0 }, // > 0 when live setScissor split-wipe is visible (draws crisp brass seam)
      uLoupe: { value: new THREE.Vector4(0.5, 0.5, 0.0, 0.0) }, // xy = uv, z = radius, w = strength
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tMain;
      uniform sampler2D tBloom;
      uniform float uTime;
      uniform float uEpoch;
      uniform float uBloomStrength;
      uniform float uWarp;
      uniform float uSplitX;
      uniform vec4 uLoupe;
      uniform vec2 uRes;
      varying vec2 vUv;
      ${GLSL_HASH_NOISE}
      ${SAFE_SAMPLE}

      vec3 acesFilm(vec3 x) {
        const float a = 2.51;
        const float b = 0.03;
        const float c = 2.43;
        const float d = 0.59;
        const float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      vec3 linearToSrgb(vec3 c) {
        vec3 lo = c * 12.92;
        vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
        return mix(lo, hi, step(vec3(0.0031308), c));
      }

      void main() {
        vec2 uv = vUv;
        float aspect = uRes.x / max(uRes.y, 1.0);
        float loupeRim = 0.0;

        // Refractive horological glass-loupe cursor lens (desktop pointer only)
        if (uLoupe.w > 0.01 && uLoupe.z > 0.005) {
          vec2 delta = (uv - uLoupe.xy) * vec2(aspect, 1.0);
          float dist = length(delta);
          float r = uLoupe.z;
          if (dist < r) {
            float n = dist / r;
            float bend = (1.0 - n * n) * 0.24 * uLoupe.w;
            uv = clamp(uv - (delta / vec2(aspect, 1.0)) * bend, 0.002, 0.998);
            loupeRim = smoothstep(0.76, 0.98, n) * uLoupe.w;
          }
        }

        vec3 hdr;
        if (uWarp > 0.0005) {
          // 12-tap jittered radial chromatic zoom-warp (0 cost when idle)
          vec2 dir = uv - 0.5;
          float j = h21(gl_FragCoord.xy + fract(uTime) * 91.0);
          vec3 acc = vec3(0.0);
          vec3 wSum = vec3(0.0);
          for (int i = 0; i < 12; i++) {
            float fi = (float(i) + j) / 12.0;
            vec2 suv = clamp(uv - dir * fi * uWarp * 0.095, 0.002, 0.998);
            vec3 sp = vec3(
              smoothstep(1.0, 0.25, fi),
              1.0 - abs(fi - 0.5) * 1.4,
              smoothstep(0.0, 0.75, fi)
            );
            acc += safeSample(tMain, suv) * sp;
            wSum += sp;
          }
          hdr = acc / max(wSum, vec3(0.001));
        } else {
          hdr = safeSample(tMain, uv);
        }

        vec3 bloom = safeSample(tBloom, uv);
        hdr += bloom * uBloomStrength;

        // Subtle refractive brass-rim glint on cursor loupe
        hdr += vec3(1.15, 0.85, 0.45) * loupeRim * 0.28;

        // Crisp luminous architectural hairline along live setScissor split divider
        if (uSplitX > 0.01 && uSplitX < 0.99) {
          float dx = abs(vUv.x - uSplitX) * uRes.x;
          float line = smoothstep(2.0, 0.4, dx);
          float halo = exp(-dx * 0.14) * 0.28;
          hdr = mix(hdr, vec3(1.55, 1.15, 0.52), line * 0.92);
          hdr += vec3(1.25, 0.55, 0.22) * halo;
        }

        // Gentle museum framing vignette
        vec2 vc = vUv * 2.0 - 1.0;
        float vig = 1.0 - dot(vc, vc) * mix(0.09, 0.20, uEpoch);
        hdr *= clamp(vig, 0.72, 1.0);

        // ACES Filmic AFTER bloom -> exact sRGB -> ±1/255 per-pixel dither
        vec3 mapped = acesFilm(hdr * mix(1.02, 1.12, uEpoch));
        vec3 srgb = linearToSrgb(mapped);
        float dither = (h21(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5) / 255.0;
        gl_FragColor = vec4(clamp(srgb + dither, 0.0, 1.0), 1.0);
      }
    `,
  });

  function resize(w, h, newDpr) {
    const rw = Math.max(2, Math.floor(w * newDpr));
    const rh = Math.max(2, Math.floor(h * newDpr));
    main.setSize(rw, rh);
    mirror.setSize(Math.max(2, rw >> 1), Math.max(2, rh >> 1));
    G.uRes.value.set(rw, rh);

    let cw = rw;
    let ch = rh;
    for (let i = 0; i < levels; i++) {
      cw = Math.max(2, cw >> 1);
      ch = Math.max(2, ch >> 1);
      down[i].setSize(cw, ch);
      up[i].setSize(cw, ch);
    }
  }

  function runBloomAndComposite(bloomStrength, warp, splitX, loupeVec4) {
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setScissorTest(false);

    // Prefilter main -> down[0]
    fsMesh.material = prefilterMat;
    prefilterMat.uniforms.tSrc.value = main.texture;
    prefilterMat.uniforms.uTexel.value.set(1 / main.width, 1 / main.height);
    renderer.setRenderTarget(down[0]);
    renderer.render(fsScene, fsCam);

    // Downsample chain
    fsMesh.material = downMat;
    for (let i = 1; i < levels; i++) {
      downMat.uniforms.tSrc.value = down[i - 1].texture;
      downMat.uniforms.uTexel.value.set(1 / down[i - 1].width, 1 / down[i - 1].height);
      renderer.setRenderTarget(down[i]);
      renderer.render(fsScene, fsCam);
    }

    // Upsample pyramid
    fsMesh.material = upMat;
    // Copy deepest level as starting base
    up[levels - 1] = down[levels - 1];
    for (let i = levels - 2; i >= 0; i--) {
      upMat.uniforms.tLow.value = up[i + 1].texture;
      upMat.uniforms.tHigh.value = down[i].texture;
      upMat.uniforms.uTexel.value.set(1 / up[i + 1].width, 1 / up[i + 1].height);
      renderer.setRenderTarget(up[i]);
      renderer.render(fsScene, fsCam);
    }

    // Final composite to screen
    fsMesh.material = compositeMat;
    compositeMat.uniforms.tMain.value = main.texture;
    compositeMat.uniforms.tBloom.value = up[0].texture;
    compositeMat.uniforms.uBloomStrength.value = bloomStrength;
    compositeMat.uniforms.uWarp.value = warp;
    compositeMat.uniforms.uSplitX.value = splitX;
    compositeMat.uniforms.uLoupe.value.copy(loupeVec4);

    renderer.setRenderTarget(null);
    renderer.render(fsScene, fsCam);
    renderer.autoClear = prevAutoClear;
  }

  function dispose() {
    main.dispose();
    mirror.dispose();
    for (let i = 0; i < levels; i++) {
      down[i].dispose();
      if (up[i] && up[i] !== down[i]) up[i].dispose();
    }
    fsGeo.dispose();
    prefilterMat.dispose();
    downMat.dispose();
    upMat.dispose();
    compositeMat.dispose();
  }

  G.uRes.value.set(pw, ph);

  return {
    main,
    mirror,
    resize,
    runBloomAndComposite,
    dispose,
  };
}

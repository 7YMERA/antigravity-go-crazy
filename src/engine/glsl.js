import * as THREE from 'three';

/**
 * Single shared global uniform bus G.
 * Spread into every ShaderMaterial ({ uniforms: { ...G, ...local } }) so a single
 * update per frame in stage.js propagates across vault, rings, water, shield, and VFX.
 */
export const G = {
  uTime:      { value: 0 },
  uEpoch:     { value: 0 }, // 0 = Solstice Travertine Daylight, 1 = Eclipse Obsidian Thermal
  uSyzygy:    { value: 0 }, // 0..1 harmonic alignment lock
  uPulse:     { value: 0 }, // 0..1 transient energy pulse from ring strike
  uSun:       { value: new THREE.Vector3(0.56, 0.68, 0.48).normalize() },
  uMirror:    { value: null }, // planar mirror basin HalfFloat reflection texture
  uRes:       { value: new THREE.Vector2(1, 1) },
  uCamPos:    { value: new THREE.Vector3(0, 6.2, 21.0) },
  uXray:      { value: 0 }, // 0..1 active X-ray scanner energy
  uScrollVel: { value: 0 }, // 0..1 smoothed scroll speed
  uHigh:      { value: 0 }, // 1 when mirror pass is culled/faded at high elevation
};

export const GLSL_HASH_NOISE = /* glsl */ `
float h11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float h21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
    mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm4(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}
`;

/**
 * Deterministic clock+hash impact generator shared identically by both
 * the harmonic spark streams (vertex shader) and the crystalline astrolabe shield
 * (fragment shader) — zero CPU raycasting, 100% scrubbable time.
 */
export const GLSL_HIT_CLOCK = /* glsl */ `
float hitRate(float i) {
  return 0.42 + 0.48 * h11(i * 7.73 + 0.31);
}

float hitTurn(float i, float t) {
  return t * hitRate(i) + h11(i * 3.17 + 1.71);
}

vec3 hitDir(float i, float t) {
  float n = floor(hitTurn(i, t));
  float theta = h11(i * 1.37 + n * 5.13) * 6.2831853;
  float y = (h11(i * 2.71 + n * 3.37) * 2.0 - 1.0) * 0.72;
  float r = sqrt(max(0.001, 1.0 - y * y));
  return normalize(vec3(cos(theta) * r, y, sin(theta) * r));
}
`;

/**
 * Architectural 3-tone dFdx/dFdy shading + solar height-band lighting +
 * Eclipse thermal contour lines for monumental travertine, basalt, brass, and verdigris.
 */
export const GLSL_ARCH_SHADE = /* glsl */ `
vec3 shadeArchitectural(vec3 worldPos, vec3 smoothN, float matId, vec3 sunDir, vec3 camPos, float epoch, float syzygy, float pulse, float time) {
  // Crisp architectural bevel accent blended with smooth normal
  vec3 flatN = normalize(cross(dFdx(worldPos), dFdy(worldPos)));
  if (dot(flatN, smoothN) < 0.0) flatN = -flatN;
  vec3 N = normalize(mix(smoothN, flatN, matId < 1.5 ? 0.38 : 0.14));

  vec3 V = normalize(camPos - worldPos);
  vec3 L = normalize(sunDir);
  vec3 H = normalize(L + V);

  float ndl = dot(N, L);
  // 3-tone architectural daylight band (deep limestone shadow / warm bounce / crisp sunlit terrace)
  float band1 = smoothstep(-0.14, 0.14, ndl);
  float band2 = smoothstep(0.36, 0.68, ndl);
  float lit = mix(0.18, 0.58, band1) + 0.42 * band2;

  // Height-banded warm stone bounce & skylight
  float hBand = clamp((worldPos.y + 0.5) / 18.0, 0.0, 1.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float specTight = pow(max(dot(N, H), 0.0), 48.0);
  float specBroad = pow(max(dot(N, H), 0.0), 10.0);

  // Subtle carved stone grain
  float grain = fbm4(worldPos.xz * 0.45 + vec2(worldPos.y * 0.32, 0.0));
  float strata = sin(worldPos.y * 3.4 + grain * 2.2) * 0.5 + 0.5;

  // Material palettes: 0=Travertine, 1=Basalt, 2=Brass, 3=Verdigris, 4=Ember/Vermilion
  vec3 baseDay;
  vec3 baseNight;
  float metal = 0.0;
  float emissiveMask = 0.0;

  if (matId < 0.5) {
    // Sunlit Roman Travertine — warm sandstone with carved shadow depth
    baseDay = mix(vec3(0.58, 0.51, 0.42), vec3(0.80, 0.73, 0.63), strata * 0.55 + hBand * 0.45);
    baseNight = mix(vec3(0.08, 0.072, 0.068), vec3(0.15, 0.132, 0.12), strata * 0.5 + hBand * 0.3);
  } else if (matId < 1.5) {
    // Volcanic Basalt — deep charcoal anchor
    baseDay = mix(vec3(0.075, 0.068, 0.062), vec3(0.145, 0.132, 0.118), grain);
    baseNight = mix(vec3(0.042, 0.038, 0.036), vec3(0.085, 0.078, 0.072), grain);
  } else if (matId < 2.5) {
    // Burnished Astrolabe Brass — rich museum antique bronze-gold
    baseDay = mix(vec3(0.42, 0.27, 0.09), vec3(0.76, 0.54, 0.20), grain * 0.45 + 0.55);
    baseNight = mix(vec3(0.48, 0.32, 0.12), vec3(0.88, 0.64, 0.26), grain * 0.5 + 0.5);
    metal = 0.94;
  } else if (matId < 3.5) {
    // Oxidized Verdigris Copper Patina — deep teal mineral contrast
    baseDay = mix(vec3(0.08, 0.30, 0.26), vec3(0.17, 0.48, 0.41), grain);
    baseNight = mix(vec3(0.10, 0.48, 0.42), vec3(0.24, 0.76, 0.66), grain);
    metal = 0.42;
  } else {
    // Kiln Vermilion / Cinnabar Focal Accent
    baseDay = vec3(0.68, 0.14, 0.06);
    baseNight = vec3(1.18, 0.34, 0.14);
    emissiveMask = 1.0;
  }

  // Solstice museum lighting: crisp sunlit key + cool-warm shadow bounce
  vec3 warmSun = vec3(1.06, 0.93, 0.76);
  vec3 shadowFill = vec3(0.56, 0.58, 0.60);
  vec3 groundBounce = vec3(0.52, 0.38, 0.22);
  vec3 envDay = mix(groundBounce, shadowFill, clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 colDay = baseDay * (lit * warmSun + envDay * 0.20);
  colDay += mix(vec3(1.0, 0.92, 0.76), baseDay * 1.65, metal) * (specTight * (0.28 + metal * 1.35) + specBroad * metal * 0.42);
  colDay += envDay * fresnel * (0.10 + metal * 0.28);

  // Eclipse obsidian + thermal contour lighting
  vec3 rimWarm = vec3(1.12, 0.42, 0.16);
  vec3 rimPatina = vec3(0.22, 0.92, 0.78);
  vec3 colNight = baseNight * (0.20 + 0.58 * band1) + baseNight * specBroad * metal * 0.85;
  colNight += mix(rimWarm, rimPatina, syzygy) * fresnel * (0.58 + metal * 0.98);
  colNight += vec3(1.22, 0.80, 0.36) * specTight * (0.22 + metal * 1.45);

  // Architectural thermal elevation contours visible in Eclipse epoch
  float contour = smoothstep(0.92, 0.985, abs(sin(worldPos.y * 3.14159 - time * 0.45)));
  float radialGrid = smoothstep(0.95, 0.992, abs(sin(length(worldPos.xz) * 1.5708)));
  vec3 contourCol = mix(vec3(0.98, 0.34, 0.14), vec3(0.22, 0.88, 0.74), syzygy);
  colNight += contourCol * (contour * 0.24 + radialGrid * 0.13) * (matId < 1.5 ? 1.0 : 0.42);

  vec3 col = mix(colDay, colNight, epoch);

  // Emissive vermilion & harmonic pulse glow
  if (emissiveMask > 0.5) {
    float boost = mix(0.18, 1.45, epoch) + pulse * 0.95 + syzygy * 0.65;
    col += mix(vec3(0.92, 0.24, 0.09), vec3(0.24, 0.95, 0.80), syzygy * 0.85) * boost;
  } else if (matId > 2.5 && matId < 3.5) {
    col += vec3(0.16, 0.76, 0.66) * (syzygy * 0.55 + pulse * 0.42) * (0.24 + epoch * 0.88);
  }

  // Distance atmospheric perspective matching epoch sky (kept subtle so architecture stays crisp)
  float dist = length(camPos - worldPos);
  float fogF = 1.0 - exp(-pow(dist * 0.0115, 1.9));
  vec3 fogDay = mix(vec3(0.86, 0.80, 0.72), vec3(0.91, 0.86, 0.78), hBand);
  vec3 fogNight = mix(vec3(0.048, 0.042, 0.038), vec3(0.09, 0.068, 0.056), hBand);
  col = mix(col, mix(fogDay, fogNight, epoch), clamp(fogF, 0.0, 0.52));

  return col;
}
`;

import * as THREE from 'three';

export const MAT_TRAVERTINE = 0;
export const MAT_BASALT = 1;
export const MAT_BRASS = 2;
export const MAT_VERDIGRIS = 3;
export const MAT_EMBER = 4;

/**
 * Normalize a BufferGeometry into non-indexed form with position, normal, uv, and aMatId,
 * optionally applying a baked Matrix4 transform (with inverse-transpose normal transform).
 */
export function prepareTagged(sourceGeo, matId, matrix = null) {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  if (matrix) {
    geo.applyMatrix4(matrix);
  }
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    const uv = new Float32Array(count * 2);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const ids = new Float32Array(count);
  ids.fill(matId);
  geo.setAttribute('aMatId', new THREE.BufferAttribute(ids, 1));
  return geo;
}

/**
 * Merge an array of tagged BufferGeometries into one single-draw-call BufferGeometry.
 */
export function mergeTagged(geos) {
  let totalVerts = 0;
  for (let i = 0; i < geos.length; i++) {
    totalVerts += geos[i].attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const matId = new Float32Array(totalVerts);

  let offset = 0;
  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, offset * 3);
    norm.set(g.attributes.normal.array, offset * 3);
    uv.set(g.attributes.uv.array, offset * 2);
    matId.set(g.attributes.aMatId.array, offset);
    offset += c;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setAttribute('aMatId', new THREE.BufferAttribute(matId, 1));
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/**
 * Pure-JS outward normal orientation & crease-angle smoother (orientAndSmooth).
 * Ensures faces around a vertical axis wind outward and averages neighbor normals
 * only when angle <= creaseDeg, giving razor-sharp architectural bevels + smooth curves.
 */
export function orientAndSmooth(geo, creaseDeg = 28, axisX = 0, axisZ = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position.array;
  const vCount = g.attributes.position.count;
  const triCount = Math.floor(vCount / 3);
  const faceNormals = new Float32Array(triCount * 3);
  const faceAreas = new Float32Array(triCount);

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 9;
    const ax = pos[i0], ay = pos[i0 + 1], az = pos[i0 + 2];
    const bx = pos[i0 + 3], by = pos[i0 + 4], bz = pos[i0 + 5];
    const cx = pos[i0 + 6], cy = pos[i0 + 7], cz = pos[i0 + 8];

    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz) || 1;
    faceAreas[t] = len * 0.5;
    nx /= len; ny /= len; nz /= len;

    // Outward winding test
    const mx = (ax + bx + cx) / 3;
    const mz = (az + bz + cz) / 3;
    let flip = false;
    if (Math.abs(ny) <= 0.72) {
      const radialDot = nx * (mx - axisX) + nz * (mz - axisZ);
      if (radialDot < -1e-4) flip = true;
    }
    if (flip) {
      pos[i0 + 3] = cx; pos[i0 + 4] = cy; pos[i0 + 5] = cz;
      pos[i0 + 6] = bx; pos[i0 + 7] = by; pos[i0 + 8] = bz;
      nx = -nx; ny = -ny; nz = -nz;
    }

    faceNormals[t * 3] = nx;
    faceNormals[t * 3 + 1] = ny;
    faceNormals[t * 3 + 2] = nz;
  }

  // Group faces by quantized vertex position
  const buckets = new Map();
  const keyOf = (x, y, z) => `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`;
  for (let t = 0; t < triCount; t++) {
    for (let v = 0; v < 3; v++) {
      const idx = (t * 3 + v) * 3;
      const k = keyOf(pos[idx], pos[idx + 1], pos[idx + 2]);
      let list = buckets.get(k);
      if (!list) {
        list = [];
        buckets.set(k, list);
      }
      list.push(t);
    }
  }

  const cosCrease = Math.cos((creaseDeg * Math.PI) / 180);
  const outNormals = new Float32Array(vCount * 3);

  for (let t = 0; t < triCount; t++) {
    const fnx = faceNormals[t * 3];
    const fny = faceNormals[t * 3 + 1];
    const fnz = faceNormals[t * 3 + 2];

    for (let v = 0; v < 3; v++) {
      const vi = t * 3 + v;
      const k = keyOf(pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]);
      const list = buckets.get(k);
      let sx = 0, sy = 0, sz = 0;
      for (let j = 0; j < list.length; j++) {
        const nt = list[j];
        const nnx = faceNormals[nt * 3];
        const nny = faceNormals[nt * 3 + 1];
        const nnz = faceNormals[nt * 3 + 2];
        if (fnx * nnx + fny * nny + fnz * nnz >= cosCrease) {
          const w = faceAreas[nt];
          sx += nnx * w;
          sy += nny * w;
          sz += nnz * w;
        }
      }
      const sl = Math.hypot(sx, sy, sz) || 1;
      outNormals[vi * 3] = sx / sl;
      outNormals[vi * 3 + 1] = sy / sl;
      outNormals[vi * 3 + 2] = sz / sl;
    }
  }

  g.setAttribute('normal', new THREE.BufferAttribute(outNormals, 3));
  return g;
}

/**
 * Procedural involute-profile brass spur gear with central bore and spoke windows.
 */
export function buildSpurGearGeo(outerR, innerR, teeth = 24, depth = 0.24) {
  const shape = new THREE.Shape();
  const rootR = outerR - Math.min(0.22, (outerR * Math.PI) / (teeth * 1.65));
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.30;
    const a3 = a0 + step * 0.56;
    const a4 = a0 + step * 0.68;

    const p0x = Math.cos(a0) * rootR, p0y = Math.sin(a0) * rootR;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);

    shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();

  if (innerR > 0.05) {
    const bore = new THREE.Path();
    bore.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    shape.holes.push(bore);
  }

  // Carved radial lightening windows between innerR and rootR
  const ringSpan = rootR - innerR;
  if (ringSpan > 0.55) {
    const spokeCount = 6;
    const winInner = innerR + ringSpan * 0.24;
    const winOuter = rootR - ringSpan * 0.24;
    const winStep = (Math.PI * 2) / spokeCount;
    for (let s = 0; s < spokeCount; s++) {
      const sa0 = s * winStep + 0.16;
      const sa1 = (s + 1) * winStep - 0.16;
      const hole = new THREE.Path();
      hole.moveTo(Math.cos(sa0) * winInner, Math.sin(sa0) * winInner);
      hole.absarc(0, 0, winOuter, sa0, sa1, false);
      hole.absarc(0, 0, winInner, sa1, sa0, true);
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.035, depth * 0.16),
    bevelSize: Math.min(0.03, depth * 0.14),
    bevelSegments: 2,
    curveSegments: 10,
  });
  extrude.translate(0, 0, -depth * 0.5);
  return extrude;
}

/**
 * Procedural machined octagonal-bevel armillary ring (revolved profile) so specular
 * highlights catch crisp horological chamfers all around the circumference.
 */
export function buildMachinedRingGeo(radius, bandWidth = 0.28, bandDepth = 0.14, segs = 96) {
  const hw = bandWidth * 0.5;
  const hd = bandDepth * 0.5;
  const c = Math.min(hw, hd) * 0.34;
  // Cross-section in (r, y) plane for LatheGeometry
  const pts = [
    new THREE.Vector2(radius - hd, -hw + c),
    new THREE.Vector2(radius - hd + c, -hw),
    new THREE.Vector2(radius + hd - c, -hw),
    new THREE.Vector2(radius + hd, -hw + c),
    new THREE.Vector2(radius + hd, hw - c),
    new THREE.Vector2(radius + hd - c, hw),
    new THREE.Vector2(radius - hd + c, hw),
    new THREE.Vector2(radius - hd, hw - c),
    new THREE.Vector2(radius - hd, -hw + c),
  ];
  return new THREE.LatheGeometry(pts, segs);
}

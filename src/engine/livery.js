import * as THREE from 'three';

/**
 * Procedural Canvas2D astrolabe dial & vernier engraving generator.
 * Produces crisp high-res diffuse + emissive textures in < 30ms with zero external fetches.
 */

const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

export function createAstrolabeDialTextures() {
  const size = 1024;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext('2d');

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = size;
  emisCanvas.height = size;
  const ectx = emisCanvas.getContext('2d');

  const cx = size * 0.5;
  const cy = size * 0.5;

  // Base warm stone + inlaid brass ring background
  ctx.fillStyle = '#E6DDD0';
  ctx.fillRect(0, 0, size, size);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  // Subtle concentric limestone rings
  const rings = [480, 456, 405, 340, 260, 175];
  rings.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx % 2 === 0 ? '#9F7434' : '#3C352C';
    ctx.lineWidth = idx === 0 ? 10 : idx === 1 ? 4 : 2.5;
    ctx.stroke();

    ectx.beginPath();
    ectx.arc(cx, cy, r, 0, Math.PI * 2);
    ectx.strokeStyle = idx === 0 || idx === 3 ? '#D46234' : '#2C8C7C';
    ectx.lineWidth = idx === 0 ? 6 : 2;
    ectx.stroke();
  });

  // 360 degree precision vernier ticks
  for (let deg = 0; deg < 360; deg += 2) {
    const rad = (deg * Math.PI) / 180;
    const major = deg % 30 === 0;
    const mid = deg % 10 === 0;
    const rOuter = 452;
    const rInner = major ? 412 : mid ? 428 : 440;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.strokeStyle = major ? '#1F1B16' : '#7E5E2D';
    ctx.lineWidth = major ? 4 : mid ? 2.2 : 1.1;
    ctx.stroke();

    if (major) {
      ectx.beginPath();
      ectx.moveTo(cx + Math.cos(rad) * (rInner - 18), cy + Math.sin(rad) * (rInner - 18));
      ectx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
      ectx.strokeStyle = deg % 90 === 0 ? '#E85D32' : '#40A694';
      ectx.lineWidth = 3.5;
      ectx.stroke();
    }
  }

  // Cardinal ecliptic crosshairs & solstice diagonal arcs
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r0 = i % 2 === 0 ? 175 : 260;
    const r1 = 478;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.strokeStyle = i % 2 === 0 ? '#B54126' : '#7E5E2D';
    ctx.lineWidth = i % 2 === 0 ? 4 : 2;
    ctx.stroke();

    if (i % 2 === 0) {
      ectx.beginPath();
      ectx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ectx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ectx.strokeStyle = '#E85D32';
      ectx.lineWidth = 4;
      ectx.stroke();
    }
  }

  // Roman numerals around the astrolabe ring
  ctx.font = '600 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ectx.font = '600 34px Georgia, serif';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';

  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 - Math.PI * 0.5;
    const rx = cx + Math.cos(a) * 372;
    const ry = cy + Math.sin(a) * 372;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(a + Math.PI * 0.5);
    ctx.fillStyle = i % 3 === 0 ? '#B54126' : '#241F1A';
    ctx.fillText(ROMAN[i], 0, 0);
    ctx.restore();

    ectx.save();
    ectx.translate(rx, ry);
    ectx.rotate(a + Math.PI * 0.5);
    ectx.fillStyle = i % 3 === 0 ? '#F06A3A' : '#3AB39D';
    ectx.fillText(ROMAN[i], 0, 0);
    ectx.restore();
  }

  // Degree numbers at 30-deg steps
  ctx.font = '500 18px monospace';
  for (let i = 0; i < 12; i++) {
    const deg = i * 30;
    const a = (i * Math.PI) / 6 - Math.PI * 0.5;
    const rx = cx + Math.cos(a) * 304;
    const ry = cy + Math.sin(a) * 304;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(a + Math.PI * 0.5);
    ctx.fillStyle = '#52473B';
    ctx.fillText(`${String(deg).padStart(3, '0')}°`, 0, 0);
    ctx.restore();
  }

  const diffuse = new THREE.CanvasTexture(diffCanvas);
  diffuse.anisotropy = 4;
  diffuse.colorSpace = THREE.SRGBColorSpace;
  diffuse.needsUpdate = true;

  const emissive = new THREE.CanvasTexture(emisCanvas);
  emissive.anisotropy = 4;
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.needsUpdate = true;

  return { diffuse, emissive };
}

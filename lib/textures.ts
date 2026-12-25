import * as THREE from 'three';
import type { SpecimenSpec } from './specimens';

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Fast lightweight tileable procedural micro-relief bump map (128x128 for instant startup).
 */
export function createMicroGrainTexture(
  size = 128,
  mode: 'stone' | 'brushed' = 'stone',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      const rowBias = mode === 'brushed' ? (hash2D(1, y * 0.65) - 0.5) * 42 : 0;
      for (let x = 0; x < size; x++) {
        const fine = (hash2D(x, y) - 0.5) * (mode === 'brushed' ? 18 : 28);
        const v = Math.max(0, Math.min(255, Math.round(128 + fine + rowBias)));
        const idx = (y * size + x) * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp architectural datum floor grid (512x512 for fast instant GPU upload).
 */
export function createStudioFloorTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#D8DCE3';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 650; i++) {
      const x = hash2D(i, 3.1) * size;
      const y = hash2D(i, 9.7) * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(17,24,39,0.03)' : 'rgba(255,255,255,0.03)';
      ctx.fillRect(x, y, 2, 2);
    }

    const majorStep = size / 4;
    const minorStep = majorStep / 4;

    ctx.strokeStyle = 'rgba(17, 24, 39, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= size; i += minorStep) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(17, 24, 39, 0.19)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= size; i += majorStep) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial contact shadow decal texture.
 */
export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, half * 0.08, half, half, half * 0.96);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.44)');
    grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.18)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Fast, sharp 2D editorial UI faceplate painted straight onto the bottom-hinged 3D door.
 * Cutout border is aligned to `spec.holeCenterFromHinge` measured up from the bottom hinge!
 */
export function createBoardFaceTexture(
  spec: SpecimenSpec,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const width = 768;
  const height = Math.round((spec.boardHeight / spec.boardWidth) * width);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#F3F5F8';
    ctx.fillRect(0, 0, width, height);

    const pad = 34;

    // Crisp outer hairline frame
    ctx.strokeStyle = '#9CA3AF';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, width - 28, height - 28);

    // Exact hole coordinates matching bottom-hinged geometry (canvas y=0 is TOP, y=height is BOTTOM hinge!)
    const holeWpx = (spec.holeWidth / spec.boardWidth) * width;
    const holeHpx = (spec.holeDepth / spec.boardHeight) * height;
    const holeCenterYpx =
      height - (spec.holeCenterFromHinge / spec.boardHeight) * height;
    const cx = width / 2;
    const hx = cx - holeWpx / 2;
    const hy = holeCenterYpx - holeHpx / 2;

    // Blueprint crosshair ticks
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(pad, holeCenterYpx);
    ctx.lineTo(hx - 14, holeCenterYpx);
    ctx.moveTo(hx + holeWpx + 14, holeCenterYpx);
    ctx.lineTo(width - pad, holeCenterYpx);
    ctx.moveTo(cx, pad + 56);
    ctx.lineTo(cx, hy - 12);
    ctx.moveTo(cx, hy + holeHpx + 12);
    ctx.lineTo(cx, height - pad - 44);
    ctx.stroke();
    ctx.setLineDash([]);

    // Precision cutout outline
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 3;
    ctx.strokeRect(hx - 5, hy - 5, holeWpx + 10, holeHpx + 10);

    // Top row: Specimen Index + Title
    ctx.fillStyle = '#374151';
    ctx.font = '700 15px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(`SPESIMEN ${spec.indexLabel}`, pad + 8, pad + 2);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(spec.title, pad + 8, pad + 24);

    // Top right dimensions
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1D4ED8';
    ctx.font = '700 15px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText(spec.dimensionsLabel, width - pad - 8, pad + 4);
    ctx.fillStyle = '#374151';
    ctx.font = '600 14px "DM Sans", system-ui, sans-serif';
    ctx.fillText(spec.boardTagline, width - pad - 8, pad + 30);

    // Left / right side technical notes flanking the hole
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4B5563';
    ctx.font = '600 13px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText('BIDANG 2D', pad + 8, holeCenterYpx - 22);
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 16px "DM Sans", system-ui, sans-serif';
    ctx.fillText('Engsel Bawah', pad + 8, holeCenterYpx - 2);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#4B5563';
    ctx.font = '600 13px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText('BUKAAN', width - pad - 8, holeCenterYpx - 22);
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 16px "DM Sans", system-ui, sans-serif';
    ctx.fillText('Tembus 3D', width - pad - 8, holeCenterYpx - 2);

    // Bottom hinge axis bar & spec footer
    const footY = height - pad - 34;
    ctx.strokeStyle = '#9CA3AF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad + 8, footY);
    ctx.lineTo(width - pad - 8, footY);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1F2937';
    ctx.font = '600 14px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`${spec.boardDetails[0]}  ·  ${spec.boardDetails[1]}`, pad + 8, footY + 11);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#1E40AF';
    ctx.font = '700 13px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText('GARIS ENGSEL', width - pad - 8, footY + 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Reverse structural faceplate texture (visible when orbiting behind the upright 2D door or underneath).
 */
export function createBoardBackTexture(
  spec: SpecimenSpec,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.round((spec.boardHeight / spec.boardWidth) * width);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#242B36';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let x = 48; x < width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 48; y < height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 14px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(`SISI BELAKANG · ${spec.title.toUpperCase()}`, 26, 26);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

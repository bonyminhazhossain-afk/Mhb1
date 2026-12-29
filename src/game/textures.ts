import * as THREE from 'three';
import { BIOME_PALETTES } from './constants';
import type { BiomeId } from './types';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createTrackDeckTexture(biome: BiomeId, maxAniso: number): THREE.CanvasTexture {
  const palette = BIOME_PALETTES[biome];
  const [canvas, ctx] = makeCanvas(512, 512);

  // Checkerboard tile base across 3 lanes
  ctx.fillStyle = palette.deckA;
  ctx.fillRect(0, 0, 512, 512);

  const laneW = 512 / 3;
  const rows = 4;
  const rowH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let l = 0; l < 3; l++) {
      if ((r + l) % 2 === 1) {
        ctx.fillStyle = palette.deckB;
        ctx.fillRect(l * laneW, r * rowH, laneW, rowH);
      }
      // Subtle top highlight seam per tile
      ctx.strokeStyle = biome === 'candy' || biome === 'magma' ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)';
      ctx.lineWidth = 3;
      ctx.strokeRect(l * laneW + 2, r * rowH + 2, laneW - 4, rowH - 4);
    }
  }

  // Crisp lane guide stripes
  ctx.fillStyle = biome === 'candy' ? '#22D3EE' : biome === 'magma' ? '#F97316' : biome === 'frost' ? '#0EA5E9' : '#FF5A36';
  for (let l = 1; l < 3; l++) {
    const x = l * laneW;
    ctx.fillRect(x - 4, 0, 8, 512);
    // Dashed bright core
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(x - 2, y, 4, 34);
    }
    ctx.fillStyle = biome === 'candy' ? '#22D3EE' : biome === 'magma' ? '#F97316' : biome === 'frost' ? '#0EA5E9' : '#FF5A36';
  }

  // Edge warning borders
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.fillRect(0, 0, 10, 512);
  ctx.fillRect(502, 0, 10, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createHazardStripeTexture(maxAniso: number, primary = '#FACC15', secondary = '#1E293B'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = secondary;
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i + 288, 256);
    ctx.lineTo(i + 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createBoostPadTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 4; i++) {
    const y = i * 128 + 20;
    ctx.strokeStyle = i % 2 === 0 ? '#22D3EE' : '#67E8F9';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(34, y + 76);
    ctx.lineTo(128, y);
    ctx.lineTo(222, y + 76);
    ctx.stroke();
  }

  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 502);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCheckerTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const size = 32;
  for (let y = 0; y < 256; y += size) {
    for (let x = 0; x < 256; x += size) {
      ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#FFFFFF' : '#0F172A';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createBoulderTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);

  // Vivid arcade bands so rolling motion reads super clearly
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(0, 48, 256, 44);
  ctx.fillRect(0, 164, 256, 44);

  ctx.fillStyle = '#FACC15';
  ctx.fillRect(0, 92, 256, 12);
  ctx.fillRect(0, 152, 256, 12);

  // Metallic seam dots
  ctx.fillStyle = '#CBD5E1';
  for (let x = 16; x < 256; x += 32) {
    ctx.beginPath();
    ctx.arc(x, 128, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.58)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.25)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number
): void {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerR);
  ctx.closePath();
}

export function createCoinFaceTexture(
  variant: 'gold' | 'ruby' | 'mega',
  maxAniso: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;

  const palette =
    variant === 'ruby'
      ? {
          outer: '#7F1D1D',
          mid: '#F43F5E',
          bright: '#FDA4AF',
          ring: '#FACC15',
          emblem: '#FEF08A',
          emblemStroke: '#9A3412',
        }
      : variant === 'mega'
        ? {
            outer: '#0E7490',
            mid: '#06B6D4',
            bright: '#E0F2FE',
            ring: '#FACC15',
            emblem: '#FFFBEB',
            emblemStroke: '#B45309',
          }
        : {
            outer: '#B45309',
            mid: '#F59E0B',
            bright: '#FEF08A',
            ring: '#FFFBEB',
            emblem: '#FFFBEB',
            emblemStroke: '#92400E',
          };

  // Metallic radial face
  const grad = ctx.createRadialGradient(96, 86, 12, cx, cy, 126);
  grad.addColorStop(0, palette.bright);
  grad.addColorStop(0.55, palette.mid);
  grad.addColorStop(1, palette.outer);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 126, 0, Math.PI * 2);
  ctx.fill();

  // Concentric minted groove
  ctx.strokeStyle = palette.outer;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp outer highlight ring with milled dashes
  ctx.strokeStyle = palette.ring;
  ctx.lineWidth = 7;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center embossed emblem
  if (variant === 'ruby') {
    // 5-point star + subtle "3" shine
    drawStarPath(ctx, cx, cy, 5, 68, 32);
    ctx.fillStyle = palette.emblem;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = palette.emblemStroke;
    ctx.stroke();
  } else if (variant === 'mega') {
    // Bold crown-star for 5x Mega Coin
    drawStarPath(ctx, cx, cy, 8, 72, 42);
    ctx.fillStyle = palette.emblem;
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = palette.emblemStroke;
    ctx.stroke();
    ctx.fillStyle = '#0891B2';
    ctx.font = '900 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('5', cx, cy + 4);
  } else {
    // Iconic embossed 4-point arcade star
    drawStarPath(ctx, cx, cy, 4, 70, 26);
    ctx.fillStyle = palette.emblem;
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = palette.emblemStroke;
    ctx.stroke();
    // Tiny center bevel dot
    ctx.fillStyle = palette.mid;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  // Upper-left glossy specular crescent
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(90, 74, 48, 22, -0.58, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}


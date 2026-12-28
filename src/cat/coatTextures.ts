import * as THREE from 'three';
import { CatPalette } from '../types';

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k
  ];
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic smooth 3D trigonometric noise in [0, 1] for seamless spherical fur marbling */
function fbm3(x: number, y: number, z: number): number {
  const n1 = Math.sin(x * 3.7 + y * 2.3 + z * 4.1) * Math.cos(y * 3.1 - z * 2.9 + x * 1.7);
  const n2 = Math.sin(x * 7.3 - z * 6.1 + 1.4) * Math.cos(y * 6.7 + x * 5.3 - 0.8);
  const n3 = Math.sin((x + y + z) * 11.3) * 0.35;
  return 0.5 + 0.3 * n1 + 0.14 * n2 + 0.06 * n3;
}

function blobMask(
  nx: number,
  ny: number,
  nz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  noiseAmp = 0.12,
  softness = 0.07
): number {
  const d = Math.hypot(nx - cx, ny - cy, nz - cz) + (fbm3(nx * 1.9, ny * 1.9, nz * 1.9) - 0.5) * noiseAmp;
  return 1 - smoothstep(radius - softness, radius + softness, d);
}

export interface CoatTexturePair {
  headTex: THREE.CanvasTexture;
  torsoTex: THREE.CanvasTexture;
}

/**
 * Generates flush, seamless spherical CanvasTextures for head and torso
 * so calico, tabby, tortoiseshell, tuxedo, and siamese markings sit cleanly on the 3D fur.
 */
export function generateCoatTextures(palette: CatPalette): CoatTexturePair {
  const W = 256;
  const H = 128;

  const headCanvas = document.createElement('canvas');
  headCanvas.width = W;
  headCanvas.height = H;
  const torsoCanvas = document.createElement('canvas');
  torsoCanvas.width = W;
  torsoCanvas.height = H;

  const hCtx = headCanvas.getContext('2d')!;
  const tCtx = torsoCanvas.getContext('2d')!;
  const hImg = hCtx.createImageData(W, H);
  const tImg = tCtx.createImageData(W, H);

  const cBody = hexToRgb(palette.body);
  const cSec = hexToRgb(palette.secondary);
  const cAcc = hexToRgb(palette.accent);
  const cExtra = hexToRgb(palette.extra ?? palette.secondary);
  const cChin = hexToRgb(palette.chin ?? palette.accent);

  for (let py = 0; py < H; py++) {
    const v = 1 - (py + 0.5) / H;
    const theta = (1 - v) * Math.PI;
    const sinT = Math.sin(theta);
    const ny = Math.cos(theta);

    for (let px = 0; px < W; px++) {
      const u = (px + 0.5) / W;
      const phi = u * Math.PI * 2;
      // Matches Three.js SphereGeometry: u=0.25 -> (0,0,+1) front, u=0.5 -> (+1,0,0) cat's left
      const nx = -Math.cos(phi) * sinT;
      const nz = Math.sin(phi) * sinT;

      let hc: RGB = cBody;
      let tc: RGB = cBody;

      if (palette.pattern === 'calicoWhite') {
        // === HEAD: Grey tabby patch (cat's left / +X) + Orange patch (cat's right / -X) ===
        const greyEye = blobMask(nx, ny, nz, 0.62, 0.34, 0.56, 0.56, 0.14, 0.05);
        const greyCrown = blobMask(nx, ny, nz, 0.24, 0.74, 0.32, 0.44, 0.12, 0.05);
        const greyMask = Math.max(greyEye, greyCrown);
        const orangeRight = blobMask(nx, ny, nz, -0.58, 0.42, 0.44, 0.52, 0.14, 0.05);
        // Keep central white blaze crisp between the eyes
        const centerBlaze = 1 - smoothstep(0.05, 0.22, Math.abs(nx) - Math.max(0, 0.38 - ny) * 0.2);
        const blazeFade = nz > 0.45 && ny < 0.55 ? centerBlaze : 0;

        let patchGrey = greyMask * (1 - blazeFade * 0.92);
        let patchOrange = orangeRight * (1 - blazeFade * 0.92) * (1 - patchGrey * 0.7);

        // Subtle tabby stripes inside the grey mask
        const stripe = smoothstep(0.25, 0.85, Math.sin((ny * 18 + nx * 8 - nz * 6)));
        const greyColor = mix(cExtra, cAcc, stripe * 0.55);

        hc = mix(hc, greyColor, patchGrey);
        hc = mix(hc, cSec, patchOrange);

        // Cute faint ginger whisker-pad smudges from photo-1.jpg
        const whiskerL = blobMask(nx, ny, nz, 0.2, -0.18, 0.92, 0.22, 0.06, 0.08);
        const whiskerR = blobMask(nx, ny, nz, -0.2, -0.18, 0.92, 0.22, 0.06, 0.08);
        hc = mix(hc, cSec, Math.max(whiskerL, whiskerR) * 0.42);

        // === TORSO: Black & orange calico saddle along back & hips, snowy white chest/belly ===
        const backBlack1 = blobMask(nx, ny, nz, 0.12, 0.65, -0.28, 0.68, 0.16, 0.06);
        const backBlack2 = blobMask(nx, ny, nz, 0.48, 0.36, -0.34, 0.56, 0.14, 0.06);
        const backOrange1 = blobMask(nx, ny, nz, -0.26, 0.68, -0.08, 0.5, 0.14, 0.06);
        const backOrange2 = blobMask(nx, ny, nz, 0.22, 0.52, -0.68, 0.46, 0.14, 0.06);
        const chestGuard = smoothstep(0.18, 0.48, nz);
        const bellyGuard = smoothstep(-0.35, -0.05, ny);
        const torsoKeepWhite = (1 - chestGuard * 0.95) * bellyGuard;

        tc = mix(tc, cAcc, Math.max(backBlack1, backBlack2) * torsoKeepWhite);
        tc = mix(tc, cSec, Math.max(backOrange1, backOrange2) * torsoKeepWhite);
      } else if (palette.pattern === 'tortie') {
        // === HEAD: Rich mottled black/orange/caramel + forehead blaze + white chin ===
        const m1 = fbm3(nx * 2.5 + 0.4, ny * 2.5 - 0.3, nz * 2.5 + 1.1);
        const m2 = fbm3(nx * 4.2 - 1.2, ny * 4.2 + 0.9, nz * 4.2 - 0.5);
        const blaze = blobMask(nx, ny, nz, -0.1, 0.42, 0.78, 0.36, 0.1, 0.07);
        const cheekFlecks = blobMask(nx, ny, nz, 0.46, -0.08, 0.74, 0.32, 0.1, 0.06);
        const templeLeft = blobMask(nx, ny, nz, -0.58, 0.22, 0.42, 0.44, 0.14, 0.07);

        const orangeMask = Math.max(
          smoothstep(0.51, 0.63, m1),
          blaze * 0.95,
          cheekFlecks * 0.85,
          templeLeft * 0.75
        );
        const caramelMask = Math.max(smoothstep(0.65, 0.77, m2), blaze * 0.45);
        hc = mix(cBody, cSec, orangeMask);
        hc = mix(hc, cAcc, caramelMask * 0.75);

        // Crisp white chin
        const chin = blobMask(nx, ny, nz, 0, -0.54, 0.72, 0.44, 0.05, 0.05);
        hc = mix(hc, cChin, chin);

        // === TORSO: Tortoiseshell marbling + white chest bib ===
        const tm1 = fbm3(nx * 2.2 - 0.7, ny * 2.2 + 0.6, nz * 2.6 - 0.4);
        const tm2 = fbm3(nx * 4.0 + 1.3, ny * 3.8 - 1.1, nz * 4.1 + 0.8);
        const rumpWarmth = smoothstep(0.1, -0.65, nz) * smoothstep(-0.2, 0.45, ny);
        const orangeTorso = smoothstep(0.45 - rumpWarmth * 0.12, 0.6, tm1);
        const caramelTorso = smoothstep(0.62, 0.76, tm2);
        tc = mix(cBody, cSec, orangeTorso);
        tc = mix(tc, cAcc, caramelTorso * 0.72);

        const bib = blobMask(nx, ny, nz, 0, 0.06, 0.92, 0.36, 0.05, 0.05);
        tc = mix(tc, cChin, bib);
      } else if (palette.pattern === 'tabby') {
        // === HEAD: Forehead M stripes, cheek eyeliner, cream muzzle/chin ===
        const muzzle = blobMask(nx, ny, nz, 0, -0.34, 0.86, 0.46, 0.05, 0.08);
        hc = mix(cBody, cAcc, muzzle * 0.75);

        // Forehead M (3 crisp stripes)
        const inForehead = nz > 0.42 && ny > 0.18 && ny < 0.86 && Math.abs(nx) < 0.42;
        if (inForehead) {
          const d0 = Math.abs(nx);
          const d1 = Math.abs(nx - (0.17 + (ny - 0.3) * 0.12));
          const d2 = Math.abs(nx + (0.17 + (ny - 0.3) * 0.12));
          const minD = Math.min(d0, d1, d2);
          const mLine = (1 - smoothstep(0.025, 0.055, minD)) * smoothstep(0.18, 0.32, ny) * (1 - smoothstep(0.7, 0.86, ny));
          hc = mix(hc, cSec, mLine * 0.88);
        }
        // Cheek eyeliner stripes
        if (nz > 0.1 && Math.abs(nx) > 0.35 && ny > -0.25 && ny < 0.25) {
          const eLine = Math.sin(ny * 36 - Math.abs(nx) * 6);
          const mask = smoothstep(0.4, 0.88, eLine) * smoothstep(0.35, 0.55, Math.abs(nx));
          hc = mix(hc, cSec, mask * 0.65);
        }

        // === TORSO: Dorsal stripe & mackerel stripes + pale chest/belly ===
        const chest = Math.max(
          blobMask(nx, ny, nz, 0, -0.06, 0.9, 0.48, 0.05, 0.08),
          smoothstep(-0.28, -0.62, ny)
        );
        tc = mix(cBody, cAcc, chest * 0.82);

        const inBack = ny > -0.25 && nz < 0.52;
        if (inBack) {
          const spine = 1 - smoothstep(0.04, 0.12, Math.abs(nx));
          const ribWave = Math.sin(nz * 17 + Math.abs(nx) * 2.2);
          const ribs = smoothstep(0.32, 0.84, ribWave) * smoothstep(-0.25, 0.15, ny);
          const backFade = 1 - smoothstep(0.28, 0.52, nz);
          tc = mix(tc, cSec, Math.max(spine * 0.68, ribs * 0.78) * backFade);
        }
      } else if (palette.pattern === 'calico') {
        // Flush calico patches (Mochi)
        const h1 = blobMask(nx, ny, nz, 0.56, 0.42, 0.36, 0.56, 0.12, 0.05);
        const h2 = blobMask(nx, ny, nz, -0.58, 0.38, 0.3, 0.52, 0.12, 0.05);
        hc = mix(cBody, cSec, h1);
        hc = mix(hc, cAcc, h2 * (1 - h1 * 0.5));

        const t1 = blobMask(nx, ny, nz, 0.38, 0.45, -0.08, 0.62, 0.14, 0.06);
        const t2 = blobMask(nx, ny, nz, -0.42, 0.35, -0.44, 0.58, 0.14, 0.06);
        const t3 = blobMask(nx, ny, nz, -0.35, 0.25, 0.34, 0.44, 0.12, 0.06);
        const t4 = blobMask(nx, ny, nz, 0.3, 0.22, -0.68, 0.48, 0.12, 0.06);
        tc = mix(cBody, cSec, Math.max(t1, t3));
        tc = mix(tc, cAcc, Math.max(t2, t4));
      } else if (palette.pattern === 'tuxedo') {
        // Crisp tuxedo muzzle & bib
        const muzzle = blobMask(nx, ny, nz, 0, -0.34, 0.84, 0.46, 0.03, 0.05);
        hc = mix(cBody, cSec, muzzle);
        const bib = blobMask(nx, ny, nz, 0, 0.05, 0.9, 0.48, 0.03, 0.05);
        const belly = smoothstep(-0.28, -0.55, ny);
        tc = mix(cBody, cSec, Math.max(bib, belly));
      } else if (palette.pattern === 'siamese') {
        // Soft velvety Siamese face mask & gentle saddle shading
        const mask = blobMask(nx, ny, nz, 0, -0.06, 0.9, 0.64, 0.04, 0.18);
        hc = mix(cBody, cSec, mask * 0.92);
        const saddle = blobMask(nx, ny, nz, 0, 0.62, -0.22, 0.72, 0.08, 0.22);
        tc = mix(cBody, cAcc, saddle * 0.45);
      }

      const idx = (py * W + px) * 4;
      hImg.data[idx] = Math.round(hc[0]);
      hImg.data[idx + 1] = Math.round(hc[1]);
      hImg.data[idx + 2] = Math.round(hc[2]);
      hImg.data[idx + 3] = 255;

      tImg.data[idx] = Math.round(tc[0]);
      tImg.data[idx + 1] = Math.round(tc[1]);
      tImg.data[idx + 2] = Math.round(tc[2]);
      tImg.data[idx + 3] = 255;
    }
  }

  hCtx.putImageData(hImg, 0, 0);
  tCtx.putImageData(tImg, 0, 0);

  const headTex = new THREE.CanvasTexture(headCanvas);
  headTex.colorSpace = THREE.SRGBColorSpace;
  headTex.wrapS = THREE.RepeatWrapping;
  headTex.needsUpdate = true;

  const torsoTex = new THREE.CanvasTexture(torsoCanvas);
  torsoTex.colorSpace = THREE.SRGBColorSpace;
  torsoTex.wrapS = THREE.RepeatWrapping;
  torsoTex.needsUpdate = true;

  return { headTex, torsoTex };
}

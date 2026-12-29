import { CatBreedId, CatSettings } from '../types';

import blackUrl from '../assets/sprites/black.png';
import orangeUrl from '../assets/sprites/orange.png';
import calicoUrl from '../assets/sprites/calico.png';
import tuxedoUrl from '../assets/sprites/tuxedo.png';
import siameseUrl from '../assets/sprites/siamese.png';
import khaomaneeUrl from '../assets/sprites/khaomanee.png';
import blueUrl from '../assets/sprites/blue.png';
import sakuraUrl from '../assets/sprites/sakura.png';
import mineCalicoUrl from '../assets/sprites/mine-calico.png';
import mineTabbyUrl from '../assets/sprites/mine-tabby.png';
import mineBlackUrl from '../assets/sprites/mine-black.png';
import mineTortieUrl from '../assets/sprites/mine-tortie.png';

import blackWalkUrl from '../assets/sprites/walk/black.png';
import orangeWalkUrl from '../assets/sprites/walk/orange.png';
import calicoWalkUrl from '../assets/sprites/walk/calico.png';
import tuxedoWalkUrl from '../assets/sprites/walk/tuxedo.png';
import siameseWalkUrl from '../assets/sprites/walk/siamese.png';
import khaomaneeWalkUrl from '../assets/sprites/walk/khaomanee.png';
import blueWalkUrl from '../assets/sprites/walk/blue.png';
import sakuraWalkUrl from '../assets/sprites/walk/sakura.png';
import mineCalicoWalkUrl from '../assets/sprites/walk/mine-calico.png';
import mineTabbyWalkUrl from '../assets/sprites/walk/mine-tabby.png';
import mineBlackWalkUrl from '../assets/sprites/walk/mine-black.png';
import mineTortieWalkUrl from '../assets/sprites/walk/mine-tortie.png';

export const ATLAS_CELL_SIZE = 256;
export const WALK_FRAME_COUNT = 4;

/**
 * 8-cell Soft-Matte Vinyl sprite atlas indices (4 columns x 2 rows):
 * Row 0: 0 = Sit Idle, 1 = Sit Blink, 2 = Walk Stride A (left), 3 = Walk Stride B (left)
 * Row 1: 4 = Click Swat (left), 5 = Scroll Ball, 6 = Shake Upside-Down, 7 = Rest Sleep
 */
export const enum AtlasPose {
  Sit = 0,
  Blink = 1,
  WalkA = 2,
  WalkB = 3,
  Click = 4,
  Scroll = 5,
  Dizzy = 6,
  Sleep = 7
}

export const SPRITE_ATLAS_URLS: Record<Exclude<CatBreedId, 'custom'>, string> = {
  'black': blackUrl,
  'orange': orangeUrl,
  'calico': calicoUrl,
  'tuxedo': tuxedoUrl,
  'siamese': siameseUrl,
  'khaomanee': khaomaneeUrl,
  'blue': blueUrl,
  'sakura': sakuraUrl,
  'mine-calico': mineCalicoUrl,
  'mine-tabby': mineTabbyUrl,
  'mine-black': mineBlackUrl,
  'mine-tortie': mineTortieUrl
};

/**
 * Dedicated 4-frame alternating Soft-Matte Vinyl walk cycle sheets (1024x256, 4x1 cells, facing LEFT):
 * Frame 0 = low wide stride A, 1 = high passing A, 2 = low wide stride B, 3 = high passing B (lifted paw)
 */
export const WALK_ATLAS_URLS: Record<Exclude<CatBreedId, 'custom'>, string> = {
  'black': blackWalkUrl,
  'orange': orangeWalkUrl,
  'calico': calicoWalkUrl,
  'tuxedo': tuxedoWalkUrl,
  'siamese': siameseWalkUrl,
  'khaomanee': khaomaneeWalkUrl,
  'blue': blueWalkUrl,
  'sakura': sakuraWalkUrl,
  'mine-calico': mineCalicoWalkUrl,
  'mine-tabby': mineTabbyWalkUrl,
  'mine-black': mineBlackWalkUrl,
  'mine-tortie': mineTortieWalkUrl
};

const imageCache = new Map<string, HTMLImageElement>();
const loadPromises = new Map<string, Promise<HTMLImageElement>>();

export function preloadAllAtlases(): Promise<HTMLImageElement[]> {
  const urls = [...Object.values(SPRITE_ATLAS_URLS), ...Object.values(WALK_ATLAS_URLS)];
  return Promise.all(urls.map(loadImage));
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  const pending = loadPromises.get(url);
  if (pending) return pending;

  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      imageCache.set(url, img);
      resolve(img);
    };
    img.onerror = (err) => reject(err);
    img.src = url;
  });
  loadPromises.set(url, p);
  return p;
}

function resolveEffectiveBreed(settings: CatSettings): Exclude<CatBreedId, 'custom'> {
  if (settings.breed === 'black' && settings.showCollar) {
    return 'mine-black';
  }
  if (settings.breed === 'mine-black' && !settings.showCollar) {
    return 'black';
  }
  if (settings.breed === 'custom') {
    return 'tuxedo';
  }
  return settings.breed in SPRITE_ATLAS_URLS ? settings.breed : 'black';
}

export function getAtlasUrlForSettings(settings: CatSettings): string {
  return SPRITE_ATLAS_URLS[resolveEffectiveBreed(settings)];
}

export function getWalkAtlasUrlForSettings(settings: CatSettings): string {
  return WALK_ATLAS_URLS[resolveEffectiveBreed(settings)];
}

const customTintCache = new Map<string, { key: string; canvas: HTMLCanvasElement }>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Generates and caches a custom-colored Soft-Matte Vinyl atlas (main 4x2 or walk 4x1) from the tuxedo template,
 * preserving the crisp white sticker border, dark pupils, and soft 3D vinyl shading.
 */
export function getCustomTintedAtlas(
  tuxedoImg: HTMLImageElement,
  bodyHex: string,
  accentHex: string,
  eyeHex: string
): HTMLCanvasElement {
  const w = tuxedoImg.naturalWidth || 1024;
  const h = tuxedoImg.naturalHeight || 512;
  const bucket = `${w}x${h}`;
  const key = `${bucket}|${bodyHex}|${accentHex}|${eyeHex}`;
  const cached = customTintCache.get(bucket);
  if (cached && cached.key === key) {
    return cached.canvas;
  }

  const canvas = cached?.canvas ?? document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(tuxedoImg, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const [br, bg, bb] = hexToRgb(bodyHex);
  const [ar, ag, ab] = hexToRgb(accentHex);
  const [er, eg, eb] = hexToRgb(eyeHex);

  // Detect outer 6px white sticker border via low-alpha boundary proximity so bib/paws tint to accentHex while sticker outline stays pure #FFFFFF
  const isTransparent = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    if (d[i + 3] < 40) isTransparent[p] = 1;
  }

  const nearEdge = new Uint8Array(w * h);
  const R = 9;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      if (isTransparent[idx]) {
        nearEdge[idx] = 1;
        continue;
      }
      // Quick cross check at distance R to distinguish outer sticker rim from interior bib/paws
      if (
        x < R || x >= w - R || y < R || y >= h - R ||
        isTransparent[row + (x - R)] ||
        isTransparent[row + (x + R)] ||
        isTransparent[(y - R) * w + x] ||
        isTransparent[(y + R) * w + x] ||
        isTransparent[(y - 6) * w + (x - 6)] ||
        isTransparent[(y - 6) * w + (x + 6)] ||
        isTransparent[(y + 6) * w + (x - 6)] ||
        isTransparent[(y + 6) * w + (x + 6)]
      ) {
        nearEdge[idx] = 1;
      }
    }
  }

  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const a = d[i + 3];
    if (a < 10) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];

    // Golden eye ring (require g >= r * 0.56 to avoid tinting warm inner ears)
    if (r - b > 38 && g - b > 14 && g > 75 && r > 110 && g >= r * 0.56) {
      const k = Math.min(1.2, (r * 0.4 + g * 0.5 + b * 0.1) / 210);
      d[i] = Math.min(255, Math.round(er * k));
      d[i + 1] = Math.min(255, Math.round(eg * k));
      d[i + 2] = Math.min(255, Math.round(eb * k));
      continue;
    }

    const lum = (r + g + b) / 3;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);

    // Keep outer pure-white sticker border crisp #FFFFFF
    if (nearEdge[p] && lum > 215 && sat < 25) {
      continue;
    }

    // Keep deep dark pupils dark
    if (lum < 24 && sat < 14) {
      continue;
    }

    // Interior white chest bib / muzzle / mittens -> tint with accentHex
    if (lum > 180 && sat < 35) {
      const shade = lum / 248;
      d[i] = Math.min(255, Math.round(ar * shade));
      d[i + 1] = Math.min(255, Math.round(ag * shade));
      d[i + 2] = Math.min(255, Math.round(ab * shade));
      continue;
    }

    // Pink inner ears / nose -> keep warm rosy tint
    if (r - g > 22 && lum < 210) {
      continue;
    }

    // Main charcoal body fur -> tint with bodyHex preserving 3D Soft-Matte Vinyl shading
    const k = Math.max(0.22, Math.min(1.18, 0.48 + ((lum - 24) / 85) * 0.68));
    d[i] = Math.min(255, Math.round(br * k));
    d[i + 1] = Math.min(255, Math.round(bg * k));
    d[i + 2] = Math.min(255, Math.round(bb * k));
  }

  ctx.putImageData(imgData, 0, 0);
  customTintCache.set(bucket, { key, canvas });
  return canvas;
}

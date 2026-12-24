import type {
  AdjustmentData,
  BlendMode,
  CurvePoints,
  GradientStop,
  Point,
  ScreentoneEffect,
} from '../types/document';
import { clamp, hexToRgb, rgbToHsv, hsvToRgb } from './math';

/**
 * Monotonic cubic spline LUT builder (Fritsch-Carlson) returning 256-entry Uint8Array.
 */
export function buildCurveLUT(points: Point[]): Uint8Array {
  const lut = new Uint8Array(256);
  const sorted = [...points].sort((a, b) => a.x - b.x);
  if (sorted.length < 2) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }

  const n = sorted.length;
  const xs = sorted.map((p) => clamp(p.x, 0, 1) * 255);
  const ys = sorted.map((p) => clamp(p.y, 0, 1) * 255);

  const dys: number[] = [];
  const dxs: number[] = [];
  const ms: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = Math.max(1e-4, xs[i + 1] - xs[i]);
    const dy = ys[i + 1] - ys[i];
    dxs.push(dx);
    dys.push(dy);
    ms.push(dy / dx);
  }

  const c1s: number[] = [ms[0]];
  for (let i = 0; i < n - 2; i++) {
    const m = ms[i];
    const mNext = ms[i + 1];
    if (m * mNext <= 0) {
      c1s.push(0);
    } else {
      const dx = dxs[i];
      const dxNext = dxs[i + 1];
      const common = dx + dxNext;
      c1s.push((3 * common) / ((common + dxNext) / m + (common + dx) / mNext));
    }
  }
  c1s.push(ms[n - 2]);

  const c2s: number[] = [];
  const c3s: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const c1 = c1s[i];
    const m = ms[i];
    const invDx = 1 / dxs[i];
    const common = c1 + c1s[i + 1] - m - m;
    c2s.push((m - c1 - common) * invDx);
    c3s.push(common * invDx * invDx);
  }

  let seg = 0;
  for (let x = 0; x < 256; x++) {
    if (x <= xs[0]) {
      lut[x] = clamp(Math.round(ys[0]), 0, 255);
      continue;
    }
    if (x >= xs[n - 1]) {
      lut[x] = clamp(Math.round(ys[n - 1]), 0, 255);
      continue;
    }
    while (seg < n - 2 && x > xs[seg + 1]) seg++;
    const diff = x - xs[seg];
    const val = ys[seg] + c1s[seg] * diff + c2s[seg] * diff * diff + c3s[seg] * diff * diff * diff;
    lut[x] = clamp(Math.round(val), 0, 255);
  }
  return lut;
}

export function computeHistogram(canvas: HTMLCanvasElement): {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  l: Uint32Array;
} {
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const l = new Uint32Array(256);

  const ctx = canvas.getContext('2d');
  if (!ctx) return { r, g, b, l };

  const sw = Math.min(256, canvas.width);
  const sh = Math.min(256, canvas.height);
  const tmp = document.createElement('canvas');
  tmp.width = sw;
  tmp.height = sh;
  const tctx = tmp.getContext('2d');
  if (!tctx) return { r, g, b, l };
  tctx.drawImage(canvas, 0, 0, sw, sh);
  const data = tctx.getImageData(0, 0, sw, sh).data;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    r[rv]++;
    g[gv]++;
    b[bv]++;
    const lum = clamp(Math.round(0.299 * rv + 0.587 * gv + 0.114 * bv), 0, 255);
    l[lum]++;
  }
  return { r, g, b, l };
}

function buildGradientLUT(stops: GradientStop[]): Uint8ClampedArray {
  const sorted = [...stops].sort((a, b) => a.offset - b.offset);
  const lut = new Uint8ClampedArray(256 * 3);
  if (sorted.length === 0) return lut;
  const rgbs = sorted.map((s) => ({ offset: clamp(s.offset, 0, 1), rgb: hexToRgb(s.color) }));
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let a = rgbs[0];
    let b = rgbs[rgbs.length - 1];
    for (let j = 0; j < rgbs.length - 1; j++) {
      if (t >= rgbs[j].offset && t <= rgbs[j + 1].offset) {
        a = rgbs[j];
        b = rgbs[j + 1];
        break;
      }
    }
    const span = Math.max(1e-5, b.offset - a.offset);
    const local = clamp((t - a.offset) / span, 0, 1);
    lut[i * 3] = Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * local);
    lut[i * 3 + 1] = Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * local);
    lut[i * 3 + 2] = Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * local);
  }
  return lut;
}

export function applyAdjustmentToImageData(img: ImageData, adj: AdjustmentData): void {
  const d = img.data;
  const len = d.length;

  switch (adj.kind) {
    case 'curves': {
      const c: CurvePoints = adj.curves ?? {
        master: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        r: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        g: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        b: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
      };
      const lm = buildCurveLUT(c.master);
      const lr = buildCurveLUT(c.r);
      const lg = buildCurveLUT(c.g);
      const lb = buildCurveLUT(c.b);
      for (let i = 0; i < len; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = lm[lr[d[i]]];
        d[i + 1] = lm[lg[d[i + 1]]];
        d[i + 2] = lm[lb[d[i + 2]]];
      }
      break;
    }
    case 'hsl': {
      const hShift = adj.hsl?.hue ?? 0;
      const sShift = (adj.hsl?.saturation ?? 0) / 100;
      const lShift = (adj.hsl?.lightness ?? 0) / 100;
      for (let i = 0; i < len; i += 4) {
        if (d[i + 3] === 0) continue;
        let [h, s, v] = rgbToHsv(d[i], d[i + 1], d[i + 2]);
        h = (h + hShift + 360) % 360;
        s = clamp(s + sShift, 0, 1);
        v = clamp(v + lShift, 0, 1);
        const [nr, ng, nb] = hsvToRgb(h, s, v);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      }
      break;
    }
    case 'levels': {
      const black = adj.levels?.black ?? 0;
      const white = Math.max(black + 1, adj.levels?.white ?? 255);
      const gamma = Math.max(0.1, adj.levels?.gamma ?? 1);
      const outB = adj.levels?.outBlack ?? 0;
      const outW = adj.levels?.outWhite ?? 255;
      const lut = new Uint8Array(256);
      const invG = 1 / gamma;
      for (let v = 0; v < 256; v++) {
        const norm = clamp((v - black) / (white - black), 0, 1);
        const gVal = Math.pow(norm, invG);
        lut[v] = clamp(Math.round(outB + gVal * (outW - outB)), 0, 255);
      }
      for (let i = 0; i < len; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = lut[d[i]];
        d[i + 1] = lut[d[i + 1]];
        d[i + 2] = lut[d[i + 2]];
      }
      break;
    }
    case 'brightness-contrast': {
      const br = ((adj.brightnessContrast?.brightness ?? 0) / 100) * 128;
      const co = (adj.brightnessContrast?.contrast ?? 0) * 2.55;
      const factor = (259 * (co + 255)) / (255 * (259 - co));
      for (let i = 0; i < len; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = clamp(Math.round(factor * (d[i] + br - 128) + 128), 0, 255);
        d[i + 1] = clamp(Math.round(factor * (d[i + 1] + br - 128) + 128), 0, 255);
        d[i + 2] = clamp(Math.round(factor * (d[i + 2] + br - 128) + 128), 0, 255);
      }
      break;
    }
    case 'color-balance': {
      const sh = adj.colorBalance?.shadows ?? [0, 0, 0];
      const mi = adj.colorBalance?.midtones ?? [0, 0, 0];
      const hi = adj.colorBalance?.highlights ?? [0, 0, 0];
      for (let i = 0; i < len; i += 4) {
        if (d[i + 3] === 0) continue;
        const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
        const ws = Math.max(0, 1 - lum * 2);
        const wh = Math.max(0, lum * 2 - 1);
        const wm = 1 - Math.abs(lum - 0.5) * 2;
        d[i] = clamp(Math.round(d[i] + ws * sh[0] + wm * mi[0] + wh * hi[0]), 0, 255);
        d[i + 1] = clamp(Math.round(d[i + 1] + ws * sh[1] + wm * mi[1] + wh * hi[1]), 0, 255);
        d[i + 2] = clamp(Math.round(d[i + 2] + ws * sh[2] + wm * mi[2] + wh * hi[2]), 0, 255);
      }
      break;
    }
    case 'gradient-map': {
      const stops = adj.gradientMap?.stops ?? [
        { offset: 0, color: '#0f172a' },
        { offset: 1, color: '#fef08a' },
      ];
      const lut = buildGradientLUT(stops);
      for (let i = 0; i < len; i += 4) {
        if (d[i + 3] === 0) continue;
        const lum = clamp(Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]), 0, 255);
        d[i] = lut[lum * 3];
        d[i + 1] = lut[lum * 3 + 1];
        d[i + 2] = lut[lum * 3 + 2];
      }
      break;
    }
    case 'posterize': {
      const lv = Math.max(2, Math.round(adj.posterize?.levels ?? 5));
      const step = 255 / (lv - 1);
      for (let i = 0; i < len; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = Math.round(Math.round(d[i] / step) * step);
        d[i + 1] = Math.round(Math.round(d[i + 1] / step) * step);
        d[i + 2] = Math.round(Math.round(d[i + 2] / step) * step);
      }
      break;
    }
    case 'invert': {
      for (let i = 0; i < len; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = 255 - d[i];
        d[i + 1] = 255 - d[i + 1];
        d[i + 2] = 255 - d[i + 2];
      }
      break;
    }
  }
}

export function applyGaussianBlur(canvas: HTMLCanvasElement, radius: number): void {
  const r = Math.max(0, Math.round(radius));
  if (r <= 0) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const cctx = copy.getContext('2d');
  if (!cctx) return;
  cctx.drawImage(canvas, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.filter = `blur(${r}px)`;
  ctx.drawImage(copy, 0, 0);
  ctx.restore();
}

export function applySharpen(canvas: HTMLCanvasElement, amount: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const src = ctx.getImageData(0, 0, w, h);
  const dst = ctx.createImageData(w, h);
  const s = src.data;
  const d = dst.data;
  const a = clamp(amount, 0, 3);
  const center = 1 + 4 * a;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        d[idx] = s[idx];
        d[idx + 1] = s[idx + 1];
        d[idx + 2] = s[idx + 2];
        d[idx + 3] = s[idx + 3];
        continue;
      }
      for (let c = 0; c < 3; c++) {
        const val =
          s[idx + c] * center -
          a *
            (s[idx - 4 + c] +
              s[idx + 4 + c] +
              s[idx - w * 4 + c] +
              s[idx + w * 4 + c]);
        d[idx + c] = clamp(Math.round(val), 0, 255);
      }
      d[idx + 3] = s[idx + 3];
    }
  }
  ctx.putImageData(dst, 0, 0);
}

export function applyChromaticAberration(canvas: HTMLCanvasElement, offsetPx: number): void {
  const off = Math.round(offsetPx);
  if (off === 0) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const src = ctx.getImageData(0, 0, w, h);
  const dst = ctx.createImageData(w, h);
  const s = src.data;
  const d = dst.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const rx = clamp(x + off, 0, w - 1);
      const bx = clamp(x - off, 0, w - 1);
      d[idx] = s[(y * w + rx) * 4];
      d[idx + 1] = s[idx + 1];
      d[idx + 2] = s[(y * w + bx) * 4 + 2];
      d[idx + 3] = s[idx + 3];
    }
  }
  ctx.putImageData(dst, 0, 0);
}

/**
 * Clip Studio-style "Convert brightness to opacity" lineart extraction.
 */
export function applyLineExtraction(canvas: HTMLCanvasElement, threshold = 220): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const alphaNorm = clamp((threshold - lum) / Math.max(1, threshold), 0, 1);
    d[i] = 12;
    d[i + 1] = 14;
    d[i + 2] = 18;
    d[i + 3] = Math.round(alphaNorm * d[i + 3]);
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Applies manga screentone (dot/line/cross/noise) based on srcCanvas luminance & alpha.
 */
export function applyScreentoneEffect(
  srcCanvas: HTMLCanvasElement,
  dstCanvas: HTMLCanvasElement,
  effect: ScreentoneEffect
): void {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCanvas.width = w;
  dstCanvas.height = h;
  const sctx = srcCanvas.getContext('2d');
  const dctx = dstCanvas.getContext('2d');
  if (!sctx || !dctx) return;

  const src = sctx.getImageData(0, 0, w, h);
  const dst = dctx.createImageData(w, h);
  const s = src.data;
  const d = dst.data;

  const [cr, cg, cb] = hexToRgb(effect.color);
  const cell = clamp(Math.round(320 / Math.max(8, effect.frequency)), 3, 28);
  const rad = (effect.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const contrast = clamp(effect.contrast, 0.2, 3);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = s[idx + 3];
      if (a < 6) continue;
      const lum = (0.299 * s[idx] + 0.587 * s[idx + 1] + 0.114 * s[idx + 2]) / 255;
      const darkness = clamp((1 - lum * 0.85) * (a / 255) * contrast, 0, 1);

      let on = false;
      const rx = x * cos - y * sin;
      const ry = x * sin + y * cos;

      if (effect.pattern === 'dot') {
        const fx = ((rx % cell) + cell) % cell - cell / 2;
        const fy = ((ry % cell) + cell) % cell - cell / 2;
        const r = Math.sqrt(fx * fx + fy * fy) / (cell * 0.65);
        on = r < Math.sqrt(darkness);
      } else if (effect.pattern === 'line') {
        const fy = Math.abs((((ry % cell) + cell) % cell) - cell / 2) / (cell / 2);
        on = fy < darkness;
      } else if (effect.pattern === 'cross') {
        const fx = Math.abs((((rx % cell) + cell) % cell) - cell / 2) / (cell / 2);
        const fy = Math.abs((((ry % cell) + cell) % cell) - cell / 2) / (cell / 2);
        on = Math.min(fx, fy) < darkness * 0.72;
      } else {
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const n = hash - Math.floor(hash);
        on = n < darkness;
      }

      if (on) {
        d[idx] = cr;
        d[idx + 1] = cg;
        d[idx + 2] = cb;
        d[idx + 3] = 255;
      }
    }
  }
  dctx.putImageData(dst, 0, 0);
}

/**
 * CMYK soft-proof approximation (slightly desaturates extreme RGB neon gamut & deepens ink shadow).
 */
export function applyCMYKSoftProof(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255;
    const g = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const k = 1 - Math.max(r, g, b);
    if (k >= 0.999) {
      d[i] = 22;
      d[i + 1] = 22;
      d[i + 2] = 26;
      continue;
    }
    const c = clamp((1 - r - k) / (1 - k), 0, 1) * 0.92;
    const m = clamp((1 - g - k) / (1 - k), 0, 1) * 0.9;
    const y = clamp((1 - b - k) / (1 - k), 0, 1) * 0.92;
    const pk = clamp(k * 0.96 + 0.02, 0, 1);
    d[i] = clamp(Math.round((1 - c) * (1 - pk) * 255), 0, 255);
    d[i + 1] = clamp(Math.round((1 - m) * (1 - pk) * 255), 0, 255);
    d[i + 2] = clamp(Math.round((1 - y) * (1 - pk) * 255), 0, 255);
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Pixel-blended extended blend modes beyond Canvas2D's 17 native modes.
 */
export function compositeCustomBlendMode(
  dstCtx: CanvasRenderingContext2D,
  srcCanvas: HTMLCanvasElement,
  mode: BlendMode,
  opacity: number
): void {
  const w = dstCtx.canvas.width;
  const h = dstCtx.canvas.height;
  const dstImg = dstCtx.getImageData(0, 0, w, h);
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) return;
  const srcImg = sctx.getImageData(0, 0, w, h);
  const dd = dstImg.data;
  const sd = srcImg.data;
  const op = clamp(opacity, 0, 1);

  for (let i = 0; i < dd.length; i += 4) {
    const sa = (sd[i + 3] / 255) * op;
    if (sa <= 0.002) continue;
    const da = dd[i + 3] / 255;

    for (let c = 0; c < 3; c++) {
      const s = sd[i + c] / 255;
      const b = dd[i + c] / 255;
      let out = s;
      switch (mode) {
        case 'linear-burn':
          out = clamp(b + s - 1, 0, 1);
          break;
        case 'linear-light':
          out = clamp(b + 2 * s - 1, 0, 1);
          break;
        case 'pin-light':
          out = s < 0.5 ? Math.min(b, 2 * s) : Math.max(b, 2 * s - 1);
          break;
        case 'subtract':
          out = clamp(b - s, 0, 1);
          break;
        case 'divide':
          out = s <= 0.004 ? 1 : clamp(b / s, 0, 1);
          break;
      }
      const blended = da > 0 ? b * (1 - sa) + out * sa : s;
      dd[i + c] = clamp(Math.round(blended * 255), 0, 255);
    }
    dd[i + 3] = clamp(Math.round((sa + da * (1 - sa)) * 255), 0, 255);
  }
  dstCtx.putImageData(dstImg, 0, 0);
}

export function applyMosaic(canvas: HTMLCanvasElement, blockSize = 12): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = clamp(Math.round(blockSize), 2, 64);
  const src = ctx.getImageData(0, 0, w, h);
  const d = src.data;
  for (let by = 0; by < h; by += size) {
    for (let bx = 0; bx < w; bx += size) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;
      const maxX = Math.min(w, bx + size);
      const maxY = Math.min(h, by + size);
      for (let y = by; y < maxY; y++) {
        for (let x = bx; x < maxX; x++) {
          const i = (y * w + x) * 4;
          r += d[i];
          g += d[i + 1];
          b += d[i + 2];
          a += d[i + 3];
          count++;
        }
      }
      if (count === 0) continue;
      const ar = Math.round(r / count);
      const ag = Math.round(g / count);
      const ab = Math.round(b / count);
      const aa = Math.round(a / count);
      for (let y = by; y < maxY; y++) {
        for (let x = bx; x < maxX; x++) {
          const i = (y * w + x) * 4;
          d[i] = ar;
          d[i + 1] = ag;
          d[i + 2] = ab;
          d[i + 3] = aa;
        }
      }
    }
  }
  ctx.putImageData(src, 0, 0);
}

export function applyHalftone(canvas: HTMLCanvasElement, dotSize = 8, angleDeg = 45): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const cell = clamp(Math.round(dotSize), 3, 24);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const src = ctx.getImageData(0, 0, w, h);
  const s = src.data;
  const out = ctx.createImageData(w, h);
  const d = out.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = s[i + 3];
      if (a < 8) continue;
      const lum = (0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2]) / 255;
      const rx = x * cos - y * sin;
      const ry = x * sin + y * cos;
      const fx = ((rx % cell) + cell) % cell - cell / 2;
      const fy = ((ry % cell) + cell) % cell - cell / 2;
      const dist = Math.hypot(fx, fy) / (cell * 0.62);
      const radius = Math.sqrt(clamp(1 - lum, 0, 1));
      if (dist <= radius) {
        d[i] = 17;
        d[i + 1] = 19;
        d[i + 2] = 24;
        d[i + 3] = a;
      } else {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = a;
      }
    }
  }
  ctx.putImageData(out, 0, 0);
}

export function applyFilmNoise(canvas: HTMLCanvasElement, amount = 24, monochrome = true): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const amp = clamp(amount, 1, 100) * 1.4;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 4) continue;
    if (monochrome) {
      const n = (Math.random() - 0.5) * amp;
      d[i] = clamp(Math.round(d[i] + n), 0, 255);
      d[i + 1] = clamp(Math.round(d[i + 1] + n), 0, 255);
      d[i + 2] = clamp(Math.round(d[i + 2] + n), 0, 255);
    } else {
      d[i] = clamp(Math.round(d[i] + (Math.random() - 0.5) * amp), 0, 255);
      d[i + 1] = clamp(Math.round(d[i + 1] + (Math.random() - 0.5) * amp), 0, 255);
      d[i + 2] = clamp(Math.round(d[i + 2] + (Math.random() - 0.5) * amp), 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function applyVignette(canvas: HTMLCanvasElement, strength = 0.55, softness = 0.65): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const cx = w / 2;
  const cy = h / 2;
  const maxR = Math.hypot(cx, cy);
  const innerR = maxR * clamp(1 - softness, 0.05, 0.85);
  const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, maxR);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(0,0,0,${clamp(strength, 0, 1)})`);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function applyEdgeDetect(canvas: HTMLCanvasElement, strength = 1.4, invert = true): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const src = ctx.getImageData(0, 0, w, h);
  const s = src.data;
  const out = ctx.createImageData(w, h);
  const d = out.data;

  const lumAt = (x: number, y: number): number => {
    const cx = clamp(x, 0, w - 1);
    const cy = clamp(y, 0, h - 1);
    const idx = (cy * w + cx) * 4;
    if (s[idx + 3] < 8) return 255;
    return 0.299 * s[idx] + 0.587 * s[idx + 1] + 0.114 * s[idx + 2];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const gx =
        -lumAt(x - 1, y - 1) - 2 * lumAt(x - 1, y) - lumAt(x - 1, y + 1) +
        lumAt(x + 1, y - 1) + 2 * lumAt(x + 1, y) + lumAt(x + 1, y + 1);
      const gy =
        -lumAt(x - 1, y - 1) - 2 * lumAt(x, y - 1) - lumAt(x + 1, y - 1) +
        lumAt(x - 1, y + 1) + 2 * lumAt(x, y + 1) + lumAt(x + 1, y + 1);
      const mag = clamp(Math.round(Math.hypot(gx, gy) * strength * 0.45), 0, 255);
      const v = invert ? 255 - mag : mag;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = s[idx + 3];
    }
  }
  ctx.putImageData(out, 0, 0);
}

export function applyMotionBlur(canvas: HTMLCanvasElement, distance = 12, angleDeg = 0): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dist = clamp(Math.round(distance), 1, 40);
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  tmp.getContext('2d')?.drawImage(canvas, 0, 0);

  const samples = Math.min(21, Math.max(5, Math.round(dist * 0.9) * 2 + 1));
  const half = (samples - 1) / 2;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = 1 / samples;
  for (let i = 0; i < samples; i++) {
    const t = ((i - half) / Math.max(1, half)) * dist;
    ctx.drawImage(tmp, dx * t, dy * t);
  }
  ctx.restore();
}

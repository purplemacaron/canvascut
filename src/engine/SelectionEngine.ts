import type { Point, Rect } from '../types/document';
import { clamp } from './math';

export class SelectionEngine {
  maskCanvas: HTMLCanvasElement;
  active = false;
  bounds: Rect | null = null;
  // Simplified path outline for smooth marching-ants rendering
  outlinePath: Path2D | null = null;
  outlinePoints: Point[] = [];
  private width = 1600;
  private height = 1200;

  constructor(width = 1600, height = 1200) {
    this.maskCanvas = document.createElement('canvas');
    this.resize(width, height);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.maskCanvas.width = width;
    this.maskCanvas.height = height;
    this.clear();
  }

  clear(): void {
    const ctx = this.maskCanvas.getContext('2d');
    ctx?.clearRect(0, 0, this.width, this.height);
    this.active = false;
    this.bounds = null;
    this.outlinePath = null;
    this.outlinePoints = [];
  }

  selectAll(): void {
    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.width, this.height);
    this.active = true;
    this.bounds = { x: 0, y: 0, width: this.width, height: this.height };
    const p = new Path2D();
    p.rect(0, 0, this.width, this.height);
    this.outlinePath = p;
    this.outlinePoints = [];
  }

  selectRect(x: number, y: number, w: number, h: number): void {
    const rx = Math.round(Math.min(x, x + w));
    const ry = Math.round(Math.min(y, y + h));
    const rw = Math.round(Math.abs(w));
    const rh = Math.round(Math.abs(h));
    if (rw < 2 || rh < 2) {
      this.clear();
      return;
    }
    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rx, ry, rw, rh);
    this.active = true;
    this.bounds = { x: rx, y: ry, width: rw, height: rh };
    const p = new Path2D();
    p.rect(rx, ry, rw, rh);
    this.outlinePath = p;
  }

  selectEllipse(x: number, y: number, w: number, h: number): void {
    const rx = Math.min(x, x + w);
    const ry = Math.min(y, y + h);
    const rw = Math.abs(w);
    const rh = Math.abs(h);
    if (rw < 2 || rh < 2) {
      this.clear();
      return;
    }
    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = '#ffffff';
    const p = new Path2D();
    p.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
    ctx.fill(p);
    this.active = true;
    this.bounds = { x: rx, y: ry, width: rw, height: rh };
    this.outlinePath = p;
  }

  selectLasso(points: Point[]): void {
    if (points.length < 3) {
      this.clear();
      return;
    }
    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);
    const p = new Path2D();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    p.moveTo(points[0].x, points[0].y);
    for (const pt of points) {
      p.lineTo(pt.x, pt.y);
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
    p.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill(p);
    this.active = true;
    this.bounds = { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
    this.outlinePath = p;
    this.outlinePoints = points;
  }

  invert(): void {
    if (!this.active) {
      this.selectAll();
      return;
    }
    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, this.width, this.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = 255 - d[i + 3];
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = a;
    }
    ctx.putImageData(img, 0, 0);
    this.bounds = { x: 0, y: 0, width: this.width, height: this.height };
    this.outlinePath = null;
  }

  magicWandSelect(sampleCanvas: HTMLCanvasElement, startX: number, startY: number, tolerance = 28): void {
    const sx = clamp(Math.floor(startX), 0, sampleCanvas.width - 1);
    const sy = clamp(Math.floor(startY), 0, sampleCanvas.height - 1);
    const sctx = sampleCanvas.getContext('2d');
    const mctx = this.maskCanvas.getContext('2d');
    if (!sctx || !mctx) return;

    const w = sampleCanvas.width;
    const h = sampleCanvas.height;
    const src = sctx.getImageData(0, 0, w, h).data;
    const mask = mctx.createImageData(w, h);
    const md = mask.data;
    const visited = new Uint8Array(w * h);

    const si = (sy * w + sx) * 4;
    const tr = src[si];
    const tg = src[si + 1];
    const tb = src[si + 2];
    const ta = src[si + 3];
    const tolSq = tolerance * tolerance * 4;

    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;
    queue[tail++] = sy * w + sx;
    visited[sy * w + sx] = 1;

    let minX = sx;
    let maxX = sx;
    let minY = sy;
    let maxY = sy;

    while (head < tail) {
      const pos = queue[head++];
      const x = pos % w;
      const y = (pos / w) | 0;
      const idx = pos * 4;
      md[idx] = 255;
      md[idx + 1] = 255;
      md[idx + 2] = 255;
      md[idx + 3] = 255;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const neighbors = [
        x > 0 ? pos - 1 : -1,
        x < w - 1 ? pos + 1 : -1,
        y > 0 ? pos - w : -1,
        y < h - 1 ? pos + w : -1,
      ];
      for (const n of neighbors) {
        if (n < 0 || visited[n]) continue;
        const ni = n * 4;
        const dr = src[ni] - tr;
        const dg = src[ni + 1] - tg;
        const db = src[ni + 2] - tb;
        const da = src[ni + 3] - ta;
        if (dr * dr + dg * dg + db * db + da * da <= tolSq) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    mctx.putImageData(mask, 0, 0);
    this.active = tail > 0;
    this.bounds = { x: minX, y: minY, width: Math.max(1, maxX - minX + 1), height: Math.max(1, maxY - minY + 1) };
    const p = new Path2D();
    p.rect(minX, minY, this.bounds.width, this.bounds.height);
    this.outlinePath = p;
  }

  /**
   * Clip Studio-style Paint Bucket with Reference All Layers + area expansion to kill white halos.
   */
  floodFill(
    targetCanvas: HTMLCanvasElement,
    sampleCanvas: HTMLCanvasElement,
    startX: number,
    startY: number,
    fillRgba: [number, number, number, number],
    tolerance = 28,
    expandPx = 1
  ): boolean {
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    const sx = clamp(Math.floor(startX), 0, w - 1);
    const sy = clamp(Math.floor(startY), 0, h - 1);

    const sctx = sampleCanvas.getContext('2d');
    const tctx = targetCanvas.getContext('2d');
    if (!sctx || !tctx) return false;

    const sdata = sctx.getImageData(0, 0, w, h).data;
    const timg = tctx.getImageData(0, 0, w, h);
    const td = timg.data;

    const si = (sy * w + sx) * 4;
    const tr = sdata[si];
    const tg = sdata[si + 1];
    const tb = sdata[si + 2];
    const ta = sdata[si + 3];
    const tolSq = tolerance * tolerance * 4;

    const filled = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;
    queue[tail++] = sy * w + sx;
    filled[sy * w + sx] = 1;

    let minX = sx;
    let maxX = sx;
    let minY = sy;
    let maxY = sy;

    while (head < tail) {
      const pos = queue[head++];
      const x = pos % w;
      const y = (pos / w) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const neighbors = [
        x > 0 ? pos - 1 : -1,
        x < w - 1 ? pos + 1 : -1,
        y > 0 ? pos - w : -1,
        y < h - 1 ? pos + w : -1,
      ];
      for (const n of neighbors) {
        if (n < 0 || filled[n]) continue;
        const ni = n * 4;
        const dr = sdata[ni] - tr;
        const dg = sdata[ni + 1] - tg;
        const db = sdata[ni + 2] - tb;
        const da = sdata[ni + 3] - ta;
        if (dr * dr + dg * dg + db * db + da * da <= tolSq) {
          filled[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    if (tail === 0) return false;

    // Optional anti-alias halo expansion
    let mask = filled;
    if (expandPx > 0) {
      const exp = Math.min(4, Math.round(expandPx));
      const next = new Uint8Array(filled);
      for (let y = Math.max(0, minY - exp); y <= Math.min(h - 1, maxY + exp); y++) {
        for (let x = Math.max(0, minX - exp); x <= Math.min(w - 1, maxX + exp); x++) {
          const p = y * w + x;
          if (filled[p]) continue;
          let touch = false;
          for (let dy = -exp; dy <= exp && !touch; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= h) continue;
            for (let dx = -exp; dx <= exp; dx++) {
              const nx = x + dx;
              if (nx < 0 || nx >= w) continue;
              if (filled[ny * w + nx]) {
                touch = true;
                break;
              }
            }
          }
          if (touch) next[p] = 1;
        }
      }
      mask = next;
    }

    const selData = this.active
      ? this.maskCanvas.getContext('2d')?.getImageData(0, 0, w, h).data ?? null
      : null;

    const [fr, fg, fb, fa] = fillRgba;
    const fAlpha = fa / 255;
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue;
      const idx = i * 4;
      if (selData && selData[idx + 3] < 12) continue;
      const da = td[idx + 3] / 255;
      const outA = fAlpha + da * (1 - fAlpha);
      if (outA <= 0) continue;
      td[idx] = Math.round((fr * fAlpha + td[idx] * da * (1 - fAlpha)) / outA);
      td[idx + 1] = Math.round((fg * fAlpha + td[idx + 1] * da * (1 - fAlpha)) / outA);
      td[idx + 2] = Math.round((fb * fAlpha + td[idx + 2] * da * (1 - fAlpha)) / outA);
      td[idx + 3] = Math.round(outA * 255);
    }

    tctx.putImageData(timg, 0, 0);
    return true;
  }
}

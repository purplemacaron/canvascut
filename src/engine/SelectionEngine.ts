import type { Point, Rect } from '../types/document';
import type { GradientColorMode, GradientKind } from '../types/tools';
import { clamp, hexToRgb } from './math';

export class SelectionEngine {
  maskCanvas: HTMLCanvasElement;
  private tempCanvas: HTMLCanvasElement;
  active = false;
  bounds: Rect | null = null;
  // Simplified path outline for smooth marching-ants rendering
  outlinePath: Path2D | null = null;
  outlinePoints: Point[] = [];
  private width = 1600;
  private height = 1200;

  constructor(width = 1600, height = 1200) {
    this.maskCanvas = document.createElement('canvas');
    this.tempCanvas = document.createElement('canvas');
    this.resize(width, height);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.maskCanvas.width = width;
    this.maskCanvas.height = height;
    this.tempCanvas.width = width;
    this.tempCanvas.height = height;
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

  private finalizeMask(antiAlias: boolean, feather: number): void {
    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) return;

    if (!antiAlias && feather <= 0) {
      const img = ctx.getImageData(0, 0, this.width, this.height);
      const d = img.data;
      for (let i = 3; i < d.length; i += 4) {
        d[i] = d[i] >= 128 ? 255 : 0;
      }
      ctx.putImageData(img, 0, 0);
      return;
    }

    if (feather > 0) {
      if (this.tempCanvas.width !== this.width || this.tempCanvas.height !== this.height) {
        this.tempCanvas.width = this.width;
        this.tempCanvas.height = this.height;
      }
      const tctx = this.tempCanvas.getContext('2d');
      if (tctx) {
        tctx.save();
        tctx.clearRect(0, 0, this.width, this.height);
        tctx.filter = `blur(${Math.min(32, feather)}px)`;
        tctx.drawImage(this.maskCanvas, 0, 0);
        tctx.restore();
        ctx.clearRect(0, 0, this.width, this.height);
        ctx.drawImage(this.tempCanvas, 0, 0);
      }
    }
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

  selectRect(x: number, y: number, w: number, h: number, antiAlias = true, feather = 0): void {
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
    this.finalizeMask(antiAlias, feather);
    this.active = true;
    this.bounds = { x: rx, y: ry, width: rw, height: rh };
    const p = new Path2D();
    p.rect(rx, ry, rw, rh);
    this.outlinePath = p;
  }

  selectEllipse(x: number, y: number, w: number, h: number, antiAlias = true, feather = 0): void {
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
    this.finalizeMask(antiAlias, feather);
    this.active = true;
    this.bounds = { x: rx, y: ry, width: rw, height: rh };
    this.outlinePath = p;
  }

  selectLasso(points: Point[], antiAlias = true, feather = 0): void {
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
    this.finalizeMask(antiAlias, feather);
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

  magicWandSelect(
    sampleCanvas: HTMLCanvasElement,
    startX: number,
    startY: number,
    tolerance = 28,
    antiAlias = true,
    feather = 0
  ): void {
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
    if (antiAlias || feather > 0) {
      this.finalizeMask(antiAlias, feather > 0 ? feather : 0.6);
    }
    this.active = tail > 0;
    this.bounds = { x: minX, y: minY, width: Math.max(1, maxX - minX + 1), height: Math.max(1, maxY - minY + 1) };
    const p = new Path2D();
    p.rect(minX, minY, this.bounds.width, this.bounds.height);
    this.outlinePath = p;
  }

  /**
   * Fast O(W*H) separable 1D binary dilation (horizontal then vertical) independent of radius.
   */
  private dilateBinarySeparable(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
    const horiz = new Uint8Array(w * h);
    const out = new Uint8Array(w * h);

    // Horizontal sliding sum
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let count = 0;
      const initEnd = Math.min(w - 1, radius);
      for (let x = 0; x <= initEnd; x++) count += src[row + x];
      for (let x = 0; x < w; x++) {
        if (count > 0) horiz[row + x] = 1;
        const rem = x - radius;
        const add = x + radius + 1;
        if (rem >= 0) count -= src[row + rem];
        if (add < w) count += src[row + add];
      }
    }

    // Vertical sliding sum
    for (let x = 0; x < w; x++) {
      let count = 0;
      const initEnd = Math.min(h - 1, radius);
      for (let y = 0; y <= initEnd; y++) count += horiz[y * w + x];
      for (let y = 0; y < h; y++) {
        if (count > 0) out[y * w + x] = 1;
        const rem = y - radius;
        const add = y + radius + 1;
        if (rem >= 0) count -= horiz[rem * w + x];
        if (add < h) count += horiz[add * w + x];
      }
    }

    return out;
  }

  /**
   * Clip Studio-style Paint Bucket with Reference All Layers, O(W*H) Gap Closing,
   * area expansion, and perimeter anti-aliasing.
   */
  floodFill(
    targetCanvas: HTMLCanvasElement,
    sampleCanvas: HTMLCanvasElement,
    startX: number,
    startY: number,
    fillRgba: [number, number, number, number],
    tolerance = 28,
    expandPx = 1,
    antiAlias = true,
    closeGapPx = 0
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

    const totalPx = w * h;
    let wall: Uint8Array | null = null;
    let barrier: Uint8Array | null = null;
    const gapR = Math.min(5, Math.max(0, Math.round(closeGapPx)));

    if (gapR > 0) {
      wall = new Uint8Array(totalPx);
      for (let i = 0; i < totalPx; i++) {
        const ni = i * 4;
        const dr = sdata[ni] - tr;
        const dg = sdata[ni + 1] - tg;
        const db = sdata[ni + 2] - tb;
        const da = sdata[ni + 3] - ta;
        if (dr * dr + dg * dg + db * db + da * da > tolSq) {
          wall[i] = 1;
        }
      }
      const dilated = this.dilateBinarySeparable(wall, w, h, gapR);
      // Fallback to raw wall only if user clicked right on a closed-off boundary pixel
      barrier = dilated[sy * w + sx] === 1 ? wall : dilated;
    }

    const filled = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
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
        if (barrier) {
          if (barrier[n] === 0) {
            filled[n] = 1;
            queue[tail++] = n;
          }
        } else {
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
    }

    if (tail === 0) return false;

    // Expand filled region back into open pixels after gap closing
    let mask: Uint8Array = filled;
    if (gapR > 0 && wall && barrier !== wall) {
      const back = this.dilateBinarySeparable(filled, w, h, gapR);
      for (let i = 0; i < totalPx; i++) {
        if (back[i] && wall[i] === 0) {
          back[i] = 1;
        } else {
          back[i] = filled[i];
        }
      }
      mask = back;
      minX = Math.max(0, minX - gapR);
      minY = Math.max(0, minY - gapR);
      maxX = Math.min(w - 1, maxX + gapR);
      maxY = Math.min(h - 1, maxY + gapR);
    }

    // Optional halo expansion using fast separable dilation
    if (expandPx > 0) {
      const exp = Math.min(4, Math.round(expandPx));
      mask = this.dilateBinarySeparable(mask, w, h, exp);
      minX = Math.max(0, minX - exp);
      minY = Math.max(0, minY - exp);
      maxX = Math.min(w - 1, maxX + exp);
      maxY = Math.min(h - 1, maxY + exp);
    }

    const selData = this.active
      ? this.maskCanvas.getContext('2d')?.getImageData(0, 0, w, h).data ?? null
      : null;

    const [fr, fg, fb, fa] = fillRgba;
    const fAlpha = fa / 255;

    for (let y = minY; y <= maxY; y++) {
      const row = y * w;
      for (let x = minX; x <= maxX; x++) {
        const i = row + x;
        if (!mask[i]) continue;
        const idx = i * 4;
        if (selData && selData[idx + 3] < 12) continue;

        let localAlpha = fAlpha;
        if (antiAlias) {
          const isEdge =
            (x > 0 && !mask[i - 1]) ||
            (x < w - 1 && !mask[i + 1]) ||
            (y > 0 && !mask[i - w]) ||
            (y < h - 1 && !mask[i + w]);
          if (isEdge) {
            let hit = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const ny = y + dy;
              if (ny < 0 || ny >= h) continue;
              const nr = ny * w;
              for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx;
                if (nx < 0 || nx >= w) continue;
                hit += mask[nr + nx];
              }
            }
            const coverage = hit / 9;
            localAlpha = fAlpha * (0.25 + 0.75 * coverage);
          }
        }

        if (selData) {
          localAlpha *= selData[idx + 3] / 255;
        }

        if (fa === 0) {
          // Transparent fill erases alpha cleanly
          td[idx + 3] = Math.round(td[idx + 3] * (1 - (antiAlias ? localAlpha : 1)));
          continue;
        }

        const da = td[idx + 3] / 255;
        const outA = localAlpha + da * (1 - localAlpha);
        if (outA <= 0) continue;
        td[idx] = Math.round((fr * localAlpha + td[idx] * da * (1 - localAlpha)) / outA);
        td[idx + 1] = Math.round((fg * localAlpha + td[idx + 1] * da * (1 - localAlpha)) / outA);
        td[idx + 2] = Math.round((fb * localAlpha + td[idx + 2] * da * (1 - localAlpha)) / outA);
        td[idx + 3] = Math.round(outA * 255);
      }
    }

    tctx.putImageData(timg, 0, 0);
    return true;
  }

  /**
   * Renders a linear or radial gradient respecting the active selection mask and alphaLock.
   */
  applyGradientFill(
    targetCanvas: HTMLCanvasElement,
    start: Point,
    end: Point,
    primaryHex: string,
    secondaryHex: string,
    kind: GradientKind,
    colorMode: GradientColorMode,
    alphaLock: boolean
  ): boolean {
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    const tctx = targetCanvas.getContext('2d');
    if (!tctx) return false;

    if (this.tempCanvas.width !== w || this.tempCanvas.height !== h) {
      this.tempCanvas.width = w;
      this.tempCanvas.height = h;
    }
    const gctx = this.tempCanvas.getContext('2d');
    if (!gctx) return false;

    const dist = Math.hypot(end.x - start.x, end.y - start.y);
    if (dist < 2) return false;

    const [r1, g1, b1] = hexToRgb(primaryHex);
    const [r2, g2, b2] = hexToRgb(secondaryHex);
    const grad =
      kind === 'radial'
        ? gctx.createRadialGradient(start.x, start.y, 0, start.x, start.y, dist)
        : gctx.createLinearGradient(start.x, start.y, end.x, end.y);

    grad.addColorStop(0, `rgba(${r1},${g1},${b1},1)`);
    grad.addColorStop(
      1,
      colorMode === 'fg-transparent' ? `rgba(${r1},${g1},${b1},0)` : `rgba(${r2},${g2},${b2},1)`
    );

    gctx.save();
    gctx.globalCompositeOperation = 'source-over';
    gctx.clearRect(0, 0, w, h);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, w, h);
    if (this.active) {
      gctx.globalCompositeOperation = 'destination-in';
      gctx.drawImage(this.maskCanvas, 0, 0);
    }
    if (alphaLock) {
      gctx.globalCompositeOperation = 'destination-in';
      gctx.drawImage(targetCanvas, 0, 0);
    }
    gctx.restore();

    tctx.save();
    tctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
    tctx.drawImage(this.tempCanvas, 0, 0);
    tctx.restore();
    return true;
  }
}

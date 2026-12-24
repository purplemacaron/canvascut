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
    this.rebuildOutlinePath();
  }

  /**
   * Builds a crisp marching-ants boundary Path2D and tight bounding box from maskCanvas alpha.
   */
  private rebuildOutlinePath(): void {
    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    const d = ctx.getImageData(0, 0, w, h).data;
    let minX = w;
    let maxX = -1;
    let minY = h;
    let maxY = -1;
    const p = new Path2D();

    for (let y = 0; y < h; y++) {
      const rowOffset = y * w;
      for (let x = 0; x < w; x++) {
        const a = d[(rowOffset + x) * 4 + 3];
        if (a < 128) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        // Horizontal top/bottom edges
        if (y === 0 || d[((rowOffset - w) + x) * 4 + 3] < 128) {
          p.moveTo(x, y);
          p.lineTo(x + 1, y);
        }
        if (y === h - 1 || d[((rowOffset + w) + x) * 4 + 3] < 128) {
          p.moveTo(x, y + 1);
          p.lineTo(x + 1, y + 1);
        }
        // Vertical left/right edges
        if (x === 0 || d[(rowOffset + x - 1) * 4 + 3] < 128) {
          p.moveTo(x, y);
          p.lineTo(x, y + 1);
        }
        if (x === w - 1 || d[(rowOffset + x + 1) * 4 + 3] < 128) {
          p.moveTo(x + 1, y);
          p.lineTo(x + 1, y + 1);
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      this.clear();
      return;
    }
    this.active = true;
    this.bounds = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
    this.outlinePath = p;
  }

  /**
   * Selects all non-transparent pixels (alpha > threshold) from a source canvas.
   */
  selectFromCanvasAlpha(source: HTMLCanvasElement, threshold = 16): boolean {
    const ctx = this.maskCanvas.getContext('2d');
    const sctx = source.getContext('2d');
    if (!ctx || !sctx) return false;
    const w = this.width;
    const h = this.height;
    const srcImg = sctx.getImageData(0, 0, Math.min(w, source.width), Math.min(h, source.height));
    const dstImg = ctx.createImageData(w, h);
    const sd = srcImg.data;
    const dd = dstImg.data;
    const sw = srcImg.width;
    const sh = srcImg.height;
    let found = false;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const si = (y * sw + x) * 4;
        const a = sd[si + 3];
        if (a > threshold) {
          const di = (y * w + x) * 4;
          dd[di] = 255;
          dd[di + 1] = 255;
          dd[di + 2] = 255;
          dd[di + 3] = a;
          found = true;
        }
      }
    }
    if (!found) {
      this.clear();
      return false;
    }
    ctx.putImageData(dstImg, 0, 0);
    this.rebuildOutlinePath();
    return this.active;
  }

  /**
   * Strokes the boundary of the active selection mask onto targetCanvas.
   */
  strokeSelection(targetCanvas: HTMLCanvasElement, color: string, widthPx = 3): boolean {
    if (!this.active || !this.outlinePath) return false;
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return false;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, widthPx);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(this.outlinePath);
    ctx.restore();
    return true;
  }

  /**
   * Expands (deltaPx > 0) or shrinks (deltaPx < 0) the current selection mask using bbox separable dilation.
   */
  expandOrShrink(deltaPx: number): boolean {
    if (!this.active || !this.bounds || deltaPx === 0) return false;
    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) return false;
    const w = this.width;
    const h = this.height;
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const totalPx = w * h;
    const radius = Math.min(20, Math.max(1, Math.round(Math.abs(deltaPx))));

    const x0 = Math.max(0, Math.floor(this.bounds.x));
    const y0 = Math.max(0, Math.floor(this.bounds.y));
    const x1 = Math.min(w - 1, Math.ceil(this.bounds.x + this.bounds.width));
    const y1 = Math.min(h - 1, Math.ceil(this.bounds.y + this.bounds.height));

    const bin = new Uint8Array(totalPx);
    if (deltaPx > 0) {
      for (let y = y0; y <= y1; y++) {
        const row = y * w;
        for (let x = x0; x <= x1; x++) {
          if (d[(row + x) * 4 + 3] >= 128) bin[row + x] = 1;
        }
      }
      const expanded = this.dilateBinaryRegion(bin, w, h, radius, x0, y0, x1, y1);
      const ex0 = Math.max(0, x0 - radius);
      const ey0 = Math.max(0, y0 - radius);
      const ex1 = Math.min(w - 1, x1 + radius);
      const ey1 = Math.min(h - 1, y1 + radius);
      for (let y = ey0; y <= ey1; y++) {
        const row = y * w;
        for (let x = ex0; x <= ex1; x++) {
          const idx = (row + x) * 4;
          d[idx] = 255;
          d[idx + 1] = 255;
          d[idx + 2] = 255;
          d[idx + 3] = expanded[row + x] ? 255 : 0;
        }
      }
    } else {
      // Erosion = complement of dilation of complement inside padded bbox
      const px0 = Math.max(0, x0 - radius);
      const py0 = Math.max(0, y0 - radius);
      const px1 = Math.min(w - 1, x1 + radius);
      const py1 = Math.min(h - 1, y1 + radius);
      for (let y = py0; y <= py1; y++) {
        const row = y * w;
        for (let x = px0; x <= px1; x++) {
          bin[row + x] = d[(row + x) * 4 + 3] >= 128 ? 0 : 1;
        }
      }
      const dilatedBg = this.dilateBinaryRegion(bin, w, h, radius, px0, py0, px1, py1);
      let remaining = 0;
      for (let y = y0; y <= y1; y++) {
        const row = y * w;
        for (let x = x0; x <= x1; x++) {
          const idx = (row + x) * 4;
          const keep = dilatedBg[row + x] === 0;
          d[idx] = 255;
          d[idx + 1] = 255;
          d[idx + 2] = 255;
          d[idx + 3] = keep ? 255 : 0;
          if (keep) remaining++;
        }
      }
      if (remaining === 0) {
        this.clear();
        return true;
      }
    }

    ctx.putImageData(img, 0, 0);
    this.rebuildOutlinePath();
    return true;
  }

  /**
   * Zero-allocation scanline flood fill returning filled mask, count, and tight bounding box.
   */
  private scanlineFill(
    w: number,
    h: number,
    sx: number,
    sy: number,
    sdata: Uint8ClampedArray,
    tr: number,
    tg: number,
    tb: number,
    ta: number,
    tolSq: number,
    barrier: Uint8Array | null
  ): { filled: Uint8Array; count: number; minX: number; minY: number; maxX: number; maxY: number } {
    const totalPx = w * h;
    const filled = new Uint8Array(totalPx);
    const stackX = new Int32Array(Math.max(4096, Math.min(totalPx, w * 32)));
    const stackY = new Int32Array(stackX.length);
    let sp = 0;
    const push = (x: number, y: number) => {
      if (sp >= stackX.length) return;
      stackX[sp] = x;
      stackY[sp] = y;
      sp++;
    };

    const matches = (pos: number): boolean => {
      if (barrier) return barrier[pos] === 0;
      const ni = pos * 4;
      const dr = sdata[ni] - tr;
      const dg = sdata[ni + 1] - tg;
      const db = sdata[ni + 2] - tb;
      const da = sdata[ni + 3] - ta;
      return dr * dr + dg * dg + db * db + da * da <= tolSq;
    };

    const startPos = sy * w + sx;
    if (!matches(startPos)) {
      return { filled, count: 0, minX: sx, minY: sy, maxX: sx, maxY: sy };
    }

    push(sx, sy);
    let count = 0;
    let minX = sx;
    let maxX = sx;
    let minY = sy;
    let maxY = sy;

    while (sp > 0) {
      sp--;
      const seedX = stackX[sp];
      const y = stackY[sp];
      const row = y * w;
      if (filled[row + seedX]) continue;

      let lx = seedX;
      while (lx > 0 && !filled[row + lx - 1] && matches(row + lx - 1)) {
        lx--;
      }
      let rx = seedX;
      while (rx < w - 1 && !filled[row + rx + 1] && matches(row + rx + 1)) {
        rx++;
      }

      if (lx < minX) minX = lx;
      if (rx > maxX) maxX = rx;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      for (let x = lx; x <= rx; x++) {
        filled[row + x] = 1;
        count++;
      }

      // Push contiguous matching runs on y-1 and y+1
      if (y > 0) {
        const upRow = row - w;
        let inRun = false;
        for (let x = lx; x <= rx; x++) {
          const ok = !filled[upRow + x] && matches(upRow + x);
          if (ok && !inRun) {
            push(x, y - 1);
            inRun = true;
          } else if (!ok) {
            inRun = false;
          }
        }
      }
      if (y < h - 1) {
        const dnRow = row + w;
        let inRun = false;
        for (let x = lx; x <= rx; x++) {
          const ok = !filled[dnRow + x] && matches(dnRow + x);
          if (ok && !inRun) {
            push(x, y + 1);
            inRun = true;
          } else if (!ok) {
            inRun = false;
          }
        }
      }
    }

    return { filled, count, minX, minY, maxX, maxY };
  }

  magicWandSelect(
    sampleCanvas: HTMLCanvasElement,
    startX: number,
    startY: number,
    tolerance = 28,
    antiAlias = true,
    feather = 0
  ): void {
    const w = sampleCanvas.width;
    const h = sampleCanvas.height;
    const sx = clamp(Math.floor(startX), 0, w - 1);
    const sy = clamp(Math.floor(startY), 0, h - 1);
    const sctx = sampleCanvas.getContext('2d');
    const mctx = this.maskCanvas.getContext('2d');
    if (!sctx || !mctx) return;

    const src = sctx.getImageData(0, 0, w, h).data;
    const si = (sy * w + sx) * 4;
    const tolSq = tolerance * tolerance * 4;

    const { filled, count, minX, minY, maxX, maxY } = this.scanlineFill(
      w,
      h,
      sx,
      sy,
      src,
      src[si],
      src[si + 1],
      src[si + 2],
      src[si + 3],
      tolSq,
      null
    );

    if (count === 0) {
      this.clear();
      return;
    }

    const mask = mctx.createImageData(w, h);
    const md = mask.data;
    for (let y = minY; y <= maxY; y++) {
      const row = y * w;
      for (let x = minX; x <= maxX; x++) {
        if (!filled[row + x]) continue;
        const idx = (row + x) * 4;
        md[idx] = 255;
        md[idx + 1] = 255;
        md[idx + 2] = 255;
        md[idx + 3] = 255;
      }
    }

    mctx.putImageData(mask, 0, 0);
    if (antiAlias || feather > 0) {
      this.finalizeMask(antiAlias, feather > 0 ? feather : 0.6);
    }
    this.rebuildOutlinePath();
  }

  /**
   * Fast O(region) separable 1D binary dilation restricted to a padded bounding box.
   */
  private dilateBinaryRegion(
    src: Uint8Array,
    w: number,
    h: number,
    radius: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number
  ): Uint8Array {
    const out = new Uint8Array(w * h);
    if (radius <= 0) {
      out.set(src);
      return out;
    }
    const rx0 = Math.max(0, x0 - radius);
    const ry0 = Math.max(0, y0 - radius);
    const rx1 = Math.min(w - 1, x1 + radius);
    const ry1 = Math.min(h - 1, y1 + radius);
    const bw = rx1 - rx0 + 1;
    const bh = ry1 - ry0 + 1;
    const horiz = new Uint8Array(bw * bh);

    // Horizontal sliding sum across [rx0..rx1] for rows [ry0..ry1]
    for (let y = ry0; y <= ry1; y++) {
      const sRow = y * w;
      const hRow = (y - ry0) * bw;
      let count = 0;
      const initStart = Math.max(0, rx0 - radius);
      const initEnd = Math.min(w - 1, rx0 + radius);
      for (let x = initStart; x <= initEnd; x++) count += src[sRow + x];
      for (let x = rx0; x <= rx1; x++) {
        if (count > 0) horiz[hRow + (x - rx0)] = 1;
        const rem = x - radius;
        const add = x + radius + 1;
        if (rem >= 0) count -= src[sRow + rem];
        if (add < w) count += src[sRow + add];
      }
    }

    // Vertical sliding sum across [rx0..rx1] for rows [ry0..ry1]
    for (let x = rx0; x <= rx1; x++) {
      const hx = x - rx0;
      let count = 0;
      const initEnd = Math.min(bh - 1, radius);
      for (let hy = 0; hy <= initEnd; hy++) count += horiz[hy * bw + hx];
      for (let hy = 0; hy < bh; hy++) {
        if (count > 0) out[(ry0 + hy) * w + x] = 1;
        const rem = hy - radius;
        const add = hy + radius + 1;
        if (rem >= 0) count -= horiz[rem * bw + hx];
        if (add < bh) count += horiz[add * bw + hx];
      }
    }

    return out;
  }

  /**
   * Clip Studio-style Paint Bucket with Reference Layer support, fast scanline fill,
   * bbox separable Gap Closing, area expansion, and fixed transparent-fill AA.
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
      let wMinX = w;
      let wMaxX = -1;
      let wMinY = h;
      let wMaxY = -1;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          const ni = i * 4;
          const dr = sdata[ni] - tr;
          const dg = sdata[ni + 1] - tg;
          const db = sdata[ni + 2] - tb;
          const da = sdata[ni + 3] - ta;
          if (dr * dr + dg * dg + db * db + da * da > tolSq) {
            wall[i] = 1;
            if (x < wMinX) wMinX = x;
            if (x > wMaxX) wMaxX = x;
            if (y < wMinY) wMinY = y;
            if (y > wMaxY) wMaxY = y;
          }
        }
      }
      if (wMaxX >= wMinX) {
        const dilated = this.dilateBinaryRegion(wall, w, h, gapR, wMinX, wMinY, wMaxX, wMaxY);
        // Fallback to raw wall only if user clicked right on a closed-off boundary pixel
        barrier = dilated[sy * w + sx] === 1 ? wall : dilated;
      } else {
        barrier = wall;
      }
    }

    const res = this.scanlineFill(w, h, sx, sy, sdata, tr, tg, tb, ta, tolSq, barrier);
    if (res.count === 0) return false;
    let { minX, minY, maxX, maxY } = res;
    let mask: Uint8Array = res.filled;

    // Expand filled region back into open pixels after gap closing (bbox-only!)
    if (gapR > 0 && wall && barrier !== wall) {
      const back = this.dilateBinaryRegion(res.filled, w, h, gapR, minX, minY, maxX, maxY);
      minX = Math.max(0, minX - gapR);
      minY = Math.max(0, minY - gapR);
      maxX = Math.min(w - 1, maxX + gapR);
      maxY = Math.min(h - 1, maxY + gapR);
      for (let y = minY; y <= maxY; y++) {
        const row = y * w;
        for (let x = minX; x <= maxX; x++) {
          const i = row + x;
          back[i] = (back[i] && wall[i] === 0) || res.filled[i] ? 1 : 0;
        }
      }
      mask = back;
    }

    // Optional halo expansion using fast bbox separable dilation
    if (expandPx > 0) {
      const exp = Math.min(4, Math.round(expandPx));
      mask = this.dilateBinaryRegion(mask, w, h, exp, minX, minY, maxX, maxY);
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

        let coverage = 1;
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
            coverage = 0.25 + 0.75 * (hit / 9);
          }
        }

        if (selData) {
          coverage *= selData[idx + 3] / 255;
        }

        if (fa === 0) {
          // Transparent fill erases alpha cleanly using coverage (independent of fAlpha === 0)
          td[idx + 3] = Math.round(td[idx + 3] * (1 - coverage));
          continue;
        }

        const localAlpha = fAlpha * coverage;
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

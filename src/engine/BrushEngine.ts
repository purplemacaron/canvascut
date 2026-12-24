import type { PerspectiveRuler, Point, SymmetryRuler } from '../types/document';
import type { AntiAliasLevel, BrushSettings, BrushTextureKind } from '../types/tools';
import { clamp, hexToRgb, lerp } from './math';
import type { SelectionEngine } from './SelectionEngine';

interface StrokeSample {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  time: number;
}

export class BrushEngine {
  private isDrawing = false;
  private lastPoint: StrokeSample | null = null;
  private smoothPoint: Point | null = null;
  private residualDist = 0;
  private strokeDistance = 0;
  private smudgeColor: [number, number, number] = [0, 0, 0];
  private targetCanvas: HTMLCanvasElement | null = null;
  private strokeLayer: HTMLCanvasElement;
  private snapshotCanvas: HTMLCanvasElement;
  private compositeTmpCanvas: HTMLCanvasElement;
  private tipCache = new Map<string, HTMLCanvasElement>();
  private texturePatterns = new Map<BrushTextureKind, HTMLCanvasElement>();
  private strokeAntiAlias: AntiAliasLevel = 'medium';
  private currentIsErase = false;
  private lastFlushedRect: { x: number; y: number; w: number; h: number } | null = null;

  // Last completed stroke endpoint (for Shift+Click straight line continuation)
  lastStrokeEnd: Point | null = null;

  // Perspective ray lock state
  private perspOrigin: Point | null = null;
  private perspDir: Point | null = null;
  private perspDecided = false;

  // Dirty bounding box for crisp undo patch
  dirtyMinX = 0;
  dirtyMinY = 0;
  dirtyMaxX = 0;
  dirtyMaxY = 0;
  private hasDirty = false;

  constructor() {
    this.strokeLayer = document.createElement('canvas');
    this.snapshotCanvas = document.createElement('canvas');
    this.compositeTmpCanvas = document.createElement('canvas');
    this.initTextures();
  }

  private initTextures(): void {
    const makeGrain = (kind: BrushTextureKind, density: number, contrast: number): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      if (!ctx) return c;
      const img = ctx.createImageData(128, 128);
      const d = img.data;
      let seed = kind.length * 9137 + density * 17;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 128 * 128; i++) {
        const idx = i * 4;
        const r = rand();
        let a = 255;
        if (kind === 'paper') a = r > 0.3 ? Math.round((0.55 + r * 0.45) * 255) : Math.round(r * contrast * 255);
        else if (kind === 'charcoal') a = r > density ? 255 : Math.round(r * 90);
        else if (kind === 'chalk') a = r > density * 0.85 ? Math.round((0.45 + r * 0.55) * 255) : Math.round(r * 70);
        else if (kind === 'speckle') a = r > 0.78 ? 255 : 0;
        d[idx] = 255;
        d[idx + 1] = 255;
        d[idx + 2] = 255;
        d[idx + 3] = clamp(a, 0, 255);
      }
      ctx.putImageData(img, 0, 0);
      return c;
    };

    this.texturePatterns.set('paper', makeGrain('paper', 0.35, 0.8));
    this.texturePatterns.set('charcoal', makeGrain('charcoal', 0.42, 0.5));
    this.texturePatterns.set('chalk', makeGrain('chalk', 0.36, 0.5));
    this.texturePatterns.set('speckle', makeGrain('speckle', 0.78, 0.2));
  }

  private getBrushTip(
    color: string,
    settings: BrushSettings,
    isErase: boolean
  ): HTMLCanvasElement {
    const aa: AntiAliasLevel = settings.pixelMode ? 'none' : (settings.antiAliasing ?? 'medium');
    const key = `${isErase ? 'ERASE' : color}|${settings.hardness.toFixed(2)}|${settings.texture}|${settings.pixelMode}|${aa}|${settings.aspectRatio.toFixed(2)}`;
    const cached = this.tipCache.get(key);
    if (cached) return cached;

    if (this.tipCache.size > 64) {
      this.tipCache.clear();
    }

    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return c;

    const [r, g, b] = isErase ? [0, 0, 0] : hexToRgb(color);
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 2;

    if (settings.pixelMode) {
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, 0, size, size);
    } else if (settings.texture === 'speckle') {
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * radius * 0.88;
        const pr = 3 + Math.random() * 6.5;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, clamp(settings.aspectRatio, 0.12, 1));
      const hard = clamp(settings.hardness, 0.01, 0.99);
      if (aa === 'none') {
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const innerR =
          aa === 'weak'
            ? radius * Math.max(hard, 0.94)
            : aa === 'strong'
              ? radius * clamp(hard * 0.78, 0.01, 0.82)
              : radius * clamp(hard, 0.01, 0.96);
        const grad = ctx.createRadialGradient(0, 0, innerR, 0, 0, radius);
        grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const tex = this.texturePatterns.get(settings.texture);
      if (tex && settings.texture !== 'none') {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(tex, 0, 0, size, size);
        ctx.restore();
      }
    }

    // Strict binary alpha quantization for AA = 'none'
    if (aa === 'none') {
      const img = ctx.getImageData(0, 0, size, size);
      const d = img.data;
      for (let i = 3; i < d.length; i += 4) {
        d[i] = d[i] >= 128 ? 255 : 0;
      }
      ctx.putImageData(img, 0, 0);
    }

    this.tipCache.set(key, c);
    return c;
  }

  private getSymmetryTransforms(sym: SymmetryRuler): Array<{ angle: number; mirror: boolean }> {
    const out: Array<{ angle: number; mirror: boolean }> = [{ angle: 0, mirror: false }];
    if (sym.mode === 'vertical') {
      out.push({ angle: 0, mirror: true });
    } else if (sym.mode === 'horizontal') {
      out.push({ angle: Math.PI, mirror: true });
    } else if (sym.mode === 'quadrant') {
      out.push({ angle: 0, mirror: true }, { angle: Math.PI, mirror: false }, { angle: Math.PI, mirror: true });
    } else if (sym.mode === 'radial' || sym.mode === 'kaleidoscope') {
      const n = clamp(Math.round(sym.slices), 2, 16);
      for (let i = 1; i < n; i++) {
        out.push({ angle: (i / n) * Math.PI * 2, mirror: false });
      }
      if (sym.mode === 'kaleidoscope') {
        for (let i = 0; i < n; i++) {
          out.push({ angle: (i / n) * Math.PI * 2, mirror: true });
        }
      }
    }
    return out;
  }

  private expandDirty(x: number, y: number, r: number): void {
    const pad = r + 6;
    if (!this.hasDirty) {
      this.dirtyMinX = x - pad;
      this.dirtyMinY = y - pad;
      this.dirtyMaxX = x + pad;
      this.dirtyMaxY = y + pad;
      this.hasDirty = true;
    } else {
      this.dirtyMinX = Math.min(this.dirtyMinX, x - pad);
      this.dirtyMinY = Math.min(this.dirtyMinY, y - pad);
      this.dirtyMaxX = Math.max(this.dirtyMaxX, x + pad);
      this.dirtyMaxY = Math.max(this.dirtyMaxY, y + pad);
    }
  }

  private snapToPerspective(pt: Point, persp: PerspectiveRuler): Point {
    if (persp.mode === 'none' || !persp.snapEnabled || !this.perspOrigin) return pt;
    const dx = pt.x - this.perspOrigin.x;
    const dy = pt.y - this.perspOrigin.y;
    const d = Math.hypot(dx, dy);

    if (!this.perspDecided) {
      if (d < 12) return pt;
      // Candidate rays: horizon H, vertical V (if 1/2pt), rays to VPs
      const candidates: Point[] = [{ x: 1, y: 0 }];
      if (persp.mode !== '3pt') candidates.push({ x: 0, y: 1 });
      const vps = persp.mode === '1pt' ? [persp.vp1] : persp.mode === '2pt' ? [persp.vp1, persp.vp2] : [persp.vp1, persp.vp2, persp.vp3];
      for (const vp of vps) {
        const vx = vp.x - this.perspOrigin.x;
        const vy = vp.y - this.perspOrigin.y;
        const vl = Math.hypot(vx, vy);
        if (vl > 1) candidates.push({ x: vx / vl, y: vy / vl });
      }
      const nx = dx / d;
      const ny = dy / d;
      let best = candidates[0];
      let bestDot = -1;
      for (const c of candidates) {
        const dot = Math.abs(nx * c.x + ny * c.y);
        if (dot > bestDot) {
          bestDot = dot;
          best = c;
        }
      }
      this.perspDir = best;
      this.perspDecided = true;
    }

    if (!this.perspDir) return pt;
    const proj = dx * this.perspDir.x + dy * this.perspDir.y;
    return {
      x: this.perspOrigin.x + this.perspDir.x * proj,
      y: this.perspOrigin.y + this.perspDir.y * proj,
    };
  }

  private sampleCanvasRGB(canvas: HTMLCanvasElement, x: number, y: number): [number, number, number] | null {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const px = clamp(Math.floor(x), 0, canvas.width - 1);
    const py = clamp(Math.floor(y), 0, canvas.height - 1);
    const d = ctx.getImageData(px, py, 1, 1).data;
    if (d[3] < 8) return null;
    return [d[0], d[1], d[2]];
  }

  beginStroke(
    canvas: HTMLCanvasElement,
    sample: StrokeSample,
    color: string,
    settings: BrushSettings,
    alphaLock: boolean,
    selection: SelectionEngine,
    sym: SymmetryRuler,
    persp: PerspectiveRuler,
    isTransparentMode: boolean
  ): void {
    this.targetCanvas = canvas;
    this.isDrawing = true;
    this.residualDist = 0;
    this.strokeDistance = 0;
    this.hasDirty = false;
    this.lastFlushedRect = null;
    this.strokeAntiAlias = settings.pixelMode ? 'none' : (settings.antiAliasing ?? 'medium');
    this.currentIsErase = settings.blendOp === 'erase' || isTransparentMode;
    this.smoothPoint = { x: sample.x, y: sample.y };
    this.lastPoint = sample;
    this.perspOrigin = { x: sample.x, y: sample.y };
    this.perspDir = null;
    this.perspDecided = false;

    if (this.snapshotCanvas.width !== canvas.width || this.snapshotCanvas.height !== canvas.height) {
      this.snapshotCanvas.width = canvas.width;
      this.snapshotCanvas.height = canvas.height;
      this.strokeLayer.width = canvas.width;
      this.strokeLayer.height = canvas.height;
      this.compositeTmpCanvas.width = canvas.width;
      this.compositeTmpCanvas.height = canvas.height;
    }

    const snCtx = this.snapshotCanvas.getContext('2d');
    snCtx?.clearRect(0, 0, canvas.width, canvas.height);
    snCtx?.drawImage(canvas, 0, 0);

    const stCtx = this.strokeLayer.getContext('2d');
    stCtx?.clearRect(0, 0, canvas.width, canvas.height);

    // Seed smudge/wet pickup color
    const picked = this.sampleCanvasRGB(canvas, sample.x, sample.y);
    if (picked) this.smudgeColor = picked;
    else this.smudgeColor = hexToRgb(color);

    const isErase = this.currentIsErase;
    const isUniform = !settings.pressureSize && !settings.pressureOpacity;
    const startPressure = isUniform ? 1 : (sample.pressure <= 0 || sample.pressure === 0.5 ? 0.85 : sample.pressure);
    this.lastPoint = { ...sample, pressure: startPressure };
    this.stampDab(sample.x, sample.y, startPressure, color, settings, isErase, selection, sym);
    this.flushStrokeComposite(alphaLock, selection, settings.opacity, isErase);
  }

  continueStroke(
    sample: StrokeSample,
    color: string,
    settings: BrushSettings,
    alphaLock: boolean,
    selection: SelectionEngine,
    sym: SymmetryRuler,
    persp: PerspectiveRuler,
    isTransparentMode: boolean,
    deferFlush = false
  ): void {
    if (!this.isDrawing || !this.targetCanvas || !this.lastPoint) return;

    const snapped = this.snapToPerspective({ x: sample.x, y: sample.y }, persp);
    // Exponential moving-average stabilizer
    const stab = clamp(settings.stabilization, 0, 10);
    const alpha = stab <= 0 ? 1 : lerp(0.85, 0.14, stab / 10);
    const sx = this.smoothPoint ? lerp(this.smoothPoint.x, snapped.x, alpha) : snapped.x;
    const sy = this.smoothPoint ? lerp(this.smoothPoint.y, snapped.y, alpha) : snapped.y;
    this.smoothPoint = { x: sx, y: sy };

    const dt = Math.max(1, sample.time - this.lastPoint.time);
    const segDist = Math.hypot(sx - this.lastPoint.x, sy - this.lastPoint.y);
    if (segDist < 0.35) return;

    // Velocity-simulated pressure for mouse users (disabled when uniform / no pressure)
    let p = sample.pressure;
    if (!settings.pressureSize && !settings.pressureOpacity) {
      p = 1;
    } else if (p <= 0 || p === 0.5) {
      const vel = segDist / dt;
      p = clamp(1 - vel * 0.32, 0.25, 1.0);
    }

    const isErase = settings.blendOp === 'erase' || isTransparentMode;
    this.currentIsErase = isErase;
    const step = Math.max(1, settings.size * clamp(settings.spacing, 0.04, 1.2));
    let traveled = this.residualDist;
    let stampedAny = false;
    while (traveled + step <= segDist) {
      traveled += step;
      const t = traveled / segDist;
      const px = lerp(this.lastPoint.x, sx, t);
      const py = lerp(this.lastPoint.y, sy, t);
      const pp = lerp(this.lastPoint.pressure, p, t);
      this.strokeDistance += step;

      if (settings.blendOp === 'smudge' || settings.wetness > 0.1) {
        const under = this.sampleCanvasRGB(this.targetCanvas, px, py);
        if (under) {
          const mix = settings.blendOp === 'smudge' ? clamp(settings.mix * 0.4, 0.05, 0.6) : settings.wetness * 0.18;
          this.smudgeColor = [
            Math.round(lerp(this.smudgeColor[0], under[0], mix)),
            Math.round(lerp(this.smudgeColor[1], under[1], mix)),
            Math.round(lerp(this.smudgeColor[2], under[2], mix)),
          ];
        }
      }

      this.stampDab(px, py, pp, color, settings, isErase, selection, sym);
      stampedAny = true;
    }
    if (stampedAny && !deferFlush) {
      this.flushStrokeComposite(alphaLock, selection, settings.opacity, isErase);
    }
    this.residualDist = traveled - segDist;
    this.lastPoint = { ...sample, x: sx, y: sy, pressure: p };
  }

  flushCurrentStroke(alphaLock: boolean, selection: SelectionEngine, opacity: number): void {
    if (!this.isDrawing || !this.targetCanvas || !this.hasDirty) return;
    this.flushStrokeComposite(alphaLock, selection, opacity, this.currentIsErase);
  }

  getSnapshotPatch(rect: { x: number; y: number; w: number; h: number }): ImageData | null {
    const ctx = this.snapshotCanvas.getContext('2d');
    if (!ctx) return null;
    const x = clamp(Math.floor(rect.x), 0, this.snapshotCanvas.width - 1);
    const y = clamp(Math.floor(rect.y), 0, this.snapshotCanvas.height - 1);
    const w = clamp(Math.ceil(rect.w), 1, this.snapshotCanvas.width - x);
    const h = clamp(Math.ceil(rect.h), 1, this.snapshotCanvas.height - y);
    if (w <= 0 || h <= 0) return null;
    return ctx.getImageData(x, y, w, h);
  }

  /**
   * Immediately cancels the current stroke and restores the pre-stroke layer snapshot.
   * Used for multi-touch palm/pinch rejection and long-press eyedropper activation.
   */
  abortStroke(): boolean {
    if (!this.isDrawing || !this.targetCanvas) return false;
    const ctx = this.targetCanvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      if (this.lastFlushedRect) {
        const { x, y, w, h } = this.lastFlushedRect;
        ctx.clearRect(x, y, w, h);
        ctx.drawImage(this.snapshotCanvas, x, y, w, h, x, y, w, h);
      } else {
        ctx.clearRect(0, 0, this.targetCanvas.width, this.targetCanvas.height);
        ctx.drawImage(this.snapshotCanvas, 0, 0);
      }
      ctx.restore();
    }
    this.isDrawing = false;
    this.lastPoint = null;
    this.smoothPoint = null;
    this.hasDirty = false;
    this.lastFlushedRect = null;
    this.targetCanvas = null;
    return true;
  }

  /**
   * Draws a single clean straight brush segment between two canvas coordinates.
   */
  drawStraightSegment(
    canvas: HTMLCanvasElement,
    from: Point,
    to: Point,
    color: string,
    settings: BrushSettings,
    alphaLock: boolean,
    selection: SelectionEngine,
    sym: SymmetryRuler,
    isTransparentMode: boolean
  ): { dirtyRect: { x: number; y: number; w: number; h: number } | null } {
    const noPersp: PerspectiveRuler = {
      mode: 'none',
      horizonY: 0,
      vp1: { x: 0, y: 0 },
      vp2: { x: 0, y: 0 },
      vp3: { x: 0, y: 0 },
      snapEnabled: false,
      showGrid: false,
      density: 0,
    };
    const straightSettings: BrushSettings = { ...settings, stabilization: 0, taper: 0, pressureSize: false, pressureOpacity: false };
    this.beginStroke(
      canvas,
      { x: from.x, y: from.y, pressure: 1, tiltX: 0, tiltY: 0, time: 0 },
      color,
      straightSettings,
      alphaLock,
      selection,
      sym,
      noPersp,
      isTransparentMode
    );
    const totalDist = Math.hypot(to.x - from.x, to.y - from.y);
    const step = Math.max(1, settings.size * clamp(settings.spacing, 0.04, 0.5));
    const count = Math.max(1, Math.ceil(totalDist / step));
    const isErase = straightSettings.blendOp === 'erase' || isTransparentMode;
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const px = lerp(from.x, to.x, t);
      const py = lerp(from.y, to.y, t);
      this.strokeDistance += step;
      this.stampDab(px, py, 1, color, straightSettings, isErase, selection, sym);
    }
    this.flushStrokeComposite(alphaLock, selection, settings.opacity, isErase);
    this.lastPoint = { x: to.x, y: to.y, pressure: 1, tiltX: 0, tiltY: 0, time: 1 };
    const result = this.endStroke();
    this.lastStrokeEnd = { x: to.x, y: to.y };
    return result;
  }

  endStroke(): { dirtyRect: { x: number; y: number; w: number; h: number } | null } {
    if (this.lastPoint) {
      this.lastStrokeEnd = { x: this.lastPoint.x, y: this.lastPoint.y };
    }
    this.isDrawing = false;
    this.lastPoint = null;
    this.smoothPoint = null;
    this.lastFlushedRect = null;
    if (!this.hasDirty || !this.targetCanvas) return { dirtyRect: null };
    const x = clamp(Math.floor(this.dirtyMinX), 0, this.targetCanvas.width);
    const y = clamp(Math.floor(this.dirtyMinY), 0, this.targetCanvas.height);
    const x2 = clamp(Math.ceil(this.dirtyMaxX), 0, this.targetCanvas.width);
    const y2 = clamp(Math.ceil(this.dirtyMaxY), 0, this.targetCanvas.height);
    this.targetCanvas = null;
    if (x2 <= x || y2 <= y) return { dirtyRect: null };
    return { dirtyRect: { x, y, w: x2 - x, h: y2 - y } };
  }

  private stampDab(
    x: number,
    y: number,
    pressure: number,
    baseColor: string,
    settings: BrushSettings,
    isErase: boolean,
    selection: SelectionEngine,
    sym: SymmetryRuler
  ): void {
    if (!this.targetCanvas) return;
    const tCtx = this.targetCanvas.getContext('2d');
    if (!tCtx) return;

    const noAA = this.strokeAntiAlias === 'none';
    const pFactor = settings.pressureSize ? clamp(pressure, 0.12, 1.15) : 1;
    const taperBoost = settings.taper > 0 ? clamp(this.strokeDistance / Math.max(8, settings.size * 2.5 * settings.taper), 0.25, 1) : 1;
    const sz = Math.max(1, settings.size * pFactor * taperBoost);
    const flowAlpha = noAA ? 1 : settings.flow * (settings.pressureOpacity ? clamp(pressure, 0.12, 1) : 1);

    let useColor = baseColor;
    if (settings.blendOp === 'smudge') {
      useColor = `#${this.smudgeColor.map((v) => clamp(v, 0, 255).toString(16).padStart(2, '0')).join('')}`;
    } else if (settings.wetness > 0.12 && !isErase) {
      const [br, bg, bb] = hexToRgb(baseColor);
      const m = settings.wetness * 0.65;
      const rr = Math.round(lerp(br, this.smudgeColor[0], m));
      const gg = Math.round(lerp(bg, this.smudgeColor[1], m));
      const bb2 = Math.round(lerp(bb, this.smudgeColor[2], m));
      useColor = `#${[rr, gg, bb2].map((v) => clamp(v, 0, 255).toString(16).padStart(2, '0')).join('')}`;
    }

    const tip = this.getBrushTip(useColor, settings, isErase);
    const transforms = this.getSymmetryTransforms(sym);

    let drawX = x;
    let drawY = y;
    if (settings.scatter > 0) {
      drawX += (Math.random() - 0.5) * sz * settings.scatter * 2.4;
      drawY += (Math.random() - 0.5) * sz * settings.scatter * 2.4;
    }

    const symRad = (sym.angle * Math.PI) / 180;
    const sCtx = this.strokeLayer.getContext('2d');

    for (const tr of transforms) {
      const lx = drawX - sym.centerX;
      const ly = drawY - sym.centerY;
      // Rotate into ruler space
      const c0 = Math.cos(-symRad);
      const s0 = Math.sin(-symRad);
      let rx = lx * c0 - ly * s0;
      const ry = lx * s0 + ly * c0;
      if (tr.mirror) rx = -rx;
      const c1 = Math.cos(tr.angle + symRad);
      const s1 = Math.sin(tr.angle + symRad);
      const rawFx = sym.centerX + (rx * c1 - ry * s1);
      const rawFy = sym.centerY + (rx * s1 + ry * c1);
      const fx = noAA ? Math.round(rawFx) : rawFx;
      const fy = noAA ? Math.round(rawFy) : rawFy;
      const drawSz = noAA ? Math.max(1, Math.round(sz)) : sz;

      this.expandDirty(fx, fy, drawSz * 0.75);

      if (sCtx) {
        // Accumulate both normal and eraser dabs into strokeLayer for opacity capping, true binary no-AA, and clean selection masking
        sCtx.save();
        sCtx.imageSmoothingEnabled = !noAA;
        if (!noAA) sCtx.imageSmoothingQuality = 'high';
        sCtx.globalCompositeOperation = 'source-over';
        sCtx.globalAlpha = flowAlpha;
        const fillCol = isErase ? '#000000' : useColor;
        if (settings.pixelMode) {
          const px = Math.round(fx - drawSz / 2);
          const py = Math.round(fy - drawSz / 2);
          sCtx.fillStyle = fillCol;
          sCtx.fillRect(px, py, drawSz, drawSz);
        } else if (noAA && !settings.angle && Math.abs(settings.aspectRatio - 1) < 0.02 && settings.texture === 'none') {
          // Crisp direct pixel-grid disc for zero anti-aliasing
          sCtx.fillStyle = fillCol;
          const r = Math.max(0.5, drawSz / 2);
          const rSq = r * r;
          const x0 = Math.floor(fx - r);
          const x1 = Math.ceil(fx + r);
          const y0 = Math.floor(fy - r);
          const y1 = Math.ceil(fy + r);
          for (let py = y0; py <= y1; py++) {
            const dy = py + 0.5 - fy;
            const dySq = dy * dy;
            if (dySq > rSq) continue;
            const span = Math.sqrt(rSq - dySq);
            const sx0 = Math.floor(fx - span + 0.5);
            const sx1 = Math.ceil(fx + span - 0.5);
            if (sx1 >= sx0) {
              sCtx.fillRect(sx0, py, sx1 - sx0 + 1, 1);
            } else if (x1 >= x0 && drawSz <= 1.5) {
              sCtx.fillRect(fx, fy, 1, 1);
            }
          }
        } else {
          sCtx.translate(fx, fy);
          if (settings.angle) sCtx.rotate((settings.angle * Math.PI) / 180);
          sCtx.drawImage(tip, -drawSz / 2, -drawSz / 2, drawSz, drawSz);
        }
        sCtx.restore();
      }
    }
  }

  private flushStrokeComposite(
    alphaLock: boolean,
    selection: SelectionEngine,
    opacity: number,
    isErase = false
  ): void {
    if (!this.targetCanvas || !this.hasDirty) return;
    const tCtx = this.targetCanvas.getContext('2d');
    if (!tCtx) return;

    const noAA = this.strokeAntiAlias === 'none';
    const w = this.targetCanvas.width;
    const h = this.targetCanvas.height;

    let rx0 = clamp(Math.floor(this.dirtyMinX) - 4, 0, w);
    let ry0 = clamp(Math.floor(this.dirtyMinY) - 4, 0, h);
    let rx1 = clamp(Math.ceil(this.dirtyMaxX) + 4, 0, w);
    let ry1 = clamp(Math.ceil(this.dirtyMaxY) + 4, 0, h);
    if (this.lastFlushedRect) {
      rx0 = Math.min(rx0, this.lastFlushedRect.x);
      ry0 = Math.min(ry0, this.lastFlushedRect.y);
      rx1 = Math.max(rx1, this.lastFlushedRect.x + this.lastFlushedRect.w);
      ry1 = Math.max(ry1, this.lastFlushedRect.y + this.lastFlushedRect.h);
    }
    const dw = rx1 - rx0;
    const dh = ry1 - ry0;
    if (dw <= 0 || dh <= 0) return;
    this.lastFlushedRect = { x: rx0, y: ry0, w: dw, h: dh };

    tCtx.save();
    tCtx.imageSmoothingEnabled = !noAA;
    if (!noAA) tCtx.imageSmoothingQuality = 'high';
    tCtx.globalCompositeOperation = 'source-over';
    tCtx.globalAlpha = 1;
    tCtx.clearRect(rx0, ry0, dw, dh);
    tCtx.drawImage(this.snapshotCanvas, rx0, ry0, dw, dh, rx0, ry0, dw, dh);

    const needsTmp = isErase ? (selection.active || noAA) : (alphaLock || selection.active || noAA);
    if (needsTmp) {
      if (this.compositeTmpCanvas.width !== w || this.compositeTmpCanvas.height !== h) {
        this.compositeTmpCanvas.width = w;
        this.compositeTmpCanvas.height = h;
      }
      const tmpCtx = this.compositeTmpCanvas.getContext('2d');
      if (tmpCtx) {
        tmpCtx.save();
        tmpCtx.imageSmoothingEnabled = !noAA;
        tmpCtx.globalCompositeOperation = 'source-over';
        tmpCtx.globalAlpha = 1;
        tmpCtx.clearRect(rx0, ry0, dw, dh);
        tmpCtx.drawImage(this.strokeLayer, rx0, ry0, dw, dh, rx0, ry0, dw, dh);
        if (noAA) {
          const img = tmpCtx.getImageData(rx0, ry0, dw, dh);
          const d = img.data;
          for (let i = 3; i < d.length; i += 4) {
            d[i] = d[i] >= 128 ? 255 : 0;
          }
          tmpCtx.putImageData(img, rx0, ry0);
        }
        if (!isErase && alphaLock) {
          tmpCtx.globalCompositeOperation = 'destination-in';
          tmpCtx.drawImage(this.snapshotCanvas, rx0, ry0, dw, dh, rx0, ry0, dw, dh);
        }
        if (selection.active) {
          tmpCtx.globalCompositeOperation = 'destination-in';
          tmpCtx.drawImage(selection.maskCanvas, rx0, ry0, dw, dh, rx0, ry0, dw, dh);
        }
        tmpCtx.restore();
        tCtx.globalCompositeOperation = isErase ? 'destination-out' : 'source-over';
        tCtx.globalAlpha = opacity;
        tCtx.drawImage(this.compositeTmpCanvas, rx0, ry0, dw, dh, rx0, ry0, dw, dh);
      }
    } else {
      tCtx.globalCompositeOperation = isErase ? 'destination-out' : 'source-over';
      tCtx.globalAlpha = opacity;
      tCtx.drawImage(this.strokeLayer, rx0, ry0, dw, dh, rx0, ry0, dw, dh);
    }
    tCtx.restore();
  }
}

export function renderBrushPreviewStrip(settings: BrushSettings, color = '#e8ecf2'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 36;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const isErase = settings.blendOp === 'erase';
  const strokeColor = isErase ? '#8e98a8' : color;
  const steps = 42;
  const maxR = clamp(settings.size * 0.28, 1.5, 11);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = 14 + t * 212;
    const y = 18 + Math.sin(t * Math.PI * 2) * 8.5;
    const pressure = Math.sin(t * Math.PI);
    const r = Math.max(0.9, maxR * (settings.pressureSize ? 0.25 + pressure * 0.85 : 0.78));
    const a = settings.opacity * (settings.pressureOpacity ? 0.25 + pressure * 0.75 : 1);
    ctx.save();
    ctx.globalAlpha = clamp(a, 0.08, 1);
    ctx.fillStyle = strokeColor;
    if (settings.pixelMode) {
      const s = Math.max(2, Math.round(r * 1.4));
      ctx.fillRect(Math.round(x), Math.round(y - s / 2), s, s);
    } else if (settings.texture === 'speckle') {
      const jx = Math.sin(i * 19.3) * settings.scatter * 8;
      const jy = Math.cos(i * 11.7) * settings.scatter * 6;
      ctx.beginPath();
      ctx.arc(x + jx, y + jy, Math.max(1.2, r * 0.45), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.translate(x, y);
      if (settings.angle) ctx.rotate((settings.angle * Math.PI) / 180);
      ctx.scale(1, clamp(settings.aspectRatio, 0.2, 1));
      const hard = clamp(settings.hardness, 0.05, 0.99);
      const grad = ctx.createRadialGradient(0, 0, r * hard * 0.85, 0, 0, r);
      grad.addColorStop(0, strokeColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  return c;
}

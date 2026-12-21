import type { LiquifyMode } from '../types/tools';
import { clamp } from './math';

export class LiquifyEngine {
  private baseImage: ImageData | null = null;
  private workImage: ImageData | null = null;
  private lastX = 0;
  private lastY = 0;
  private active = false;

  begin(canvas: HTMLCanvasElement, x: number, y: number): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.baseImage = ctx.getImageData(0, 0, canvas.width, canvas.height);
    this.workImage = new ImageData(new Uint8ClampedArray(this.baseImage.data), canvas.width, canvas.height);
    this.lastX = x;
    this.lastY = y;
    this.active = true;
  }

  apply(
    canvas: HTMLCanvasElement,
    x: number,
    y: number,
    radius: number,
    strength: number,
    mode: LiquifyMode
  ): void {
    if (!this.active || !this.workImage || !this.baseImage) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const r = Math.max(8, radius);
    const r2 = r * r;
    const dxMove = x - this.lastX;
    const dyMove = y - this.lastY;
    const str = clamp(strength, 0.05, 1);

    const minX = Math.max(0, Math.floor(x - r));
    const maxX = Math.min(w - 1, Math.ceil(x + r));
    const minY = Math.max(0, Math.floor(y - r));
    const maxY = Math.min(h - 1, Math.ceil(y + r));

    const src = new Uint8ClampedArray(this.workImage.data);
    const dst = this.workImage.data;
    const base = this.baseImage.data;

    for (let py = minY; py <= maxY; py++) {
      const dy = py - y;
      for (let px = minX; px <= maxX; px++) {
        const dx = px - x;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r2) continue;
        const falloff = Math.pow(1 - Math.sqrt(d2) / r, 1.6);
        const idx = (py * w + px) * 4;

        if (mode === 'reconstruct') {
          const blend = falloff * str * 0.45;
          for (let c = 0; c < 4; c++) {
            dst[idx + c] = Math.round(src[idx + c] + (base[idx + c] - src[idx + c]) * blend);
          }
          continue;
        }

        let sx = px;
        let sy = py;
        if (mode === 'push') {
          sx = px - dxMove * falloff * str;
          sy = py - dyMove * falloff * str;
        } else if (mode === 'bloat') {
          const s = 1 - falloff * str * 0.35;
          sx = x + dx * s;
          sy = y + dy * s;
        } else if (mode === 'pinch') {
          const s = 1 + falloff * str * 0.38;
          sx = x + dx * s;
          sy = y + dy * s;
        } else if (mode === 'twirl-cw' || mode === 'twirl-ccw') {
          const dir = mode === 'twirl-cw' ? -1 : 1;
          const ang = dir * falloff * str * 0.25;
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);
          sx = x + dx * cos - dy * sin;
          sy = y + dx * sin + dy * cos;
        }

        // Bilinear sample from src
        const x0 = clamp(Math.floor(sx), 0, w - 1);
        const y0 = clamp(Math.floor(sy), 0, h - 1);
        const x1 = clamp(x0 + 1, 0, w - 1);
        const y1 = clamp(y0 + 1, 0, h - 1);
        const fx = clamp(sx - x0, 0, 1);
        const fy = clamp(sy - y0, 0, 1);

        const i00 = (y0 * w + x0) * 4;
        const i10 = (y0 * w + x1) * 4;
        const i01 = (y1 * w + x0) * 4;
        const i11 = (y1 * w + x1) * 4;

        for (let c = 0; c < 4; c++) {
          const top = src[i00 + c] * (1 - fx) + src[i10 + c] * fx;
          const bot = src[i01 + c] * (1 - fx) + src[i11 + c] * fx;
          dst[idx + c] = Math.round(top * (1 - fy) + bot * fy);
        }
      }
    }

    ctx.putImageData(this.workImage, 0, 0, minX, minY, maxX - minX + 1, maxY - minY + 1);
    this.lastX = x;
    this.lastY = y;
  }

  end(): void {
    this.active = false;
    this.baseImage = null;
    this.workImage = null;
  }
}

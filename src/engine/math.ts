import type { Point } from '../types/document';
import type { ViewportState } from '../types/tools';

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function screenToCanvas(
  sx: number,
  sy: number,
  viewportW: number,
  viewportH: number,
  docW: number,
  docH: number,
  vp: ViewportState
): Point {
  const cx = viewportW / 2 + vp.panX;
  const cy = viewportH / 2 + vp.panY;
  let dx = sx - cx;
  let dy = sy - cy;

  const rad = (-vp.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = dx * cos - dy * sin;
  const ry = dx * sin + dy * cos;

  const sxScale = vp.flipH ? -vp.zoom : vp.zoom;
  const syScale = vp.flipV ? -vp.zoom : vp.zoom;
  return {
    x: rx / sxScale + docW / 2,
    y: ry / syScale + docH / 2,
  };
}

export function canvasToScreen(
  px: number,
  py: number,
  viewportW: number,
  viewportH: number,
  docW: number,
  docH: number,
  vp: ViewportState
): Point {
  const sxScale = vp.flipH ? -vp.zoom : vp.zoom;
  const syScale = vp.flipV ? -vp.zoom : vp.zoom;
  const rx = (px - docW / 2) * sxScale;
  const ry = (py - docH / 2) * syScale;

  const rad = (vp.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = rx * cos - ry * sin;
  const dy = rx * sin + ry * cos;

  return {
    x: viewportW / 2 + vp.panX + dx,
    y: viewportH / 2 + vp.panY + dy,
  };
}

export function catmullRom(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return [h * 360, s, max];
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = v - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hn < 60) [rp, gp, bp] = [c, x, 0];
  else if (hn < 120) [rp, gp, bp] = [x, c, 0];
  else if (hn < 180) [rp, gp, bp] = [0, c, x];
  else if (hn < 240) [rp, gp, bp] = [0, x, c];
  else if (hn < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return [Math.round((rp + m) * 255), Math.round((gp + m) * 255), Math.round((bp + m) * 255)];
}

export function hexToHsv(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

export function hsvToHex(h: number, s: number, v: number): string {
  const [r, g, b] = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export function computeColorHarmony(
  hex: string,
  mode: 'complementary' | 'analogous' | 'triadic' | 'split'
): string[] {
  const [h, s, v] = hexToHsv(hex);
  const sat = clamp(s, 0.15, 1);
  const val = clamp(v, 0.25, 1);
  switch (mode) {
    case 'complementary':
      return [
        hex,
        hsvToHex(h, sat * 0.65, clamp(val + 0.18, 0, 1)),
        hsvToHex(h + 180, sat, val),
        hsvToHex(h + 180, sat * 0.6, clamp(val + 0.18, 0, 1)),
      ];
    case 'analogous':
      return [
        hsvToHex(h - 32, sat, val),
        hsvToHex(h - 16, sat, val),
        hex,
        hsvToHex(h + 16, sat, val),
        hsvToHex(h + 32, sat, val),
      ];
    case 'triadic':
      return [hex, hsvToHex(h + 120, sat, val), hsvToHex(h + 240, sat, val)];
    case 'split':
      return [hex, hsvToHex(h + 150, sat, val), hsvToHex(h + 210, sat, val)];
  }
}

export function pointInPolygon(pt: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-10) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

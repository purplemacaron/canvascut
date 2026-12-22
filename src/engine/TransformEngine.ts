import type { ComicPanel, Point, Rect, TextLayerData, VectorObject } from '../types/document';
import type { SmartGuide } from '../types/tools';
import { pointInPolygon } from './math';
import { getObjectBounds } from './VectorEngine';

export type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export type Anchor9 = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br';

export interface TransformBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
}

export interface RasterTransformSession {
  layerId: string;
  bufferKey: string;
  beforeImage: ImageData;
  baseCanvas: HTMLCanvasElement;
  sourceCanvas: HTMLCanvasElement;
  origBounds: Rect;
  box: TransformBox;
  fromSelection: boolean;
}

let measureCanvas: HTMLCanvasElement | null = null;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  return measureCanvas.getContext('2d');
}

export function getRasterContentBounds(canvas: HTMLCanvasElement): Rect | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const w = canvas.width;
  const h = canvas.height;
  if (w <= 0 || h <= 0) return null;
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[rowOff + x * 4 + 3] > 4) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX + 1),
    height: Math.max(1, maxY - minY + 1),
  };
}

export function hitTestRasterPixel(canvas: HTMLCanvasElement, pt: Point, radius = 6): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const w = canvas.width;
  const h = canvas.height;
  const r = Math.max(1, Math.round(radius));
  const x0 = Math.max(0, Math.floor(pt.x) - r);
  const y0 = Math.max(0, Math.floor(pt.y) - r);
  const x1 = Math.min(w - 1, Math.floor(pt.x) + r);
  const y1 = Math.min(h - 1, Math.floor(pt.y) + r);
  if (x1 < x0 || y1 < y0) return false;
  const data = ctx.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 8) return true;
  }
  return false;
}

export function extractRasterTransformSource(
  targetCanvas: HTMLCanvasElement,
  selectionMask?: HTMLCanvasElement | null
): { baseCanvas: HTMLCanvasElement; sourceCanvas: HTMLCanvasElement; origBounds: Rect; fromSelection: boolean } | null {
  const w = targetCanvas.width;
  const h = targetCanvas.height;
  if (w <= 0 || h <= 0) return null;

  if (selectionMask) {
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d');
    if (!tctx) return null;
    tctx.drawImage(targetCanvas, 0, 0);
    tctx.globalCompositeOperation = 'destination-in';
    tctx.drawImage(selectionMask, 0, 0);
    tctx.globalCompositeOperation = 'source-over';

    const origBounds = getRasterContentBounds(tmp);
    if (!origBounds) return null;

    const sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = origBounds.width;
    sourceCanvas.height = origBounds.height;
    const sctx = sourceCanvas.getContext('2d');
    sctx?.drawImage(
      tmp,
      origBounds.x,
      origBounds.y,
      origBounds.width,
      origBounds.height,
      0,
      0,
      origBounds.width,
      origBounds.height
    );

    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = w;
    baseCanvas.height = h;
    const bctx = baseCanvas.getContext('2d');
    if (bctx) {
      bctx.drawImage(targetCanvas, 0, 0);
      bctx.globalCompositeOperation = 'destination-out';
      bctx.drawImage(selectionMask, 0, 0);
      bctx.globalCompositeOperation = 'source-over';
    }

    return { baseCanvas, sourceCanvas, origBounds, fromSelection: true };
  }

  const origBounds = getRasterContentBounds(targetCanvas);
  if (!origBounds) return null;

  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = origBounds.width;
  sourceCanvas.height = origBounds.height;
  const sctx = sourceCanvas.getContext('2d');
  sctx?.drawImage(
    targetCanvas,
    origBounds.x,
    origBounds.y,
    origBounds.width,
    origBounds.height,
    0,
    0,
    origBounds.width,
    origBounds.height
  );

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = w;
  baseCanvas.height = h;

  return { baseCanvas, sourceCanvas, origBounds, fromSelection: false };
}

export function renderRasterTransformPreview(
  targetCanvas: HTMLCanvasElement,
  baseCanvas: HTMLCanvasElement,
  sourceCanvas: HTMLCanvasElement,
  box: TransformBox
): void {
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  ctx.drawImage(baseCanvas, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  ctx.translate(cx, cy);
  if (box.rotation) ctx.rotate((box.rotation * Math.PI) / 180);
  ctx.scale(box.flipH ? -1 : 1, box.flipV ? -1 : 1);
  ctx.drawImage(sourceCanvas, -box.width / 2, -box.height / 2, box.width, box.height);
  ctx.restore();
}

export function measureTextBounds(td: TextLayerData): Rect {
  const ctx = getMeasureCtx();
  const lines = (td.text || ' ').split('\n');
  const fs = Math.max(8, td.fontSize || 48);
  const lh = td.lineHeight || 1.25;
  const ls = td.letterSpacing || 0;

  if (td.vertical) {
    const colW = fs * lh;
    const charH = fs * (1.05 + ls / Math.max(12, fs));
    const maxChars = Math.max(1, ...lines.map((l) => Array.from(l).length));
    const w = Math.max(40, lines.length * colW + (td.outlineWidth || 0) * 2);
    const h = Math.max(24, maxChars * charH + (td.outlineWidth || 0) * 2);
    const left = td.x - (lines.length - 1) * colW - colW / 2 - (td.outlineWidth || 0);
    const top = td.y - (td.outlineWidth || 0);
    return { x: left, y: top, width: w, height: h };
  }

  let maxLineW = 40;
  if (ctx) {
    const style = td.italic ? 'italic ' : '';
    ctx.font = `${style}${td.fontWeight || 700} ${fs}px ${td.fontFamily || "'Pretendard Variable', 'Pretendard', sans-serif"}`;
    for (const line of lines) {
      const chars = Array.from(line);
      let lw = 0;
      if (ls !== 0 && chars.length > 0) {
        lw = chars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0) + Math.max(0, chars.length - 1) * ls;
      } else {
        lw = ctx.measureText(line || ' ').width;
      }
      if (lw > maxLineW) maxLineW = lw;
    }
  } else {
    maxLineW = Math.max(40, ...lines.map((l) => l.length * fs * 0.65));
  }

  const outPad = td.outlineWidth || 0;
  const width = Math.max(40, maxLineW + outPad * 2);
  const height = Math.max(24, lines.length * fs * lh + outPad * 2);
  let x = td.x - outPad;
  if (td.align === 'center') x = td.x - width / 2;
  else if (td.align === 'right') x = td.x - width + outPad;
  const y = td.y - outPad;
  return { x, y, width, height };
}

export function hitTestTextLayer(td: TextLayerData, pt: Point, pad = 10): boolean {
  const b = measureTextBounds(td);
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  let lx = pt.x;
  let ly = pt.y;
  if (td.rotation) {
    const rad = (-td.rotation * Math.PI) / 180;
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    lx = cx + dx * Math.cos(rad) - dy * Math.sin(rad);
    ly = cy + dx * Math.sin(rad) + dy * Math.cos(rad);
  }
  return lx >= b.x - pad && lx <= b.x + b.width + pad && ly >= b.y - pad && ly <= b.y + b.height + pad;
}

export function getComicPanelBounds(panel: ComicPanel): Rect {
  if (panel.points.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of panel.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

export function moveComicPanel(panel: ComicPanel, dx: number, dy: number): ComicPanel {
  return {
    ...panel,
    points: panel.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
  };
}

export function scaleComicPanel(panel: ComicPanel, origBounds: Rect, nextBounds: Rect): ComicPanel {
  const ow = Math.max(1, origBounds.width);
  const oh = Math.max(1, origBounds.height);
  return {
    ...panel,
    points: panel.points.map((p) => ({
      x: nextBounds.x + ((p.x - origBounds.x) / ow) * nextBounds.width,
      y: nextBounds.y + ((p.y - origBounds.y) / oh) * nextBounds.height,
    })),
  };
}

function pointToSegmentDist(pt: Point, a: Point, b: Point): { dist: number; t: number } {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return { dist: Math.hypot(pt.x - a.x, pt.y - a.y), t: 0 };
  const t = ((pt.x - a.x) * vx + (pt.y - a.y) * vy) / lenSq;
  const tc = Math.max(0, Math.min(1, t));
  const px = a.x + tc * vx;
  const py = a.y + tc * vy;
  return { dist: Math.hypot(pt.x - px, pt.y - py), t };
}

export type ComicPanelHit =
  | { kind: 'vertex'; panelId: string; vertexIndex: number }
  | { kind: 'edge'; panelId: string; edgeIndex: number }
  | { kind: 'body'; panelId: string };

export function hitTestComicPanels(
  panels: ComicPanel[],
  pt: Point,
  vertexTol: number,
  edgeTol: number
): ComicPanelHit | null {
  // Check vertices & edges top-down first so handles win cleanly
  for (let i = panels.length - 1; i >= 0; i--) {
    const p = panels[i];
    for (let vi = 0; vi < p.points.length; vi++) {
      if (Math.hypot(pt.x - p.points[vi].x, pt.y - p.points[vi].y) <= vertexTol) {
        return { kind: 'vertex', panelId: p.id, vertexIndex: vi };
      }
    }
    for (let ei = 0; ei < p.points.length; ei++) {
      const a = p.points[ei];
      const b = p.points[(ei + 1) % p.points.length];
      const { dist, t } = pointToSegmentDist(pt, a, b);
      if (dist <= edgeTol && t > 0.08 && t < 0.92) {
        return { kind: 'edge', panelId: p.id, edgeIndex: ei };
      }
    }
  }
  for (let i = panels.length - 1; i >= 0; i--) {
    const p = panels[i];
    if (p.points.length >= 3 && pointInPolygon(pt, p.points)) {
      return { kind: 'body', panelId: p.id };
    }
  }
  return null;
}

export function moveComicPanelEdgeWithLinkedGutter(
  origPanels: ComicPanel[],
  panelId: string,
  edgeIndex: number,
  dx: number,
  dy: number,
  linkGutters: boolean
): ComicPanel[] {
  const target = origPanels.find((p) => p.id === panelId);
  if (!target || target.points.length < 3) return origPanels;
  const n = target.points.length;
  const i0 = ((edgeIndex % n) + n) % n;
  const i1 = (i0 + 1) % n;
  const a = target.points[i0];
  const b = target.points[i1];
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const len = Math.hypot(ex, ey);
  if (len < 1e-4) return origPanels;

  const tx = ex / len;
  const ty = ey / len;
  const nx = -ty;
  const ny = tx;
  const disp = dx * nx + dy * ny;
  const mx = nx * disp;
  const my = ny * disp;

  const projA = a.x * tx + a.y * ty;
  const projB = b.x * tx + b.y * ty;
  const minT = Math.min(projA, projB);
  const maxT = Math.max(projA, projB);
  const maxGutter = Math.max((target.gutterWidth || 20) * 2.2, 64);

  const shifts = new Map<string, Set<number>>();
  const mark = (pid: string, idx: number) => {
    let set = shifts.get(pid);
    if (!set) {
      set = new Set<number>();
      shifts.set(pid, set);
    }
    set.add(idx);
  };

  mark(panelId, i0);
  mark(panelId, i1);

  if (linkGutters) {
    for (const other of origPanels) {
      if (other.id === panelId || other.points.length < 3) continue;
      const m = other.points.length;
      let bestEdge = -1;
      let bestDist = Infinity;
      for (let ei = 0; ei < m; ei++) {
        const c = other.points[ei];
        const d = other.points[(ei + 1) % m];
        const cx = d.x - c.x;
        const cy = d.y - c.y;
        const clen = Math.hypot(cx, cy);
        if (clen < 1e-4) continue;
        const cross = Math.abs((tx * cy - ty * cx) / clen);
        if (cross >= 0.08) continue;

        const perpC = Math.abs((c.x - a.x) * nx + (c.y - a.y) * ny);
        if (perpC > maxGutter) continue;

        const pC = c.x * tx + c.y * ty;
        const pD = d.x * tx + d.y * ty;
        const oMin = Math.min(pC, pD);
        const oMax = Math.max(pC, pD);
        const overlap = Math.min(maxT, oMax) - Math.max(minT, oMin);
        if (overlap <= 12) continue;

        if (perpC < bestDist) {
          bestDist = perpC;
          bestEdge = ei;
        }
      }
      if (bestEdge >= 0) {
        mark(other.id, bestEdge);
        mark(other.id, (bestEdge + 1) % m);
      }
    }
  }

  return origPanels.map((p) => {
    const idxs = shifts.get(p.id);
    if (!idxs) return p;
    return {
      ...p,
      points: p.points.map((pt, idx) => (idxs.has(idx) ? { x: pt.x + mx, y: pt.y + my } : pt)),
    };
  });
}

export function scaleVectorObject(obj: VectorObject, origBounds: Rect, nextBounds: Rect): VectorObject {
  const ow = Math.max(1, origBounds.width);
  const oh = Math.max(1, origBounds.height);
  const mapX = (px: number) => nextBounds.x + ((px - origBounds.x) / ow) * nextBounds.width;
  const mapY = (py: number) => nextBounds.y + ((py - origBounds.y) / oh) * nextBounds.height;

  if (obj.kind === 'path' && obj.nodes) {
    const nodes = obj.nodes.map((n) => ({
      ...n,
      x: mapX(n.x),
      y: mapY(n.y),
      cp1x: n.cp1x !== undefined ? mapX(n.cp1x) : undefined,
      cp1y: n.cp1y !== undefined ? mapY(n.cp1y) : undefined,
      cp2x: n.cp2x !== undefined ? mapX(n.cp2x) : undefined,
      cp2y: n.cp2y !== undefined ? mapY(n.cp2y) : undefined,
    }));
    return {
      ...obj,
      x: nextBounds.x,
      y: nextBounds.y,
      width: nextBounds.width,
      height: nextBounds.height,
      nodes,
    };
  }

  if (obj.kind === 'line' || obj.kind === 'arrow') {
    const x1 = mapX(obj.x);
    const y1 = mapY(obj.y);
    const x2 = mapX(obj.x2 ?? obj.x + obj.width);
    const y2 = mapY(obj.y2 ?? obj.y + obj.height);
    return {
      ...obj,
      x: x1,
      y: y1,
      x2,
      y2,
      width: Math.max(1, Math.abs(x2 - x1)),
      height: Math.max(1, Math.abs(y2 - y1)),
    };
  }

  return {
    ...obj,
    x: nextBounds.x,
    y: nextBounds.y,
    width: nextBounds.width,
    height: nextBounds.height,
  };
}

export function computeResizedBounds(
  orig: Rect,
  handle: HandleId,
  dx: number,
  dy: number,
  keepAspect: boolean,
  rotationDeg = 0,
  minSize = 12
): Rect {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Project world delta into object local unrotated space
  const ldx = dx * cos + dy * sin;
  const ldy = -dx * sin + dy * cos;

  const hw = orig.width / 2;
  const hh = orig.height / 2;
  let l = -hw;
  let r = hw;
  let t = -hh;
  let b = hh;

  if (handle.includes('w')) l += ldx;
  if (handle.includes('e')) r += ldx;
  if (handle.includes('n')) t += ldy;
  if (handle.includes('s')) b += ldy;

  if (r - l < minSize) {
    if (handle.includes('w')) l = r - minSize;
    else r = l + minSize;
  }
  if (b - t < minSize) {
    if (handle.includes('n')) t = b - minSize;
    else b = t + minSize;
  }

  const isCorner = handle.length === 2;
  if (keepAspect && isCorner && orig.height > 0 && orig.width > 0) {
    const aspect = orig.width / orig.height;
    let w = r - l;
    let h = b - t;
    if (w / Math.max(1, h) > aspect) {
      w = Math.max(minSize, h * aspect);
    } else {
      h = Math.max(minSize, w / aspect);
    }
    if (handle.includes('w')) l = r - w;
    else r = l + w;
    if (handle.includes('n')) t = b - h;
    else b = t + h;
  }

  const newW = Math.max(minSize, r - l);
  const newH = Math.max(minSize, b - t);
  const lcx = (l + r) / 2;
  const lcy = (t + b) / 2;
  const wcx = lcx * cos - lcy * sin;
  const wcy = lcx * sin + lcy * cos;

  const origCx = orig.x + orig.width / 2;
  const origCy = orig.y + orig.height / 2;
  return {
    x: origCx + wcx - newW / 2,
    y: origCy + wcy - newH / 2,
    width: newW,
    height: newH,
  };
}

export function computeGenericSmartGuides(
  movingBounds: Rect,
  peerRects: Rect[],
  docW: number,
  docH: number,
  threshold = 6
): { dx: number; dy: number; guides: SmartGuide[] } {
  const xTargets = [0, docW / 2, docW];
  const yTargets = [0, docH / 2, docH];
  for (const b of peerRects) {
    xTargets.push(b.x, b.x + b.width / 2, b.x + b.width);
    yTargets.push(b.y, b.y + b.height / 2, b.y + b.height);
  }

  const mXs = [movingBounds.x, movingBounds.x + movingBounds.width / 2, movingBounds.x + movingBounds.width];
  const mYs = [movingBounds.y, movingBounds.y + movingBounds.height / 2, movingBounds.y + movingBounds.height];

  let bestDx = 0;
  let bestXDist = threshold + 1;
  let snapX: number | null = null;
  for (const mx of mXs) {
    for (const tx of xTargets) {
      const d = Math.abs(tx - mx);
      if (d < bestXDist) {
        bestXDist = d;
        bestDx = tx - mx;
        snapX = tx;
      }
    }
  }

  let bestDy = 0;
  let bestYDist = threshold + 1;
  let snapY: number | null = null;
  for (const my of mYs) {
    for (const ty of yTargets) {
      const d = Math.abs(ty - my);
      if (d < bestYDist) {
        bestYDist = d;
        bestDy = ty - my;
        snapY = ty;
      }
    }
  }

  const guides: SmartGuide[] = [];
  if (snapX !== null) guides.push({ axis: 'x', position: snapX, start: 0, end: docH });
  if (snapY !== null) guides.push({ axis: 'y', position: snapY, start: 0, end: docW });
  return { dx: snapX !== null ? bestDx : 0, dy: snapY !== null ? bestDy : 0, guides };
}

export function getAnchorOffset(oldW: number, oldH: number, newW: number, newH: number, anchor: Anchor9): Point {
  const dx = newW - oldW;
  const dy = newH - oldH;
  const x = anchor.endsWith('l') ? 0 : anchor.endsWith('r') ? dx : dx / 2;
  const y = anchor.startsWith('t') ? 0 : anchor.startsWith('b') ? dy : dy / 2;
  return { x, y };
}

export function resizeImageCanvas(
  src: HTMLCanvasElement,
  newW: number,
  newH: number,
  mode: 'scale' | 'crop',
  anchor: Anchor9 = 'mc',
  fillBg?: string
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(newW));
  out.height = Math.max(1, Math.round(newH));
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  if (fillBg) {
    ctx.fillStyle = fillBg;
    ctx.fillRect(0, 0, out.width, out.height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (mode === 'scale') {
    ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, out.width, out.height);
  } else {
    const off = getAnchorOffset(src.width, src.height, out.width, out.height, anchor);
    ctx.drawImage(src, off.x, off.y);
  }
  return out;
}

export function collectPeerRects(
  layers: { id: string; visible: boolean; type: string; vectorObjects?: VectorObject[]; textData?: TextLayerData; comicBubbles?: { id: string; x: number; y: number; width: number; height: number }[]; comicPanels?: ComicPanel[] }[],
  exclude: { vectorIds?: Set<string>; textLayerId?: string; bubbleId?: string; panelId?: string } = {}
): Rect[] {
  const rects: Rect[] = [];
  for (const l of layers) {
    if (!l.visible) continue;
    if (l.type === 'vector' && l.vectorObjects) {
      for (const o of l.vectorObjects) {
        if (!o.visible || exclude.vectorIds?.has(o.id)) continue;
        rects.push(getObjectBounds(o));
      }
    } else if (l.type === 'text' && l.textData && l.id !== exclude.textLayerId) {
      rects.push(measureTextBounds(l.textData));
    } else if (l.type === 'comic-bubble' && l.comicBubbles) {
      for (const b of l.comicBubbles) {
        if (b.id === exclude.bubbleId) continue;
        rects.push({ x: b.x - b.width / 2, y: b.y - b.height / 2, width: b.width, height: b.height });
      }
    } else if (l.type === 'comic-panel' && l.comicPanels) {
      for (const p of l.comicPanels) {
        if (p.id === exclude.panelId) continue;
        rects.push(getComicPanelBounds(p));
      }
    }
  }
  return rects;
}

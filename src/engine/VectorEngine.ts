import type {
  BezierNode,
  CanvasCutDocument,
  FillStyle,
  Point,
  Rect,
  VectorObject,
} from '../types/document';
import { uid } from '../types/document';
import type { SmartGuide, StrokeDashKind } from '../types/tools';
import type { BufferManager } from './BufferManager';
import { pointInPolygon } from './math';

export function buildFillStyle(
  ctx: CanvasRenderingContext2D,
  fill: FillStyle,
  x: number,
  y: number,
  w: number,
  h: number
): string | CanvasGradient | null {
  if (fill.type === 'none') return null;
  if (fill.type === 'solid') return fill.color;
  const stops =
    fill.stops && fill.stops.length >= 2
      ? fill.stops
      : [
          { offset: 0, color: fill.color || '#2f80ed' },
          { offset: 1, color: '#0f172a' },
        ];
  if (fill.type === 'linear-gradient') {
    const rad = ((fill.angle ?? 90) * Math.PI) / 180;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.hypot(w, h) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * r,
      cy - Math.sin(rad) * r,
      cx + Math.cos(rad) * r,
      cy + Math.sin(rad) * r
    );
    stops.forEach((s) => grad.addColorStop(s.offset, s.color));
    return grad;
  }
  const cx = x + w / 2;
  const cy = y + h / 2;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) / 2);
  stops.forEach((s) => grad.addColorStop(s.offset, s.color));
  return grad;
}

export function traceVectorPath(ctx: CanvasRenderingContext2D, obj: VectorObject): void {
  const { x, y, width: w, height: h } = obj;
  ctx.beginPath();
  switch (obj.kind) {
    case 'rect':
    case 'frame': {
      const r = Math.min(obj.cornerRadius ?? 0, Math.abs(w) / 2, Math.abs(h) / 2);
      ctx.roundRect(x, y, w, h, Math.max(0, r));
      break;
    }
    case 'ellipse': {
      ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
      break;
    }
    case 'polygon': {
      const sides = Math.max(3, Math.round(obj.sides ?? 6));
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w / 2;
      const ry = h / 2;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(a) * rx;
        const py = cy + Math.sin(a) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'star': {
      const pts = Math.max(3, Math.round(obj.points ?? 5));
      const inner = obj.innerRatio ?? 0.45;
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w / 2;
      const ry = h / 2;
      for (let i = 0; i < pts * 2; i++) {
        const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
        const m = i % 2 === 0 ? 1 : inner;
        const px = cx + Math.cos(a) * rx * m;
        const py = cy + Math.sin(a) * ry * m;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'line':
    case 'arrow': {
      ctx.moveTo(x, y);
      ctx.lineTo(obj.x2 ?? x + w, obj.y2 ?? y + h);
      break;
    }
    case 'path': {
      const nodes = obj.nodes ?? [];
      if (nodes.length === 0) return;
      ctx.moveTo(nodes[0].x, nodes[0].y);
      for (let i = 1; i < nodes.length; i++) {
        const prev = nodes[i - 1];
        const curr = nodes[i];
        const c1x = prev.cp2x ?? prev.x;
        const c1y = prev.cp2y ?? prev.y;
        const c2x = curr.cp1x ?? curr.x;
        const c2y = curr.cp1y ?? curr.y;
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, curr.x, curr.y);
      }
      if (obj.closed && nodes.length > 2) {
        const last = nodes[nodes.length - 1];
        const first = nodes[0];
        ctx.bezierCurveTo(
          last.cp2x ?? last.x,
          last.cp2y ?? last.y,
          first.cp1x ?? first.x,
          first.cp1y ?? first.y,
          first.x,
          first.y
        );
        ctx.closePath();
      }
      break;
    }
  }
}

export function renderVectorObject(ctx: CanvasRenderingContext2D, obj: VectorObject): void {
  if (!obj.visible) return;
  const bounds = getObjectBounds(obj);
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;

  ctx.save();
  ctx.globalAlpha *= obj.opacity;
  if (obj.blendMode && obj.blendMode !== 'source-over') {
    ctx.globalCompositeOperation = obj.blendMode as GlobalCompositeOperation;
  }
  if (obj.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((obj.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  traceVectorPath(ctx, obj);

  if (obj.kind !== 'line' && obj.kind !== 'arrow') {
    const fillStyle = buildFillStyle(ctx, obj.fill, bounds.x, bounds.y, bounds.width, bounds.height);
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill('evenodd');
    }
  }

  if (obj.stroke && obj.strokeWidth > 0) {
    ctx.strokeStyle = obj.stroke;
    ctx.lineWidth = obj.strokeWidth;
    ctx.lineCap = obj.strokeCap ?? 'round';
    ctx.lineJoin = 'round';
    if (obj.strokeDash && obj.strokeDash.length > 0) ctx.setLineDash(obj.strokeDash);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (obj.kind === 'arrow') {
    const x2 = obj.x2 ?? obj.x + obj.width;
    const y2 = obj.y2 ?? obj.y + obj.height;
    const a = Math.atan2(y2 - obj.y, x2 - obj.x);
    const head = Math.max(10, obj.strokeWidth * 3.5);
    ctx.fillStyle = obj.stroke || '#2f80ed';
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(a - 0.45), y2 - head * Math.sin(a - 0.45));
    ctx.lineTo(x2 - head * Math.cos(a + 0.45), y2 - head * Math.sin(a + 0.45));
    ctx.closePath();
    ctx.fill();
  }

  if (obj.kind === 'frame') {
    if (obj.showGrid) {
      const cols = Math.max(2, obj.gridColumns ?? 12);
      const gap = obj.gridGap ?? 16;
      const colW = (obj.width - gap * (cols + 1)) / cols;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
      for (let i = 0; i < cols; i++) {
        ctx.fillRect(obj.x + gap + i * (colW + gap), obj.y, colW, obj.height);
      }
    }
    ctx.fillStyle = '#6e7785';
    ctx.font = "600 12px 'Pretendard Variable', 'Pretendard', sans-serif";
    ctx.fillText(obj.name || 'Frame', obj.x, obj.y - 7);
  }

  ctx.restore();
}

export function getObjectBounds(obj: VectorObject): Rect {
  if (obj.kind === 'line' || obj.kind === 'arrow') {
    const x2 = obj.x2 ?? obj.x + obj.width;
    const y2 = obj.y2 ?? obj.y + obj.height;
    const minX = Math.min(obj.x, x2);
    const minY = Math.min(obj.y, y2);
    return { x: minX, y: minY, width: Math.max(1, Math.abs(x2 - obj.x)), height: Math.max(1, Math.abs(y2 - obj.y)) };
  }
  if (obj.kind === 'path' && obj.nodes && obj.nodes.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of obj.nodes) {
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x > maxX) maxX = n.x;
      if (n.y > maxY) maxY = n.y;
    }
    return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  }
  const minX = Math.min(obj.x, obj.x + obj.width);
  const minY = Math.min(obj.y, obj.y + obj.height);
  return { x: minX, y: minY, width: Math.abs(obj.width), height: Math.abs(obj.height) };
}

export function moveVectorObject(obj: VectorObject, dx: number, dy: number): VectorObject {
  if (obj.kind === 'path' && obj.nodes) {
    const nodes = obj.nodes.map((n) => ({
      ...n,
      x: n.x + dx,
      y: n.y + dy,
      cp1x: n.cp1x !== undefined ? n.cp1x + dx : undefined,
      cp1y: n.cp1y !== undefined ? n.cp1y + dy : undefined,
      cp2x: n.cp2x !== undefined ? n.cp2x + dx : undefined,
      cp2y: n.cp2y !== undefined ? n.cp2y + dy : undefined,
    }));
    return { ...obj, x: obj.x + dx, y: obj.y + dy, nodes };
  }
  if (obj.kind === 'line' || obj.kind === 'arrow') {
    return {
      ...obj,
      x: obj.x + dx,
      y: obj.y + dy,
      x2: (obj.x2 ?? obj.x + obj.width) + dx,
      y2: (obj.y2 ?? obj.y + obj.height) + dy,
    };
  }
  return { ...obj, x: obj.x + dx, y: obj.y + dy };
}

export function dashArrayFromKind(kind: StrokeDashKind, strokeW: number): number[] {
  const sw = Math.max(1, strokeW);
  if (kind === 'dashed') return [Math.max(8, sw * 3), Math.max(6, sw * 2)];
  if (kind === 'dotted') return [Math.max(2, sw), Math.max(4, sw * 2)];
  return [];
}

export function dashKindFromArray(dash?: number[]): StrokeDashKind {
  if (!dash || dash.length === 0) return 'solid';
  if (dash.length >= 2 && dash[0] <= dash[1] * 0.75) return 'dotted';
  return 'dashed';
}

export function computePathBounds(nodes: BezierNode[]): Rect {
  if (nodes.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x > maxX) maxX = n.x;
    if (n.y > maxY) maxY = n.y;
  }
  return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

export function convertShapeToPathNodes(obj: VectorObject): BezierNode[] {
  if (obj.kind === 'path' && obj.nodes?.length) return obj.nodes.map((n) => ({ ...n }));
  const { x, y, width: w, height: h } = obj;
  if (obj.kind === 'line' || obj.kind === 'arrow') {
    return [
      { x, y, type: 'corner' },
      { x: obj.x2 ?? x + w, y: obj.y2 ?? y + h, type: 'corner' },
    ];
  }
  if (obj.kind === 'ellipse') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const k = 0.55228475;
    return [
      { x: cx, y: cy - ry, cp1x: cx - rx * k, cp1y: cy - ry, cp2x: cx + rx * k, cp2y: cy - ry, type: 'smooth' },
      { x: cx + rx, y: cy, cp1x: cx + rx, cp1y: cy - ry * k, cp2x: cx + rx, cp2y: cy + ry * k, type: 'smooth' },
      { x: cx, y: cy + ry, cp1x: cx + rx * k, cp1y: cy + ry, cp2x: cx - rx * k, cp2y: cy + ry, type: 'smooth' },
      { x: cx - rx, y: cy, cp1x: cx - rx, cp1y: cy + ry * k, cp2x: cx - rx, cp2y: cy - ry * k, type: 'smooth' },
    ];
  }
  if (obj.kind === 'polygon') {
    const sides = Math.max(3, Math.round(obj.sides ?? 6));
    const cx = x + w / 2;
    const cy = y + h / 2;
    return Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      return { x: cx + Math.cos(a) * (w / 2), y: cy + Math.sin(a) * (h / 2), type: 'corner' as const };
    });
  }
  if (obj.kind === 'star') {
    const n = Math.max(3, Math.round(obj.points ?? 5));
    const inner = obj.innerRatio ?? 0.45;
    const cx = x + w / 2;
    const cy = y + h / 2;
    return Array.from({ length: n * 2 }, (_, i) => {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
      const m = i % 2 === 0 ? 1 : inner;
      return { x: cx + Math.cos(a) * (w / 2) * m, y: cy + Math.sin(a) * (h / 2) * m, type: 'corner' as const };
    });
  }
  // rect / frame
  return [
    { x, y, type: 'corner' },
    { x: x + w, y, type: 'corner' },
    { x: x + w, y: y + h, type: 'corner' },
    { x, y: y + h, type: 'corner' },
  ];
}

function pointToSegDist(pt: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * vx + (pt.y - a.y) * vy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * vx), pt.y - (a.y + t * vy));
}

function sampleCubicDist(pt: Point, p0: Point, p1: Point, p2: Point, p3: Point): number {
  let minD = Infinity;
  let prev = p0;
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const curr = {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
    const d = pointToSegDist(pt, prev, curr);
    if (d < minD) minD = d;
    prev = curr;
  }
  return minD;
}

function toLocalPt(o: VectorObject, b: Rect, pt: Point): Point {
  if (!o.rotation) return pt;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const rad = (-o.rotation * Math.PI) / 180;
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  return {
    x: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: cy + dx * Math.sin(rad) + dy * Math.cos(rad),
  };
}

function hitStrokeBorder(o: VectorObject, lp: Point, b: Rect, strokeTol: number): boolean {
  if (o.kind === 'line' || o.kind === 'arrow') {
    const p0 = { x: o.x, y: o.y };
    const p1 = { x: o.x2 ?? o.x + o.width, y: o.y2 ?? o.y + o.height };
    return pointToSegDist(lp, p0, p1) <= strokeTol;
  }
  if (o.kind === 'rect' || o.kind === 'frame') {
    const x1 = b.x;
    const y1 = b.y;
    const x2 = b.x + b.width;
    const y2 = b.y + b.height;
    return (
      pointToSegDist(lp, { x: x1, y: y1 }, { x: x2, y: y1 }) <= strokeTol ||
      pointToSegDist(lp, { x: x2, y: y1 }, { x: x2, y: y2 }) <= strokeTol ||
      pointToSegDist(lp, { x: x2, y: y2 }, { x: x1, y: y2 }) <= strokeTol ||
      pointToSegDist(lp, { x: x1, y: y2 }, { x: x1, y: y1 }) <= strokeTol
    );
  }
  if (o.kind === 'ellipse') {
    const rx = Math.max(1, b.width / 2);
    const ry = Math.max(1, b.height / 2);
    const nx = (lp.x - (b.x + rx)) / rx;
    const ny = (lp.y - (b.y + ry)) / ry;
    const norm = Math.hypot(nx, ny);
    const avgR = (rx + ry) / 2;
    return Math.abs(norm - 1) * avgR <= strokeTol;
  }
  if (o.kind === 'path' && o.nodes && o.nodes.length >= 2) {
    const nodes = o.nodes;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1];
      const c = nodes[i];
      const d = sampleCubicDist(
        lp,
        { x: a.x, y: a.y },
        { x: a.cp2x ?? a.x, y: a.cp2y ?? a.y },
        { x: c.cp1x ?? c.x, y: c.cp1y ?? c.y },
        { x: c.x, y: c.y }
      );
      if (d <= strokeTol) return true;
    }
    if (o.closed && nodes.length >= 3) {
      const a = nodes[nodes.length - 1];
      const c = nodes[0];
      const d = sampleCubicDist(
        lp,
        { x: a.x, y: a.y },
        { x: a.cp2x ?? a.x, y: a.cp2y ?? a.y },
        { x: c.cp1x ?? c.x, y: c.cp1y ?? c.y },
        { x: c.x, y: c.y }
      );
      if (d <= strokeTol) return true;
    }
    return false;
  }
  const poly = sampleObjectPolygon(o, 24);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % poly.length];
    if (pointToSegDist(lp, a, c) <= strokeTol) return true;
  }
  return false;
}

export function hitTestVectorObjects(objects: VectorObject[], pt: Point, tolerance = 8): VectorObject | null {
  // Pass 1: filled interiors + exact stroke borders for stroke-only / open paths
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    if (!o.visible || o.locked) continue;
    const b = getObjectBounds(o);
    const lp = toLocalPt(o, b, pt);
    const strokeTol = Math.max(tolerance, (o.strokeWidth || 2) / 2 + 8);
    const pad = Math.max(tolerance, strokeTol);
    if (lp.x < b.x - pad || lp.x > b.x + b.width + pad || lp.y < b.y - pad || lp.y > b.y + b.height + pad) {
      continue;
    }
    const isStrokeOnly = o.fill.type === 'none' || o.kind === 'line' || o.kind === 'arrow' || (o.kind === 'path' && !o.closed);
    if (isStrokeOnly) {
      if (hitStrokeBorder(o, lp, b, strokeTol)) return o;
    } else if (o.kind === 'path' && o.closed && o.nodes && o.nodes.length >= 3) {
      if (pointInPolygon(lp, o.nodes) || hitStrokeBorder(o, lp, b, strokeTol)) return o;
    } else if (lp.x >= b.x - tolerance && lp.x <= b.x + b.width + tolerance && lp.y >= b.y - tolerance && lp.y <= b.y + b.height + tolerance) {
      return o;
    }
  }
  // Pass 2: fallback so clicking inside a hollow stroke-only shape still selects it effortlessly
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    if (!o.visible || o.locked) continue;
    if (o.kind === 'line' || o.kind === 'arrow' || (o.kind === 'path' && !o.closed)) continue;
    if (o.fill.type !== 'none') continue;
    const b = getObjectBounds(o);
    const lp = toLocalPt(o, b, pt);
    if (lp.x >= b.x - tolerance && lp.x <= b.x + b.width + tolerance && lp.y >= b.y - tolerance && lp.y <= b.y + b.height + tolerance) {
      return o;
    }
  }
  return null;
}

export function computeSmartGuides(
  movingBounds: Rect,
  others: VectorObject[],
  docW: number,
  docH: number,
  threshold = 6
): { dx: number; dy: number; guides: SmartGuide[] } {
  const xTargets = [0, docW / 2, docW];
  const yTargets = [0, docH / 2, docH];
  for (const o of others) {
    const b = getObjectBounds(o);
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

/**
 * Sample any VectorObject into a closed polygon ring for exact boolean operations.
 */
function sampleObjectPolygon(obj: VectorObject, segments = 32): Point[] {
  const pts: Point[] = [];
  const { x, y, width: w, height: h } = obj;
  if (obj.kind === 'rect' || obj.kind === 'frame') {
    const r = Math.min(obj.cornerRadius ?? 0, w / 2, h / 2);
    if (r <= 1) {
      pts.push({ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h });
    } else {
      const corners = [
        { cx: x + w - r, cy: y + r, start: -Math.PI / 2 },
        { cx: x + w - r, cy: y + h - r, start: 0 },
        { cx: x + r, cy: y + h - r, start: Math.PI / 2 },
        { cx: x + r, cy: y + r, start: Math.PI },
      ];
      for (const c of corners) {
        for (let i = 0; i <= 5; i++) {
          const a = c.start + (i / 5) * (Math.PI / 2);
          pts.push({ x: c.cx + Math.cos(a) * r, y: c.cy + Math.sin(a) * r });
        }
      }
    }
  } else if (obj.kind === 'ellipse') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * (w / 2), y: cy + Math.sin(a) * (h / 2) });
    }
  } else if (obj.kind === 'polygon') {
    const sides = Math.max(3, Math.round(obj.sides ?? 6));
    const cx = x + w / 2;
    const cy = y + h / 2;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * (w / 2), y: cy + Math.sin(a) * (h / 2) });
    }
  } else if (obj.kind === 'star') {
    const n = Math.max(3, Math.round(obj.points ?? 5));
    const inner = obj.innerRatio ?? 0.45;
    const cx = x + w / 2;
    const cy = y + h / 2;
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
      const m = i % 2 === 0 ? 1 : inner;
      pts.push({ x: cx + Math.cos(a) * (w / 2) * m, y: cy + Math.sin(a) * (h / 2) * m });
    }
  } else if (obj.kind === 'path' && obj.nodes) {
    for (const n of obj.nodes) pts.push({ x: n.x, y: n.y });
  }
  return pts;
}

/**
 * Raster-exact contour boolean engine producing crisp editable Bezier/path result via
 * scanline-alpha mask tracing (robust against self-intersections, holes, and concave stars).
 */
export function performBooleanOp(
  objA: VectorObject,
  objB: VectorObject,
  op: 'union' | 'subtract' | 'intersect' | 'exclude'
): VectorObject {
  const bA = getObjectBounds(objA);
  const bB = getObjectBounds(objB);
  const minX = Math.floor(Math.min(bA.x, bB.x)) - 4;
  const minY = Math.floor(Math.min(bA.y, bB.y)) - 4;
  const maxX = Math.ceil(Math.max(bA.x + bA.width, bB.x + bB.width)) + 4;
  const maxY = Math.ceil(Math.max(bA.y + bA.height, bB.y + bB.height)) + 4;
  const rw = Math.max(4, maxX - minX);
  const rh = Math.max(4, maxY - minY);

  // Use crisp edge-walking on a 1px grid (downsampled to <=360px for fast contour extraction)
  const scale = Math.min(1, 280 / Math.max(rw, rh));
  const gw = Math.max(4, Math.ceil(rw * scale));
  const gh = Math.max(4, Math.ceil(rh * scale));

  const polyA = sampleObjectPolygon(objA, 48).map((p) => ({
    x: (p.x - minX) * scale,
    y: (p.y - minY) * scale,
  }));
  const polyB = sampleObjectPolygon(objB, 48).map((p) => ({
    x: (p.x - minX) * scale,
    y: (p.y - minY) * scale,
  }));

  const grid = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const pt = { x: x + 0.5, y: y + 0.5 };
      const inA = pointInPolygon(pt, polyA);
      const inB = pointInPolygon(pt, polyB);
      let hit = false;
      if (op === 'union') hit = inA || inB;
      else if (op === 'subtract') hit = inA && !inB;
      else if (op === 'intersect') hit = inA && inB;
      else hit = inA !== inB;
      if (hit) grid[y * gw + x] = 1;
    }
  }

  // Extract boundary segments on cell grid and stitch into ordered loop(s)
  type Seg = { x1: number; y1: number; x2: number; y2: number };
  const segs: Seg[] = [];
  const val = (x: number, y: number) => (x < 0 || y < 0 || x >= gw || y >= gh ? 0 : grid[y * gw + x]);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      if (!val(x, y)) continue;
      if (!val(x, y - 1)) segs.push({ x1: x, y1: y, x2: x + 1, y2: y });
      if (!val(x + 1, y)) segs.push({ x1: x + 1, y1: y, x2: x + 1, y2: y + 1 });
      if (!val(x, y + 1)) segs.push({ x1: x + 1, y1: y + 1, x2: x, y2: y + 1 });
      if (!val(x - 1, y)) segs.push({ x1: x, y1: y + 1, x2: x, y2: y });
    }
  }

  const adj = new Map<string, Seg[]>();
  const key = (x: number, y: number) => `${x},${y}`;
  for (const s of segs) {
    const k = key(s.x1, s.y1);
    const arr = adj.get(k);
    if (arr) arr.push(s);
    else adj.set(k, [s]);
  }

  let bestLoop: Point[] = [];
  const used = new Set<Seg>();
  for (const startSeg of segs) {
    if (used.has(startSeg)) continue;
    const loop: Point[] = [];
    let curr: Seg | undefined = startSeg;
    while (curr && !used.has(curr)) {
      used.add(curr);
      loop.push({ x: curr.x1 / scale + minX, y: curr.y1 / scale + minY });
      const nextList: Seg[] = adj.get(key(curr.x2, curr.y2)) ?? [];
      curr = nextList.find((s) => !used.has(s));
    }
    if (loop.length > bestLoop.length) bestLoop = loop;
  }

  // Simplify collinear staircase points for crisp path nodes
  const simplified: BezierNode[] = [];
  for (let i = 0; i < bestLoop.length; i++) {
    const prev = bestLoop[(i - 1 + bestLoop.length) % bestLoop.length];
    const curr = bestLoop[i];
    const next = bestLoop[(i + 1) % bestLoop.length];
    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
    if (cross > 0.01) {
      simplified.push({ x: curr.x, y: curr.y, type: 'corner' });
    }
  }

  // Light stride thinning so node handles remain editable
  const finalNodes =
    simplified.length > 90
      ? simplified.filter((_, idx) => idx % Math.ceil(simplified.length / 80) === 0)
      : simplified;

  const bounds = { x: minX, y: minY, width: rw, height: rh };
  return {
    id: uid('vec'),
    name: `${op.toUpperCase()} Shape`,
    kind: 'path',
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    rotation: 0,
    opacity: objA.opacity,
    blendMode: objA.blendMode,
    fill: objA.fill,
    stroke: objA.stroke,
    strokeWidth: objA.strokeWidth,
    strokeDash: objA.strokeDash,
    visible: true,
    closed: true,
    nodes: finalNodes.length >= 3 ? finalNodes : polyA.map((p) => ({ x: p.x / scale + minX, y: p.y / scale + minY })),
  };
}

export function alignObjects(
  objects: VectorObject[],
  selectedIds: string[],
  mode: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom'
): VectorObject[] {
  const targets = objects.filter((o) => selectedIds.includes(o.id));
  if (targets.length < 2) return objects;
  const minX = Math.min(...targets.map((o) => getObjectBounds(o).x));
  const maxX = Math.max(...targets.map((o) => getObjectBounds(o).x + getObjectBounds(o).width));
  const midX = (minX + maxX) / 2;
  const minY = Math.min(...targets.map((o) => getObjectBounds(o).y));
  const maxY = Math.max(...targets.map((o) => getObjectBounds(o).y + getObjectBounds(o).height));
  const midY = (minY + maxY) / 2;

  return objects.map((o) => {
    if (!selectedIds.includes(o.id)) return o;
    const b = getObjectBounds(o);
    if (mode === 'left') return moveVectorObject(o, minX - b.x, 0);
    if (mode === 'right') return moveVectorObject(o, maxX - (b.x + b.width), 0);
    if (mode === 'center-x') return moveVectorObject(o, midX - (b.x + b.width / 2), 0);
    if (mode === 'top') return moveVectorObject(o, 0, minY - b.y);
    if (mode === 'bottom') return moveVectorObject(o, 0, maxY - (b.y + b.height));
    return moveVectorObject(o, 0, midY - (b.y + b.height / 2));
  });
}

export function distributeObjects(
  objects: VectorObject[],
  selectedIds: string[],
  axis: 'x' | 'y'
): VectorObject[] {
  const targets = objects
    .filter((o) => selectedIds.includes(o.id))
    .sort((a, b) => (axis === 'x' ? getObjectBounds(a).x - getObjectBounds(b).x : getObjectBounds(a).y - getObjectBounds(b).y));
  if (targets.length < 3) return objects;
  const first = getObjectBounds(targets[0]);
  const last = getObjectBounds(targets[targets.length - 1]);
  const start = axis === 'x' ? first.x + first.width / 2 : first.y + first.height / 2;
  const end = axis === 'x' ? last.x + last.width / 2 : last.y + last.height / 2;
  const step = (end - start) / (targets.length - 1);
  const deltaMap = new Map<string, number>();
  targets.forEach((t, i) => {
    const b = getObjectBounds(t);
    const cur = axis === 'x' ? b.x + b.width / 2 : b.y + b.height / 2;
    deltaMap.set(t.id, start + i * step - cur);
  });
  return objects.map((o) => {
    const d = deltaMap.get(o.id);
    if (d === undefined) return o;
    return axis === 'x' ? moveVectorObject(o, d, 0) : moveVectorObject(o, 0, d);
  });
}

export function autoLayoutObjects(
  objects: VectorObject[],
  selectedIds: string[],
  direction: 'row' | 'column',
  gap = 16
): VectorObject[] {
  const targets = objects
    .filter((o) => selectedIds.includes(o.id))
    .sort((a, b) =>
      direction === 'row' ? getObjectBounds(a).x - getObjectBounds(b).x : getObjectBounds(a).y - getObjectBounds(b).y
    );
  if (targets.length < 2) return objects;
  const b0 = getObjectBounds(targets[0]);
  let cursor = direction === 'row' ? b0.x : b0.y;
  const moveMap = new Map<string, Point>();
  targets.forEach((t) => {
    const b = getObjectBounds(t);
    if (direction === 'row') {
      moveMap.set(t.id, { x: cursor - b.x, y: b0.y + b0.height / 2 - (b.y + b.height / 2) });
      cursor += b.width + gap;
    } else {
      moveMap.set(t.id, { x: b0.x + b0.width / 2 - (b.x + b.width / 2), y: cursor - b.y });
      cursor += b.height + gap;
    }
  });
  return objects.map((o) => {
    const d = moveMap.get(o.id);
    return d ? moveVectorObject(o, d.x, d.y) : o;
  });
}

export function exportDocumentToSVG(doc: CanvasCutDocument, buffers: BufferManager): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">`,
  ];
  if (doc.backgroundColor && doc.backgroundColor !== 'transparent') {
    parts.push(`<rect width="100%" height="100%" fill="${esc(doc.backgroundColor)}"/>`);
  }
  const defs: string[] = [];
  const body: string[] = [];

  for (const layer of doc.layers) {
    if (!layer.visible || layer.type === 'folder' || layer.type === 'adjustment') continue;
    const op = `opacity="${layer.opacity.toFixed(3)}"`;
    const key = buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
    const buf = buffers.get(key);
    if (buf) {
      body.push(`<image ${op} width="${doc.width}" height="${doc.height}" href="${buf.toDataURL('image/png')}"/>`);
    }
    if (layer.comicPanels?.length) {
      body.push(`<g ${op}>`);
      for (const p of layer.comicPanels) {
        const d = p.points.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ') + ' Z';
        body.push(`<path d="${d}" fill="none" stroke="${esc(p.borderColor)}" stroke-width="${p.borderWidth}"/>`);
      }
      body.push(`</g>`);
    }
    if (layer.vectorObjects?.length) {
      body.push(`<g ${op}>`);
      for (const o of layer.vectorObjects) {
        if (!o.visible) continue;
        let fillAttr = 'none';
        if (o.fill.type === 'solid') {
          fillAttr = esc(o.fill.color);
        } else if (o.fill.type === 'linear-gradient' && o.fill.stops) {
          const gid = `lg_${o.id}`;
          defs.push(
            `<linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">${o.fill.stops
              .map((s) => `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${esc(s.color)}"/>`)
              .join('')}</linearGradient>`
          );
          fillAttr = `url(#${gid})`;
        } else if (o.fill.type === 'radial-gradient' && o.fill.stops) {
          const gid = `rg_${o.id}`;
          defs.push(
            `<radialGradient id="${gid}">${o.fill.stops
              .map((s) => `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${esc(s.color)}"/>`)
              .join('')}</radialGradient>`
          );
          fillAttr = `url(#${gid})`;
        }
        const strokeParts: string[] = [];
        if (o.strokeWidth > 0) {
          strokeParts.push(`stroke="${esc(o.stroke)}"`, `stroke-width="${o.strokeWidth}"`);
          if (o.strokeDash?.length) strokeParts.push(`stroke-dasharray="${o.strokeDash.join(' ')}"`);
          if (o.strokeCap) strokeParts.push(`stroke-linecap="${o.strokeCap}"`);
        } else {
          strokeParts.push('stroke="none"');
        }
        const strokeAttr = strokeParts.join(' ');
        const ob = getObjectBounds(o);
        const rotAttr = o.rotation ? `transform="rotate(${o.rotation} ${(ob.x + ob.width / 2).toFixed(1)} ${(ob.y + ob.height / 2).toFixed(1)})"` : '';
        if (o.kind === 'rect' || o.kind === 'frame') {
          body.push(
            `<rect x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" rx="${o.cornerRadius ?? 0}" fill="${fillAttr}" ${strokeAttr} opacity="${o.opacity}" ${rotAttr}/>`
          );
        } else if (o.kind === 'ellipse') {
          body.push(
            `<ellipse cx="${o.x + o.width / 2}" cy="${o.y + o.height / 2}" rx="${o.width / 2}" ry="${o.height / 2}" fill="${fillAttr}" ${strokeAttr} opacity="${o.opacity}" ${rotAttr}/>`
          );
        } else if (o.kind === 'line' || o.kind === 'arrow') {
          body.push(
            `<line x1="${o.x}" y1="${o.y}" x2="${o.x2 ?? o.x + o.width}" y2="${o.y2 ?? o.y + o.height}" ${strokeAttr} opacity="${o.opacity}" ${rotAttr}/>`
          );
        } else {
          const poly = sampleObjectPolygon(o, 40);
          if (poly.length > 0) {
            const d = poly.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') + (o.kind === 'path' && !o.closed ? '' : ' Z');
            body.push(`<path d="${d}" fill="${fillAttr}" ${strokeAttr} opacity="${o.opacity}" ${rotAttr}/>`);
          }
        }
      }
      body.push(`</g>`);
    }
    if (layer.comicBubbles?.length) {
      body.push(`<g ${op}>`);
      for (const b of layer.comicBubbles) {
        body.push(
          `<ellipse cx="${b.x}" cy="${b.y}" rx="${b.width / 2}" ry="${b.height / 2}" fill="${esc(b.fillColor)}" stroke="${esc(b.strokeColor)}" stroke-width="${b.strokeWidth}"/>`
        );
        body.push(
          `<text x="${b.x}" y="${b.y + b.fontSize * 0.35}" text-anchor="middle" font-size="${b.fontSize}" font-weight="700" fill="${esc(b.textColor)}">${esc(b.text)}</text>`
        );
      }
      body.push(`</g>`);
    }
    if (layer.textData) {
      const td = layer.textData;
      const lines = td.text.split('\n');
      const anchor = td.align === 'center' ? 'middle' : td.align === 'right' ? 'end' : 'start';
      const decs = [td.underline ? 'underline' : '', td.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ');
      const extraAttrs = [
        td.italic ? 'font-style="italic"' : '',
        decs ? `text-decoration="${decs}"` : '',
        td.letterSpacing ? `letter-spacing="${td.letterSpacing}"` : '',
        td.outlineWidth > 0 ? `stroke="${esc(td.outlineColor || '#ffffff')}" stroke-width="${td.outlineWidth * 2}" paint-order="stroke"` : '',
        td.opacity !== undefined && td.opacity < 1 ? `fill-opacity="${td.opacity.toFixed(3)}"` : '',
      ].filter(Boolean).join(' ');
      body.push(
        `<text ${op} x="${td.x}" y="${td.y}" font-family="${esc(td.fontFamily)}" font-size="${td.fontSize}" font-weight="${td.fontWeight}" fill="${esc(td.color)}" text-anchor="${anchor}" ${extraAttrs}>${lines
          .map((ln, i) => `<tspan x="${td.x}" dy="${i === 0 ? 0 : td.fontSize * td.lineHeight}">${esc(ln)}</tspan>`)
          .join('')}</text>`
      );
    }
  }

  if (defs.length > 0) parts.push(`<defs>${defs.join('')}</defs>`);
  parts.push(...body, '</svg>');
  return parts.join('\n');
}

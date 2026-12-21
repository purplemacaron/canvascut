import type { ComicPanel, Point, SpeechBubble, SpeedlineData } from '../types/document';
import { uid } from '../types/document';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Sutherland-Hodgman half-plane clip of a convex/simple polygon against line (p0 -> p1) offset by `offset`.
 * side = +1 keeps left side, side = -1 keeps right side.
 */
function clipPolygonHalfPlane(poly: Point[], p0: Point, p1: Point, offset: number, side: 1 | -1): Point[] {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return poly;
  // Normal pointing left of p0->p1
  const nx = (-dy / len) * side;
  const ny = (dx / len) * side;
  const ox = p0.x + nx * offset;
  const oy = p0.y + ny * offset;

  const evalDist = (p: Point) => (p.x - ox) * nx + (p.y - oy) * ny;
  const out: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = evalDist(a);
    const db = evalDist(b);
    const aIn = da >= 0;
    const bIn = db >= 0;
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const t = da / (da - db + 1e-10);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    } else if (!aIn && bIn) {
      const t = da / (da - db + 1e-10);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      out.push(b);
    }
  }
  return out;
}

function polygonArea(poly: Point[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

/**
 * Splits a comic panel polygon by a knife cut line into two separated panels with gutter gap.
 */
export function splitComicPanel(
  panel: ComicPanel,
  lineStart: Point,
  lineEnd: Point,
  gutterWidth: number
): ComicPanel[] {
  const half = Math.max(0, gutterWidth) / 2;
  const left = clipPolygonHalfPlane(panel.points, lineStart, lineEnd, half, 1);
  const right = clipPolygonHalfPlane(panel.points, lineStart, lineEnd, half, -1);

  if (left.length < 3 || right.length < 3 || polygonArea(left) < 400 || polygonArea(right) < 400) {
    return [panel];
  }
  return [
    { ...panel, id: uid('pnl'), points: left },
    { ...panel, id: uid('pnl'), points: right },
  ];
}

export function createComicLayoutPreset(
  preset: '4koma' | 'manga5' | 'action' | 'webtoon',
  docW: number,
  docH: number,
  gutter = 20
): ComicPanel[] {
  const padX = Math.round(docW * 0.06);
  const padY = Math.round(docH * 0.05);
  const innerW = docW - padX * 2;
  const innerH = docH - padY * 2;

  const base: ComicPanel = {
    id: uid('pnl'),
    points: [
      { x: padX, y: padY },
      { x: padX + innerW, y: padY },
      { x: padX + innerW, y: padY + innerH },
      { x: padX, y: padY + innerH },
    ],
    borderWidth: Math.max(4, Math.round(docW * 0.004)),
    borderColor: '#111317',
    fillColor: 'rgba(255,255,255,0)',
    gutterWidth: gutter,
  };

  if (preset === '4koma') {
    let panels = [base];
    for (let i = 1; i <= 3; i++) {
      const y = padY + (innerH * i) / 4;
      panels = panels.flatMap((p) => splitComicPanel(p, { x: 0, y }, { x: docW, y }, gutter));
    }
    return panels;
  }

  if (preset === 'manga5') {
    let panels = splitComicPanel(
      base,
      { x: 0, y: padY + innerH * 0.32 },
      { x: docW, y: padY + innerH * 0.32 },
      gutter
    );
    const row2and3 = splitComicPanel(
      panels[0],
      { x: 0, y: padY + innerH * 0.68 },
      { x: docW, y: padY + innerH * 0.68 },
      gutter
    );
    const topSplit = splitComicPanel(
      panels[1],
      { x: padX + innerW * 0.42, y: 0 },
      { x: padX + innerW * 0.42, y: docH },
      gutter
    );
    const midSplit = splitComicPanel(
      row2and3[1],
      { x: padX + innerW * 0.6, y: 0 },
      { x: padX + innerW * 0.6, y: docH },
      gutter
    );
    return [...topSplit, ...midSplit, row2and3[0]];
  }

  if (preset === 'action') {
    const first = splitComicPanel(
      base,
      { x: 0, y: padY + innerH * 0.3 },
      { x: docW, y: padY + innerH * 0.42 },
      gutter
    );
    const lower = splitComicPanel(
      first[0],
      { x: 0, y: padY + innerH * 0.72 },
      { x: docW, y: padY + innerH * 0.62 },
      gutter
    );
    const midSplit = splitComicPanel(
      lower[1],
      { x: padX + innerW * 0.56, y: 0 },
      { x: padX + innerW * 0.44, y: docH },
      gutter
    );
    return [first[1], ...midSplit, lower[0]];
  }

  // webtoon
  let panels = [base];
  const cuts = [0.24, 0.52, 0.78];
  for (const r of cuts) {
    const y = padY + innerH * r;
    panels = panels.flatMap((p) => splitComicPanel(p, { x: 0, y }, { x: docW, y }, Math.max(48, gutter * 2.5)));
  }
  return panels;
}

export function renderComicPanels(ctx: CanvasRenderingContext2D, panels: ComicPanel[]): void {
  for (const panel of panels) {
    if (panel.points.length < 3) continue;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(panel.points[0].x, panel.points[0].y);
    for (let i = 1; i < panel.points.length; i++) {
      ctx.lineTo(panel.points[i].x, panel.points[i].y);
    }
    ctx.closePath();
    if (panel.fillColor && panel.fillColor !== 'transparent') {
      ctx.fillStyle = panel.fillColor;
      ctx.fill();
    }
    if (panel.borderWidth > 0) {
      ctx.strokeStyle = panel.borderColor;
      ctx.lineWidth = panel.borderWidth;
      ctx.lineJoin = 'miter';
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawSpeechBubbleText(ctx: CanvasRenderingContext2D, b: SpeechBubble): void {
  if (!b.text.trim()) return;
  ctx.save();
  ctx.fillStyle = b.textColor || '#111317';
  ctx.font = `700 ${b.fontSize}px ${b.fontFamily || "'Pretendard Variable', 'Pretendard', sans-serif"}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = b.text.split('\n');
  if (b.vertical) {
    const colSpacing = b.fontSize * 1.25;
    const rowSpacing = b.fontSize * 1.08;
    const startX = b.x + ((lines.length - 1) * colSpacing) / 2;
    lines.forEach((line, ci) => {
      const chars = Array.from(line);
      const startY = b.y - ((chars.length - 1) * rowSpacing) / 2;
      chars.forEach((ch, ri) => {
        ctx.fillText(ch, startX - ci * colSpacing, startY + ri * rowSpacing);
      });
    });
  } else {
    const lineH = b.fontSize * 1.28;
    const startY = b.y - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, i) => {
      ctx.fillText(line, b.x, startY + i * lineH, b.width * 0.86);
    });
  }
  ctx.restore();
}

export function renderSpeechBubble(ctx: CanvasRenderingContext2D, b: SpeechBubble): void {
  const rx = b.width / 2;
  const ry = b.height / 2;

  ctx.save();
  ctx.fillStyle = b.fillColor || '#ffffff';
  ctx.strokeStyle = b.strokeColor || '#111317';
  ctx.lineWidth = b.strokeWidth || 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const drawTailPath = () => {
    const angle = Math.atan2(b.tailY - b.y, b.tailX - b.x);
    const perp = angle + Math.PI / 2;
    const baseSpread = Math.min(20, Math.min(rx, ry) * 0.34);
    const bx = b.x + Math.cos(angle) * rx * 0.65;
    const by = b.y + Math.sin(angle) * ry * 0.65;
    ctx.beginPath();
    ctx.moveTo(bx + Math.cos(perp) * baseSpread, by + Math.sin(perp) * baseSpread);
    ctx.lineTo(b.tailX, b.tailY);
    ctx.lineTo(bx - Math.cos(perp) * baseSpread, by - Math.sin(perp) * baseSpread);
    ctx.closePath();
  };

  if (b.hasTail && b.style !== 'cloud' && b.style !== 'narration') {
    drawTailPath();
    ctx.stroke();
    ctx.fill();
  }

  ctx.beginPath();
  if (b.style === 'oval') {
    ctx.ellipse(b.x, b.y, rx, ry, 0, 0, Math.PI * 2);
  } else if (b.style === 'round-rect') {
    const r = Math.min(28, Math.min(rx, ry) * 0.45);
    ctx.roundRect(b.x - rx, b.y - ry, b.width, b.height, r);
  } else if (b.style === 'narration') {
    ctx.rect(b.x - rx, b.y - ry, b.width, b.height);
  } else if (b.style === 'shout' || b.style === 'flash') {
    const spikes = b.style === 'shout' ? 18 : 28;
    const rand = seededRandom(Math.abs(Math.round(b.x * 13 + b.y * 7 + b.width)));
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const isPeak = i % 2 === 0;
      const m = isPeak
        ? b.style === 'shout'
          ? 1.06 + rand() * 0.22
          : 1.0 + rand() * 0.34
        : b.style === 'shout'
          ? 0.78 + rand() * 0.1
          : 0.7 + rand() * 0.12;
      const px = b.x + Math.cos(a) * rx * m;
      const py = b.y + Math.sin(a) * ry * m;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (b.style === 'cloud') {
    const bumps = 12;
    for (let i = 0; i < bumps; i++) {
      const a0 = (i / bumps) * Math.PI * 2;
      const aMid = ((i + 0.5) / bumps) * Math.PI * 2;
      const a1 = ((i + 1) / bumps) * Math.PI * 2;
      const x0 = b.x + Math.cos(a0) * rx * 0.88;
      const y0 = b.y + Math.sin(a0) * ry * 0.88;
      const cx = b.x + Math.cos(aMid) * rx * 1.18;
      const cy = b.y + Math.sin(aMid) * ry * 1.18;
      const x1 = b.x + Math.cos(a1) * rx * 0.88;
      const y1 = b.y + Math.sin(a1) * ry * 0.88;
      if (i === 0) ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
    }
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();

  if (b.hasTail && b.style !== 'cloud' && b.style !== 'narration') {
    // Re-fill inside over seam cleanly
    drawTailPath();
    ctx.fill();
  }

  if (b.hasTail && b.style === 'cloud') {
    const tx = b.x + (b.tailX - b.x) * 0.62;
    const ty = b.y + (b.tailY - b.y) * 0.62;
    const dot1 = { x: tx, y: ty, r: 10 };
    const dot2 = { x: b.tailX, y: b.tailY, r: 6 };
    for (const dot of [dot1, dot2]) {
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
  drawSpeechBubbleText(ctx, b);
}

export function renderSpeedlines(
  ctx: CanvasRenderingContext2D,
  data: SpeedlineData,
  docW: number,
  docH: number
): void {
  const rand = seededRandom(data.seed || 42);
  ctx.save();
  ctx.fillStyle = data.color || '#111317';

  if (data.kind === 'focus') {
    const count = Math.max(12, Math.round(data.density));
    const outerR = Math.max(data.outerRadius, Math.hypot(docW, docH) * 0.9);
    for (let i = 0; i < count; i++) {
      const baseAngle = (i / count) * Math.PI * 2;
      const angle = baseAngle + (rand() - 0.5) * 0.08 * (1 + data.jitter);
      const rIn = data.innerRadius * (0.78 + rand() * 0.48);
      const halfW = (data.lineWidth * (0.4 + rand() * 1.4)) / 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const px = -sin;
      const py = cos;

      const x0 = data.centerX + cos * rIn;
      const y0 = data.centerY + sin * rIn;
      const x1 = data.centerX + cos * outerR + px * halfW * 3.5;
      const y1 = data.centerY + sin * outerR + py * halfW * 3.5;
      const x2 = data.centerX + cos * outerR - px * halfW * 3.5;
      const y2 = data.centerY + sin * outerR - py * halfW * 3.5;

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Parallel action speedlines
    const count = Math.max(12, Math.round(data.density));
    const diag = Math.hypot(docW, docH) * 1.3;
    ctx.translate(docW / 2, docH / 2);
    ctx.rotate((data.angle * Math.PI) / 180);
    for (let i = 0; i < count; i++) {
      const y = (rand() - 0.5) * diag;
      const xStart = (rand() - 0.6) * diag * 0.6;
      const length = diag * (0.28 + rand() * 0.65);
      const h = data.lineWidth * (0.4 + rand() * 1.35);
      ctx.beginPath();
      ctx.moveTo(xStart, y);
      ctx.lineTo(xStart + length * 0.5, y - h);
      ctx.lineTo(xStart + length, y);
      ctx.lineTo(xStart + length * 0.5, y + h);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

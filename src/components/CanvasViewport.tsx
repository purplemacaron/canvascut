import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Copy,
  FlipHorizontal,
  FlipVertical,
  Minus,
  Plus,
  RotateCw,
  Rows2,
  Spline,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { splitComicPanel } from '../engine/ComicEngine';
import { canvasToScreen, hexToRgb, screenToCanvas } from '../engine/math';
import {
  collectPeerRects,
  computeGenericSmartGuides,
  computeResizedBounds,
  extractRasterTransformSource,
  getComicPanelBounds,
  hitTestComicPanels,
  hitTestRasterPixel,
  hitTestTextLayer,
  measureTextBounds,
  moveComicPanel,
  moveComicPanelEdgeWithLinkedGutter,
  renderRasterTransformPreview,
  scaleComicPanel,
  scaleVectorObject,
  type Anchor9,
  type HandleId,
  type RasterTransformSession,
  type TransformBox,
} from '../engine/TransformEngine';
import {
  computePathBounds,
  dashArrayFromKind,
  dashKindFromArray,
  getObjectBounds,
  hitTestVectorObjects,
  moveVectorObject,
} from '../engine/VectorEngine';
import { engine, useStudioStore } from '../store/useStudioStore';
import {
  isDrawableLayer,
  uid,
  type BezierNode,
  type BubbleStyle,
  type ComicPanel,
  type Layer,
  type Point,
  type Rect,
  type SpeechBubble,
  type TextLayerData,
  type VectorObject,
} from '../types/document';
import { NumberField } from './NumberField';
import { setStatusCursorCoords } from './StatusBar';

const HANDLE_CURSORS: Record<HandleId, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
};

function anchorFromHandle(handle: HandleId): Anchor9 {
  const v = handle.includes('n') ? 'b' : handle.includes('s') ? 't' : 'm';
  const h = handle.includes('w') ? 'r' : handle.includes('e') ? 'l' : 'c';
  return `${v}${h}` as Anchor9;
}

function rotatePt(p: Point, cx: number, cy: number, deg: number): Point {
  if (!deg) return p;
  const rad = (deg * Math.PI) / 180;
  const dx = p.x - cx;
  const dy = p.y - cy;
  return {
    x: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: cy + dx * Math.sin(rad) + dy * Math.cos(rad),
  };
}

function toWorldVecPt(vec: VectorObject, local: Point): Point {
  if (!vec.rotation) return local;
  const b = getObjectBounds(vec);
  return rotatePt(local, b.x + b.width / 2, b.y + b.height / 2, vec.rotation);
}

function bakeVecNodesToWorld(vec: VectorObject): BezierNode[] {
  const nodes = vec.nodes ?? [];
  if (!vec.rotation) return nodes.map((n) => ({ ...n }));
  const b = getObjectBounds(vec);
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  return nodes.map((n) => {
    const p = rotatePt({ x: n.x, y: n.y }, cx, cy, vec.rotation);
    const cp1 = n.cp1x !== undefined && n.cp1y !== undefined ? rotatePt({ x: n.cp1x, y: n.cp1y }, cx, cy, vec.rotation) : null;
    const cp2 = n.cp2x !== undefined && n.cp2y !== undefined ? rotatePt({ x: n.cp2x, y: n.cp2y }, cx, cy, vec.rotation) : null;
    return {
      ...n,
      x: p.x,
      y: p.y,
      cp1x: cp1 ? cp1.x : undefined,
      cp1y: cp1 ? cp1.y : undefined,
      cp2x: cp2 ? cp2.x : undefined,
      cp2y: cp2 ? cp2.y : undefined,
    };
  });
}

function clampViewportPan(
  panX: number,
  panY: number,
  zoom: number,
  rotationDeg: number,
  docW: number,
  docH: number,
  viewW: number,
  viewH: number
): { panX: number; panY: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const hw = (docW * zoom) / 2;
  const hh = (docH * zoom) / 2;
  const rx = Math.abs(Math.cos(rad)) * hw + Math.abs(Math.sin(rad)) * hh;
  const ry = Math.abs(Math.sin(rad)) * hw + Math.abs(Math.cos(rad)) * hh;
  const keepX = Math.min(80, rx, viewW * 0.25);
  const keepY = Math.min(80, ry, viewH * 0.25);
  const maxPanX = Math.max(20, viewW / 2 + rx - keepX);
  const maxPanY = Math.max(20, viewH / 2 + ry - keepY);
  return {
    panX: Math.max(-maxPanX, Math.min(maxPanX, panX)),
    panY: Math.max(-maxPanY, Math.min(maxPanY, panY)),
  };
}

export const CanvasViewport: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 700 });
  const [cursorScreen, setCursorScreen] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });
  const [spaceDown, setSpaceDown] = useState(false);
  const [antsOffset, setAntsOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [fileDragOver, setFileDragOver] = useState(false);
  const [hudText, setHudText] = useState<{ x: number; y: number; text: string } | null>(null);
  const [loupe, setLoupe] = useState<{ x: number; y: number; hex: string } | null>(null);

  // Multi-touch & palm rejection state
  const lastPointerTypeRef = useRef<string>('mouse');
  const activePointersRef = useRef(
    new Map<number, { x: number; y: number; downX: number; downY: number; downTime: number; type: string }>()
  );
  const multiTouchRef = useRef<{
    active: boolean;
    startDist: number;
    startAngle: number;
    startMid: Point;
    startPan: Point;
    startZoom: number;
    startRot: number;
    rotUnlocked: boolean;
    maxCount: number;
    maxMove: number;
    startTime: number;
  }>({
    active: false,
    startDist: 1,
    startAngle: 0,
    startMid: { x: 0, y: 0 },
    startPan: { x: 0, y: 0 },
    startZoom: 1,
    startRot: 0,
    rotUnlocked: false,
    maxCount: 0,
    maxMove: 0,
    startTime: 0,
  });
  const longPressTimerRef = useRef<number | null>(null);
  const brushDownTimeRef = useRef<number>(0);

  // Live non-destructive raster transform session
  const rasterSessionRef = useRef<RasterTransformSession | null>(null);
  const [rasterBox, setRasterBox] = useState<TransformBox | null>(null);
  const lastTransformTriggerRef = useRef(0);

  // Interactive gesture states (refs for zero-lag pointer handling)
  const gesture = useRef<{
    kind:
      | 'none'
      | 'brush'
      | 'brush-line'
      | 'gradient'
      | 'eyedropper-loupe'
      | 'liquify'
      | 'pan'
      | 'zoom'
      | 'rotate'
      | 'marquee'
      | 'lasso'
      | 'knife'
      | 'shape'
      | 'pen-drag'
      | 'pen-node-move'
      | 'pen-cp1-move'
      | 'pen-cp2-move'
      | 'vec-drag'
      | 'vec-resize'
      | 'vec-rotate'
      | 'node-drag'
      | 'node-cp1'
      | 'node-cp2'
      | 'text-drag'
      | 'text-resize'
      | 'text-rotate'
      | 'bubble-tail'
      | 'bubble-drag'
      | 'bubble-resize'
      | 'panel-drag'
      | 'panel-resize'
      | 'panel-vertex'
      | 'panel-edge'
      | 'raster-drag'
      | 'raster-resize'
      | 'raster-rotate'
      | 'canvas-resize'
      | 'sym-center'
      | 'vp-drag';
    startScreen: Point;
    startCanvas: Point;
    currCanvas: Point;
    startPan: Point;
    startZoom: number;
    startRot: number;
    bufferKey?: string;
    beforeImg?: ImageData;
    lassoPts?: Point[];
    origVec?: VectorObject;
    origBounds?: Rect;
    origText?: TextLayerData;
    origBubble?: SpeechBubble;
    origPanel?: ComicPanel;
    origPanels?: ComicPanel[];
    origRasterBox?: TransformBox;
    resizeHandle?: HandleId;
    nodeIndex?: number;
    vertexIndex?: number;
    edgeIndex?: number;
    textLayerId?: string;
    bubbleLayerId?: string;
    bubbleId?: string;
    panelLayerId?: string;
    panelId?: string;
    vpKey?: 'vp1' | 'vp2' | 'vp3';
    startAngle?: number;
    layersBefore?: Layer[];
    historyLabel?: string;
  }>({
    kind: 'none',
    startScreen: { x: 0, y: 0 },
    startCanvas: { x: 0, y: 0 },
    currCanvas: { x: 0, y: 0 },
    startPan: { x: 0, y: 0 },
    startZoom: 1,
    startRot: 0,
  });

  const [previewOverlay, setPreviewOverlay] = useState<{
    knifeLine?: [Point, Point];
    brushLine?: [Point, Point];
    gradientLine?: [Point, Point];
    marquee?: { x: number; y: number; w: number; h: number; ellipse?: boolean };
    lasso?: Point[];
    penNodes?: BezierNode[];
    canvasPreview?: Rect;
  }>({});

  const penNodesRef = useRef<BezierNode[]>([]);

  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const editingMaskLayerId = useStudioStore((s) => s.editingMaskLayerId);
  const renderVersion = useStudioStore((s) => s.renderVersion);
  const activeTool = useStudioStore((s) => s.activeTool);
  const brushSettings = useStudioStore((s) => s.brushSettings);
  const primaryColor = useStudioStore((s) => s.primaryColor);
  const secondaryColor = useStudioStore((s) => s.secondaryColor);
  const transparentColor = useStudioStore((s) => s.transparentColor);
  const viewport = useStudioStore((s) => s.viewport);
  const fitTrigger = useStudioStore((s) => s.fitTrigger);
  const selectedObjectIds = useStudioStore((s) => s.selectedObjectIds);
  const selectedBubbleId = useStudioStore((s) => s.selectedBubbleId);
  const selectedPanelRef = useStudioStore((s) => s.selectedPanelRef);
  const resizingCanvasFrame = useStudioStore((s) => s.resizingCanvasFrame);
  const rasterTransformTrigger = useStudioStore((s) => s.rasterTransformTrigger);
  const smartGuides = useStudioStore((s) => s.smartGuides);
  const selectedNodeIndex = useStudioStore((s) => s.selectedNodeIndex);
  const hasDrawn = useStudioStore((s) => s.hasDrawn);
  const editingTextLayerId = useStudioStore((s) => s.editingTextLayerId);
  const editingBubbleRef = useStudioStore((s) => s.editingBubbleRef);
  const canvasSmoothing = useStudioStore((s) => s.canvasSmoothing);
  const toastMessage = useStudioStore((s) => s.toastMessage);
  const showMobileSliders = useStudioStore((s) => s.showMobileSliders);
  const mobileSheet = useStudioStore((s) => s.mobileSheet);
  const isPlayingAnimation = useStudioStore((s) => s.isPlayingAnimation);

  const setViewport = useStudioStore((s) => s.setViewport);
  const setHasDrawn = useStudioStore((s) => s.setHasDrawn);
  const setEditingTextLayer = useStudioStore((s) => s.setEditingTextLayer);
  const setEditingBubbleRef = useStudioStore((s) => s.setEditingBubbleRef);
  const setSelectedNodeIndex = useStudioStore((s) => s.setSelectedNodeIndex);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const updateSpeechBubble = useStudioStore((s) => s.updateSpeechBubble);
  const updateRulers = useStudioStore((s) => s.updateRulers);
  const setSmartGuides = useStudioStore((s) => s.setSmartGuides);
  const setResizingCanvasFrame = useStudioStore((s) => s.setResizingCanvasFrame);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);

  const hasMeasuredRef = useRef(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Measure container size and run accurate initial fit on first measurement
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, Math.floor(entry.contentRect.width));
        const h = Math.max(100, Math.floor(entry.contentRect.height));
        setSize({ w, h });
        if (!hasMeasuredRef.current && w > 100 && h > 100) {
          hasMeasuredRef.current = true;
          const st = useStudioStore.getState();
          const padX = w < 600 ? 20 : 92;
          const padY = w < 600 ? 38 : 112;
          const zoom = Math.min((w - padX) / st.doc.width, (h - padY) / st.doc.height, 1.25);
          st.setViewport({ panX: 0, panY: 0, zoom: Math.max(0.12, zoom), rotation: 0 });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit canvas to viewport when requested or on new project / resize
  useEffect(() => {
    if (!hasMeasuredRef.current || size.w <= 100 || size.h <= 100) return;
    const padX = size.w < 600 ? 20 : 92;
    const padY = size.w < 600 ? 38 : 112;
    const zoom = Math.min((size.w - padX) / doc.width, (size.h - padY) / doc.height, 1.25);
    setViewport({ panX: 0, panY: 0, zoom: Math.max(0.12, zoom), rotation: 0 });
  }, [fitTrigger, doc.id]);

  // Attach native non-passive wheel listener so preventDefault() never throws passive warnings
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const st = useStudioStore.getState();
      const vp = st.viewport;
      const rect = el.getBoundingClientRect();
      const w = Math.max(100, rect.width);
      const h = Math.max(100, rect.height);
      const deltaScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? Math.max(w, h) * 0.8 : 1;
      const dx = e.deltaX * deltaScale;
      const dy = e.deltaY * deltaScale;
      const wantsZoom = e.ctrlKey || e.metaKey || (Math.abs(dx) < 1 && !e.shiftKey);
      if (wantsZoom) {
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const factor = dy < 0 ? 1.12 : 0.89;
        const oldZoom = vp.zoom;
        const newZoom = Math.max(0.1, Math.min(8, oldZoom * factor));
        const scaleRatio = newZoom / oldZoom;
        const cx = w / 2;
        const cy = h / 2;
        const rawPanX = (mx - cx) - ((mx - cx) - vp.panX) * scaleRatio;
        const rawPanY = (my - cy) - ((my - cy) - vp.panY) * scaleRatio;
        const clamped = clampViewportPan(rawPanX, rawPanY, newZoom, vp.rotation, st.doc.width, st.doc.height, w, h);
        st.setViewport({ zoom: newZoom, panX: clamped.panX, panY: clamped.panY });
      } else {
        const rawPanX = vp.panX - (e.shiftKey ? dy : dx);
        const rawPanY = vp.panY - (e.shiftKey ? 0 : dy);
        const clamped = clampViewportPan(rawPanX, rawPanY, vp.zoom, vp.rotation, st.doc.width, st.doc.height, w, h);
        st.setViewport({ panX: clamped.panX, panY: clamped.panY });
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // Animate marching ants when selection active
  useEffect(() => {
    if (!engine.selection.active) return;
    const id = window.setInterval(() => setAntsOffset((o) => (o + 1) % 16), 90);
    return () => window.clearInterval(id);
  }, [renderVersion, engine.selection.active]);

  // Main display draw helper
  const paintDisplay = useCallback(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.round(size.w * dpr));
    const targetH = Math.max(1, Math.round(size.h * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const st = useStudioStore.getState();
    const vp = st.viewport;
    const master = engine.compositor.render(st.doc, {
      includeChecker: true,
      showOnionSkin: st.doc.animation.enabled && st.doc.animation.onionSkin.enabled && !st.isPlayingAnimation,
    });

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);

    ctx.translate(size.w / 2 + vp.panX, size.h / 2 + vp.panY);
    ctx.rotate((vp.rotation * Math.PI) / 180);
    ctx.scale(vp.flipH ? -vp.zoom : vp.zoom, vp.flipV ? -vp.zoom : vp.zoom);
    ctx.translate(-st.doc.width / 2, -st.doc.height / 2);

    // Canvas drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.48)';
    ctx.shadowBlur = 28 / Math.max(0.25, vp.zoom);
    ctx.shadowOffsetY = 6 / Math.max(0.25, vp.zoom);
    ctx.fillStyle = st.doc.backgroundColor === 'transparent' ? '#888' : st.doc.backgroundColor;
    ctx.fillRect(0, 0, st.doc.width, st.doc.height);
    ctx.restore();

    const shouldSmooth =
      st.canvasSmoothing === 'smooth'
        ? true
        : st.canvasSmoothing === 'crisp'
          ? false
          : vp.zoom < 2.2;
    ctx.imageSmoothingEnabled = shouldSmooth;
    if (shouldSmooth) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(master, 0, 0);

    // Document Grid overlay
    if (st.doc.rulers.grid.enabled) {
      const gs = Math.max(8, st.doc.rulers.grid.size);
      ctx.save();
      ctx.strokeStyle = `rgba(47, 128, 237, ${st.doc.rulers.grid.opacity})`;
      ctx.lineWidth = 1 / Math.max(0.2, vp.zoom);
      ctx.beginPath();
      for (let x = 0; x <= st.doc.width; x += gs) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, st.doc.height);
      }
      for (let y = 0; y <= st.doc.height; y += gs) {
        ctx.moveTo(0, y);
        ctx.lineTo(st.doc.width, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Active marching ants selection
    if (engine.selection.active && engine.selection.outlinePath) {
      ctx.save();
      ctx.lineWidth = 1.5 / Math.max(0.2, vp.zoom);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke(engine.selection.outlinePath);
      ctx.strokeStyle = '#111317';
      ctx.setLineDash([6 / vp.zoom, 6 / vp.zoom]);
      ctx.lineDashOffset = antsOffset / vp.zoom;
      ctx.stroke(engine.selection.outlinePath);
      ctx.restore();
    }

    ctx.restore();
  }, [size.w, size.h, antsOffset]);

  useEffect(() => {
    paintDisplay();
  }, [doc, renderVersion, viewport, size, antsOffset, isPlayingAnimation, paintDisplay]);

  const rafPaintRef = useRef<number | null>(null);
  const cancelScheduledPaint = useCallback(() => {
    if (rafPaintRef.current !== null) {
      cancelAnimationFrame(rafPaintRef.current);
      rafPaintRef.current = null;
    }
  }, []);
  const schedulePaint = useCallback(() => {
    if (rafPaintRef.current !== null) return;
    rafPaintRef.current = requestAnimationFrame(() => {
      rafPaintRef.current = null;
      paintDisplay();
    });
  }, [paintDisplay]);
  useEffect(() => () => cancelScheduledPaint(), [cancelScheduledPaint]);

  // Raster Transform Session management
  const commitRasterTransform = useCallback(() => {
    const sess = rasterSessionRef.current;
    if (!sess) return;
    rasterSessionRef.current = null;
    setRasterBox(null);
    const target = engine.buffers.get(sess.bufferKey);
    if (target) {
      const after = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
      useStudioStore
        .getState()
        .pushRasterHistory('레이어 변형', sess.bufferKey, { x: 0, y: 0, w: target.width, h: target.height }, sess.beforeImage, after);
    }
    useStudioStore.getState().bumpRender();
  }, []);

  const cancelRasterTransform = useCallback(() => {
    const sess = rasterSessionRef.current;
    if (!sess) return;
    rasterSessionRef.current = null;
    setRasterBox(null);
    const target = engine.buffers.get(sess.bufferKey);
    target?.getContext('2d')?.putImageData(sess.beforeImage, 0, 0);
    paintDisplay();
  }, [paintDisplay]);

  const startRasterTransform = useCallback(
    (targetLayerId?: string, useSelection = true): boolean => {
      commitRasterTransform();
      const st = useStudioStore.getState();
      const lid = targetLayerId ?? st.activeLayerId;
      const layer = st.doc.layers.find((l) => l.id === lid);
      if (!isDrawableLayer(layer) || layer.locked) return false;
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, st.doc.animation.currentFrame, false);
      const target = engine.buffers.get(key);
      if (!target) return false;
      const tctx = target.getContext('2d');
      if (!tctx) return false;
      const beforeImage = tctx.getImageData(0, 0, target.width, target.height);
      const extracted = extractRasterTransformSource(
        target,
        useSelection && engine.selection.active ? engine.selection.maskCanvas : null
      );
      if (!extracted) return false;

      if (extracted.fromSelection) {
        engine.selection.clear();
      }

      const box: TransformBox = {
        x: extracted.origBounds.x,
        y: extracted.origBounds.y,
        width: extracted.origBounds.width,
        height: extracted.origBounds.height,
        rotation: 0,
        flipH: false,
        flipV: false,
      };
      rasterSessionRef.current = {
        layerId: layer.id,
        bufferKey: key,
        beforeImage,
        baseCanvas: extracted.baseCanvas,
        sourceCanvas: extracted.sourceCanvas,
        origBounds: extracted.origBounds,
        box,
        fromSelection: extracted.fromSelection,
      };
      setRasterBox(box);
      renderRasterTransformPreview(target, extracted.baseCanvas, extracted.sourceCanvas, box);
      paintDisplay();
      return true;
    },
    [commitRasterTransform, paintDisplay]
  );

  // Trigger raster transform when requested by Transform tool / Ctrl+T / quick-bar
  useEffect(() => {
    if (rasterTransformTrigger === 0 || rasterTransformTrigger === lastTransformTriggerRef.current) return;
    lastTransformTriggerRef.current = rasterTransformTrigger;
    const st = useStudioStore.getState();
    const layer = st.doc.layers.find((l) => l.id === st.activeLayerId);
    if (isDrawableLayer(layer) && !layer.locked) {
      startRasterTransform(layer.id, true);
    }
  }, [rasterTransformTrigger, startRasterTransform]);

  // Auto-commit active raster transform when leaving select/transform tools or switching layer/doc
  useEffect(() => {
    if (rasterSessionRef.current && activeTool !== 'vector-select' && activeTool !== 'transform') {
      commitRasterTransform();
    }
  }, [activeTool, commitRasterTransform]);

  useEffect(() => {
    if (rasterSessionRef.current && rasterSessionRef.current.layerId !== activeLayerId) {
      commitRasterTransform();
    }
  }, [activeLayerId, commitRasterTransform]);

  useEffect(() => {
    if (rasterSessionRef.current) {
      rasterSessionRef.current = null;
      setRasterBox(null);
    }
  }, [doc.id]);

  // Spacebar panning, Enter/Escape/Backspace handling, and Arrow key nudging
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
      if (inInput) return;

      const st = useStudioStore.getState();
      if (st.isRecordingShortcut) return;

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpaceDown(true);
      }
      if (e.key === 'Enter') {
        if (rasterSessionRef.current) {
          e.preventDefault();
          commitRasterTransform();
          return;
        }
        if (penNodesRef.current.length >= 2) {
          commitPenPath(false);
          return;
        }
      }
      if (e.key === 'Escape') {
        if (rasterSessionRef.current) {
          e.preventDefault();
          cancelRasterTransform();
          return;
        }
        if (st.resizingCanvasFrame) {
          setResizingCanvasFrame(false);
          return;
        }
        if (penNodesRef.current.length > 0) {
          penNodesRef.current = [];
          setPreviewOverlay((p) => ({ ...p, penNodes: undefined }));
          return;
        }
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        if (penNodesRef.current.length > 0 && e.key === 'Backspace') {
          e.preventDefault();
          const next = penNodesRef.current.slice(0, -1);
          penNodesRef.current = next;
          setPreviewOverlay((p) => ({ ...p, penNodes: next.length > 0 ? next : undefined }));
          return;
        }
        if (st.activeTool === 'node-edit' && st.selectedObjectIds.length > 0 && st.selectedNodeIndex !== null) {
          const vl = st.doc.layers.find((l) => l.id === st.activeLayerId && l.vectorObjects?.some((o) => o.id === st.selectedObjectIds[0]));
          const obj = vl?.vectorObjects?.find((o) => o.id === st.selectedObjectIds[0]);
          if (obj?.kind === 'path' && obj.nodes && obj.nodes.length > 2) {
            e.preventDefault();
            e.stopPropagation();
            const nextNodes = obj.nodes.filter((_, idx) => idx !== st.selectedNodeIndex);
            const bounds = computePathBounds(nextNodes);
            st.updateVectorObject(obj.id, { nodes: nextNodes, x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }, true);
            st.setSelectedNodeIndex(Math.min(st.selectedNodeIndex, nextNodes.length - 1));
            return;
          }
        }
      }

      // Arrow-key nudging for selected objects / text / bubbles / comic panels / raster transform
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

        if (rasterSessionRef.current) {
          e.preventDefault();
          const s = rasterSessionRef.current;
          const next = { ...s.box, x: s.box.x + dx, y: s.box.y + dy };
          s.box = next;
          setRasterBox(next);
          const buf = engine.buffers.get(s.bufferKey);
          if (buf) renderRasterTransformPreview(buf, s.baseCanvas, s.sourceCanvas, next);
          paintDisplay();
          return;
        }
        if (st.selectedObjectIds.length > 0) {
          e.preventDefault();
          const layer = st.doc.layers.find((l) => l.id === st.activeLayerId && l.vectorObjects);
          const obj = layer?.vectorObjects?.find((o) => o.id === st.selectedObjectIds[0]);
          if (obj) st.updateVectorObject(obj.id, moveVectorObject(obj, dx, dy), false);
          return;
        }
        if (st.selectedPanelRef) {
          e.preventDefault();
          const layer = st.doc.layers.find((l) => l.id === st.selectedPanelRef!.layerId && l.comicPanels);
          const pnl = layer?.comicPanels?.find((p) => p.id === st.selectedPanelRef!.panelId);
          if (pnl) st.updateComicPanel(layer!.id, pnl.id, { points: moveComicPanel(pnl, dx, dy).points });
          return;
        }
        const curLayer = st.doc.layers.find((l) => l.id === st.activeLayerId);
        if (curLayer?.comicBubbles?.length && st.selectedBubbleId) {
          e.preventDefault();
          const b = curLayer.comicBubbles.find((it) => it.id === st.selectedBubbleId);
          if (b) st.updateSpeechBubble(curLayer.id, b.id, { x: b.x + dx, y: b.y + dy, tailX: b.tailX + dx, tailY: b.tailY + dy });
          return;
        }
        if (curLayer?.textData && st.activeTool === 'vector-select') {
          e.preventDefault();
          st.updateLayer(curLayer.id, { textData: { ...curLayer.textData, x: curLayer.textData.x + dx, y: curLayer.textData.y + dy } });
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [commitRasterTransform, cancelRasterTransform, paintDisplay, setResizingCanvasFrame]);

  const toCanvasPt = (clientX: number, clientY: number): Point => {
    const rect = containerRef.current!.getBoundingClientRect();
    return screenToCanvas(clientX - rect.left, clientY - rect.top, size.w, size.h, doc.width, doc.height, viewport);
  };

  const toScreenPt = (px: number, py: number): Point =>
    canvasToScreen(px, py, size.w, size.h, doc.width, doc.height, viewport);

  const commitPenPath = (closed: boolean) => {
    const nodes = [...penNodesRef.current];
    if (nodes.length < 2) return;
    const st = useStudioStore.getState();
    const bounds = computePathBounds(nodes);
    const fillMode = st.penFillMode;
    const sw = fillMode === 'fill' ? 0 : Math.max(1, st.penStrokeWidth);
    const strokeCol =
      fillMode === 'both'
        ? st.secondaryColor.toLowerCase() === st.primaryColor.toLowerCase()
          ? '#111317'
          : st.secondaryColor
        : st.primaryColor;
    const obj: VectorObject = {
      id: uid('vec'),
      name: 'Bezier Path',
      kind: 'path',
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      rotation: 0,
      opacity: 1,
      blendMode: 'source-over',
      fill:
        fillMode === 'stroke' || (!closed && fillMode !== 'fill')
          ? { type: 'none', color: st.primaryColor }
          : { type: 'solid', color: st.primaryColor },
      stroke: strokeCol,
      strokeWidth: sw,
      strokeDash: dashArrayFromKind(st.penStrokeDash, sw),
      strokeCap: st.penStrokeCap,
      visible: true,
      closed,
      nodes,
    };
    st.addVectorObject(obj);
    st.setActiveTool('vector-select');
    penNodesRef.current = [];
    setPreviewOverlay((p) => ({ ...p, penNodes: undefined }));
  };

  const ensureDrawableLayer = () => {
    const st = useStudioStore.getState();
    const cur = st.doc.layers.find((l) => l.id === st.activeLayerId);
    if (isDrawableLayer(cur)) return cur;
    return st.addLayer('raster');
  };

  const sampleCanvasHex = (pt: Point): string => {
    const master = engine.compositor.render(doc, { includeChecker: false });
    const ctx = master.getContext('2d');
    if (!ctx) return primaryColor;
    const x = Math.max(0, Math.min(doc.width - 1, Math.floor(pt.x)));
    const y = Math.max(0, Math.min(doc.height - 1, Math.floor(pt.y)));
    const d = ctx.getImageData(x, y, 1, 1).data;
    return `#${[d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  };

  const updateHud = (clientX: number, clientY: number, text: string) => {
    setHudText({ x: clientX + 16, y: clientY - 10, text });
  };

  const beginHandleResize = (
    e: React.PointerEvent,
    kind: 'vec-resize' | 'text-resize' | 'bubble-resize' | 'panel-resize' | 'raster-resize' | 'canvas-resize',
    handle: HandleId,
    origBounds: Rect,
    extra: Partial<typeof gesture.current>
  ) => {
    e.stopPropagation();
    containerRef.current?.setPointerCapture(e.pointerId);
    setIsDragging(true);
    const shouldSnapDoc = kind === 'vec-resize' || kind === 'text-resize' || kind === 'bubble-resize' || kind === 'panel-resize';
    gesture.current = {
      ...gesture.current,
      kind,
      resizeHandle: handle,
      startCanvas: toCanvasPt(e.clientX, e.clientY),
      currCanvas: toCanvasPt(e.clientX, e.clientY),
      origBounds: { ...origBounds },
      layersBefore: shouldSnapDoc ? structuredClone(useStudioStore.getState().doc.layers) : undefined,
      historyLabel: shouldSnapDoc ? '크기 조절' : undefined,
      ...extra,
    };
  };

  const beginHandleRotate = (
    e: React.PointerEvent,
    kind: 'vec-rotate' | 'text-rotate' | 'raster-rotate',
    bounds: Rect,
    startRot: number,
    extra: Partial<typeof gesture.current>
  ) => {
    e.stopPropagation();
    containerRef.current?.setPointerCapture(e.pointerId);
    const pt = toCanvasPt(e.clientX, e.clientY);
    const cx = bounds.x + bounds.width / 2;
    const cy = bounds.y + bounds.height / 2;
    setIsDragging(true);
    const shouldSnapDoc = kind === 'vec-rotate' || kind === 'text-rotate';
    gesture.current = {
      ...gesture.current,
      kind,
      origBounds: { ...bounds },
      startRot,
      startAngle: (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI,
      layersBefore: shouldSnapDoc ? structuredClone(useStudioStore.getState().doc.layers) : undefined,
      historyLabel: shouldSnapDoc ? '회전' : undefined,
      ...extra,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lastPointerTypeRef.current = e.pointerType || 'mouse';
    if ((e.target as HTMLElement).closest('.inline-text-editor, .canvas-quickbar, .canvas-selbar, .canvas-size-tag, .pen-commit-bar')) {
      return;
    }
    const rect = containerRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const pt = toCanvasPt(e.clientX, e.clientY);
    const stNow = useStudioStore.getState();

    // Multi-touch pointer tracking (pinch zoom, pan, rotate, 2/3-finger tap Undo/Redo)
    if (e.pointerType === 'touch') {
      activePointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        downX: e.clientX,
        downY: e.clientY,
        downTime: e.timeStamp,
        type: 'touch',
      });
      const count = activePointersRef.current.size;
      if (count >= 2) {
        clearLongPressTimer();
        setLoupe(null);
        // Abort accidental single-finger stroke started right before 2nd finger landed
        if (gesture.current.kind === 'brush' && performance.now() - brushDownTimeRef.current < 280) {
          engine.brush.abortStroke();
          paintDisplay();
          gesture.current = { ...gesture.current, kind: 'none', beforeImg: undefined, bufferKey: undefined };
          setIsDragging(false);
        } else if (gesture.current.kind === 'liquify' && gesture.current.bufferKey && gesture.current.beforeImg && performance.now() - brushDownTimeRef.current < 280) {
          const buf = engine.buffers.get(gesture.current.bufferKey);
          buf?.getContext('2d')?.putImageData(gesture.current.beforeImg, 0, 0);
          engine.liquify.end();
          paintDisplay();
          gesture.current = { ...gesture.current, kind: 'none', beforeImg: undefined, bufferKey: undefined };
          setIsDragging(false);
        } else if (gesture.current.kind !== 'none') {
          gesture.current = { ...gesture.current, kind: 'none' };
          setPreviewOverlay({});
          setIsDragging(false);
        }

        const pts = Array.from(activePointersRef.current.values());
        const p0 = pts[0];
        const p1 = pts[1];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
        const mt = multiTouchRef.current;
        mt.active = true;
        mt.startDist = Math.max(8, Math.hypot(dx, dy));
        mt.startAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
        mt.startMid = mid;
        mt.startPan = { x: stNow.viewport.panX, y: stNow.viewport.panY };
        mt.startZoom = stNow.viewport.zoom;
        mt.startRot = stNow.viewport.rotation;
        mt.rotUnlocked = false;
        mt.maxCount = Math.max(mt.maxCount, count);
        if (count === 2) {
          mt.maxMove = 0;
          mt.startTime = e.timeStamp;
        }
        return;
      } else {
        multiTouchRef.current.active = false;
        multiTouchRef.current.maxCount = 1;
        multiTouchRef.current.maxMove = 0;
        multiTouchRef.current.startTime = e.timeStamp;
      }
    }

    // Stylus-only palm rejection: single finger touch pans instead of drawing
    const isDrawingOrEditTool =
      activeTool === 'brush' ||
      activeTool === 'eraser' ||
      activeTool === 'smudge' ||
      activeTool === 'liquify' ||
      activeTool === 'fill' ||
      activeTool === 'gradient' ||
      activeTool === 'shape' ||
      activeTool === 'pen' ||
      activeTool === 'frame' ||
      activeTool === 'panel-knife' ||
      activeTool === 'bubble' ||
      activeTool === 'text';
    if (stNow.stylusOnly && e.pointerType === 'touch' && isDrawingOrEditTool) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      gesture.current = {
        ...gesture.current,
        kind: 'pan',
        startScreen: { x: sx, y: sy },
        startPan: { x: viewport.panX, y: viewport.panY },
      };
      return;
    }

    // Middle click or Space+drag or Hand tool -> Pan
    if (e.button === 1 || spaceDown || activeTool === 'hand') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      gesture.current = {
        ...gesture.current,
        kind: 'pan',
        startScreen: { x: sx, y: sy },
        startPan: { x: viewport.panX, y: viewport.panY },
      };
      return;
    }

    if (activeTool === 'zoom') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      gesture.current = { ...gesture.current, kind: 'zoom', startScreen: { x: sx, y: sy }, startZoom: viewport.zoom };
      return;
    }

    if (activeTool === 'rotate') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      gesture.current = { ...gesture.current, kind: 'rotate', startScreen: { x: sx, y: sy }, startRot: viewport.rotation };
      return;
    }

    // Alt-click with drawing tools or Eyedropper
    if (
      activeTool === 'eyedropper' ||
      (e.altKey && (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge' || activeTool === 'fill' || activeTool === 'gradient'))
    ) {
      const hex = sampleCanvasHex(pt);
      useStudioStore.getState().setPrimaryColor(hex);
      if (e.pointerType === 'touch') {
        e.currentTarget.setPointerCapture(e.pointerId);
        gesture.current = { ...gesture.current, kind: 'eyedropper-loupe', startScreen: { x: e.clientX, y: e.clientY } };
        setLoupe({ x: e.clientX, y: e.clientY, hex });
      }
      return;
    }

    // Schedule long-press touch eyedropper for brush/eraser/smudge/fill/gradient
    if (
      e.pointerType === 'touch' &&
      !stNow.stylusOnly &&
      (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge' || activeTool === 'fill' || activeTool === 'gradient')
    ) {
      clearLongPressTimer();
      const startX = e.clientX;
      const startY = e.clientY;
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        if (activePointersRef.current.size !== 1) return;
        if (gesture.current.kind === 'brush') {
          engine.brush.abortStroke();
          paintDisplay();
        }
        const hex = sampleCanvasHex(toCanvasPt(startX, startY));
        useStudioStore.getState().setPrimaryColor(hex);
        gesture.current = { ...gesture.current, kind: 'eyedropper-loupe', startScreen: { x: startX, y: startY } };
        setLoupe({ x: startX, y: startY, hex });
      }, 460);
    }

    // Brush / Eraser / Smudge
    if (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge') {
      const layer = ensureDrawableLayer();
      if (layer.locked) {
        stNow.showToast(lang === 'ko' ? '잠긴 레이어입니다' : 'Layer is locked');
        return;
      }
      if (!layer.visible) {
        stNow.showToast(lang === 'ko' ? '숨겨진 레이어입니다' : 'Layer is hidden');
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      const isMask = editingMaskLayerId === layer.id;
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, isMask);
      const target = engine.buffers.getOrCreate(key, doc.width, doc.height);

      // Shift+Click connects straight line from last stroke endpoint
      if (e.shiftKey && !stNow.straightLineBrush && engine.brush.lastStrokeEnd && e.pointerType !== 'touch') {
        const { dirtyRect } = engine.brush.drawStraightSegment(
          target,
          engine.brush.lastStrokeEnd,
          pt,
          isMask ? '#000000' : primaryColor,
          brushSettings,
          isMask ? false : layer.alphaLock,
          engine.selection,
          doc.rulers.symmetry,
          transparentColor
        );
        if (dirtyRect) {
          const before = engine.brush.getSnapshotPatch(dirtyRect);
          if (before) {
            const after = target.getContext('2d')!.getImageData(dirtyRect.x, dirtyRect.y, dirtyRect.w, dirtyRect.h);
            stNow.pushRasterHistory(activeTool === 'eraser' ? '직선 지우개' : '직선 브러시', key, dirtyRect, before, after);
          }
        }
        if (activeTool !== 'eraser' && !transparentColor && !isMask) stNow.recordRecentColor(primaryColor);
        setHasDrawn(true);
        stNow.bumpRender();
        return;
      }

      // Straight-line brush mode (toggle or Shift+Drag)
      if (stNow.straightLineBrush) {
        setIsDragging(true);
        gesture.current = {
          ...gesture.current,
          kind: 'brush-line',
          bufferKey: key,
          startCanvas: pt,
          currCanvas: pt,
        };
        setPreviewOverlay((p) => ({ ...p, brushLine: [pt, pt] }));
        return;
      }

      brushDownTimeRef.current = performance.now();

      engine.brush.beginStroke(
        target,
        { x: pt.x, y: pt.y, pressure: e.pressure || 0.5, tiltX: e.tiltX || 0, tiltY: e.tiltY || 0, time: e.timeStamp },
        isMask ? '#000000' : primaryColor,
        brushSettings,
        isMask ? false : layer.alphaLock,
        engine.selection,
        doc.rulers.symmetry,
        doc.rulers.perspective,
        transparentColor
      );

      setIsDragging(true);
      gesture.current = {
        ...gesture.current,
        kind: 'brush',
        bufferKey: key,
        beforeImg: undefined,
        startCanvas: pt,
        currCanvas: pt,
      };
      if (!hasDrawn) setHasDrawn(true);
      schedulePaint();
      return;
    }

    // Gradient tool
    if (activeTool === 'gradient') {
      const layer = ensureDrawableLayer();
      if (layer.locked) {
        stNow.showToast(lang === 'ko' ? '잠긴 레이어입니다' : 'Layer is locked');
        return;
      }
      if (!layer.visible) {
        stNow.showToast(lang === 'ko' ? '숨겨진 레이어입니다' : 'Layer is hidden');
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      const isMask = editingMaskLayerId === layer.id;
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, isMask);
      setIsDragging(true);
      gesture.current = {
        ...gesture.current,
        kind: 'gradient',
        bufferKey: key,
        startCanvas: pt,
        currCanvas: pt,
      };
      setPreviewOverlay((p) => ({ ...p, gradientLine: [pt, pt] }));
      return;
    }

    // Liquify
    if (activeTool === 'liquify') {
      const layer = ensureDrawableLayer();
      if (layer.locked) {
        stNow.showToast(lang === 'ko' ? '잠긴 레이어입니다' : 'Layer is locked');
        return;
      }
      if (!layer.visible) {
        stNow.showToast(lang === 'ko' ? '숨겨진 레이어입니다' : 'Layer is hidden');
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
      const target = engine.buffers.getOrCreate(key, doc.width, doc.height);
      const beforeImg = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
      brushDownTimeRef.current = performance.now();
      engine.liquify.begin(target, pt.x, pt.y);
      setIsDragging(true);
      gesture.current = { ...gesture.current, kind: 'liquify', bufferKey: key, beforeImg };
      setHasDrawn(true);
      return;
    }

    // Paint Bucket
    if (activeTool === 'fill') {
      const layer = ensureDrawableLayer();
      if (layer.locked) {
        stNow.showToast(lang === 'ko' ? '잠긴 레이어입니다' : 'Layer is locked');
        return;
      }
      if (!layer.visible) {
        stNow.showToast(lang === 'ko' ? '숨겨진 레이어입니다' : 'Layer is hidden');
        return;
      }
      const st = useStudioStore.getState();
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
      const target = engine.buffers.getOrCreate(key, doc.width, doc.height);
      let sample: HTMLCanvasElement;
      if (st.fillSampleMode === 'reference') {
        const refCanvas = engine.compositor.renderReference(doc);
        if (!refCanvas) {
          st.showToast(lang === 'ko' ? '참조 레이어가 지정되지 않았습니다' : 'No reference layer set');
          return;
        }
        sample = refCanvas;
      } else if (st.fillSampleMode === 'all') {
        sample = engine.compositor.render(doc, { includeChecker: false });
      } else {
        sample = target;
      }
      const before = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
      const [r, g, b] = hexToRgb(primaryColor);
      const ok = engine.selection.floodFill(
        target,
        sample,
        pt.x,
        pt.y,
        [r, g, b, transparentColor ? 0 : 255],
        st.fillTolerance,
        st.fillExpand,
        st.fillAntiAlias,
        st.fillCloseGap
      );
      if (ok) {
        const after = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
        st.pushRasterHistory('페인트 채우기', key, { x: 0, y: 0, w: target.width, h: target.height }, before, after);
        if (!transparentColor) st.recordRecentColor(primaryColor);
        st.bumpRender();
        setHasDrawn(true);
      }
      return;
    }

    // Magic Wand
    if (activeTool === 'magic-wand') {
      const st = useStudioStore.getState();
      let sample: HTMLCanvasElement;
      if (st.fillSampleMode === 'reference') {
        const refCanvas = engine.compositor.renderReference(doc);
        if (!refCanvas) {
          st.showToast(lang === 'ko' ? '참조 레이어가 지정되지 않았습니다' : 'No reference layer set');
          return;
        }
        sample = refCanvas;
      } else if (st.fillSampleMode === 'current') {
        const al = doc.layers.find((l) => l.id === activeLayerId);
        if (isDrawableLayer(al)) {
          const key = engine.buffers.getBufferKey(al.id, al.isAnimated, doc.animation.currentFrame, false);
          sample = engine.buffers.getOrCreate(key, doc.width, doc.height);
        } else {
          sample = engine.compositor.render(doc, { includeChecker: false });
        }
      } else {
        sample = engine.compositor.render(doc, { includeChecker: false });
      }
      engine.selection.magicWandSelect(sample, pt.x, pt.y, st.fillTolerance, st.selectionAntiAlias, st.selectionFeather);
      st.bumpRender();
      return;
    }

    // Selection Marquee & Lasso
    if (activeTool === 'select-rect' || activeTool === 'select-ellipse') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      gesture.current = { ...gesture.current, kind: 'marquee', startCanvas: pt, currCanvas: pt };
      return;
    }
    if (activeTool === 'lasso') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      gesture.current = { ...gesture.current, kind: 'lasso', lassoPts: [pt] };
      return;
    }

    // Comic Panel Knife (drag to slice, click < 8px to select panel)
    if (activeTool === 'panel-knife') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      gesture.current = { ...gesture.current, kind: 'knife', startCanvas: pt, currCanvas: pt };
      setPreviewOverlay((p) => ({ ...p, knifeLine: [pt, pt] }));
      return;
    }

    // Speech Bubble creator -> attach to active drawable layer (no forced layer type)
    if (activeTool === 'bubble') {
      const st = useStudioStore.getState();
      const newBubble: SpeechBubble = {
        id: uid('bbl'),
        style: st.bubbleStyle,
        x: pt.x,
        y: pt.y,
        width: 260,
        height: 130,
        tailX: pt.x - 75,
        tailY: pt.y + 115,
        hasTail: st.bubbleStyle !== 'narration',
        fillColor: '#ffffff',
        strokeColor: '#111317',
        strokeWidth: 4,
        text: '대사 입력',
        fontSize: 26,
        fontFamily: "'Pretendard Variable', 'Pretendard', sans-serif",
        textColor: '#111317',
        vertical: false,
      };
      const active = doc.layers.find((l) => l.id === activeLayerId);
      const target = isDrawableLayer(active) && !active.locked ? active : st.addLayer('raster');
      updateLayer(target.id, { comicBubbles: [...(target.comicBubbles ?? []), newBubble] }, '말풍선 추가');
      st.selectLayer(target.id);
      st.setSelectedBubbleId(newBubble.id);
      st.setActiveTool('vector-select');
      setHasDrawn(true);
      return;
    }

    // Text tool: click existing text (cross-layer) or place using textDefaults
    if (activeTool === 'text') {
      const st = useStudioStore.getState();
      for (let i = doc.layers.length - 1; i >= 0; i--) {
        const l = doc.layers[i];
        if (!l.visible || l.locked || !l.textData) continue;
        if (hitTestTextLayer(l.textData, pt, 12 / viewport.zoom)) {
          e.preventDefault();
          st.selectLayer(l.id);
          st.setActiveTool('vector-select');
          requestAnimationFrame(() => setEditingTextLayer(l.id));
          return;
        }
      }
      e.preventDefault();
      const td: TextLayerData = {
        ...st.textDefaults,
        text: lang === 'ko' ? '텍스트 입력' : 'Type text',
        x: pt.x,
        y: pt.y,
        color: st.textDefaults.color || primaryColor,
      };
      const active = doc.layers.find((l) => l.id === activeLayerId);
      let targetLayerId: string;
      if (isDrawableLayer(active) && !active.locked && !active.textData) {
        updateLayer(active.id, { textData: td }, '텍스트 추가');
        targetLayerId = active.id;
        st.setSelectedObjectIds([]);
        st.setSelectedBubbleId(null);
        st.setSelectedPanelRef(null);
      } else {
        const created = st.addLayer('raster', undefined, { textData: td });
        targetLayerId = created.id;
      }
      st.setActiveTool('vector-select');
      setHasDrawn(true);
      requestAnimationFrame(() => setEditingTextLayer(targetLayerId));
      return;
    }

    // Shape / Frame creation
    if (activeTool === 'shape' || activeTool === 'frame') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      gesture.current = { ...gesture.current, kind: 'shape', startCanvas: pt, currCanvas: pt };
      setPreviewOverlay((p) => ({ ...p, marquee: { x: pt.x, y: pt.y, w: 1, h: 1 } }));
      return;
    }

    // Pen (Cubic Bezier Path — click for corner, drag to pull symmetrical handles, Shift snaps 15°)
    if (activeTool === 'pen') {
      const nodes = penNodesRef.current;
      if (nodes.length >= 3 && Math.hypot(pt.x - nodes[0].x, pt.y - nodes[0].y) < 18 / viewport.zoom) {
        commitPenPath(true);
        return;
      }
      let nextPt = pt;
      if (e.shiftKey && nodes.length > 0) {
        const prev = nodes[nodes.length - 1];
        const dx = pt.x - prev.x;
        const dy = pt.y - prev.y;
        const dist = Math.hypot(dx, dy);
        const snapRad = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
        nextPt = { x: prev.x + Math.cos(snapRad) * dist, y: prev.y + Math.sin(snapRad) * dist };
      }
      const next: BezierNode[] = [...nodes, { x: nextPt.x, y: nextPt.y, type: 'corner' }];
      penNodesRef.current = next;
      setPreviewOverlay((p) => ({ ...p, penNodes: next }));
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      gesture.current = {
        ...gesture.current,
        kind: 'pen-drag',
        startCanvas: nextPt,
        nodeIndex: next.length - 1,
      };
      return;
    }

    // Unified Cross-Layer Canva Select & Resize (`vector-select`, `transform`, `node-edit`)
    if (activeTool === 'vector-select' || activeTool === 'transform' || activeTool === 'node-edit') {
      const st = useStudioStore.getState();
      if (st.resizingCanvasFrame) {
        setResizingCanvasFrame(false);
      }

      // Check active raster transform box first (supporting rotated boxes)
      const sess = rasterSessionRef.current;
      if (sess) {
        const b = sess.box;
        let lx = pt.x;
        let ly = pt.y;
        if (b.rotation) {
          const cx = b.x + b.width / 2;
          const cy = b.y + b.height / 2;
          const rad = (-b.rotation * Math.PI) / 180;
          const ddx = pt.x - cx;
          const ddy = pt.y - cy;
          lx = cx + ddx * Math.cos(rad) - ddy * Math.sin(rad);
          ly = cy + ddx * Math.sin(rad) + ddy * Math.cos(rad);
        }
        if (lx >= b.x && lx <= b.x + b.width && ly >= b.y && ly <= b.y + b.height) {
          e.currentTarget.setPointerCapture(e.pointerId);
          setIsDragging(true);
          gesture.current = {
            ...gesture.current,
            kind: 'raster-drag',
            startCanvas: pt,
            currCanvas: pt,
            origRasterBox: { ...b },
          };
          return;
        }
        commitRasterTransform();
      }

      // Cross-layer top-down hit testing (defer comic-panel body so users can click objects beneath frames)
      let deferredPanelHit: { layer: typeof doc.layers[number]; panel: ComicPanel } | null = null;
      for (let i = doc.layers.length - 1; i >= 0; i--) {
        const layer = doc.layers[i];
        if (!layer.visible || layer.locked) continue;

        if (layer.vectorObjects?.length) {
          const hit = hitTestVectorObjects(layer.vectorObjects, pt, 10 / viewport.zoom);
          if (hit) {
            if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
            st.setSelectedBubbleId(null);
            st.setSelectedPanelRef(null);
            let targetObj = hit;
            if (e.altKey) {
              const dup = st.duplicateVectorObject(hit.id);
              if (dup) targetObj = dup;
            } else {
              const nextIds = e.shiftKey
                ? st.selectedObjectIds.includes(hit.id)
                  ? st.selectedObjectIds
                  : [...st.selectedObjectIds, hit.id]
                : [hit.id];
              st.setSelectedObjectIds(nextIds);
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsDragging(true);
            gesture.current = {
              ...gesture.current,
              kind: 'vec-drag',
              startCanvas: pt,
              currCanvas: pt,
              origVec: structuredClone(targetObj),
              layersBefore: structuredClone(useStudioStore.getState().doc.layers),
              historyLabel: '오브젝트 이동',
            };
            return;
          }
        }

        if (layer.textData) {
          if (hitTestTextLayer(layer.textData, pt, 10 / viewport.zoom)) {
            if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
            st.setSelectedObjectIds([]);
            st.setSelectedBubbleId(null);
            st.setSelectedPanelRef(null);
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsDragging(true);
            gesture.current = {
              ...gesture.current,
              kind: 'text-drag',
              startCanvas: pt,
              currCanvas: pt,
              textLayerId: layer.id,
              origText: structuredClone(layer.textData),
              layersBefore: structuredClone(useStudioStore.getState().doc.layers),
              historyLabel: '텍스트 이동',
            };
            return;
          }
        }

        if (layer.comicBubbles?.length) {
          const hitB = [...layer.comicBubbles].reverse().find(
            (b) => Math.abs(pt.x - b.x) < b.width / 2 + 8 && Math.abs(pt.y - b.y) < b.height / 2 + 8
          );
          if (hitB) {
            if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
            st.setSelectedObjectIds([]);
            st.setSelectedPanelRef(null);
            let targetB = hitB;
            if (e.altKey) {
              const dup = st.duplicateSpeechBubble(layer.id, hitB.id);
              if (dup) targetB = dup;
            } else {
              st.setSelectedBubbleId(hitB.id);
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsDragging(true);
            gesture.current = {
              ...gesture.current,
              kind: 'bubble-drag',
              startCanvas: pt,
              currCanvas: pt,
              bubbleLayerId: layer.id,
              bubbleId: targetB.id,
              origBubble: structuredClone(targetB),
              layersBefore: structuredClone(useStudioStore.getState().doc.layers),
              historyLabel: '말풍선 이동',
            };
            return;
          }
        }

        if (layer.comicPanels?.length) {
          const hit = hitTestComicPanels(layer.comicPanels, pt, 12 / viewport.zoom, 10 / viewport.zoom);
          if (hit) {
            const origPanel = layer.comicPanels.find((p) => p.id === hit.panelId);
            if (!origPanel) continue;

            if (hit.kind === 'vertex') {
              if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
              st.setSelectedObjectIds([]);
              st.setSelectedBubbleId(null);
              st.setSelectedPanelRef({ layerId: layer.id, panelId: hit.panelId });
              e.currentTarget.setPointerCapture(e.pointerId);
              setIsDragging(true);
              gesture.current = {
                ...gesture.current,
                kind: 'panel-vertex',
                startCanvas: pt,
                panelLayerId: layer.id,
                panelId: hit.panelId,
                vertexIndex: hit.vertexIndex,
                origPanel: structuredClone(origPanel),
                layersBefore: structuredClone(useStudioStore.getState().doc.layers),
                historyLabel: '만화 컷 꼭짓점 편집',
              };
              return;
            }
            if (hit.kind === 'edge') {
              if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
              st.setSelectedObjectIds([]);
              st.setSelectedBubbleId(null);
              st.setSelectedPanelRef({ layerId: layer.id, panelId: hit.panelId });
              e.currentTarget.setPointerCapture(e.pointerId);
              setIsDragging(true);
              gesture.current = {
                ...gesture.current,
                kind: 'panel-edge',
                startCanvas: pt,
                panelLayerId: layer.id,
                panelId: hit.panelId,
                edgeIndex: hit.edgeIndex,
                origPanels: structuredClone(layer.comicPanels),
                layersBefore: structuredClone(useStudioStore.getState().doc.layers),
                historyLabel: '만화 컷 경계 조절',
              };
              return;
            }
            if (!deferredPanelHit) {
              deferredPanelHit = { layer, panel: origPanel };
            }
          }
        }

        if (isDrawableLayer(layer) && activeTool !== 'node-edit') {
          const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
          const buf = engine.buffers.get(key);
          if (buf && hitTestRasterPixel(buf, pt, Math.max(6, 8 / viewport.zoom))) {
            if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
            if (startRasterTransform(layer.id, false) && rasterSessionRef.current) {
              e.currentTarget.setPointerCapture(e.pointerId);
              setIsDragging(true);
              gesture.current = {
                ...gesture.current,
                kind: 'raster-drag',
                startCanvas: pt,
                currCanvas: pt,
                origRasterBox: { ...rasterSessionRef.current.box },
              };
              return;
            }
          }
        }
      }

      if (deferredPanelHit) {
        const { layer, panel } = deferredPanelHit;
        if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
        st.setSelectedPanelRef({ layerId: layer.id, panelId: panel.id });
        let targetPanel = panel;
        if (e.altKey) {
          const dup = st.duplicateComicPanel(layer.id, panel.id);
          if (dup) targetPanel = dup;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        setIsDragging(true);
        gesture.current = {
          ...gesture.current,
          kind: 'panel-drag',
          startCanvas: pt,
          panelLayerId: layer.id,
          panelId: targetPanel.id,
          origPanel: structuredClone(targetPanel),
          layersBefore: structuredClone(useStudioStore.getState().doc.layers),
          historyLabel: '만화 컷 이동',
        };
        return;
      }

      // Clicked empty canvas
      st.setSelectedObjectIds([]);
      st.setSelectedBubbleId(null);
      st.setSelectedPanelRef(null);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    lastPointerTypeRef.current = e.pointerType || 'mouse';
    const rect = containerRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    if (e.pointerType !== 'touch') {
      setCursorScreen({ x: e.clientX, y: e.clientY, visible: true });
    } else {
      setCursorScreen((c) => (c.visible ? { ...c, visible: false } : c));
    }
    const hoverPt = screenToCanvas(sx, sy, size.w, size.h, doc.width, doc.height, viewport);
    setStatusCursorCoords(hoverPt.x, hoverPt.y);

    // Track touch pointers & multi-touch pinch/pan/rotate
    if (e.pointerType === 'touch' && activePointersRef.current.has(e.pointerId)) {
      const rec = activePointersRef.current.get(e.pointerId)!;
      rec.x = e.clientX;
      rec.y = e.clientY;
      const moveFromDown = Math.hypot(e.clientX - rec.downX, e.clientY - rec.downY);
      if (moveFromDown > 8) clearLongPressTimer();
      multiTouchRef.current.maxMove = Math.max(multiTouchRef.current.maxMove, moveFromDown);

      if (multiTouchRef.current.active && activePointersRef.current.size >= 2) {
        const pts = Array.from(activePointersRef.current.values());
        const p0 = pts[0];
        const p1 = pts[1];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const dist = Math.max(8, Math.hypot(dx, dy));
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
        const mt = multiTouchRef.current;

        const nextZoom = Math.max(0.1, Math.min(8, mt.startZoom * (dist / mt.startDist)));
        const scaleRatio = nextZoom / mt.startZoom;
        const cx = rect.left + size.w / 2;
        const cy = rect.top + size.h / 2;
        const startRelX = mt.startMid.x - cx;
        const startRelY = mt.startMid.y - cy;
        const nextPanX = (mid.x - cx) - (startRelX - mt.startPan.x) * scaleRatio;
        const nextPanY = (mid.y - cy) - (startRelY - mt.startPan.y) * scaleRatio;

        let rotDelta = angle - mt.startAngle;
        if (rotDelta > 180) rotDelta -= 360;
        if (rotDelta < -180) rotDelta += 360;
        if (!mt.rotUnlocked && Math.abs(rotDelta) > 6) mt.rotUnlocked = true;
        let nextRot = mt.startRot;
        if (mt.rotUnlocked) {
          nextRot = mt.startRot + rotDelta;
          for (const snap of [-180, -90, 0, 90, 180]) {
            if (Math.abs(nextRot - snap) < 4) {
              nextRot = snap;
              break;
            }
          }
        }
        const clamped = clampViewportPan(nextPanX, nextPanY, nextZoom, nextRot, doc.width, doc.height, size.w, size.h);
        setViewport({ zoom: nextZoom, panX: clamped.panX, panY: clamped.panY, rotation: nextRot });
        return;
      }
    }

    const g = gesture.current;
    if (g.kind === 'none') return;

    if (g.kind === 'eyedropper-loupe') {
      const cpt = toCanvasPt(e.clientX, e.clientY);
      const hex = sampleCanvasHex(cpt);
      useStudioStore.getState().setPrimaryColor(hex);
      setLoupe({ x: e.clientX, y: e.clientY, hex });
      return;
    }

    if (g.kind === 'pan') {
      const clamped = clampViewportPan(
        g.startPan.x + (sx - g.startScreen.x),
        g.startPan.y + (sy - g.startScreen.y),
        viewport.zoom,
        viewport.rotation,
        doc.width,
        doc.height,
        size.w,
        size.h
      );
      setViewport({ panX: clamped.panX, panY: clamped.panY });
      return;
    }
    if (g.kind === 'zoom') {
      const dz = (sx - g.startScreen.x) * 0.004;
      setViewport({ zoom: Math.max(0.1, Math.min(8, g.startZoom * Math.exp(dz))) });
      return;
    }
    if (g.kind === 'rotate') {
      setViewport({ rotation: g.startRot + (sx - g.startScreen.x) * 0.4 });
      return;
    }

    const pt = toCanvasPt(e.clientX, e.clientY);
    const st = useStudioStore.getState();

    if (g.kind === 'brush-line' || g.kind === 'gradient') {
      let tx = pt.x;
      let ty = pt.y;
      if (e.shiftKey) {
        const dx = tx - g.startCanvas.x;
        const dy = ty - g.startCanvas.y;
        const len = Math.hypot(dx, dy);
        const snapped = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
        tx = g.startCanvas.x + Math.cos(snapped) * len;
        ty = g.startCanvas.y + Math.sin(snapped) * len;
      }
      g.currCanvas = { x: tx, y: ty };
      if (g.kind === 'brush-line') setPreviewOverlay((p) => ({ ...p, brushLine: [g.startCanvas, g.currCanvas] }));
      else setPreviewOverlay((p) => ({ ...p, gradientLine: [g.startCanvas, g.currCanvas] }));
      const len = Math.hypot(tx - g.startCanvas.x, ty - g.startCanvas.y);
      const deg = Math.round((Math.atan2(ty - g.startCanvas.y, tx - g.startCanvas.x) * 180) / Math.PI);
      updateHud(e.clientX, e.clientY, `${Math.round(len)}px · ${deg}°`);
      return;
    }

    if (g.kind === 'pen-drag' && g.nodeIndex !== undefined) {
      const d = Math.hypot(pt.x - g.startCanvas.x, pt.y - g.startCanvas.y);
      if (d > 4) {
        let dx = pt.x - g.startCanvas.x;
        let dy = pt.y - g.startCanvas.y;
        if (e.shiftKey) {
          const snapRad = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
          dx = Math.cos(snapRad) * d;
          dy = Math.sin(snapRad) * d;
        }
        const next = penNodesRef.current.map((n, i) =>
          i === g.nodeIndex
            ? {
                ...n,
                type: 'smooth' as const,
                cp2x: n.x + dx,
                cp2y: n.y + dy,
                cp1x: n.x - dx,
                cp1y: n.y - dy,
              }
            : n
        );
        penNodesRef.current = next;
        setPreviewOverlay((p) => ({ ...p, penNodes: next }));
      }
      return;
    }

    if (g.kind === 'pen-node-move' && g.nodeIndex !== undefined) {
      const next = penNodesRef.current.map((n, i) => {
        if (i !== g.nodeIndex) return n;
        const dx = pt.x - n.x;
        const dy = pt.y - n.y;
        return {
          ...n,
          x: pt.x,
          y: pt.y,
          cp1x: n.cp1x !== undefined ? n.cp1x + dx : undefined,
          cp1y: n.cp1y !== undefined ? n.cp1y + dy : undefined,
          cp2x: n.cp2x !== undefined ? n.cp2x + dx : undefined,
          cp2y: n.cp2y !== undefined ? n.cp2y + dy : undefined,
        };
      });
      penNodesRef.current = next;
      setPreviewOverlay((p) => ({ ...p, penNodes: next }));
      updateHud(e.clientX, e.clientY, `X ${Math.round(pt.x)}  Y ${Math.round(pt.y)}`);
      return;
    }

    if ((g.kind === 'pen-cp1-move' || g.kind === 'pen-cp2-move') && g.nodeIndex !== undefined) {
      const isCp1 = g.kind === 'pen-cp1-move';
      const next = penNodesRef.current.map((n, i) => {
        if (i !== g.nodeIndex) return n;
        const mirrored = n.type === 'smooth' && !e.altKey;
        let dx = pt.x - n.x;
        let dy = pt.y - n.y;
        if (e.shiftKey) {
          const dist = Math.hypot(dx, dy);
          const snapRad = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
          dx = Math.cos(snapRad) * dist;
          dy = Math.sin(snapRad) * dist;
        }
        if (isCp1) {
          return {
            ...n,
            cp1x: n.x + dx,
            cp1y: n.y + dy,
            ...(mirrored ? { cp2x: n.x - dx, cp2y: n.y - dy } : {}),
          };
        }
        return {
          ...n,
          cp2x: n.x + dx,
          cp2y: n.y + dy,
          ...(mirrored ? { cp1x: n.x - dx, cp1y: n.y - dy } : {}),
        };
      });
      penNodesRef.current = next;
      setPreviewOverlay((p) => ({ ...p, penNodes: next }));
      return;
    }

    if (g.kind === 'brush') {
      const layer = doc.layers.find((l) => l.id === activeLayerId);
      const isMask = editingMaskLayerId === activeLayerId;
      const alphaLock = isMask ? false : Boolean(layer?.alphaLock);
      const coalesced = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
      for (const ev of coalesced) {
        const cpt = toCanvasPt(ev.clientX, ev.clientY);
        engine.brush.continueStroke(
          { x: cpt.x, y: cpt.y, pressure: ev.pressure || 0.5, tiltX: ev.tiltX || 0, tiltY: ev.tiltY || 0, time: ev.timeStamp },
          isMask ? '#000000' : primaryColor,
          brushSettings,
          alphaLock,
          engine.selection,
          doc.rulers.symmetry,
          doc.rulers.perspective,
          transparentColor,
          true
        );
      }
      engine.brush.flushCurrentStroke(alphaLock, engine.selection, brushSettings.opacity);
      schedulePaint();
      return;
    }

    if (g.kind === 'liquify' && g.bufferKey) {
      const target = engine.buffers.get(g.bufferKey);
      if (target) {
        engine.liquify.apply(target, pt.x, pt.y, brushSettings.size, st.liquifyStrength, st.liquifyMode);
        schedulePaint();
      }
      return;
    }

    if (g.kind === 'marquee' || g.kind === 'shape') {
      let cx = pt.x;
      let cy = pt.y;
      if (g.kind === 'shape' && e.shiftKey) {
        const adx = cx - g.startCanvas.x;
        const ady = cy - g.startCanvas.y;
        const s = Math.max(Math.abs(adx), Math.abs(ady));
        cx = g.startCanvas.x + Math.sign(adx || 1) * s;
        cy = g.startCanvas.y + Math.sign(ady || 1) * s;
      }
      g.currCanvas = { x: cx, y: cy };
      const w = Math.abs(cx - g.startCanvas.x);
      const h = Math.abs(cy - g.startCanvas.y);
      setPreviewOverlay((p) => ({
        ...p,
        marquee: {
          x: Math.min(g.startCanvas.x, cx),
          y: Math.min(g.startCanvas.y, cy),
          w,
          h,
          ellipse: activeTool === 'select-ellipse',
        },
      }));
      updateHud(e.clientX, e.clientY, `${Math.round(w)} × ${Math.round(h)}`);
      return;
    }

    if (g.kind === 'lasso' && g.lassoPts) {
      g.lassoPts.push(pt);
      setPreviewOverlay((p) => ({ ...p, lasso: [...g.lassoPts!] }));
      return;
    }

    if (g.kind === 'knife') {
      g.currCanvas = pt;
      setPreviewOverlay((p) => ({ ...p, knifeLine: [g.startCanvas, pt] }));
      return;
    }

    if (g.kind === 'sym-center') {
      updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, centerX: pt.x, centerY: pt.y } }));
      return;
    }

    if (g.kind === 'vp-drag' && g.vpKey) {
      updateRulers((r) => ({
        ...r,
        perspective: {
          ...r.perspective,
          [g.vpKey!]: pt,
          horizonY: g.vpKey === 'vp1' || g.vpKey === 'vp2' ? pt.y : r.perspective.horizonY,
        },
      }));
      return;
    }

    // Direct Canvas Border Resize preview
    if (g.kind === 'canvas-resize' && g.origBounds && g.resizeHandle) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      const next = computeResizedBounds(g.origBounds, g.resizeHandle, dx, dy, e.shiftKey, 0, 64);
      setPreviewOverlay((p) => ({ ...p, canvasPreview: next }));
      updateHud(e.clientX, e.clientY, `${Math.round(next.width)} × ${Math.round(next.height)} px`);
      return;
    }

    // Raster transform gestures
    if (g.kind === 'raster-drag' && g.origRasterBox && rasterSessionRef.current) {
      let dx = pt.x - g.startCanvas.x;
      let dy = pt.y - g.startCanvas.y;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const next: TransformBox = { ...g.origRasterBox, x: g.origRasterBox.x + dx, y: g.origRasterBox.y + dy };
      if (doc.rulers.smartGuides) {
        const peers = collectPeerRects(doc.layers);
        const snap = computeGenericSmartGuides(next, peers, doc.width, doc.height, 7 / viewport.zoom);
        next.x += snap.dx;
        next.y += snap.dy;
        setSmartGuides(snap.guides);
      }
      rasterSessionRef.current.box = next;
      setRasterBox(next);
      const buf = engine.buffers.get(rasterSessionRef.current.bufferKey);
      if (buf) renderRasterTransformPreview(buf, rasterSessionRef.current.baseCanvas, rasterSessionRef.current.sourceCanvas, next);
      paintDisplay();
      updateHud(e.clientX, e.clientY, `X ${Math.round(next.x)}  Y ${Math.round(next.y)}`);
      return;
    }

    if (g.kind === 'raster-resize' && g.origBounds && g.origRasterBox && g.resizeHandle && rasterSessionRef.current) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      const nextRect = computeResizedBounds(g.origBounds, g.resizeHandle, dx, dy, !e.shiftKey, g.origRasterBox.rotation, 12);
      const next: TransformBox = { ...g.origRasterBox, ...nextRect };
      rasterSessionRef.current.box = next;
      setRasterBox(next);
      const buf = engine.buffers.get(rasterSessionRef.current.bufferKey);
      if (buf) renderRasterTransformPreview(buf, rasterSessionRef.current.baseCanvas, rasterSessionRef.current.sourceCanvas, next);
      paintDisplay();
      updateHud(e.clientX, e.clientY, `${Math.round(next.width)} × ${Math.round(next.height)}`);
      return;
    }

    if (g.kind === 'raster-rotate' && g.origBounds && g.origRasterBox && g.startAngle !== undefined && rasterSessionRef.current) {
      const cx = g.origBounds.x + g.origBounds.width / 2;
      const cy = g.origBounds.y + g.origBounds.height / 2;
      const angle = (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI;
      let rot = g.startRot + (angle - g.startAngle);
      if (e.shiftKey) rot = Math.round(rot / 15) * 15;
      const next: TransformBox = { ...g.origRasterBox, rotation: rot };
      rasterSessionRef.current.box = next;
      setRasterBox(next);
      const buf = engine.buffers.get(rasterSessionRef.current.bufferKey);
      if (buf) renderRasterTransformPreview(buf, rasterSessionRef.current.baseCanvas, rasterSessionRef.current.sourceCanvas, next);
      paintDisplay();
      updateHud(e.clientX, e.clientY, `${Math.round(rot)}°`);
      return;
    }

    // Speech Bubble gestures
    if (g.kind === 'bubble-tail' && g.bubbleLayerId && g.bubbleId) {
      updateSpeechBubble(g.bubbleLayerId, g.bubbleId, { tailX: pt.x, tailY: pt.y });
      return;
    }

    if (g.kind === 'bubble-drag' && g.bubbleLayerId && g.bubbleId && g.origBubble) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      let nx = g.origBubble.x + dx;
      let ny = g.origBubble.y + dy;
      if (doc.rulers.smartGuides) {
        const peers = collectPeerRects(doc.layers, { bubbleId: g.bubbleId });
        const snap = computeGenericSmartGuides(
          { x: nx - g.origBubble.width / 2, y: ny - g.origBubble.height / 2, width: g.origBubble.width, height: g.origBubble.height },
          peers,
          doc.width,
          doc.height,
          7 / viewport.zoom
        );
        nx += snap.dx;
        ny += snap.dy;
        setSmartGuides(snap.guides);
      }
      const ddx = nx - g.origBubble.x;
      const ddy = ny - g.origBubble.y;
      updateSpeechBubble(g.bubbleLayerId, g.bubbleId, {
        x: nx,
        y: ny,
        tailX: g.origBubble.tailX + ddx,
        tailY: g.origBubble.tailY + ddy,
      });
      updateHud(e.clientX, e.clientY, `X ${Math.round(nx)}  Y ${Math.round(ny)}`);
      return;
    }

    if (g.kind === 'bubble-resize' && g.bubbleLayerId && g.bubbleId && g.origBounds && g.resizeHandle) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      const next = computeResizedBounds(g.origBounds, g.resizeHandle, dx, dy, e.shiftKey, 0, 56);
      updateSpeechBubble(g.bubbleLayerId, g.bubbleId, {
        x: next.x + next.width / 2,
        y: next.y + next.height / 2,
        width: next.width,
        height: next.height,
      });
      updateHud(e.clientX, e.clientY, `${Math.round(next.width)} × ${Math.round(next.height)}`);
      return;
    }

    // Text layer gestures
    if (g.kind === 'text-drag' && g.textLayerId && g.origText) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      let nextTd = { ...g.origText, x: g.origText.x + dx, y: g.origText.y + dy };
      if (doc.rulers.smartGuides) {
        const peers = collectPeerRects(doc.layers, { textLayerId: g.textLayerId });
        const snap = computeGenericSmartGuides(measureTextBounds(nextTd), peers, doc.width, doc.height, 7 / viewport.zoom);
        nextTd.x += snap.dx;
        nextTd.y += snap.dy;
        setSmartGuides(snap.guides);
      }
      updateLayer(g.textLayerId, { textData: nextTd });
      updateHud(e.clientX, e.clientY, `X ${Math.round(nextTd.x)}  Y ${Math.round(nextTd.y)}`);
      return;
    }

    if (g.kind === 'text-resize' && g.textLayerId && g.origText && g.origBounds && g.resizeHandle) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      const next = computeResizedBounds(g.origBounds, g.resizeHandle, dx, dy, true, g.origText.rotation || 0, 24);
      const scale = next.height / Math.max(1, g.origBounds.height);
      const fontSize = Math.max(8, Math.round(g.origText.fontSize * scale));
      const x = g.origText.align === 'center' ? next.x + next.width / 2 : g.origText.align === 'right' ? next.x + next.width : next.x;
      updateLayer(g.textLayerId, {
        textData: { ...g.origText, x, y: next.y, fontSize },
      });
      updateHud(e.clientX, e.clientY, `${fontSize}px`);
      return;
    }

    if (g.kind === 'text-rotate' && g.textLayerId && g.origText && g.origBounds && g.startAngle !== undefined) {
      const cx = g.origBounds.x + g.origBounds.width / 2;
      const cy = g.origBounds.y + g.origBounds.height / 2;
      const angle = (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI;
      let rot = g.startRot + (angle - g.startAngle);
      if (e.shiftKey) rot = Math.round(rot / 15) * 15;
      updateLayer(g.textLayerId, { textData: { ...g.origText, rotation: rot } });
      updateHud(e.clientX, e.clientY, `${Math.round(rot)}°`);
      return;
    }

    // Comic Panel gestures
    if (g.kind === 'panel-drag' && g.panelLayerId && g.panelId && g.origPanel) {
      let dx = pt.x - g.startCanvas.x;
      let dy = pt.y - g.startCanvas.y;
      let moved = moveComicPanel(g.origPanel, dx, dy);
      if (doc.rulers.smartGuides) {
        const peers = collectPeerRects(doc.layers, { panelId: g.panelId });
        const snap = computeGenericSmartGuides(getComicPanelBounds(moved), peers, doc.width, doc.height, 7 / viewport.zoom);
        if (snap.dx !== 0 || snap.dy !== 0) moved = moveComicPanel(moved, snap.dx, snap.dy);
        setSmartGuides(snap.guides);
      }
      st.updateComicPanel(g.panelLayerId, g.panelId, { points: moved.points });
      const b = getComicPanelBounds(moved);
      updateHud(e.clientX, e.clientY, `X ${Math.round(b.x)}  Y ${Math.round(b.y)}`);
      return;
    }

    if (g.kind === 'panel-resize' && g.panelLayerId && g.panelId && g.origPanel && g.origBounds && g.resizeHandle) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      const next = computeResizedBounds(g.origBounds, g.resizeHandle, dx, dy, e.shiftKey, 0, 40);
      const scaled = scaleComicPanel(g.origPanel, g.origBounds, next);
      st.updateComicPanel(g.panelLayerId, g.panelId, { points: scaled.points });
      updateHud(e.clientX, e.clientY, `${Math.round(next.width)} × ${Math.round(next.height)}`);
      return;
    }

    if (g.kind === 'panel-vertex' && g.panelLayerId && g.panelId && g.origPanel && g.vertexIndex !== undefined) {
      const nextPts = g.origPanel.points.map((p, idx) => (idx === g.vertexIndex ? { x: pt.x, y: pt.y } : p));
      st.updateComicPanel(g.panelLayerId, g.panelId, { points: nextPts });
      updateHud(e.clientX, e.clientY, `${Math.round(pt.x)}, ${Math.round(pt.y)}`);
      return;
    }

    if (g.kind === 'panel-edge' && g.panelLayerId && g.panelId && g.origPanels && g.edgeIndex !== undefined) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      const updated = moveComicPanelEdgeWithLinkedGutter(
        g.origPanels,
        g.panelId,
        g.edgeIndex,
        dx,
        dy,
        st.linkComicGutters
      );
      st.updateComicPanelsBatch(g.panelLayerId, updated);
      const pnl = updated.find((p) => p.id === g.panelId);
      if (pnl) {
        const b = getComicPanelBounds(pnl);
        updateHud(e.clientX, e.clientY, `${Math.round(b.width)} × ${Math.round(b.height)}`);
      }
      return;
    }

    // Vector Object gestures
    if (g.kind === 'vec-drag' && g.origVec) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      let moved = moveVectorObject(g.origVec, dx, dy);
      if (doc.rulers.smartGuides) {
        const peers = collectPeerRects(doc.layers, { vectorIds: new Set([g.origVec.id]) });
        const snap = computeGenericSmartGuides(getObjectBounds(moved), peers, doc.width, doc.height, 7 / viewport.zoom);
        if (snap.dx !== 0 || snap.dy !== 0) moved = moveVectorObject(moved, snap.dx, snap.dy);
        setSmartGuides(snap.guides);
      }
      st.updateVectorObject(g.origVec.id, moved, false);
      const b = getObjectBounds(moved);
      updateHud(e.clientX, e.clientY, `X ${Math.round(b.x)}  Y ${Math.round(b.y)}`);
      return;
    }

    if (g.kind === 'vec-resize' && g.origVec && g.origBounds && g.resizeHandle) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      const nextRect = computeResizedBounds(g.origBounds, g.resizeHandle, dx, dy, e.shiftKey, g.origVec.rotation || 0, 12);
      const scaled = scaleVectorObject(g.origVec, g.origBounds, nextRect);
      st.updateVectorObject(g.origVec.id, scaled, false);
      updateHud(e.clientX, e.clientY, `${Math.round(nextRect.width)} × ${Math.round(nextRect.height)}`);
      return;
    }

    if (g.kind === 'vec-rotate' && g.origVec && g.origBounds && g.startAngle !== undefined) {
      const cx = g.origBounds.x + g.origBounds.width / 2;
      const cy = g.origBounds.y + g.origBounds.height / 2;
      const angle = (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI;
      let rot = g.startRot + (angle - g.startAngle);
      if (e.shiftKey) rot = Math.round(rot / 15) * 15;
      st.updateVectorObject(g.origVec.id, { rotation: rot }, false);
      updateHud(e.clientX, e.clientY, `${Math.round(rot)}°`);
      return;
    }

    if (g.kind === 'node-drag' && g.origVec?.nodes && g.nodeIndex !== undefined) {
      const baseNodes = g.origVec.rotation ? bakeVecNodesToWorld(g.origVec) : g.origVec.nodes;
      const orig = baseNodes[g.nodeIndex];
      const nextNodes = baseNodes.map((n, i) => {
        if (i !== g.nodeIndex) return n;
        if (e.altKey) {
          const dx = pt.x - orig.x;
          const dy = pt.y - orig.y;
          return {
            ...n,
            type: 'smooth' as const,
            cp2x: pt.x,
            cp2y: pt.y,
            cp1x: orig.x - dx,
            cp1y: orig.y - dy,
          };
        }
        const dx = pt.x - orig.x;
        const dy = pt.y - orig.y;
        return {
          ...n,
          x: pt.x,
          y: pt.y,
          cp1x: n.cp1x !== undefined ? n.cp1x + dx : undefined,
          cp1y: n.cp1y !== undefined ? n.cp1y + dy : undefined,
          cp2x: n.cp2x !== undefined ? n.cp2x + dx : undefined,
          cp2y: n.cp2y !== undefined ? n.cp2y + dy : undefined,
        };
      });
      const bounds = computePathBounds(nextNodes);
      st.updateVectorObject(
        g.origVec.id,
        { nodes: nextNodes, rotation: 0, x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        false
      );
      updateHud(e.clientX, e.clientY, e.altKey ? `곡선 핸들 조절` : `X ${Math.round(pt.x)}  Y ${Math.round(pt.y)}`);
      return;
    }

    if ((g.kind === 'node-cp1' || g.kind === 'node-cp2') && g.origVec?.nodes && g.nodeIndex !== undefined) {
      const isCp1 = g.kind === 'node-cp1';
      const baseNodes = g.origVec.rotation ? bakeVecNodesToWorld(g.origVec) : g.origVec.nodes;
      const nextNodes = baseNodes.map((n, i) => {
        if (i !== g.nodeIndex) return n;
        const mirrored = n.type === 'smooth' && !e.altKey;
        let dx = pt.x - n.x;
        let dy = pt.y - n.y;
        if (e.shiftKey) {
          const dist = Math.hypot(dx, dy);
          const snapRad = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
          dx = Math.cos(snapRad) * dist;
          dy = Math.sin(snapRad) * dist;
        }
        if (isCp1) {
          return {
            ...n,
            cp1x: n.x + dx,
            cp1y: n.y + dy,
            ...(mirrored ? { cp2x: n.x - dx, cp2y: n.y - dy } : {}),
          };
        }
        return {
          ...n,
          cp2x: n.x + dx,
          cp2y: n.y + dy,
          ...(mirrored ? { cp1x: n.x - dx, cp1y: n.y - dy } : {}),
        };
      });
      const bounds = computePathBounds(nextNodes);
      st.updateVectorObject(
        g.origVec.id,
        { nodes: nextNodes, rotation: 0, x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        false
      );
    }
  };

  const finishTouchPointer = (pointerId: number, timeStamp: number) => {
    if (!activePointersRef.current.has(pointerId)) return;
    activePointersRef.current.delete(pointerId);
    clearLongPressTimer();
    if (activePointersRef.current.size === 0) {
      const mt = multiTouchRef.current;
      const dur = timeStamp - mt.startTime;
      if (mt.active && dur < 300 && mt.maxMove < 16) {
        const st = useStudioStore.getState();
        if (mt.maxCount === 2) {
          st.undo();
          st.showToast(lang === 'ko' ? '실행 취소' : 'Undo');
        } else if (mt.maxCount >= 3) {
          st.redo();
          st.showToast(lang === 'ko' ? '다시 실행' : 'Redo');
        }
      }
      mt.active = false;
      mt.maxCount = 0;
      mt.maxMove = 0;
    } else if (activePointersRef.current.size < 2) {
      multiTouchRef.current.active = false;
    }
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    clearLongPressTimer();
    cancelScheduledPaint();
    setLoupe(null);
    if (e.pointerType === 'touch') finishTouchPointer(e.pointerId, e.timeStamp);
    if (gesture.current.kind === 'brush') {
      engine.brush.abortStroke();
      paintDisplay();
    }
    gesture.current = { ...gesture.current, kind: 'none', layersBefore: undefined, historyLabel: undefined };
    setIsDragging(false);
    setHudText(null);
    setSmartGuides([]);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    clearLongPressTimer();
    cancelScheduledPaint();
    setLoupe(null);
    if (e.pointerType === 'touch') {
      const wasMulti = multiTouchRef.current.active;
      finishTouchPointer(e.pointerId, e.timeStamp);
      if (wasMulti) {
        gesture.current = { ...gesture.current, kind: 'none', layersBefore: undefined, historyLabel: undefined };
        setIsDragging(false);
        return;
      }
    }

    const g = gesture.current;
    gesture.current = { ...g, kind: 'none', layersBefore: undefined, historyLabel: undefined };
    setIsDragging(false);
    setHudText(null);
    setSmartGuides([]);

    if (
      g.kind === 'eyedropper-loupe' ||
      g.kind === 'pen-drag' ||
      g.kind === 'pen-node-move' ||
      g.kind === 'pen-cp1-move' ||
      g.kind === 'pen-cp2-move'
    ) {
      return;
    }

    const DOC_MUTATION_KINDS = new Set([
      'vec-drag',
      'vec-resize',
      'vec-rotate',
      'node-drag',
      'node-cp1',
      'node-cp2',
      'text-drag',
      'text-resize',
      'text-rotate',
      'bubble-drag',
      'bubble-resize',
      'bubble-tail',
      'panel-drag',
      'panel-resize',
      'panel-vertex',
      'panel-edge',
    ]);
    if (g.layersBefore && DOC_MUTATION_KINDS.has(g.kind)) {
      useStudioStore.getState().pushDocHistory(g.historyLabel || '편집', g.layersBefore);
    }

    if (g.kind === 'brush-line' && g.bufferKey) {
      setPreviewOverlay((p) => ({ ...p, brushLine: undefined }));
      const st = useStudioStore.getState();
      const layer = st.doc.layers.find((l) => l.id === st.activeLayerId);
      const isMask = st.editingMaskLayerId === layer?.id;
      const target = engine.buffers.get(g.bufferKey);
      if (target && layer && Math.hypot(g.currCanvas.x - g.startCanvas.x, g.currCanvas.y - g.startCanvas.y) >= 1) {
        const { dirtyRect } = engine.brush.drawStraightSegment(
          target,
          g.startCanvas,
          g.currCanvas,
          isMask ? '#000000' : st.primaryColor,
          st.brushSettings,
          isMask ? false : layer.alphaLock,
          engine.selection,
          st.doc.rulers.symmetry,
          st.transparentColor
        );
        if (dirtyRect) {
          const before = engine.brush.getSnapshotPatch(dirtyRect);
          if (before) {
            const after = target.getContext('2d')!.getImageData(dirtyRect.x, dirtyRect.y, dirtyRect.w, dirtyRect.h);
            st.pushRasterHistory(activeTool === 'eraser' ? '직선 지우개' : '직선 브러시', g.bufferKey, dirtyRect, before, after);
          }
        }
        if (activeTool !== 'eraser' && !st.transparentColor && !isMask) st.recordRecentColor(st.primaryColor);
        setHasDrawn(true);
        st.bumpRender();
      }
      return;
    }

    if (g.kind === 'gradient' && g.bufferKey) {
      setPreviewOverlay((p) => ({ ...p, gradientLine: undefined }));
      const st = useStudioStore.getState();
      const layer = st.doc.layers.find((l) => l.id === st.activeLayerId);
      const isMask = st.editingMaskLayerId === layer?.id;
      const target = engine.buffers.getOrCreate(g.bufferKey, doc.width, doc.height);
      if (layer && Math.hypot(g.currCanvas.x - g.startCanvas.x, g.currCanvas.y - g.startCanvas.y) >= 4) {
        const before = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
        const ok = engine.selection.applyGradientFill(
          target,
          g.startCanvas,
          g.currCanvas,
          isMask ? '#000000' : st.primaryColor,
          isMask ? '#ffffff' : st.secondaryColor,
          st.gradientKind,
          st.gradientColorMode,
          isMask ? false : layer.alphaLock
        );
        if (ok) {
          const after = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
          st.pushRasterHistory('그라데이션 채우기', g.bufferKey, { x: 0, y: 0, w: target.width, h: target.height }, before, after);
          if (!isMask) st.recordRecentColor(st.primaryColor);
          setHasDrawn(true);
          st.bumpRender();
        }
      }
      return;
    }

    if (g.kind === 'brush') {
      const { dirtyRect } = engine.brush.endStroke();
      const st = useStudioStore.getState();
      if (dirtyRect && g.bufferKey) {
        const target = engine.buffers.get(g.bufferKey);
        const before = engine.brush.getSnapshotPatch(dirtyRect);
        if (target && before) {
          const after = target.getContext('2d')!.getImageData(dirtyRect.x, dirtyRect.y, dirtyRect.w, dirtyRect.h);
          st.pushRasterHistory(activeTool === 'eraser' ? '지우개' : '브러시 스트로크', g.bufferKey, dirtyRect, before, after);
        }
        const isMask = st.editingMaskLayerId === st.activeLayerId;
        if (activeTool !== 'eraser' && !st.transparentColor && !isMask) st.recordRecentColor(st.primaryColor);
      }
      st.bumpRender();
      return;
    }

    if (g.kind === 'liquify' && g.bufferKey && g.beforeImg) {
      engine.liquify.end();
      const target = engine.buffers.get(g.bufferKey);
      if (target) {
        const after = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
        useStudioStore.getState().pushRasterHistory('리퀴파이 변형', g.bufferKey, { x: 0, y: 0, w: target.width, h: target.height }, g.beforeImg, after);
      }
      useStudioStore.getState().bumpRender();
      return;
    }

    if (g.kind === 'marquee') {
      const st = useStudioStore.getState();
      const x = Math.min(g.startCanvas.x, g.currCanvas.x);
      const y = Math.min(g.startCanvas.y, g.currCanvas.y);
      const w = Math.abs(g.currCanvas.x - g.startCanvas.x);
      const h = Math.abs(g.currCanvas.y - g.startCanvas.y);
      if (activeTool === 'select-ellipse') {
        engine.selection.selectEllipse(x, y, w, h, st.selectionAntiAlias, st.selectionFeather);
      } else {
        engine.selection.selectRect(x, y, w, h, st.selectionAntiAlias, st.selectionFeather);
      }
      setPreviewOverlay((p) => ({ ...p, marquee: undefined }));
      st.bumpRender();
      return;
    }

    if (g.kind === 'lasso' && g.lassoPts) {
      const st = useStudioStore.getState();
      engine.selection.selectLasso(g.lassoPts, st.selectionAntiAlias, st.selectionFeather);
      setPreviewOverlay((p) => ({ ...p, lasso: undefined }));
      st.bumpRender();
      return;
    }

    if (g.kind === 'knife') {
      const st = useStudioStore.getState();
      const dragDist = Math.hypot(g.currCanvas.x - g.startCanvas.x, g.currCanvas.y - g.startCanvas.y);
      setPreviewOverlay((p) => ({ ...p, knifeLine: undefined }));

      if (dragDist < 10) {
        // Short click with knife tool selects the comic panel for instant editing
        for (let i = st.doc.layers.length - 1; i >= 0; i--) {
          const l = st.doc.layers[i];
          if (!l.visible || !l.comicPanels?.length) continue;
          const hit = hitTestComicPanels(l.comicPanels, g.startCanvas, 14 / viewport.zoom, 10 / viewport.zoom);
          if (hit) {
            st.selectLayer(l.id);
            st.setSelectedPanelRef({ layerId: l.id, panelId: hit.panelId });
            return;
          }
        }
        return;
      }

      const active = st.doc.layers.find((l) => l.id === st.activeLayerId);
      const panelLayer = active?.comicPanels?.length
        ? active
        : st.doc.layers.find((l) => Boolean(l.comicPanels?.length));
      if (panelLayer?.comicPanels?.length) {
        const nextPanels = panelLayer.comicPanels.flatMap((pnl) =>
          splitComicPanel(pnl, g.startCanvas, g.currCanvas, st.comicGutter)
        );
        updateLayer(panelLayer.id, { comicPanels: nextPanels }, '만화 컷 분할');
        st.selectLayer(panelLayer.id);
        st.setSelectedPanelRef({ layerId: panelLayer.id, panelId: nextPanels[0]?.id ?? '' });
      } else {
        const initialPanels = splitComicPanel(
          {
            id: uid('pnl'),
            points: [
              { x: 48, y: 48 },
              { x: doc.width - 48, y: 48 },
              { x: doc.width - 48, y: doc.height - 48 },
              { x: 48, y: doc.height - 48 },
            ],
            borderWidth: 6,
            borderColor: '#111317',
            fillColor: 'transparent',
            gutterWidth: st.comicGutter,
          },
          g.startCanvas,
          g.currCanvas,
          st.comicGutter
        );
        if (isDrawableLayer(active) && !active.locked) {
          updateLayer(active.id, { comicPanels: initialPanels }, '만화 컷 분할');
          st.selectLayer(active.id);
          if (initialPanels[0]) {
            st.setSelectedPanelRef({ layerId: active.id, panelId: initialPanels[0].id });
          }
        } else {
          const created = st.addLayer('raster', undefined, { comicPanels: initialPanels });
          if (created.comicPanels?.[0]) {
            st.setSelectedPanelRef({ layerId: created.id, panelId: created.comicPanels[0].id });
          }
        }
      }
      setHasDrawn(true);
      return;
    }

    if (g.kind === 'shape') {
      const st = useStudioStore.getState();
      const rawW = Math.abs(g.currCanvas.x - g.startCanvas.x);
      const rawH = Math.abs(g.currCanvas.y - g.startCanvas.y);
      const isClick = rawW < 12 && rawH < 12;
      const w = isClick ? 240 : Math.max(24, rawW);
      const h = isClick ? 160 : Math.max(24, rawH);
      const x = isClick ? g.startCanvas.x - w / 2 : Math.min(g.startCanvas.x, g.currCanvas.x);
      const y = isClick ? g.startCanvas.y - h / 2 : Math.min(g.startCanvas.y, g.currCanvas.y);
      const isFrame = activeTool === 'frame';
      const isLinear = !isFrame && (st.shapeKind === 'line' || st.shapeKind === 'arrow');
      const strokeWidth = isFrame
        ? 2
        : isLinear
          ? Math.max(1, st.shapeStrokeWidth)
          : st.shapeFillMode === 'fill'
            ? 0
            : Math.max(1, st.shapeStrokeWidth);
      const obj: VectorObject = {
        id: uid('vec'),
        name: isFrame ? 'Artboard Frame' : st.shapeKind.toUpperCase(),
        kind: isFrame ? 'frame' : st.shapeKind,
        x: isLinear ? g.startCanvas.x : x,
        y: isLinear ? g.startCanvas.y : y,
        width: w,
        height: h,
        x2: isClick ? g.startCanvas.x + 180 : g.currCanvas.x,
        y2: isClick ? g.startCanvas.y : g.currCanvas.y,
        rotation: 0,
        opacity: 1,
        blendMode: 'source-over',
        fill: isFrame
          ? { type: 'solid', color: 'rgba(255,255,255,0.92)' }
          : isLinear || st.shapeFillMode === 'stroke'
            ? { type: 'none', color: '' }
            : { type: 'solid', color: primaryColor },
        stroke: isFrame ? '#2f80ed' : primaryColor,
        strokeWidth,
        strokeDash: isFrame ? [] : dashArrayFromKind(st.shapeStrokeDash, strokeWidth),
        strokeCap: 'round',
        visible: true,
        cornerRadius: isFrame ? 0 : st.shapeKind === 'rect' ? st.shapeCornerRadius : 0,
        sides: 6,
        points: 5,
        innerRatio: 0.46,
        showGrid: isFrame,
        gridColumns: 12,
        gridGap: 16,
      };
      st.addVectorObject(obj);
      st.setActiveTool('vector-select');
      setPreviewOverlay((p) => ({ ...p, marquee: undefined }));
      return;
    }

    if (g.kind === 'canvas-resize' && g.resizeHandle && previewOverlay.canvasPreview) {
      const next = previewOverlay.canvasPreview;
      setPreviewOverlay((p) => ({ ...p, canvasPreview: undefined }));
      useStudioStore.getState().resizeCanvas(next.width, next.height, e.altKey ? 'scale' : 'crop', anchorFromHandle(g.resizeHandle));
      return;
    }
  };

  // Cross-layer double-click for instant inline editing of Text, Speech Bubbles, or Vector Paths
  const onDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const pt = toCanvasPt(e.clientX, e.clientY);
    const st = useStudioStore.getState();
    for (let i = doc.layers.length - 1; i >= 0; i--) {
      const l = doc.layers[i];
      if (!l.visible || l.locked) continue;
      if (l.vectorObjects?.length) {
        const hit = hitTestVectorObjects(l.vectorObjects, pt, 10 / viewport.zoom);
        if (hit && hit.kind === 'path') {
          st.selectLayer(l.id);
          st.setSelectedBubbleId(null);
          st.setSelectedPanelRef(null);
          st.setSelectedObjectIds([hit.id]);
          st.setActiveTool('node-edit');
          return;
        }
      }
      if (l.textData && hitTestTextLayer(l.textData, pt, 12 / viewport.zoom)) {
        st.selectLayer(l.id);
        st.setSelectedObjectIds([]);
        st.setSelectedBubbleId(null);
        st.setSelectedPanelRef(null);
        setEditingTextLayer(l.id);
        return;
      }
      if (l.comicBubbles?.length) {
        const hitB = [...l.comicBubbles].reverse().find(
          (b) => Math.abs(pt.x - b.x) < b.width / 2 + 8 && Math.abs(pt.y - b.y) < b.height / 2 + 8
        );
        if (hitB) {
          st.selectLayer(l.id);
          st.setSelectedObjectIds([]);
          st.setSelectedPanelRef(null);
          st.setSelectedBubbleId(hitB.id);
          setEditingBubbleRef({ layerId: l.id, bubbleId: hitB.id });
          return;
        }
      }
    }
  };

  // Drag-and-drop file import directly onto the canvas (Shift: upload to current layer)
  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setFileDragOver(false);
    if (e.dataTransfer.files?.length) {
      void useStudioStore.getState().importFiles(e.dataTransfer.files, {
        mode: e.shiftKey ? 'active-layer' : 'new-layer',
      });
    }
  };

  // Render reusable Canva 8-handle + rotation knob SVG overlay
  const renderCanvaBox = (
    bounds: Rect,
    rotation: number,
    options: {
      onResize: (handle: HandleId, e: React.PointerEvent) => void;
      onRotate?: (e: React.PointerEvent) => void;
      cornersOnly?: boolean;
      dashed?: boolean;
    }
  ) => {
    const center = toScreenPt(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    const sw = Math.max(1, bounds.width * viewport.zoom);
    const sh = Math.max(1, bounds.height * viewport.zoom);
    const hw = sw / 2;
    const hh = sh / 2;
    const deg = rotation + viewport.rotation;

    const corners: { id: HandleId; x: number; y: number }[] = [
      { id: 'nw', x: -hw, y: -hh },
      { id: 'ne', x: hw, y: -hh },
      { id: 'se', x: hw, y: hh },
      { id: 'sw', x: -hw, y: hh },
    ];
    const edges: { id: HandleId; x: number; y: number; w: number; h: number }[] = [
      { id: 'n', x: -12, y: -hh - 3, w: 24, h: 6 },
      { id: 's', x: -12, y: hh - 3, w: 24, h: 6 },
      { id: 'w', x: -hw - 3, y: -12, w: 6, h: 24 },
      { id: 'e', x: hw - 3, y: -12, w: 6, h: 24 },
    ];

    return (
      <g transform={`translate(${center.x}, ${center.y}) rotate(${deg})`}>
        <rect
          x={-hw}
          y={-hh}
          width={sw}
          height={sh}
          fill="none"
          stroke="#2f80ed"
          strokeWidth="1.5"
          strokeDasharray={options.dashed ? '6 4' : undefined}
        />
        {!options.cornersOnly &&
          edges.map((ed) => (
            <g key={ed.id}>
              <rect
                x={ed.x - 5}
                y={ed.y - 5}
                width={ed.w + 10}
                height={ed.h + 10}
                fill="transparent"
                className="interactive-handle"
                style={{ cursor: HANDLE_CURSORS[ed.id] }}
                onPointerDown={(e) => options.onResize(ed.id, e)}
              />
              <rect
                x={ed.x}
                y={ed.y}
                width={ed.w}
                height={ed.h}
                rx={3}
                fill="#ffffff"
                stroke="#2f80ed"
                strokeWidth="1.4"
                style={{ pointerEvents: 'none' }}
              />
            </g>
          ))}
        {corners.map((c) => (
          <g key={c.id}>
            <circle
              cx={c.x}
              cy={c.y}
              r={14}
              fill="transparent"
              className="interactive-handle"
              style={{ cursor: HANDLE_CURSORS[c.id] }}
              onPointerDown={(e) => options.onResize(c.id, e)}
            />
            <circle
              cx={c.x}
              cy={c.y}
              r={5.5}
              fill="#ffffff"
              stroke="#2f80ed"
              strokeWidth="1.6"
              style={{ pointerEvents: 'none' }}
            />
          </g>
        ))}
        {options.onRotate && (
          <g>
            <line x1={0} y1={hh} x2={0} y2={hh + 22} stroke="#2f80ed" strokeWidth="1.2" />
            <circle
              cx={0}
              cy={hh + 26}
              r={15}
              fill="transparent"
              className="interactive-handle"
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => options.onRotate!(e)}
            />
            <circle
              cx={0}
              cy={hh + 26}
              r={8}
              fill="#ffffff"
              stroke="#2f80ed"
              strokeWidth="1.5"
              style={{ pointerEvents: 'none' }}
            />
            <path
              d={`M -3 ${hh + 26} a 3 3 0 1 1 3 3`}
              fill="none"
              stroke="#2f80ed"
              strokeWidth="1.3"
              strokeLinecap="round"
              style={{ pointerEvents: 'none' }}
            />
          </g>
        )}
      </g>
    );
  };

  // Determine active selected entities for overlays & quick-bar
  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);
  const selectedVec =
    selectedObjectIds.length > 0
      ? activeLayer?.vectorObjects?.find((o) => o.id === selectedObjectIds[0])
      : undefined;
  const activeBubbleLayer = activeLayer?.comicBubbles?.length ? activeLayer : undefined;
  const activeBubble = selectedBubbleId
    ? activeBubbleLayer?.comicBubbles?.find((b) => b.id === selectedBubbleId)
    : undefined;
  const selectedTextLayer =
    activeLayer?.textData &&
    editingTextLayerId !== activeLayer.id &&
    selectedObjectIds.length === 0 &&
    !selectedBubbleId &&
    !selectedPanelRef &&
    (activeTool === 'vector-select' || activeTool === 'transform')
      ? activeLayer
      : undefined;
  const selectedPanelLayer = selectedPanelRef ? doc.layers.find((l) => l.id === selectedPanelRef.layerId) : undefined;
  const selectedPanel = selectedPanelRef && selectedPanelLayer?.comicPanels
    ? selectedPanelLayer.comicPanels.find((p) => p.id === selectedPanelRef.panelId)
    : undefined;

  const editingTextLayer = editingTextLayerId ? doc.layers.find((l) => l.id === editingTextLayerId) : undefined;
  const editingBubbleObj = editingBubbleRef
    ? doc.layers.find((l) => l.id === editingBubbleRef.layerId)?.comicBubbles?.find((b) => b.id === editingBubbleRef.bubbleId)
    : undefined;

  const showBrushRing =
    cursorScreen.visible &&
    lastPointerTypeRef.current !== 'touch' &&
    !spaceDown &&
    (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge' || activeTool === 'liquify');

  const sym = doc.rulers.symmetry;
  const persp = doc.rulers.perspective;
  const canvasTopLeftScreen = toScreenPt(0, 0);

  // Determine quick-bar target bounds & content
  const quickBarRect: Rect | null =
    !isDragging && !resizingCanvasFrame
      ? rasterBox
        ? rasterBox
        : selectedVec && (activeTool === 'vector-select' || activeTool === 'node-edit' || activeTool === 'transform')
          ? getObjectBounds(selectedVec)
          : selectedTextLayer?.textData
            ? measureTextBounds(selectedTextLayer.textData)
            : activeBubble && (activeTool === 'vector-select' || activeTool === 'transform')
              ? { x: activeBubble.x - activeBubble.width / 2, y: activeBubble.y - activeBubble.height / 2, width: activeBubble.width, height: activeBubble.height }
              : selectedPanel
                ? getComicPanelBounds(selectedPanel)
                : null
      : null;

  const quickBarPos = (() => {
    if (!quickBarRect) return null;
    const tl = toScreenPt(quickBarRect.x, quickBarRect.y);
    const tr = toScreenPt(quickBarRect.x + quickBarRect.width, quickBarRect.y);
    const bl = toScreenPt(quickBarRect.x, quickBarRect.y + quickBarRect.height);
    const midX = (tl.x + tr.x) / 2;
    const topY = Math.min(tl.y, tr.y);
    const idealTop = topY - 40;
    const overlapsSizeTag = idealTop < canvasTopLeftScreen.y + 4 && idealTop > canvasTopLeftScreen.y - 46 && midX < canvasTopLeftScreen.x + 260;
    const finalTop = overlapsSizeTag
      ? Math.min(size.h - 46, bl.y + 34)
      : Math.max(10, Math.min(size.h - 46, idealTop));
    return {
      left: Math.max(170, Math.min(size.w - 170, midX)),
      top: finalTop,
    };
  })();

  const selBarPos = (() => {
    if (!engine.selection.active || !engine.selection.bounds || rasterBox || isDragging) return null;
    const b = engine.selection.bounds;
    const bl = toScreenPt(b.x, b.y + b.height);
    const br = toScreenPt(b.x + b.width, b.y + b.height);
    return {
      left: Math.max(140, Math.min(size.w - 140, (bl.x + br.x) / 2)),
      top: Math.max(10, Math.min(size.h - 42, Math.max(bl.y, br.y) + 12)),
    };
  })();

  const st = useStudioStore.getState();
  const mobileEdgeSlidersVisible =
    size.w <= 860 &&
    showMobileSliders &&
    !mobileSheet &&
    (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge');
  const minSizeTagLeft = mobileEdgeSlidersVisible ? 48 : 6;

  return (
    <div
      ref={containerRef}
      id="canvas-viewport"
      className={`canvas-viewport ${spaceDown || activeTool === 'hand' ? 'cursor-grab' : activeTool === 'vector-select' || activeTool === 'transform' ? 'cursor-default' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={() => setCursorScreen((c) => ({ ...c, visible: false }))}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          if (!fileDragOver) setFileDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setFileDragOver(false);
      }}
      onDrop={onDrop}
      onContextMenu={(e) => {
        e.preventDefault();
        useStudioStore.getState().openRadialMenu(e.clientX, e.clientY);
      }}
    >
      <canvas ref={displayCanvasRef} id="main-display-canvas" className="canvas-display" />

      {fileDragOver && (
        <div className="canvas-drop-overlay" id="canvas-drop-overlay">
          <span>{lang === 'ko' ? '파일을 놓아 새 레이어로 업로드' : 'Drop files to upload as new layer'}</span>
          <span className="canvas-drop-sub">
            {lang === 'ko' ? 'Shift + 드롭: 현재 선택 레이어에 업로드' : 'Hold Shift: upload onto active layer'}
          </span>
        </div>
      )}

      {/* Clickable Canvas Size Tag (Canva direct resize toggle) */}
      <button
        id="canvas-size-tag"
        className={`canvas-size-tag mono ${resizingCanvasFrame ? 'active' : ''}`}
        style={{
          left: Math.max(minSizeTagLeft, Math.min(size.w - (mobileEdgeSlidersVisible ? 92 : 120), canvasTopLeftScreen.x)),
          top: Math.max(4, canvasTopLeftScreen.y - 22),
        }}
        title={lang === 'ko' ? '클릭: 테두리 드래그 크기 조절 · 더블클릭: 상세 설정' : 'Click: drag edges · Double-click: resize modal'}
        onClick={(e) => {
          e.stopPropagation();
          setResizingCanvasFrame(!resizingCanvasFrame);
          if (!resizingCanvasFrame) st.setActiveTool('vector-select');
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setActiveModal('resize');
        }}
      >
        {doc.width} × {doc.height}
      </button>

      {/* Interactive SVG Guides & Canva Handles Overlay */}
      <svg className="canvas-overlay-svg" viewBox={`0 0 ${size.w} ${size.h}`}>
        {/* Composition Guides: Rule of Thirds & Center Cross */}
        {doc.rulers.guides?.ruleOfThirds && (() => {
          const xs = [doc.width / 3, (doc.width * 2) / 3];
          const ys = [doc.height / 3, (doc.height * 2) / 3];
          return (
            <g className="composition-guides-thirds" pointerEvents="none">
              {xs.map((x, i) => {
                const a = toScreenPt(x, 0);
                const b = toScreenPt(x, doc.height);
                return <line key={`tx-${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2f80ed" strokeOpacity={0.55} strokeWidth={1} strokeDasharray="4 4" />;
              })}
              {ys.map((y, i) => {
                const a = toScreenPt(0, y);
                const b = toScreenPt(doc.width, y);
                return <line key={`ty-${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2f80ed" strokeOpacity={0.55} strokeWidth={1} strokeDasharray="4 4" />;
              })}
            </g>
          );
        })()}
        {doc.rulers.guides?.centerCross && (() => {
          const vt = toScreenPt(doc.width / 2, 0);
          const vb = toScreenPt(doc.width / 2, doc.height);
          const hl = toScreenPt(0, doc.height / 2);
          const hr = toScreenPt(doc.width, doc.height / 2);
          return (
            <g className="composition-guides-center" pointerEvents="none">
              <line x1={vt.x} y1={vt.y} x2={vb.x} y2={vb.y} stroke="#2f80ed" strokeOpacity={0.75} strokeWidth={1} strokeDasharray="6 3" />
              <line x1={hl.x} y1={hl.y} x2={hr.x} y2={hr.y} stroke="#2f80ed" strokeOpacity={0.75} strokeWidth={1} strokeDasharray="6 3" />
            </g>
          );
        })()}

        {/* Symmetry Ruler Guides */}
        {sym.mode !== 'none' && sym.showGuides && (() => {
          const c = toScreenPt(sym.centerX, sym.centerY);
          const rad = (sym.angle * Math.PI) / 180;
          const lines: number[] = [];
          if (sym.mode === 'vertical') lines.push(rad + Math.PI / 2);
          else if (sym.mode === 'horizontal') lines.push(rad);
          else if (sym.mode === 'quadrant') lines.push(rad, rad + Math.PI / 2);
          else {
            for (let i = 0; i < sym.slices; i++) lines.push(rad + (i / sym.slices) * Math.PI);
          }
          return (
            <g>
              {lines.map((a, idx) => (
                <line
                  key={idx}
                  x1={c.x - Math.cos(a) * 2000}
                  y1={c.y - Math.sin(a) * 2000}
                  x2={c.x + Math.cos(a) * 2000}
                  y2={c.y + Math.sin(a) * 2000}
                  stroke="#2f80ed"
                  strokeWidth="1.2"
                  strokeDasharray="6 4"
                  opacity="0.7"
                />
              ))}
              <circle
                cx={c.x}
                cy={c.y}
                r={7}
                fill="#2f80ed"
                stroke="#fff"
                strokeWidth="1.5"
                className="interactive-handle"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  containerRef.current?.setPointerCapture(e.pointerId);
                  gesture.current = { ...gesture.current, kind: 'sym-center' };
                }}
              />
            </g>
          );
        })()}

        {/* Perspective Ruler Grid & Draggable VPs */}
        {persp.mode !== 'none' && persp.showGrid && (() => {
          const vps: Array<{ key: 'vp1' | 'vp2' | 'vp3'; pt: Point }> = [{ key: 'vp1', pt: persp.vp1 }];
          if (persp.mode === '2pt' || persp.mode === '3pt') vps.push({ key: 'vp2', pt: persp.vp2 });
          if (persp.mode === '3pt') vps.push({ key: 'vp3', pt: persp.vp3 });
          const hLeft = toScreenPt(-2000, persp.horizonY);
          const hRight = toScreenPt(doc.width + 2000, persp.horizonY);
          return (
            <g>
              <line x1={hLeft.x} y1={hLeft.y} x2={hRight.x} y2={hRight.y} stroke="#2f80ed" strokeWidth="1.2" strokeDasharray="8 4" opacity="0.6" />
              {vps.map((v) => {
                const sv = toScreenPt(v.pt.x, v.pt.y);
                return (
                  <g key={v.key}>
                    {Array.from({ length: 12 }).map((_, i) => {
                      const a = (i / 12) * Math.PI * 2;
                      return (
                        <line key={i} x1={sv.x} y1={sv.y} x2={sv.x + Math.cos(a) * 1800} y2={sv.y + Math.sin(a) * 1800} stroke="#2f80ed" strokeWidth="0.9" opacity="0.2" />
                      );
                    })}
                    <circle
                      cx={sv.x}
                      cy={sv.y}
                      r={7}
                      fill="#2f80ed"
                      stroke="#fff"
                      strokeWidth="1.5"
                      className="interactive-handle"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        containerRef.current?.setPointerCapture(e.pointerId);
                        gesture.current = { ...gesture.current, kind: 'vp-drag', vpKey: v.key };
                      }}
                    />
                  </g>
                );
              })}
            </g>
          );
        })()}

        {/* Subtle panel numbers when viewing comic panels */}
        {activeLayer?.comicPanels?.length ? activeLayer.comicPanels.map((pnl, idx) => {
          const b = getComicPanelBounds(pnl);
          const c = toScreenPt(b.x + 16, b.y + 18);
          return (
            <text
              key={pnl.id}
              x={c.x}
              y={c.y}
              fill={selectedPanelRef?.panelId === pnl.id ? '#2f80ed' : 'rgba(112,117,127,0.85)'}
              fontSize="11"
              fontWeight="700"
              style={{ pointerEvents: 'none', fontVariantNumeric: 'tabular-nums' }}
            >
              {idx + 1}
            </text>
          );
        }) : null}

        {/* Smart Alignment Guides */}
        {smartGuides.map((sg, i) => {
          const p0 = sg.axis === 'x' ? toScreenPt(sg.position, sg.start) : toScreenPt(sg.start, sg.position);
          const p1 = sg.axis === 'x' ? toScreenPt(sg.position, sg.end) : toScreenPt(sg.end, sg.position);
          return <line key={i} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#2f80ed" strokeWidth="1.2" />;
        })}

        {/* Direct Canvas Border Resize Handles */}
        {resizingCanvasFrame && renderCanvaBox(
          previewOverlay.canvasPreview ?? { x: 0, y: 0, width: doc.width, height: doc.height },
          0,
          {
            dashed: Boolean(previewOverlay.canvasPreview),
            onResize: (handle, e) =>
              beginHandleResize(e, 'canvas-resize', handle, { x: 0, y: 0, width: doc.width, height: doc.height }, {}),
          }
        )}

        {/* Active Raster Transform Handles */}
        {rasterBox && renderCanvaBox(rasterBox, rasterBox.rotation, {
          onResize: (handle, e) =>
            beginHandleResize(e, 'raster-resize', handle, rasterBox, { origRasterBox: { ...rasterBox } }),
          onRotate: (e) =>
            beginHandleRotate(e, 'raster-rotate', rasterBox, rasterBox.rotation, { origRasterBox: { ...rasterBox } }),
        })}

        {/* Selected Vector Object Handles (ALL kinds incl. path, line, arrow) */}
        {!rasterBox && selectedVec && (activeTool === 'vector-select' || activeTool === 'node-edit' || activeTool === 'transform') && (() => {
          const isNodeEditPath = activeTool === 'node-edit' && selectedVec.kind === 'path' && Boolean(selectedVec.nodes?.length);
          if (!isNodeEditPath) {
            const b = getObjectBounds(selectedVec);
            return (
              <g>
                {renderCanvaBox(b, selectedVec.rotation || 0, {
                  onResize: (handle, e) =>
                    beginHandleResize(e, 'vec-resize', handle, b, { origVec: structuredClone(selectedVec) }),
                  onRotate: (e) =>
                    beginHandleRotate(e, 'vec-rotate', b, selectedVec.rotation || 0, { origVec: structuredClone(selectedVec) }),
                })}
              </g>
            );
          }

          const nodes = selectedVec.nodes!;
          const worldNodes = nodes.map((n) => {
            const p = toWorldVecPt(selectedVec, { x: n.x, y: n.y });
            const cp1 = n.cp1x !== undefined && n.cp1y !== undefined ? toWorldVecPt(selectedVec, { x: n.cp1x, y: n.cp1y }) : null;
            const cp2 = n.cp2x !== undefined && n.cp2y !== undefined ? toWorldVecPt(selectedVec, { x: n.cp2x, y: n.cp2y }) : null;
            return { ...n, x: p.x, y: p.y, cp1, cp2 };
          });
          const segCount = selectedVec.closed && nodes.length > 2 ? nodes.length : Math.max(0, nodes.length - 1);

          return (
            <g>
              {/* Clickable curve segments to splice a new node */}
              {Array.from({ length: segCount }).map((_, si) => {
                const a = worldNodes[si];
                const b = worldNodes[(si + 1) % worldNodes.length];
                const sa = toScreenPt(a.x, a.y);
                const sb = toScreenPt(b.x, b.y);
                const sc1 = toScreenPt(a.cp2?.x ?? a.x, a.cp2?.y ?? a.y);
                const sc2 = toScreenPt(b.cp1?.x ?? b.x, b.cp1?.y ?? b.y);
                const segD = `M ${sa.x} ${sa.y} C ${sc1.x} ${sc1.y}, ${sc2.x} ${sc2.y}, ${sb.x} ${sb.y}`;
                return (
                  <g key={`seg-${si}`}>
                    <path d={segD} fill="none" stroke="#2f80ed" strokeWidth="1.5" opacity="0.65" style={{ pointerEvents: 'none' }} />
                    <path
                      d={segD}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="14"
                      className="interactive-handle"
                      style={{ cursor: 'copy' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const insertPt = toCanvasPt(e.clientX, e.clientY);
                        const baseNodes = selectedVec.rotation ? bakeVecNodesToWorld(selectedVec) : selectedVec.nodes!.map((x) => ({ ...x }));
                        const insertIdx = si + 1;
                        baseNodes.splice(insertIdx, 0, { x: insertPt.x, y: insertPt.y, type: 'corner' });
                        const bounds = computePathBounds(baseNodes);
                        st.updateVectorObject(
                          selectedVec.id,
                          { nodes: baseNodes, rotation: 0, x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
                          true
                        );
                        setSelectedNodeIndex(insertIdx);
                      }}
                    />
                  </g>
                );
              })}

              {/* Anchor nodes & Bezier control handles */}
              {worldNodes.map((wn, ni) => {
                const sn = toScreenPt(wn.x, wn.y);
                const cp1 = wn.cp1 ? toScreenPt(wn.cp1.x, wn.cp1.y) : null;
                const cp2 = wn.cp2 ? toScreenPt(wn.cp2.x, wn.cp2.y) : null;
                const isSel = selectedNodeIndex === ni;
                return (
                  <g key={ni}>
                    {cp1 && (
                      <>
                        <line x1={sn.x} y1={sn.y} x2={cp1.x} y2={cp1.y} stroke="#2f80ed" strokeWidth="1" opacity="0.75" />
                        <circle
                          cx={cp1.x}
                          cy={cp1.y}
                          r={10}
                          fill="transparent"
                          className="interactive-handle"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            containerRef.current?.setPointerCapture(e.pointerId);
                            setIsDragging(true);
                            setSelectedNodeIndex(ni);
                            gesture.current = {
                              ...gesture.current,
                              kind: 'node-cp1',
                              nodeIndex: ni,
                              origVec: structuredClone(selectedVec),
                              layersBefore: structuredClone(useStudioStore.getState().doc.layers),
                              historyLabel: '곡선 핸들 편집',
                            };
                          }}
                        />
                        <circle cx={cp1.x} cy={cp1.y} r={4} fill="#2f80ed" stroke="#fff" strokeWidth="1.2" style={{ pointerEvents: 'none' }} />
                      </>
                    )}
                    {cp2 && (
                      <>
                        <line x1={sn.x} y1={sn.y} x2={cp2.x} y2={cp2.y} stroke="#2f80ed" strokeWidth="1" opacity="0.75" />
                        <circle
                          cx={cp2.x}
                          cy={cp2.y}
                          r={10}
                          fill="transparent"
                          className="interactive-handle"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            containerRef.current?.setPointerCapture(e.pointerId);
                            setIsDragging(true);
                            setSelectedNodeIndex(ni);
                            gesture.current = {
                              ...gesture.current,
                              kind: 'node-cp2',
                              nodeIndex: ni,
                              origVec: structuredClone(selectedVec),
                              layersBefore: structuredClone(useStudioStore.getState().doc.layers),
                              historyLabel: '곡선 핸들 편집',
                            };
                          }}
                        />
                        <circle cx={cp2.x} cy={cp2.y} r={4} fill="#2f80ed" stroke="#fff" strokeWidth="1.2" style={{ pointerEvents: 'none' }} />
                      </>
                    )}
                    {isSel && (
                      <circle cx={sn.x} cy={sn.y} r={9.5} fill="none" stroke="#2f80ed" strokeWidth="1.5" opacity="0.7" style={{ pointerEvents: 'none' }} />
                    )}
                    <circle
                      cx={sn.x}
                      cy={sn.y}
                      r={11}
                      fill="transparent"
                      className="interactive-handle"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        containerRef.current?.setPointerCapture(e.pointerId);
                        setIsDragging(true);
                        setSelectedNodeIndex(ni);
                        gesture.current = {
                          ...gesture.current,
                          kind: 'node-drag',
                          nodeIndex: ni,
                          origVec: structuredClone(selectedVec),
                          layersBefore: structuredClone(useStudioStore.getState().doc.layers),
                          historyLabel: '노드 편집',
                        };
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        const baseNodes = selectedVec.rotation ? bakeVecNodesToWorld(selectedVec) : selectedVec.nodes!.map((x) => ({ ...x }));
                        const nextNodes = baseNodes.map((it, idx) => {
                          if (idx !== ni) return it;
                          if (it.type === 'smooth') {
                            return { ...it, type: 'corner' as const, cp1x: undefined, cp1y: undefined, cp2x: undefined, cp2y: undefined };
                          }
                          const prev = baseNodes[(idx - 1 + baseNodes.length) % baseNodes.length];
                          const next = baseNodes[(idx + 1) % baseNodes.length];
                          const dx = (next.x - prev.x) * 0.25;
                          const dy = (next.y - prev.y) * 0.25;
                          const tx = Math.abs(dx) + Math.abs(dy) < 4 ? 36 : dx;
                          const ty = Math.abs(dx) + Math.abs(dy) < 4 ? 0 : dy;
                          return { ...it, type: 'smooth' as const, cp1x: it.x - tx, cp1y: it.y - ty, cp2x: it.x + tx, cp2y: it.y + ty };
                        });
                        const bounds = computePathBounds(nextNodes);
                        st.updateVectorObject(
                          selectedVec.id,
                          { nodes: nextNodes, rotation: 0, x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
                          true
                        );
                        setSelectedNodeIndex(ni);
                      }}
                    />
                    <circle
                      cx={sn.x}
                      cy={sn.y}
                      r={isSel ? 6.5 : 5.5}
                      fill={wn.type === 'smooth' ? '#2f80ed' : '#fff'}
                      stroke="#2f80ed"
                      strokeWidth="1.8"
                      style={{ pointerEvents: 'none' }}
                    />
                  </g>
                );
              })}
            </g>
          );
        })()}

        {/* Selected Text Layer Handles */}
        {!rasterBox && selectedTextLayer?.textData && (() => {
          const td = selectedTextLayer.textData;
          const b = measureTextBounds(td);
          return renderCanvaBox(b, td.rotation || 0, {
            cornersOnly: true,
            onResize: (handle, e) =>
              beginHandleResize(e, 'text-resize', handle, b, {
                textLayerId: selectedTextLayer.id,
                origText: structuredClone(td),
              }),
            onRotate: (e) =>
              beginHandleRotate(e, 'text-rotate', b, td.rotation || 0, {
                textLayerId: selectedTextLayer.id,
                origText: structuredClone(td),
              }),
          });
        })()}

        {/* Selected Speech Bubble Handles + Tail Handle */}
        {!rasterBox && activeBubble && activeBubbleLayer && (activeTool === 'vector-select' || activeTool === 'transform') && (() => {
          const b: Rect = {
            x: activeBubble.x - activeBubble.width / 2,
            y: activeBubble.y - activeBubble.height / 2,
            width: activeBubble.width,
            height: activeBubble.height,
          };
          const tailPt = toScreenPt(activeBubble.tailX, activeBubble.tailY);
          const centerPt = toScreenPt(activeBubble.x, activeBubble.y);
          return (
            <g>
              {renderCanvaBox(b, 0, {
                onResize: (handle, e) =>
                  beginHandleResize(e, 'bubble-resize', handle, b, {
                    bubbleLayerId: activeBubbleLayer.id,
                    bubbleId: activeBubble.id,
                    origBubble: structuredClone(activeBubble),
                  }),
              })}
              {activeBubble.hasTail && (
                <>
                  <line x1={centerPt.x} y1={centerPt.y} x2={tailPt.x} y2={tailPt.y} stroke="#2f80ed" strokeDasharray="4 4" strokeWidth="1.2" opacity="0.6" />
                  <circle
                    cx={tailPt.x}
                    cy={tailPt.y}
                    r={6.5}
                    fill="#2f80ed"
                    stroke="#fff"
                    strokeWidth="1.5"
                    className="interactive-handle"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      containerRef.current?.setPointerCapture(e.pointerId);
                      gesture.current = {
                        ...gesture.current,
                        kind: 'bubble-tail',
                        bubbleLayerId: activeBubbleLayer.id,
                        bubbleId: activeBubble.id,
                        layersBefore: structuredClone(useStudioStore.getState().doc.layers),
                        historyLabel: '말풍선 꼬리 편집',
                      };
                    }}
                  />
                </>
              )}
            </g>
          );
        })()}

        {/* Editable Comic Panel: 8 Resize Handles + Edge Drag Lines + Corner Vertices */}
        {!rasterBox && selectedPanel && selectedPanelLayer && (() => {
          const b = getComicPanelBounds(selectedPanel);
          const pts = selectedPanel.points;
          return (
            <g>
              {renderCanvaBox(b, 0, {
                onResize: (handle, e) =>
                  beginHandleResize(e, 'panel-resize', handle, b, {
                    panelLayerId: selectedPanelLayer.id,
                    panelId: selectedPanel.id,
                    origPanel: structuredClone(selectedPanel),
                  }),
              })}
              {/* Polygon outline & draggable edge walls */}
              {pts.map((p, idx) => {
                const next = pts[(idx + 1) % pts.length];
                const sa = toScreenPt(p.x, p.y);
                const sb = toScreenPt(next.x, next.y);
                const horiz = Math.abs(sb.x - sa.x) > Math.abs(sb.y - sa.y) * 1.4;
                const vert = Math.abs(sb.y - sa.y) > Math.abs(sb.x - sa.x) * 1.4;
                return (
                  <g key={`edge-${idx}`}>
                    <line x1={sa.x} y1={sa.y} x2={sb.x} y2={sb.y} stroke="#2f80ed" strokeWidth="2" />
                    <line
                      x1={sa.x}
                      y1={sa.y}
                      x2={sb.x}
                      y2={sb.y}
                      stroke="transparent"
                      strokeWidth="14"
                      className="interactive-handle"
                      style={{ cursor: horiz ? 'ns-resize' : vert ? 'ew-resize' : 'move' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        containerRef.current?.setPointerCapture(e.pointerId);
                        setIsDragging(true);
                        gesture.current = {
                          ...gesture.current,
                          kind: 'panel-edge',
                          startCanvas: toCanvasPt(e.clientX, e.clientY),
                          panelLayerId: selectedPanelLayer.id,
                          panelId: selectedPanel.id,
                          edgeIndex: idx,
                          origPanels: structuredClone(selectedPanelLayer.comicPanels ?? []),
                          layersBefore: structuredClone(useStudioStore.getState().doc.layers),
                          historyLabel: '만화 컷 경계 조절',
                        };
                      }}
                    />
                  </g>
                );
              })}
              {/* Corner vertex handles */}
              {pts.map((p, vi) => {
                const sp = toScreenPt(p.x, p.y);
                return (
                  <circle
                    key={`vtx-${vi}`}
                    cx={sp.x}
                    cy={sp.y}
                    r={5.5}
                    fill="#2f80ed"
                    stroke="#fff"
                    strokeWidth="1.6"
                    className="interactive-handle"
                    style={{ cursor: 'crosshair' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      containerRef.current?.setPointerCapture(e.pointerId);
                      setIsDragging(true);
                      gesture.current = {
                        ...gesture.current,
                        kind: 'panel-vertex',
                        startCanvas: toCanvasPt(e.clientX, e.clientY),
                        panelLayerId: selectedPanelLayer.id,
                        panelId: selectedPanel.id,
                        vertexIndex: vi,
                        origPanel: structuredClone(selectedPanel),
                        layersBefore: structuredClone(useStudioStore.getState().doc.layers),
                        historyLabel: '만화 컷 꼭짓점 편집',
                      };
                    }}
                  />
                );
              })}
            </g>
          );
        })()}

        {/* Comic Panel Knife Live Preview */}
        {previewOverlay.knifeLine && (() => {
          const a = toScreenPt(previewOverlay.knifeLine[0].x, previewOverlay.knifeLine[0].y);
          const b = toScreenPt(previewOverlay.knifeLine[1].x, previewOverlay.knifeLine[1].y);
          return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2f80ed" strokeWidth="2" strokeDasharray="8 5" />;
        })()}

        {/* Straight-line Brush Preview */}
        {previewOverlay.brushLine && (() => {
          const a = toScreenPt(previewOverlay.brushLine[0].x, previewOverlay.brushLine[0].y);
          const b = toScreenPt(previewOverlay.brushLine[1].x, previewOverlay.brushLine[1].y);
          return (
            <g>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2f80ed" strokeWidth="1.8" strokeDasharray="6 4" />
              <circle cx={a.x} cy={a.y} r={4} fill="#2f80ed" stroke="#fff" strokeWidth="1.2" />
              <circle cx={b.x} cy={b.y} r={4} fill="#fff" stroke="#2f80ed" strokeWidth="1.5" />
            </g>
          );
        })()}

        {/* Gradient Vector Preview */}
        {previewOverlay.gradientLine && (() => {
          const a = toScreenPt(previewOverlay.gradientLine[0].x, previewOverlay.gradientLine[0].y);
          const b = toScreenPt(previewOverlay.gradientLine[1].x, previewOverlay.gradientLine[1].y);
          const r = Math.hypot(b.x - a.x, b.y - a.y);
          return (
            <g>
              {st.gradientKind === 'radial' && (
                <circle cx={a.x} cy={a.y} r={r} fill="none" stroke="#2f80ed" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.65" />
              )}
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2f80ed" strokeWidth="2" />
              <circle cx={a.x} cy={a.y} r={5.5} fill={primaryColor} stroke="#fff" strokeWidth="1.6" />
              <circle cx={b.x} cy={b.y} r={5.5} fill={st.gradientColorMode === 'fg-transparent' ? 'transparent' : secondaryColor} stroke="#2f80ed" strokeWidth="1.8" />
            </g>
          );
        })()}

        {/* Marquee / Shape drag preview */}
        {previewOverlay.marquee && (() => {
          const a = toScreenPt(previewOverlay.marquee.x, previewOverlay.marquee.y);
          const b = toScreenPt(previewOverlay.marquee.x + previewOverlay.marquee.w, previewOverlay.marquee.y + previewOverlay.marquee.h);
          const x = Math.min(a.x, b.x);
          const y = Math.min(a.y, b.y);
          const w = Math.abs(b.x - a.x);
          const h = Math.abs(b.y - a.y);
          const previewFill = activeTool === 'shape' && st.shapeFillMode === 'stroke' ? 'none' : 'rgba(47,128,237,0.12)';
          return previewOverlay.marquee.ellipse ? (
            <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill={previewFill} stroke="#2f80ed" strokeDasharray="5 3" strokeWidth="1.5" />
          ) : (
            <rect x={x} y={y} width={w} height={h} fill={previewFill} stroke="#2f80ed" strokeDasharray="5 3" strokeWidth="1.5" />
          );
        })()}

        {/* Lasso preview */}
        {previewOverlay.lasso && previewOverlay.lasso.length > 1 && (
          <polyline
            points={previewOverlay.lasso.map((p) => {
              const s = toScreenPt(p.x, p.y);
              return `${s.x},${s.y}`;
            }).join(' ')}
            fill="rgba(47,128,237,0.1)"
            stroke="#2f80ed"
            strokeDasharray="4 3"
            strokeWidth="1.5"
          />
        )}

        {/* Active Cubic Bezier Pen preview (draggable anchors & handles) */}
        {previewOverlay.penNodes && previewOverlay.penNodes.length > 0 && (() => {
          const nodes = previewOverlay.penNodes;
          const p0 = toScreenPt(nodes[0].x, nodes[0].y);
          let d = `M ${p0.x} ${p0.y}`;
          for (let i = 1; i < nodes.length; i++) {
            const prev = nodes[i - 1];
            const curr = nodes[i];
            const c1 = toScreenPt(prev.cp2x ?? prev.x, prev.cp2y ?? prev.y);
            const c2 = toScreenPt(curr.cp1x ?? curr.x, curr.cp1y ?? curr.y);
            const pe = toScreenPt(curr.x, curr.y);
            d += ` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${pe.x} ${pe.y}`;
          }
          return (
            <g>
              <path d={d} fill="none" stroke="#2f80ed" strokeWidth="2" style={{ pointerEvents: 'none' }} />
              {nodes.map((n, i) => {
                const s = toScreenPt(n.x, n.y);
                const c1 = n.cp1x !== undefined && n.cp1y !== undefined ? toScreenPt(n.cp1x, n.cp1y) : null;
                const c2 = n.cp2x !== undefined && n.cp2y !== undefined ? toScreenPt(n.cp2x, n.cp2y) : null;
                return (
                  <g key={i}>
                    {c1 && (
                      <>
                        <line x1={s.x} y1={s.y} x2={c1.x} y2={c1.y} stroke="#2f80ed" strokeWidth="1" opacity="0.7" style={{ pointerEvents: 'none' }} />
                        <circle
                          cx={c1.x}
                          cy={c1.y}
                          r={10}
                          fill="transparent"
                          className="interactive-handle"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            containerRef.current?.setPointerCapture(e.pointerId);
                            setIsDragging(true);
                            gesture.current = { ...gesture.current, kind: 'pen-cp1-move', nodeIndex: i };
                          }}
                        />
                        <circle cx={c1.x} cy={c1.y} r={3.5} fill="#2f80ed" stroke="#fff" strokeWidth="1" style={{ pointerEvents: 'none' }} />
                      </>
                    )}
                    {c2 && (
                      <>
                        <line x1={s.x} y1={s.y} x2={c2.x} y2={c2.y} stroke="#2f80ed" strokeWidth="1" opacity="0.7" style={{ pointerEvents: 'none' }} />
                        <circle
                          cx={c2.x}
                          cy={c2.y}
                          r={10}
                          fill="transparent"
                          className="interactive-handle"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            containerRef.current?.setPointerCapture(e.pointerId);
                            setIsDragging(true);
                            gesture.current = { ...gesture.current, kind: 'pen-cp2-move', nodeIndex: i };
                          }}
                        />
                        <circle cx={c2.x} cy={c2.y} r={3.5} fill="#2f80ed" stroke="#fff" strokeWidth="1" style={{ pointerEvents: 'none' }} />
                      </>
                    )}
                    <circle
                      cx={s.x}
                      cy={s.y}
                      r={11}
                      fill="transparent"
                      className="interactive-handle"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        if (i === 0 && nodes.length >= 3) {
                          commitPenPath(true);
                          return;
                        }
                        containerRef.current?.setPointerCapture(e.pointerId);
                        setIsDragging(true);
                        gesture.current = {
                          ...gesture.current,
                          kind: 'pen-node-move',
                          nodeIndex: i,
                          startCanvas: toCanvasPt(e.clientX, e.clientY),
                        };
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        const list = penNodesRef.current;
                        const next = list.map((it, idx) => {
                          if (idx !== i) return it;
                          if (it.type === 'smooth') {
                            return { ...it, type: 'corner' as const, cp1x: undefined, cp1y: undefined, cp2x: undefined, cp2y: undefined };
                          }
                          const prev = list[Math.max(0, idx - 1)];
                          const nxt = list[Math.min(list.length - 1, idx + 1)];
                          const dx = (nxt.x - prev.x) * 0.25;
                          const dy = (nxt.y - prev.y) * 0.25;
                          const tx = Math.abs(dx) + Math.abs(dy) < 4 ? 36 : dx;
                          const ty = Math.abs(dx) + Math.abs(dy) < 4 ? 0 : dy;
                          return { ...it, type: 'smooth' as const, cp1x: it.x - tx, cp1y: it.y - ty, cp2x: it.x + tx, cp2y: it.y + ty };
                        });
                        penNodesRef.current = next;
                        setPreviewOverlay((p) => ({ ...p, penNodes: next }));
                      }}
                    />
                    <circle
                      cx={s.x}
                      cy={s.y}
                      r={i === 0 ? 7 : 5}
                      fill={n.type === 'smooth' ? '#2f80ed' : '#fff'}
                      stroke="#2f80ed"
                      strokeWidth="2"
                      style={{ pointerEvents: 'none' }}
                    />
                  </g>
                );
              })}
            </g>
          );
        })()}
      </svg>

      {/* Floating Contextual Object Quick-Bar */}
      {quickBarPos && (
        <div
          className="canvas-quickbar"
          id="canvas-quickbar"
          style={{ left: quickBarPos.left, top: quickBarPos.top }}
        >
          {rasterBox && rasterSessionRef.current && (
            <>
              <button
                className="icon-btn sm"
                title={lang === 'ko' ? '좌우 반전' : 'Flip H'}
                onClick={() => {
                  const s = rasterSessionRef.current!;
                  const next = { ...s.box, flipH: !s.box.flipH };
                  s.box = next;
                  setRasterBox(next);
                  const buf = engine.buffers.get(s.bufferKey);
                  if (buf) renderRasterTransformPreview(buf, s.baseCanvas, s.sourceCanvas, next);
                  paintDisplay();
                }}
              >
                <FlipHorizontal size={13} />
              </button>
              <button
                className="icon-btn sm"
                title={lang === 'ko' ? '상하 반전' : 'Flip V'}
                onClick={() => {
                  const s = rasterSessionRef.current!;
                  const next = { ...s.box, flipV: !s.box.flipV };
                  s.box = next;
                  setRasterBox(next);
                  const buf = engine.buffers.get(s.bufferKey);
                  if (buf) renderRasterTransformPreview(buf, s.baseCanvas, s.sourceCanvas, next);
                  paintDisplay();
                }}
              >
                <FlipVertical size={13} />
              </button>
              <button
                className="icon-btn sm"
                title="90°"
                onClick={() => {
                  const s = rasterSessionRef.current!;
                  const next = { ...s.box, rotation: (s.box.rotation + 90) % 360 };
                  s.box = next;
                  setRasterBox(next);
                  const buf = engine.buffers.get(s.bufferKey);
                  if (buf) renderRasterTransformPreview(buf, s.baseCanvas, s.sourceCanvas, next);
                  paintDisplay();
                }}
              >
                <RotateCw size={13} />
              </button>
              <div className="divider-v" />
              <button className="btn sm primary" onClick={commitRasterTransform}>
                <Check size={12} />{lang === 'ko' ? '적용' : 'Apply'}
              </button>
              <button className="btn sm" onClick={cancelRasterTransform}>
                <X size={12} />{lang === 'ko' ? '취소' : 'Cancel'}
              </button>
            </>
          )}

          {!rasterBox && selectedVec && (
            <>
              <button
                id="btn-quick-fill-none"
                className={`chip ${selectedVec.fill.type === 'none' ? 'active' : ''}`}
                style={{ height: 22, padding: '0 6px', fontSize: 10.5 }}
                onClick={() => {
                  if (selectedVec.fill.type === 'none') {
                    st.updateVectorObject(
                      selectedVec.id,
                      {
                        fill: {
                          ...selectedVec.fill,
                          type: 'solid',
                          color: selectedVec.fill.color?.startsWith('#') ? selectedVec.fill.color : primaryColor,
                        },
                      },
                      true
                    );
                  } else {
                    const sw = selectedVec.strokeWidth > 0 ? selectedVec.strokeWidth : Math.max(3, st.shapeStrokeWidth);
                    const dk = dashKindFromArray(selectedVec.strokeDash);
                    st.updateVectorObject(
                      selectedVec.id,
                      {
                        fill: { ...selectedVec.fill, type: 'none' },
                        strokeWidth: sw,
                        strokeDash: dashArrayFromKind(dk, sw),
                      },
                      true
                    );
                  }
                }}
              >
                {lang === 'ko' ? '테두리만' : 'Outline'}
              </button>
              <input
                type="color"
                value={selectedVec.fill.color?.startsWith('#') ? selectedVec.fill.color : '#2f80ed'}
                onChange={(e) => st.updateVectorObject(selectedVec.id, { fill: { ...selectedVec.fill, type: 'solid', color: e.target.value } })}
                title={lang === 'ko' ? '채우기 색' : 'Fill'}
                style={{ width: 20, height: 20, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
              />
              <input
                type="color"
                value={selectedVec.stroke?.startsWith('#') ? selectedVec.stroke : primaryColor}
                onChange={(e) => st.updateVectorObject(selectedVec.id, { stroke: e.target.value })}
                title={lang === 'ko' ? '선 색' : 'Stroke'}
                style={{ width: 20, height: 20, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
              />
              <button
                className="icon-btn sm"
                onClick={() => {
                  const sw = Math.max(0, Math.round(selectedVec.strokeWidth) - 1);
                  const dk = dashKindFromArray(selectedVec.strokeDash);
                  st.updateVectorObject(selectedVec.id, { strokeWidth: sw, strokeDash: dashArrayFromKind(dk, sw) });
                }}
              >
                <Minus size={12} />
              </button>
              <NumberField
                value={Math.round(selectedVec.strokeWidth)}
                min={0}
                max={60}
                compact
                width={40}
                onChange={(v) => {
                  const dk = dashKindFromArray(selectedVec.strokeDash);
                  st.updateVectorObject(selectedVec.id, { strokeWidth: v, strokeDash: dashArrayFromKind(dk, v) }, true);
                }}
              />
              <button
                className="icon-btn sm"
                onClick={() => {
                  const sw = Math.min(60, Math.round(selectedVec.strokeWidth) + 1);
                  const dk = dashKindFromArray(selectedVec.strokeDash);
                  st.updateVectorObject(selectedVec.id, { strokeWidth: sw, strokeDash: dashArrayFromKind(dk, sw) });
                }}
              >
                <Plus size={12} />
              </button>
              <button
                id="btn-quick-node-edit"
                className={`icon-btn sm ${activeTool === 'node-edit' && selectedVec.kind === 'path' ? 'active' : ''}`}
                title={selectedVec.kind === 'path' ? (lang === 'ko' ? '노드 편집' : 'Node Edit') : (lang === 'ko' ? '패스 변환' : 'Convert to Path')}
                onClick={() => {
                  if (selectedVec.kind === 'path') {
                    st.setActiveTool(activeTool === 'node-edit' ? 'vector-select' : 'node-edit');
                  } else {
                    st.convertSelectedToPath();
                  }
                }}
              >
                <Spline size={13} />
              </button>
              <div className="divider-v" />
              <button className="icon-btn sm" title="Duplicate" onClick={() => st.duplicateVectorObject(selectedVec.id)}>
                <Copy size={13} />
              </button>
              <button className="icon-btn sm" title="Delete" onClick={() => st.deleteSelectedObjects()}>
                <Trash2 size={13} />
              </button>
            </>
          )}

          {!rasterBox && selectedTextLayer?.textData && (
            <>
              <button className="icon-btn sm" onClick={() => updateLayer(selectedTextLayer.id, { textData: { ...selectedTextLayer.textData!, fontSize: Math.max(8, selectedTextLayer.textData!.fontSize - 4) } })}>
                <Minus size={12} />
              </button>
              <NumberField
                value={selectedTextLayer.textData.fontSize}
                min={8}
                max={300}
                compact
                width={44}
                onChange={(v) => updateLayer(selectedTextLayer.id, { textData: { ...selectedTextLayer.textData!, fontSize: v } })}
              />
              <button className="icon-btn sm" onClick={() => updateLayer(selectedTextLayer.id, { textData: { ...selectedTextLayer.textData!, fontSize: Math.min(300, selectedTextLayer.textData!.fontSize + 4) } })}>
                <Plus size={12} />
              </button>
              <button
                className={`chip ${selectedTextLayer.textData.fontWeight >= 700 ? 'active' : ''}`}
                style={{ padding: '0 6px', height: 22 }}
                onClick={() => updateLayer(selectedTextLayer.id, { textData: { ...selectedTextLayer.textData!, fontWeight: selectedTextLayer.textData!.fontWeight >= 700 ? 400 : 800 } })}
              >
                B
              </button>
              <button
                className={`chip ${selectedTextLayer.textData.italic ? 'active' : ''}`}
                style={{ padding: '0 6px', height: 22, fontStyle: 'italic' }}
                onClick={() => updateLayer(selectedTextLayer.id, { textData: { ...selectedTextLayer.textData!, italic: !selectedTextLayer.textData!.italic } })}
              >
                I
              </button>
              <button
                className={`chip ${selectedTextLayer.textData.underline ? 'active' : ''}`}
                style={{ padding: '0 6px', height: 22, textDecoration: 'underline' }}
                onClick={() => updateLayer(selectedTextLayer.id, { textData: { ...selectedTextLayer.textData!, underline: !selectedTextLayer.textData!.underline } })}
              >
                U
              </button>
              <input
                type="color"
                value={selectedTextLayer.textData.color}
                onChange={(e) => updateLayer(selectedTextLayer.id, { textData: { ...selectedTextLayer.textData!, color: e.target.value } })}
                style={{ width: 20, height: 20, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
              />
              <button className="btn sm" onClick={() => setEditingTextLayer(selectedTextLayer.id)}>
                {lang === 'ko' ? '편집' : 'Edit'}
              </button>
              <button
                className="icon-btn sm"
                onClick={() => {
                  const hasOtherPayload = Boolean(
                    selectedTextLayer.vectorObjects?.length ||
                    selectedTextLayer.comicBubbles?.length ||
                    selectedTextLayer.comicPanels?.length ||
                    selectedTextLayer.speedlineData ||
                    engine.buffers.get(engine.buffers.getBufferKey(selectedTextLayer.id, selectedTextLayer.isAnimated, doc.animation.currentFrame, false))
                  );
                  if (hasOtherPayload || doc.layers.length <= 1) {
                    updateLayer(selectedTextLayer.id, { textData: undefined }, '텍스트 삭제');
                  } else {
                    st.deleteLayer(selectedTextLayer.id);
                  }
                }}
              >
                <Trash2 size={13} />
              </button>
            </>
          )}

          {!rasterBox && activeBubble && activeBubbleLayer && (
            <>
              <select
                className="select"
                style={{ height: 22, fontSize: 10.5 }}
                value={activeBubble.style}
                onChange={(e) => updateSpeechBubble(activeBubbleLayer.id, activeBubble.id, { style: e.target.value as BubbleStyle })}
              >
                <option value="oval">타원</option>
                <option value="round-rect">둥근 사각</option>
                <option value="shout">외침</option>
                <option value="cloud">생각</option>
                <option value="flash">플래시</option>
                <option value="narration">나레이션</option>
              </select>
              <button
                className={`chip ${activeBubble.hasTail ? 'active' : ''}`}
                onClick={() => updateSpeechBubble(activeBubbleLayer.id, activeBubble.id, { hasTail: !activeBubble.hasTail })}
              >
                꼬리
              </button>
              <button className="icon-btn sm" onClick={() => updateSpeechBubble(activeBubbleLayer.id, activeBubble.id, { fontSize: Math.max(10, activeBubble.fontSize - 2) })}>
                <Minus size={12} />
              </button>
              <button className="icon-btn sm" onClick={() => updateSpeechBubble(activeBubbleLayer.id, activeBubble.id, { fontSize: Math.min(72, activeBubble.fontSize + 2) })}>
                <Plus size={12} />
              </button>
              <button className="icon-btn sm" onClick={() => st.duplicateSpeechBubble(activeBubbleLayer.id, activeBubble.id)}>
                <Copy size={13} />
              </button>
              <button className="icon-btn sm" onClick={() => st.deleteSpeechBubble(activeBubbleLayer.id, activeBubble.id)}>
                <Trash2 size={13} />
              </button>
            </>
          )}

          {!rasterBox && selectedPanel && selectedPanelLayer && (
            <>
              <button className="btn sm" onClick={() => st.addComicPanel(selectedPanelLayer.id)}>
                <Plus size={12} />{lang === 'ko' ? '새 컷' : 'Add'}
              </button>
              <button className="btn sm" onClick={() => st.splitComicPanelById(selectedPanelLayer.id, selectedPanel.id, 'horizontal')}>
                <Rows2 size={12} />{lang === 'ko' ? '가로 분할' : 'Split H'}
              </button>
              <button className="btn sm" onClick={() => st.splitComicPanelById(selectedPanelLayer.id, selectedPanel.id, 'vertical')}>
                <Columns2 size={12} />{lang === 'ko' ? '세로 분할' : 'Split V'}
              </button>
              <div className="divider-v" />
              <button className="icon-btn sm" onClick={() => st.updateComicPanel(selectedPanelLayer.id, selectedPanel.id, { borderWidth: Math.max(0, selectedPanel.borderWidth - 1) })}>
                <Minus size={12} />
              </button>
              <NumberField
                value={Math.round(selectedPanel.borderWidth)}
                min={0}
                max={24}
                compact
                width={38}
                onChange={(v) => st.updateComicPanel(selectedPanelLayer.id, selectedPanel.id, { borderWidth: v })}
              />
              <button className="icon-btn sm" onClick={() => st.updateComicPanel(selectedPanelLayer.id, selectedPanel.id, { borderWidth: Math.min(24, selectedPanel.borderWidth + 1) })}>
                <Plus size={12} />
              </button>
              <button className="icon-btn sm" title={lang === 'ko' ? '직사각형화' : 'Straighten'} onClick={() => st.rectifyComicPanel(selectedPanelLayer.id, selectedPanel.id)}>
                <Square size={12} />
              </button>
              <button className="icon-btn sm" title="Duplicate" onClick={() => st.duplicateComicPanel(selectedPanelLayer.id, selectedPanel.id)}>
                <Copy size={13} />
              </button>
              <button className="icon-btn sm" title="Delete" onClick={() => st.deleteComicPanel(selectedPanelLayer.id, selectedPanel.id)}>
                <Trash2 size={13} />
              </button>
            </>
          )}
        </div>
      )}

      {/* Floating Selection Quick-Bar */}
      {selBarPos && (
        <div className="canvas-selbar" id="canvas-selbar" style={{ left: selBarPos.left, top: selBarPos.top }}>
          <button
            className="btn sm primary"
            onClick={() => {
              st.setActiveTool('vector-select');
              startRasterTransform(activeLayerId, true);
            }}
          >
            {lang === 'ko' ? '변형' : 'Transform'}
          </button>
          <button className="btn sm" onClick={() => st.copySelection()}>
            {lang === 'ko' ? '복사' : 'Copy'}
          </button>
          <button className="btn sm" onClick={() => st.cutSelection()}>
            {lang === 'ko' ? '잘라내기' : 'Cut'}
          </button>
          <button className="btn sm" onClick={() => st.fillActiveSelection()}>
            {lang === 'ko' ? '채우기' : 'Fill'}
          </button>
          <button id="btn-sel-stroke" className="btn sm" onClick={() => st.strokeActiveSelection(3)}>
            {lang === 'ko' ? '테두리' : 'Stroke'}
          </button>
          <button className="btn sm" onClick={() => st.clearActiveLayer()}>
            {lang === 'ko' ? '지우기' : 'Clear'}
          </button>
          <button className="btn sm" onClick={() => st.expandSelection(2)}>
            {lang === 'ko' ? '확장' : 'Expand'}
          </button>
          <button className="btn sm" onClick={() => st.expandSelection(-2)}>
            {lang === 'ko' ? '축소' : 'Shrink'}
          </button>
          <button className="btn sm" onClick={() => { engine.selection.invert(); st.bumpRender(); }}>
            {lang === 'ko' ? '반전' : 'Invert'}
          </button>
          <button className="btn sm" onClick={() => { engine.selection.clear(); st.bumpRender(); }}>
            {lang === 'ko' ? '해제' : 'Deselect'}
          </button>
        </div>
      )}

      {/* Touch-friendly Pen Path Commit Bar */}
      {previewOverlay.penNodes && previewOverlay.penNodes.length >= 1 && (
        <div className="canvas-selbar pen-commit-bar" id="pen-commit-bar" style={{ left: '50%', bottom: 16 }}>
          {previewOverlay.penNodes.length >= 2 && (
            <button className="btn sm primary" onClick={() => commitPenPath(false)}>
              <Check size={12} />{lang === 'ko' ? '완료' : 'Done'}
            </button>
          )}
          {previewOverlay.penNodes.length >= 3 && (
            <button className="btn sm" onClick={() => commitPenPath(true)}>
              <Square size={11} />{lang === 'ko' ? '닫기' : 'Close'}
            </button>
          )}
          <button
            id="btn-pen-undo-point"
            className="btn sm"
            onClick={() => {
              const next = penNodesRef.current.slice(0, -1);
              penNodesRef.current = next;
              setPreviewOverlay((p) => ({ ...p, penNodes: next.length ? next : undefined }));
            }}
          >
            {lang === 'ko' ? '이전 점' : 'Undo pt'}
          </button>
          <button
            className="btn sm"
            onClick={() => {
              penNodesRef.current = [];
              setPreviewOverlay((p) => ({ ...p, penNodes: undefined }));
            }}
          >
            <X size={12} />{lang === 'ko' ? '취소' : 'Cancel'}
          </button>
        </div>
      )}

      {/* Touch Long-Press Color Loupe */}
      {loupe && (
        <div
          className="color-loupe"
          style={{
            left: Math.max(44, Math.min(window.innerWidth - 44, loupe.x)),
            top: Math.max(76, loupe.y - 72),
          }}
        >
          <div className="color-loupe-ring" style={{ background: loupe.hex }} />
          <span className="color-loupe-hex mono">{loupe.hex.toUpperCase()}</span>
        </div>
      )}

      {/* Subtle Transient Action Feedback Toast */}
      {toastMessage && (
        <div className="canvas-toast" id="canvas-toast" key={toastMessage.id}>
          {toastMessage.text}
        </div>
      )}

      {/* Live Drag / Resize / Rotate HUD */}
      {hudText && (
        <div className="canvas-hud-badge mono" style={{ left: hudText.x, top: hudText.y }}>
          {hudText.text}
        </div>
      )}

      {/* Brush size cursor ring */}
      {showBrushRing && (
        <div
          className="brush-cursor-ring"
          style={{
            left: cursorScreen.x,
            top: cursorScreen.y,
            width: Math.max(6, brushSettings.size * viewport.zoom),
            height: Math.max(6, brushSettings.size * viewport.zoom * (brushSettings.aspectRatio || 1)),
          }}
        />
      )}

      {/* Inline Styled Text Editor */}
      {editingTextLayer?.textData && (() => {
        const td = editingTextLayer.textData;
        const b = measureTextBounds(td);
        const s = toScreenPt(b.x, b.y);
        const rect = containerRef.current?.getBoundingClientRect();
        return (
          <textarea
            autoFocus
            className="inline-text-editor"
            style={{
              left: (rect?.left ?? 0) + s.x,
              top: (rect?.top ?? 0) + s.y,
              fontSize: Math.max(12, Math.round(td.fontSize * viewport.zoom)),
              fontWeight: td.fontWeight,
              fontFamily: td.fontFamily,
              color: td.color,
              lineHeight: td.lineHeight,
              minWidth: Math.max(160, Math.round(b.width * viewport.zoom + 16)),
              minHeight: Math.max(40, Math.round(b.height * viewport.zoom + 12)),
            }}
            value={td.text}
            onChange={(e) => updateLayer(editingTextLayer.id, { textData: { ...td, text: e.target.value } })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditingTextLayer(null);
            }}
            onBlur={() => setEditingTextLayer(null)}
          />
        );
      })()}

      {editingBubbleObj && editingBubbleRef && (() => {
        const s = toScreenPt(editingBubbleObj.x - editingBubbleObj.width / 2, editingBubbleObj.y - editingBubbleObj.height / 2);
        const rect = containerRef.current?.getBoundingClientRect();
        return (
          <textarea
            autoFocus
            className="inline-text-editor"
            style={{
              left: (rect?.left ?? 0) + s.x,
              top: (rect?.top ?? 0) + s.y,
              fontSize: Math.max(12, Math.round(editingBubbleObj.fontSize * viewport.zoom)),
              fontWeight: 700,
              color: editingBubbleObj.textColor,
              minWidth: Math.max(140, Math.round(editingBubbleObj.width * viewport.zoom)),
              minHeight: Math.max(60, Math.round(editingBubbleObj.height * viewport.zoom)),
              textAlign: 'center',
            }}
            value={editingBubbleObj.text}
            onChange={(e) => updateSpeechBubble(editingBubbleRef.layerId, editingBubbleRef.bubbleId, { text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditingBubbleRef(null);
            }}
            onBlur={() => setEditingBubbleRef(null)}
          />
        );
      })()}
    </div>
  );
};

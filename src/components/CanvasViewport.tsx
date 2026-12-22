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
  getObjectBounds,
  hitTestVectorObjects,
  moveVectorObject,
} from '../engine/VectorEngine';
import { engine, useStudioStore } from '../store/useStudioStore';
import {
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
  const [hudText, setHudText] = useState<{ x: number; y: number; text: string } | null>(null);

  // Live non-destructive raster transform session
  const rasterSessionRef = useRef<RasterTransformSession | null>(null);
  const [rasterBox, setRasterBox] = useState<TransformBox | null>(null);
  const lastTransformTriggerRef = useRef(0);

  // Interactive gesture states (refs for zero-lag pointer handling)
  const gesture = useRef<{
    kind:
      | 'none'
      | 'brush'
      | 'liquify'
      | 'pan'
      | 'zoom'
      | 'rotate'
      | 'marquee'
      | 'lasso'
      | 'knife'
      | 'shape'
      | 'vec-drag'
      | 'vec-resize'
      | 'vec-rotate'
      | 'node-drag'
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
  const transparentColor = useStudioStore((s) => s.transparentColor);
  const viewport = useStudioStore((s) => s.viewport);
  const fitTrigger = useStudioStore((s) => s.fitTrigger);
  const selectedObjectIds = useStudioStore((s) => s.selectedObjectIds);
  const selectedBubbleId = useStudioStore((s) => s.selectedBubbleId);
  const selectedPanelRef = useStudioStore((s) => s.selectedPanelRef);
  const resizingCanvasFrame = useStudioStore((s) => s.resizingCanvasFrame);
  const rasterTransformTrigger = useStudioStore((s) => s.rasterTransformTrigger);
  const smartGuides = useStudioStore((s) => s.smartGuides);
  const hasDrawn = useStudioStore((s) => s.hasDrawn);
  const editingTextLayerId = useStudioStore((s) => s.editingTextLayerId);
  const editingBubbleRef = useStudioStore((s) => s.editingBubbleRef);

  const setViewport = useStudioStore((s) => s.setViewport);
  const setHasDrawn = useStudioStore((s) => s.setHasDrawn);
  const setEditingTextLayer = useStudioStore((s) => s.setEditingTextLayer);
  const setEditingBubbleRef = useStudioStore((s) => s.setEditingBubbleRef);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const updateSpeechBubble = useStudioStore((s) => s.updateSpeechBubble);
  const updateRulers = useStudioStore((s) => s.updateRulers);
  const setSmartGuides = useStudioStore((s) => s.setSmartGuides);
  const setResizingCanvasFrame = useStudioStore((s) => s.setResizingCanvasFrame);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);

  const hasMeasuredRef = useRef(false);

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
          const zoom = Math.min((w - 92) / st.doc.width, (h - 112) / st.doc.height, 1.25);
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
    const padX = 92;
    const padY = 112;
    const zoom = Math.min((size.w - padX) / doc.width, (size.h - padY) / doc.height, 1.25);
    setViewport({ panX: 0, panY: 0, zoom: Math.max(0.12, zoom), rotation: 0 });
  }, [fitTrigger, doc.id]);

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
    if (canvas.width !== size.w * dpr || canvas.height !== size.h * dpr) {
      canvas.width = size.w * dpr;
      canvas.height = size.h * dpr;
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

    ctx.imageSmoothingEnabled = vp.zoom < 1.8;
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
  }, [doc, renderVersion, viewport, size, antsOffset, paintDisplay]);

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
      if (!layer || layer.type !== 'raster' || layer.locked) return false;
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
    if (layer?.type === 'raster' && !layer.locked) {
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

  // Spacebar panning, Enter/Escape handling, and Arrow key nudging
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
        if (curLayer?.type === 'comic-bubble' && st.selectedBubbleId) {
          e.preventDefault();
          const b = curLayer.comicBubbles?.find((it) => it.id === st.selectedBubbleId);
          if (b) st.updateSpeechBubble(curLayer.id, b.id, { x: b.x + dx, y: b.y + dy, tailX: b.tailX + dx, tailY: b.tailY + dy });
          return;
        }
        if (curLayer?.type === 'text' && curLayer.textData && st.activeTool === 'vector-select') {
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
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const obj: VectorObject = {
      id: uid('vec'),
      name: 'Bezier Path',
      kind: 'path',
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(10, Math.max(...xs) - Math.min(...xs)),
      height: Math.max(10, Math.max(...ys) - Math.min(...ys)),
      rotation: 0,
      opacity: 1,
      blendMode: 'source-over',
      fill: closed ? { type: 'solid', color: st.primaryColor } : { type: 'none', color: '' },
      stroke: st.primaryColor,
      strokeWidth: Math.max(2, Math.round(st.brushSettings.size * 0.4)),
      strokeDash: [],
      visible: true,
      closed,
      nodes,
    };
    st.addVectorObject(obj);
    st.setActiveTool('vector-select');
    penNodesRef.current = [];
    setPreviewOverlay((p) => ({ ...p, penNodes: undefined }));
  };

  const ensureRasterLayer = () => {
    const st = useStudioStore.getState();
    const cur = st.doc.layers.find((l) => l.id === st.activeLayerId);
    if (cur && cur.type === 'raster') return cur;
    return st.addLayer('raster', '드로잉 레이어');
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
    if ((e.target as HTMLElement).closest('.inline-text-editor, .canvas-quickbar, .canvas-selbar, .canvas-size-tag')) {
      return;
    }
    const rect = containerRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const pt = toCanvasPt(e.clientX, e.clientY);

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
    if (activeTool === 'eyedropper' || (e.altKey && (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge' || activeTool === 'fill'))) {
      const hex = sampleCanvasHex(pt);
      useStudioStore.getState().setPrimaryColor(hex);
      return;
    }

    // Brush / Eraser / Smudge
    if (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge') {
      const layer = ensureRasterLayer();
      if (layer.locked) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const isMask = editingMaskLayerId === layer.id;
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, isMask);
      const target = engine.buffers.getOrCreate(key, doc.width, doc.height);
      const beforeImg = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);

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
        beforeImg,
        startCanvas: pt,
        currCanvas: pt,
      };
      if (!hasDrawn) setHasDrawn(true);
      paintDisplay();
      return;
    }

    // Liquify
    if (activeTool === 'liquify') {
      const layer = ensureRasterLayer();
      if (layer.locked) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
      const target = engine.buffers.getOrCreate(key, doc.width, doc.height);
      const beforeImg = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
      engine.liquify.begin(target, pt.x, pt.y);
      setIsDragging(true);
      gesture.current = { ...gesture.current, kind: 'liquify', bufferKey: key, beforeImg };
      setHasDrawn(true);
      return;
    }

    // Paint Bucket
    if (activeTool === 'fill') {
      const layer = ensureRasterLayer();
      if (layer.locked) return;
      const st = useStudioStore.getState();
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
      const target = engine.buffers.getOrCreate(key, doc.width, doc.height);
      const before = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
      const sample = st.fillSampleAll ? engine.compositor.render(doc, { includeChecker: false }) : target;
      const [r, g, b] = hexToRgb(primaryColor);
      const ok = engine.selection.floodFill(
        target,
        sample,
        pt.x,
        pt.y,
        [r, g, b, transparentColor ? 0 : 255],
        st.fillTolerance,
        st.fillExpand
      );
      if (ok) {
        const after = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
        st.pushRasterHistory('페인트 채우기', key, { x: 0, y: 0, w: target.width, h: target.height }, before, after);
        st.bumpRender();
        setHasDrawn(true);
      }
      return;
    }

    // Magic Wand
    if (activeTool === 'magic-wand') {
      const st = useStudioStore.getState();
      const sample = engine.compositor.render(doc, { includeChecker: false });
      engine.selection.magicWandSelect(sample, pt.x, pt.y, st.fillTolerance);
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

    // Speech Bubble creator -> auto-switch to select so handles show immediately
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
      const existing = doc.layers.find((l) => l.id === activeLayerId && l.type === 'comic-bubble')
        ?? doc.layers.find((l) => l.type === 'comic-bubble');
      if (existing) {
        updateLayer(existing.id, { comicBubbles: [...(existing.comicBubbles ?? []), newBubble] }, '말풍선 추가');
        st.selectLayer(existing.id);
        st.setSelectedBubbleId(newBubble.id);
      } else {
        st.addLayer('comic-bubble', '말풍선', { comicBubbles: [newBubble] });
      }
      st.setActiveTool('vector-select');
      setHasDrawn(true);
      return;
    }

    // Text tool: click existing text (cross-layer) or create & open inline editor
    if (activeTool === 'text') {
      const st = useStudioStore.getState();
      for (let i = doc.layers.length - 1; i >= 0; i--) {
        const l = doc.layers[i];
        if (!l.visible || l.locked || l.type !== 'text' || !l.textData) continue;
        if (hitTestTextLayer(l.textData, pt, 12 / viewport.zoom)) {
          e.preventDefault();
          st.selectLayer(l.id);
          st.setActiveTool('vector-select');
          requestAnimationFrame(() => setEditingTextLayer(l.id));
          return;
        }
      }
      e.preventDefault();
      const created = st.addLayer('text', '텍스트', {
        textData: {
          text: '텍스트 입력',
          x: pt.x,
          y: pt.y,
          fontSize: 52,
          fontFamily: "'Pretendard Variable', 'Pretendard', sans-serif",
          fontWeight: 700,
          italic: false,
          color: primaryColor,
          align: 'left',
          letterSpacing: 0,
          lineHeight: 1.25,
          outlineWidth: 0,
          outlineColor: '#ffffff',
          vertical: false,
          rotation: 0,
        },
      });
      st.setActiveTool('vector-select');
      requestAnimationFrame(() => setEditingTextLayer(created.id));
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

    // Pen (Bezier Path)
    if (activeTool === 'pen') {
      const nodes = penNodesRef.current;
      if (nodes.length >= 3 && Math.hypot(pt.x - nodes[0].x, pt.y - nodes[0].y) < 18 / viewport.zoom) {
        commitPenPath(true);
        return;
      }
      const next = [...nodes, { x: pt.x, y: pt.y, type: 'smooth' as const }];
      penNodesRef.current = next;
      setPreviewOverlay((p) => ({ ...p, penNodes: next }));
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

        if (layer.type === 'vector' && layer.vectorObjects?.length) {
          const hit = hitTestVectorObjects(layer.vectorObjects, pt, 10 / viewport.zoom);
          if (hit) {
            if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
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

        if (layer.type === 'text' && layer.textData) {
          if (hitTestTextLayer(layer.textData, pt, 10 / viewport.zoom)) {
            if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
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

        if (layer.type === 'comic-bubble' && layer.comicBubbles?.length) {
          const hitB = [...layer.comicBubbles].reverse().find(
            (b) => Math.abs(pt.x - b.x) < b.width / 2 + 8 && Math.abs(pt.y - b.y) < b.height / 2 + 8
          );
          if (hitB) {
            if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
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

        if (layer.type === 'comic-panel' && layer.comicPanels?.length) {
          const hit = hitTestComicPanels(layer.comicPanels, pt, 12 / viewport.zoom, 10 / viewport.zoom);
          if (hit) {
            const origPanel = layer.comicPanels.find((p) => p.id === hit.panelId);
            if (!origPanel) continue;

            if (hit.kind === 'vertex') {
              if (st.activeLayerId !== layer.id) st.selectLayer(layer.id);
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

        if (layer.type === 'raster' && activeTool !== 'node-edit') {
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
    const rect = containerRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    setCursorScreen({ x: e.clientX, y: e.clientY, visible: true });
    const hoverPt = screenToCanvas(sx, sy, size.w, size.h, doc.width, doc.height, viewport);
    setStatusCursorCoords(hoverPt.x, hoverPt.y);

    const g = gesture.current;
    if (g.kind === 'none') return;

    if (g.kind === 'pan') {
      setViewport({ panX: g.startPan.x + (sx - g.startScreen.x), panY: g.startPan.y + (sy - g.startScreen.y) });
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

    if (g.kind === 'brush') {
      const layer = doc.layers.find((l) => l.id === activeLayerId);
      const isMask = editingMaskLayerId === activeLayerId;
      const coalesced = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
      for (const ev of coalesced) {
        const cpt = toCanvasPt(ev.clientX, ev.clientY);
        engine.brush.continueStroke(
          { x: cpt.x, y: cpt.y, pressure: ev.pressure || 0.5, tiltX: ev.tiltX || 0, tiltY: ev.tiltY || 0, time: ev.timeStamp },
          isMask ? '#000000' : primaryColor,
          brushSettings,
          isMask ? false : Boolean(layer?.alphaLock),
          engine.selection,
          doc.rulers.symmetry,
          doc.rulers.perspective,
          transparentColor
        );
      }
      paintDisplay();
      return;
    }

    if (g.kind === 'liquify' && g.bufferKey) {
      const target = engine.buffers.get(g.bufferKey);
      if (target) {
        engine.liquify.apply(target, pt.x, pt.y, brushSettings.size, st.liquifyStrength, st.liquifyMode);
        paintDisplay();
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
      const nextNodes = g.origVec.nodes.map((n, i) => (i === g.nodeIndex ? { ...n, x: pt.x, y: pt.y } : n));
      st.updateVectorObject(g.origVec.id, { nodes: nextNodes }, false);
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    gesture.current = { ...g, kind: 'none', layersBefore: undefined, historyLabel: undefined };
    setIsDragging(false);
    setHudText(null);
    setSmartGuides([]);

    const DOC_MUTATION_KINDS = new Set([
      'vec-drag',
      'vec-resize',
      'vec-rotate',
      'node-drag',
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

    if (g.kind === 'brush') {
      const { dirtyRect } = engine.brush.endStroke();
      if (dirtyRect && g.bufferKey && g.beforeImg) {
        const target = engine.buffers.get(g.bufferKey);
        if (target) {
          const after = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
          useStudioStore
            .getState()
            .pushRasterHistory(activeTool === 'eraser' ? '지우개' : '브러시 스트로크', g.bufferKey, { x: 0, y: 0, w: target.width, h: target.height }, g.beforeImg, after);
        }
      }
      useStudioStore.getState().bumpRender();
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
      const x = Math.min(g.startCanvas.x, g.currCanvas.x);
      const y = Math.min(g.startCanvas.y, g.currCanvas.y);
      const w = Math.abs(g.currCanvas.x - g.startCanvas.x);
      const h = Math.abs(g.currCanvas.y - g.startCanvas.y);
      if (activeTool === 'select-ellipse') engine.selection.selectEllipse(x, y, w, h);
      else engine.selection.selectRect(x, y, w, h);
      setPreviewOverlay((p) => ({ ...p, marquee: undefined }));
      useStudioStore.getState().bumpRender();
      return;
    }

    if (g.kind === 'lasso' && g.lassoPts) {
      engine.selection.selectLasso(g.lassoPts);
      setPreviewOverlay((p) => ({ ...p, lasso: undefined }));
      useStudioStore.getState().bumpRender();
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
          if (!l.visible || l.type !== 'comic-panel' || !l.comicPanels?.length) continue;
          const hit = hitTestComicPanels(l.comicPanels, g.startCanvas, 14 / viewport.zoom, 10 / viewport.zoom);
          if (hit) {
            st.selectLayer(l.id);
            st.setSelectedPanelRef({ layerId: l.id, panelId: hit.panelId });
            return;
          }
        }
        return;
      }

      const panelLayer = st.doc.layers.find((l) => l.type === 'comic-panel');
      if (panelLayer?.comicPanels) {
        const nextPanels = panelLayer.comicPanels.flatMap((pnl) =>
          splitComicPanel(pnl, g.startCanvas, g.currCanvas, st.comicGutter)
        );
        updateLayer(panelLayer.id, { comicPanels: nextPanels }, '만화 컷 분할');
        st.selectLayer(panelLayer.id);
        st.setSelectedPanelRef({ layerId: panelLayer.id, panelId: nextPanels[0]?.id ?? '' });
      } else {
        const created = st.addLayer('comic-panel', '만화 컷 프레임', {
          comicPanels: splitComicPanel(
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
          ),
        });
        if (created.comicPanels?.[0]) {
          st.setSelectedPanelRef({ layerId: created.id, panelId: created.comicPanels[0].id });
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
      const obj: VectorObject = {
        id: uid('vec'),
        name: isFrame ? 'Artboard Frame' : st.shapeKind.toUpperCase(),
        kind: isFrame ? 'frame' : st.shapeKind,
        x: st.shapeKind === 'line' || st.shapeKind === 'arrow' ? g.startCanvas.x : x,
        y: st.shapeKind === 'line' || st.shapeKind === 'arrow' ? g.startCanvas.y : y,
        width: w,
        height: h,
        x2: isClick ? g.startCanvas.x + 180 : g.currCanvas.x,
        y2: isClick ? g.startCanvas.y : g.currCanvas.y,
        rotation: 0,
        opacity: 1,
        blendMode: 'source-over',
        fill: isFrame
          ? { type: 'solid', color: 'rgba(255,255,255,0.92)' }
          : st.shapeKind === 'line' || st.shapeKind === 'arrow'
            ? { type: 'none', color: '' }
            : { type: 'solid', color: primaryColor },
        stroke: isFrame ? '#2f80ed' : primaryColor,
        strokeWidth: isFrame ? 2 : st.shapeKind === 'line' || st.shapeKind === 'arrow' ? 5 : 0,
        strokeDash: [],
        visible: true,
        cornerRadius: isFrame ? 0 : st.shapeKind === 'rect' ? 12 : 0,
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

  // Cursor-anchored smooth wheel zoom (plain vertical scroll OR Ctrl/Cmd+Wheel zooms, Shift/horizontal pans)
  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const wantsZoom = e.ctrlKey || e.metaKey || (Math.abs(e.deltaX) < 1 && !e.shiftKey);
    if (wantsZoom) {
      const rect = containerRef.current!.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const oldZoom = viewport.zoom;
      const newZoom = Math.max(0.1, Math.min(8, oldZoom * factor));
      const scaleRatio = newZoom / oldZoom;
      const cx = size.w / 2;
      const cy = size.h / 2;
      const panX = (mx - cx) - ((mx - cx) - viewport.panX) * scaleRatio;
      const panY = (my - cy) - ((my - cy) - viewport.panY) * scaleRatio;
      setViewport({ zoom: newZoom, panX, panY });
    } else {
      setViewport({
        panX: viewport.panX - (e.shiftKey ? e.deltaY : e.deltaX),
        panY: viewport.panY - (e.shiftKey ? 0 : e.deltaY),
      });
    }
  };

  // Cross-layer double-click for instant inline editing of Text or Speech Bubbles
  const onDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const pt = toCanvasPt(e.clientX, e.clientY);
    const st = useStudioStore.getState();
    for (let i = doc.layers.length - 1; i >= 0; i--) {
      const l = doc.layers[i];
      if (!l.visible || l.locked) continue;
      if (l.type === 'text' && l.textData && hitTestTextLayer(l.textData, pt, 12 / viewport.zoom)) {
        st.selectLayer(l.id);
        setEditingTextLayer(l.id);
        return;
      }
      if (l.type === 'comic-bubble' && l.comicBubbles?.length) {
        const hitB = [...l.comicBubbles].reverse().find(
          (b) => Math.abs(pt.x - b.x) < b.width / 2 + 8 && Math.abs(pt.y - b.y) < b.height / 2 + 8
        );
        if (hitB) {
          st.selectLayer(l.id);
          st.setSelectedBubbleId(hitB.id);
          setEditingBubbleRef({ layerId: l.id, bubbleId: hitB.id });
          return;
        }
      }
    }
  };

  // Drag-and-drop image import directly onto the canvas
  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (file) void useStudioStore.getState().importImageFile(file);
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
            <rect
              key={ed.id}
              x={ed.x}
              y={ed.y}
              width={ed.w}
              height={ed.h}
              rx={3}
              fill="#ffffff"
              stroke="#2f80ed"
              strokeWidth="1.4"
              className="interactive-handle"
              style={{ cursor: HANDLE_CURSORS[ed.id] }}
              onPointerDown={(e) => options.onResize(ed.id, e)}
            />
          ))}
        {corners.map((c) => (
          <circle
            key={c.id}
            cx={c.x}
            cy={c.y}
            r={5.5}
            fill="#ffffff"
            stroke="#2f80ed"
            strokeWidth="1.6"
            className="interactive-handle"
            style={{ cursor: HANDLE_CURSORS[c.id] }}
            onPointerDown={(e) => options.onResize(c.id, e)}
          />
        ))}
        {options.onRotate && (
          <g>
            <line x1={0} y1={hh} x2={0} y2={hh + 22} stroke="#2f80ed" strokeWidth="1.2" />
            <circle
              cx={0}
              cy={hh + 26}
              r={8}
              fill="#ffffff"
              stroke="#2f80ed"
              strokeWidth="1.5"
              className="interactive-handle"
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => options.onRotate!(e)}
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
    activeLayer?.type === 'vector' && selectedObjectIds.length > 0
      ? activeLayer.vectorObjects?.find((o) => o.id === selectedObjectIds[0])
      : undefined;
  const activeBubbleLayer = doc.layers.find((l) => l.id === activeLayerId && l.type === 'comic-bubble');
  const activeBubble = selectedBubbleId
    ? activeBubbleLayer?.comicBubbles?.find((b) => b.id === selectedBubbleId)
    : undefined;
  const selectedTextLayer =
    activeLayer?.type === 'text' && activeLayer.textData && editingTextLayerId !== activeLayer.id && (activeTool === 'vector-select' || activeTool === 'transform')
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

  return (
    <div
      ref={containerRef}
      id="canvas-viewport"
      className={`canvas-viewport ${spaceDown || activeTool === 'hand' ? 'cursor-grab' : activeTool === 'vector-select' || activeTool === 'transform' ? 'cursor-default' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => setCursorScreen((c) => ({ ...c, visible: false }))}
      onWheel={onWheel}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      onContextMenu={(e) => {
        e.preventDefault();
        useStudioStore.getState().openRadialMenu(e.clientX, e.clientY);
      }}
    >
      <canvas ref={displayCanvasRef} id="main-display-canvas" className="canvas-display" />

      {/* Clickable Canvas Size Tag (Canva direct resize toggle) */}
      <button
        id="canvas-size-tag"
        className={`canvas-size-tag mono ${resizingCanvasFrame ? 'active' : ''}`}
        style={{
          left: Math.max(6, Math.min(size.w - 120, canvasTopLeftScreen.x)),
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
        {activeLayer?.type === 'comic-panel' && activeLayer.comicPanels && activeLayer.comicPanels.map((pnl, idx) => {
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
        })}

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
          const b = getObjectBounds(selectedVec);
          return (
            <g>
              {renderCanvaBox(b, selectedVec.rotation || 0, {
                onResize: (handle, e) =>
                  beginHandleResize(e, 'vec-resize', handle, b, { origVec: structuredClone(selectedVec) }),
                onRotate: (e) =>
                  beginHandleRotate(e, 'vec-rotate', b, selectedVec.rotation || 0, { origVec: structuredClone(selectedVec) }),
              })}
              {activeTool === 'node-edit' &&
                selectedVec.nodes?.map((n, ni) => {
                  const sn = toScreenPt(n.x, n.y);
                  return (
                    <circle
                      key={ni}
                      cx={sn.x}
                      cy={sn.y}
                      r={5.5}
                      fill="#fff"
                      stroke="#2f80ed"
                      strokeWidth="1.8"
                      className="interactive-handle"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        containerRef.current?.setPointerCapture(e.pointerId);
                        gesture.current = {
                          ...gesture.current,
                          kind: 'node-drag',
                          nodeIndex: ni,
                          origVec: structuredClone(selectedVec),
                          layersBefore: structuredClone(useStudioStore.getState().doc.layers),
                          historyLabel: '노드 편집',
                        };
                      }}
                    />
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

        {/* Marquee / Shape drag preview */}
        {previewOverlay.marquee && (() => {
          const a = toScreenPt(previewOverlay.marquee.x, previewOverlay.marquee.y);
          const b = toScreenPt(previewOverlay.marquee.x + previewOverlay.marquee.w, previewOverlay.marquee.y + previewOverlay.marquee.h);
          const x = Math.min(a.x, b.x);
          const y = Math.min(a.y, b.y);
          const w = Math.abs(b.x - a.x);
          const h = Math.abs(b.y - a.y);
          return previewOverlay.marquee.ellipse ? (
            <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill="rgba(47,128,237,0.12)" stroke="#2f80ed" strokeDasharray="5 3" strokeWidth="1.5" />
          ) : (
            <rect x={x} y={y} width={w} height={h} fill="rgba(47,128,237,0.12)" stroke="#2f80ed" strokeDasharray="5 3" strokeWidth="1.5" />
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

        {/* Active Pen Bezier preview */}
        {previewOverlay.penNodes && previewOverlay.penNodes.length > 0 && (
          <g>
            <polyline
              points={previewOverlay.penNodes.map((n) => {
                const s = toScreenPt(n.x, n.y);
                return `${s.x},${s.y}`;
              }).join(' ')}
              fill="none"
              stroke="#2f80ed"
              strokeWidth="2"
            />
            {previewOverlay.penNodes.map((n, i) => {
              const s = toScreenPt(n.x, n.y);
              return <circle key={i} cx={s.x} cy={s.y} r={i === 0 ? 7 : 5} fill="#fff" stroke="#2f80ed" strokeWidth="2" />;
            })}
          </g>
        )}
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
              <input
                type="color"
                value={selectedVec.fill.color?.startsWith('#') ? selectedVec.fill.color : '#2f80ed'}
                onChange={(e) => st.updateVectorObject(selectedVec.id, { fill: { ...selectedVec.fill, type: 'solid', color: e.target.value } })}
                title="Fill"
                style={{ width: 20, height: 20, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
              />
              <button className="icon-btn sm" onClick={() => st.updateVectorObject(selectedVec.id, { strokeWidth: Math.max(0, selectedVec.strokeWidth - 1) })}>
                <Minus size={12} />
              </button>
              <span className="mono" style={{ fontSize: 10.5, minWidth: 22, textAlign: 'center' }}>{Math.round(selectedVec.strokeWidth)}</span>
              <button className="icon-btn sm" onClick={() => st.updateVectorObject(selectedVec.id, { strokeWidth: Math.min(40, selectedVec.strokeWidth + 1) })}>
                <Plus size={12} />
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
              <span className="mono" style={{ fontSize: 10.5, minWidth: 28, textAlign: 'center' }}>{selectedTextLayer.textData.fontSize}</span>
              <button className="icon-btn sm" onClick={() => updateLayer(selectedTextLayer.id, { textData: { ...selectedTextLayer.textData!, fontSize: selectedTextLayer.textData!.fontSize + 4 } })}>
                <Plus size={12} />
              </button>
              <button
                className={`chip ${selectedTextLayer.textData.fontWeight >= 700 ? 'active' : ''}`}
                onClick={() => updateLayer(selectedTextLayer.id, { textData: { ...selectedTextLayer.textData!, fontWeight: selectedTextLayer.textData!.fontWeight >= 700 ? 400 : 800 } })}
              >
                B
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
              <button className="icon-btn sm" onClick={() => st.deleteLayer(selectedTextLayer.id)}>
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
              <span className="mono" style={{ fontSize: 10.5, minWidth: 20, textAlign: 'center' }}>{Math.round(selectedPanel.borderWidth)}</span>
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
            {lang === 'ko' ? '이동·크기 조절' : 'Transform'}
          </button>
          <button className="btn sm" onClick={() => st.fillActiveSelection()}>
            {lang === 'ko' ? '채우기' : 'Fill'}
          </button>
          <button className="btn sm" onClick={() => st.clearActiveLayer()}>
            {lang === 'ko' ? '지우기' : 'Clear'}
          </button>
          <button className="btn sm" onClick={() => { engine.selection.invert(); st.bumpRender(); }}>
            {lang === 'ko' ? '반전' : 'Invert'}
          </button>
          <button className="btn sm" onClick={() => { engine.selection.clear(); st.bumpRender(); }}>
            {lang === 'ko' ? '해제' : 'Deselect'}
          </button>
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

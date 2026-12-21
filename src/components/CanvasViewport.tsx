import React, { useEffect, useRef, useState } from 'react';
import { splitComicPanel } from '../engine/ComicEngine';
import { canvasToScreen, hexToRgb, screenToCanvas } from '../engine/math';
import {
  computeSmartGuides,
  getObjectBounds,
  hitTestVectorObjects,
  moveVectorObject,
} from '../engine/VectorEngine';
import { engine, useStudioStore } from '../store/useStudioStore';
import { uid, type BezierNode, type Point, type VectorObject } from '../types/document';
import { setStatusCursorCoords } from './StatusBar';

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

  // Interactive gesture states (stored in refs for zero-lag 60-120fps pointer handling)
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
      | 'node-drag'
      | 'bubble-tail'
      | 'bubble-drag'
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
    resizeHandle?: string;
    nodeIndex?: number;
    bubbleLayerId?: string;
    bubbleId?: string;
    vpKey?: 'vp1' | 'vp2' | 'vp3';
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
  }>({});

  const penNodesRef = useRef<BezierNode[]>([]);

  const doc = useStudioStore((s) => s.doc);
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
  const smartGuides = useStudioStore((s) => s.smartGuides);
  const hasDrawn = useStudioStore((s) => s.hasDrawn);
  const editingTextLayerId = useStudioStore((s) => s.editingTextLayerId);
  const editingBubbleRef = useStudioStore((s) => s.editingBubbleRef);
  const selectedBubbleId = useStudioStore((s) => s.selectedBubbleId);

  const setViewport = useStudioStore((s) => s.setViewport);
  const setHasDrawn = useStudioStore((s) => s.setHasDrawn);
  const setEditingTextLayer = useStudioStore((s) => s.setEditingTextLayer);
  const setEditingBubbleRef = useStudioStore((s) => s.setEditingBubbleRef);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const updateSpeechBubble = useStudioStore((s) => s.updateSpeechBubble);
  const updateRulers = useStudioStore((s) => s.updateRulers);
  const setSmartGuides = useStudioStore((s) => s.setSmartGuides);

  // Measure container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, Math.floor(entry.contentRect.width));
        const h = Math.max(100, Math.floor(entry.contentRect.height));
        setSize({ w, h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit canvas to viewport when requested or on new project
  useEffect(() => {
    if (size.w <= 100 || size.h <= 100) return;
    const pad = 76;
    const zoom = Math.min((size.w - pad) / doc.width, (size.h - pad) / doc.height, 1.25);
    setViewport({ panX: 0, panY: 0, zoom: Math.max(0.12, zoom), rotation: 0 });
  }, [fitTrigger, doc.id]);

  // Spacebar panning state & Enter to commit Pen path
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpaceDown(true);
      }
      if (e.key === 'Enter' && penNodesRef.current.length >= 2) {
        commitPenPath(false);
      }
      if (e.key === 'Escape' && penNodesRef.current.length > 0) {
        penNodesRef.current = [];
        setPreviewOverlay((p) => ({ ...p, penNodes: undefined }));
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
  }, []);

  // Animate marching ants when selection active
  useEffect(() => {
    if (!engine.selection.active) return;
    const id = window.setInterval(() => setAntsOffset((o) => (o + 1) % 16), 90);
    return () => window.clearInterval(id);
  }, [renderVersion, engine.selection.active]);

  // Main display draw helper (fast requestAnimationFrame blit of master composited canvas)
  const paintDisplay = () => {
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
    ctx.shadowColor = 'rgba(0,0,0,0.52)';
    ctx.shadowBlur = 32 / Math.max(0.25, vp.zoom);
    ctx.shadowOffsetY = 8 / Math.max(0.25, vp.zoom);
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
  };

  useEffect(() => {
    paintDisplay();
  }, [doc, renderVersion, viewport, size, antsOffset]);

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

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.inline-text-editor')) return;
    const rect = containerRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const pt = toCanvasPt(e.clientX, e.clientY);

    // Middle click or Space+drag or Hand tool -> Pan
    if (e.button === 1 || spaceDown || activeTool === 'hand') {
      e.currentTarget.setPointerCapture(e.pointerId);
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
      gesture.current = { ...gesture.current, kind: 'zoom', startScreen: { x: sx, y: sy }, startZoom: viewport.zoom };
      return;
    }

    if (activeTool === 'rotate') {
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = { ...gesture.current, kind: 'rotate', startScreen: { x: sx, y: sy }, startRot: viewport.rotation };
      return;
    }

    // Alt-click or Eyedropper
    if (e.altKey || activeTool === 'eyedropper') {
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
      const tctx = target.getContext('2d')!;
      const beforeImg = tctx.getImageData(0, 0, target.width, target.height);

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
      gesture.current = { ...gesture.current, kind: 'liquify', bufferKey: key, beforeImg };
      setHasDrawn(true);
      return;
    }

    // Paint Bucket (Clip Studio Reference All Layers!)
    if (activeTool === 'fill') {
      const layer = ensureRasterLayer();
      if (layer.locked) return;
      const st = useStudioStore.getState();
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
      const target = engine.buffers.getOrCreate(key, doc.width, doc.height);
      const before = target.getContext('2d')!.getImageData(0, 0, target.width, target.height);
      const sample = st.fillSampleAll
        ? engine.compositor.render(doc, { includeChecker: false })
        : target;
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
      paintDisplay();
      return;
    }

    // Selection Marquee & Lasso
    if (activeTool === 'select-rect' || activeTool === 'select-ellipse') {
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = { ...gesture.current, kind: 'marquee', startCanvas: pt, currCanvas: pt };
      return;
    }
    if (activeTool === 'lasso') {
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = { ...gesture.current, kind: 'lasso', lassoPts: [pt] };
      return;
    }

    // Comic Panel Knife
    if (activeTool === 'panel-knife') {
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = { ...gesture.current, kind: 'knife', startCanvas: pt, currCanvas: pt };
      setPreviewOverlay((p) => ({ ...p, knifeLine: [pt, pt] }));
      return;
    }

    // Speech Bubble creator
    if (activeTool === 'bubble') {
      const st = useStudioStore.getState();
      const newBubble = {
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
      const existing = doc.layers.find((l) => l.id === activeLayerId && l.type === 'comic-bubble');
      if (existing) {
        updateLayer(existing.id, { comicBubbles: [...(existing.comicBubbles ?? []), newBubble] }, '말풍선 추가');
        st.setSelectedBubbleId(newBubble.id);
      } else {
        st.addLayer('comic-bubble', '말풍선', { comicBubbles: [newBubble] });
      }
      setHasDrawn(true);
      return;
    }

    // Text tool
    if (activeTool === 'text') {
      const curText = doc.layers.find((l) => l.id === activeLayerId && l.type === 'text');
      if (curText && curText.textData) {
        setEditingTextLayer(curText.id);
      } else {
        const created = useStudioStore.getState().addLayer('text', '텍스트', {
          textData: {
            text: '여기에 텍스트 입력',
            x: pt.x,
            y: pt.y,
            fontSize: 48,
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
        setEditingTextLayer(created.id);
      }
      return;
    }

    // Shape / Frame creation
    if (activeTool === 'shape' || activeTool === 'frame') {
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = { ...gesture.current, kind: 'shape', startCanvas: pt, currCanvas: pt };
      setPreviewOverlay((p) => ({ ...p, marquee: { x: pt.x, y: pt.y, w: 1, h: 1 } }));
      return;
    }

    // Pen (Bezier Path)
    if (activeTool === 'pen') {
      const nodes = penNodesRef.current;
      // Close if clicking near first node
      if (nodes.length >= 3 && Math.hypot(pt.x - nodes[0].x, pt.y - nodes[0].y) < 18 / viewport.zoom) {
        commitPenPath(true);
        return;
      }
      const next = [...nodes, { x: pt.x, y: pt.y, type: 'smooth' as const }];
      penNodesRef.current = next;
      setPreviewOverlay((p) => ({ ...p, penNodes: next }));
      return;
    }

    // Vector Select / Move
    if (activeTool === 'vector-select' || activeTool === 'node-edit') {
      const layer = doc.layers.find((l) => l.id === activeLayerId && l.type === 'vector');
      if (layer?.vectorObjects) {
        const hit = hitTestVectorObjects(layer.vectorObjects, pt, 10 / viewport.zoom);
        if (hit) {
          const nextIds = e.shiftKey
            ? selectedObjectIds.includes(hit.id)
              ? selectedObjectIds
              : [...selectedObjectIds, hit.id]
            : [hit.id];
          useStudioStore.getState().setSelectedObjectIds(nextIds);
          e.currentTarget.setPointerCapture(e.pointerId);
          gesture.current = {
            ...gesture.current,
            kind: 'vec-drag',
            startCanvas: pt,
            currCanvas: pt,
            origVec: structuredClone(hit),
          };
          return;
        }
      }
      // Also allow dragging speech bubbles if on bubble layer
      const bubbleLayer = doc.layers.find((l) => l.id === activeLayerId && l.type === 'comic-bubble');
      if (bubbleLayer?.comicBubbles) {
        const hitB = bubbleLayer.comicBubbles.find(
          (b) => Math.abs(pt.x - b.x) < b.width / 2 && Math.abs(pt.y - b.y) < b.height / 2
        );
        if (hitB) {
          useStudioStore.getState().setSelectedBubbleId(hitB.id);
          e.currentTarget.setPointerCapture(e.pointerId);
          gesture.current = {
            ...gesture.current,
            kind: 'bubble-drag',
            startCanvas: pt,
            bubbleLayerId: bubbleLayer.id,
            bubbleId: hitB.id,
            startPan: { x: hitB.x, y: hitB.y },
          };
          return;
        }
      }
      useStudioStore.getState().setSelectedObjectIds([]);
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
      const st = useStudioStore.getState();
      const target = engine.buffers.get(g.bufferKey);
      if (target) {
        engine.liquify.apply(target, pt.x, pt.y, brushSettings.size, st.liquifyStrength, st.liquifyMode);
        paintDisplay();
      }
      return;
    }

    if (g.kind === 'marquee' || g.kind === 'shape') {
      g.currCanvas = pt;
      setPreviewOverlay((p) => ({
        ...p,
        marquee: {
          x: Math.min(g.startCanvas.x, pt.x),
          y: Math.min(g.startCanvas.y, pt.y),
          w: Math.abs(pt.x - g.startCanvas.x),
          h: Math.abs(pt.y - g.startCanvas.y),
          ellipse: activeTool === 'select-ellipse',
        },
      }));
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

    if (g.kind === 'bubble-tail' && g.bubbleLayerId && g.bubbleId) {
      updateSpeechBubble(g.bubbleLayerId, g.bubbleId, { tailX: pt.x, tailY: pt.y });
      return;
    }

    if (g.kind === 'bubble-drag' && g.bubbleLayerId && g.bubbleId) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      updateSpeechBubble(g.bubbleLayerId, g.bubbleId, { x: g.startPan.x + dx, y: g.startPan.y + dy });
      return;
    }

    if (g.kind === 'vec-drag' && g.origVec) {
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      let moved = moveVectorObject(g.origVec, dx, dy);
      if (doc.rulers.smartGuides) {
        const layer = doc.layers.find((l) => l.id === activeLayerId && l.type === 'vector');
        const others = (layer?.vectorObjects ?? []).filter((o) => o.id !== g.origVec!.id);
        const snap = computeSmartGuides(getObjectBounds(moved), others, doc.width, doc.height, 8 / viewport.zoom);
        if (snap.dx !== 0 || snap.dy !== 0) moved = moveVectorObject(moved, snap.dx, snap.dy);
        setSmartGuides(snap.guides);
      }
      useStudioStore.getState().updateVectorObject(g.origVec.id, moved, false);
      return;
    }

    if (g.kind === 'vec-resize' && g.origVec && g.resizeHandle) {
      const o = g.origVec;
      let nx = o.x;
      let ny = o.y;
      let nw = o.width;
      let nh = o.height;
      const dx = pt.x - g.startCanvas.x;
      const dy = pt.y - g.startCanvas.y;
      if (g.resizeHandle.includes('e')) nw = Math.max(12, o.width + dx);
      if (g.resizeHandle.includes('s')) nh = Math.max(12, o.height + dy);
      if (g.resizeHandle.includes('w')) {
        nx = o.x + dx;
        nw = Math.max(12, o.width - dx);
      }
      if (g.resizeHandle.includes('n')) {
        ny = o.y + dy;
        nh = Math.max(12, o.height - dy);
      }
      useStudioStore.getState().updateVectorObject(o.id, { x: nx, y: ny, width: nw, height: nh }, false);
      return;
    }

    if (g.kind === 'node-drag' && g.origVec?.nodes && g.nodeIndex !== undefined) {
      const nextNodes = g.origVec.nodes.map((n, i) => (i === g.nodeIndex ? { ...n, x: pt.x, y: pt.y } : n));
      useStudioStore.getState().updateVectorObject(g.origVec.id, { nodes: nextNodes }, false);
    }
  };

  const onPointerUp = () => {
    const g = gesture.current;
    gesture.current = { ...g, kind: 'none' };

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
      paintDisplay();
      return;
    }

    if (g.kind === 'lasso' && g.lassoPts) {
      engine.selection.selectLasso(g.lassoPts);
      setPreviewOverlay((p) => ({ ...p, lasso: undefined }));
      paintDisplay();
      return;
    }

    if (g.kind === 'knife') {
      const st = useStudioStore.getState();
      const panelLayer = st.doc.layers.find((l) => l.type === 'comic-panel');
      if (panelLayer?.comicPanels) {
        const nextPanels = panelLayer.comicPanels.flatMap((pnl) =>
          splitComicPanel(pnl, g.startCanvas, g.currCanvas, st.comicGutter)
        );
        updateLayer(panelLayer.id, { comicPanels: nextPanels }, '만화 컷 분할');
      } else {
        // Create full page panel and slice immediately!
        st.addLayer('comic-panel', '만화 컷 프레임', {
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
      }
      setPreviewOverlay((p) => ({ ...p, knifeLine: undefined }));
      setHasDrawn(true);
      return;
    }

    if (g.kind === 'shape') {
      const st = useStudioStore.getState();
      const x = Math.min(g.startCanvas.x, g.currCanvas.x);
      const y = Math.min(g.startCanvas.y, g.currCanvas.y);
      const w = Math.max(24, Math.abs(g.currCanvas.x - g.startCanvas.x));
      const h = Math.max(24, Math.abs(g.currCanvas.y - g.startCanvas.y));
      const isFrame = activeTool === 'frame';
      const obj: VectorObject = {
        id: uid('vec'),
        name: isFrame ? 'Artboard Frame' : st.shapeKind.toUpperCase(),
        kind: isFrame ? 'frame' : st.shapeKind,
        x: st.shapeKind === 'line' || st.shapeKind === 'arrow' ? g.startCanvas.x : x,
        y: st.shapeKind === 'line' || st.shapeKind === 'arrow' ? g.startCanvas.y : y,
        width: w,
        height: h,
        x2: g.currCanvas.x,
        y2: g.currCanvas.y,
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
      setPreviewOverlay((p) => ({ ...p, marquee: undefined }));
      return;
    }

    if (g.kind === 'vec-drag' || g.kind === 'vec-resize') {
      setSmartGuides([]);
    }
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setViewport({ zoom: Math.max(0.1, Math.min(8, viewport.zoom * factor)) });
    } else {
      setViewport({ panX: viewport.panX - e.deltaX, panY: viewport.panY - e.deltaY });
    }
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const pt = toCanvasPt(e.clientX, e.clientY);
    const layer = doc.layers.find((l) => l.id === activeLayerId);
    if (layer?.type === 'text') {
      setEditingTextLayer(layer.id);
      return;
    }
    if (layer?.type === 'comic-bubble' && layer.comicBubbles) {
      const hitB = layer.comicBubbles.find((b) => Math.abs(pt.x - b.x) < b.width / 2 && Math.abs(pt.y - b.y) < b.height / 2);
      if (hitB) {
        setEditingBubbleRef({ layerId: layer.id, bubbleId: hitB.id });
      }
    }
  };

  // Overlay geometry helpers
  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);
  const selectedVec =
    activeLayer?.type === 'vector'
      ? activeLayer.vectorObjects?.find((o) => o.id === selectedObjectIds[0])
      : undefined;
  const activeBubbleLayer = doc.layers.find((l) => l.id === activeLayerId && l.type === 'comic-bubble');
  const activeBubble = activeBubbleLayer?.comicBubbles?.find((b) => b.id === (selectedBubbleId ?? activeBubbleLayer.comicBubbles?.[0]?.id));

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

  return (
    <div
      ref={containerRef}
      id="canvas-viewport"
      className={`canvas-viewport ${spaceDown || activeTool === 'hand' ? 'cursor-grab' : activeTool === 'vector-select' ? 'cursor-default' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => setCursorScreen((c) => ({ ...c, visible: false }))}
      onWheel={onWheel}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => {
        e.preventDefault();
        useStudioStore.getState().openRadialMenu(e.clientX, e.clientY);
      }}
    >
      <canvas ref={displayCanvasRef} id="main-display-canvas" className="canvas-display" />

      {/* Interactive SVG Guides & Handles Overlay */}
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
          const vps: Array<{ key: 'vp1' | 'vp2' | 'vp3'; pt: Point; color: string }> = [
            { key: 'vp1', pt: persp.vp1, color: '#2f80ed' },
          ];
          if (persp.mode === '2pt' || persp.mode === '3pt') vps.push({ key: 'vp2', pt: persp.vp2, color: '#2f80ed' });
          if (persp.mode === '3pt') vps.push({ key: 'vp3', pt: persp.vp3, color: '#2f80ed' });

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
                        <line
                          key={i}
                          x1={sv.x}
                          y1={sv.y}
                          x2={sv.x + Math.cos(a) * 1800}
                          y2={sv.y + Math.sin(a) * 1800}
                          stroke={v.color}
                          strokeWidth="0.9"
                          opacity="0.2"
                        />
                      );
                    })}
                    <circle
                      cx={sv.x}
                      cy={sv.y}
                      r={7}
                      fill={v.color}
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

        {/* Smart Alignment Guides */}
        {smartGuides.map((sg, i) => {
          const p0 = sg.axis === 'x' ? toScreenPt(sg.position, sg.start) : toScreenPt(sg.start, sg.position);
          const p1 = sg.axis === 'x' ? toScreenPt(sg.position, sg.end) : toScreenPt(sg.end, sg.position);
          return <line key={i} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#2f80ed" strokeWidth="1.2" />;
        })}

        {/* Selected Vector Bounding Box + Resize / Node Handles */}
        {selectedVec && (activeTool === 'vector-select' || activeTool === 'node-edit') && (() => {
          const b = getObjectBounds(selectedVec);
          const tl = toScreenPt(b.x, b.y);
          const br = toScreenPt(b.x + b.width, b.y + b.height);
          const x = Math.min(tl.x, br.x);
          const y = Math.min(tl.y, br.y);
          const w = Math.abs(br.x - tl.x);
          const h = Math.abs(br.y - tl.y);
          const handles = [
            { id: 'nw', cx: x, cy: y },
            { id: 'ne', cx: x + w, cy: y },
            { id: 'sw', cx: x, cy: y + h },
            { id: 'se', cx: x + w, cy: y + h },
          ];
          return (
            <g>
              <rect x={x} y={y} width={w} height={h} fill="none" stroke="#2f80ed" strokeWidth="1.5" />
              {selectedVec.kind !== 'path' &&
                handles.map((hd) => (
                  <rect
                    key={hd.id}
                    x={hd.cx - 5}
                    y={hd.cy - 5}
                    width={10}
                    height={10}
                    fill="#fff"
                    stroke="#2f80ed"
                    strokeWidth="1.5"
                    className="interactive-handle"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      containerRef.current?.setPointerCapture(e.pointerId);
                      gesture.current = {
                        ...gesture.current,
                        kind: 'vec-resize',
                        resizeHandle: hd.id,
                        startCanvas: toCanvasPt(e.clientX, e.clientY),
                        origVec: structuredClone(selectedVec),
                      };
                    }}
                  />
                ))}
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
                        };
                      }}
                    />
                  );
                })}
            </g>
          );
        })()}

        {/* Active Speech Bubble Tail Handle */}
        {activeBubble && activeBubble.hasTail && (() => {
          const st = toScreenPt(activeBubble.tailX, activeBubble.tailY);
          const sc = toScreenPt(activeBubble.x, activeBubble.y);
          return (
            <g>
              <line x1={sc.x} y1={sc.y} x2={st.x} y2={st.y} stroke="#2f80ed" strokeDasharray="4 4" strokeWidth="1.2" opacity="0.6" />
              <circle
                cx={st.x}
                cy={st.y}
                r={7}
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
                    bubbleLayerId: activeBubbleLayer!.id,
                    bubbleId: activeBubble.id,
                  };
                }}
              />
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

      {/* Inline Floating Text Editor */}
      {editingTextLayer?.textData && (() => {
        const s = toScreenPt(editingTextLayer.textData.x, editingTextLayer.textData.y);
        const rect = containerRef.current?.getBoundingClientRect();
        return (
          <textarea
            autoFocus
            className="inline-text-editor"
            style={{ left: (rect?.left ?? 0) + s.x, top: (rect?.top ?? 0) + s.y }}
            value={editingTextLayer.textData.text}
            onChange={(e) => updateLayer(editingTextLayer.id, { textData: { ...editingTextLayer.textData!, text: e.target.value } })}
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
            style={{ left: (rect?.left ?? 0) + s.x, top: (rect?.top ?? 0) + s.y }}
            value={editingBubbleObj.text}
            onChange={(e) => updateSpeechBubble(editingBubbleRef.layerId, editingBubbleRef.bubbleId, { text: e.target.value })}
            onBlur={() => setEditingBubbleRef(null)}
          />
        );
      })()}
    </div>
  );
};

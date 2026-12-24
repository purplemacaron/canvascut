import { isDrawableLayer, NATIVE_BLEND_MODES, type CanvasCutDocument, type Layer, type TextLayerData } from '../types/document';
import type { BufferManager } from './BufferManager';
import { renderComicPanels, renderSpeechBubble, renderSpeedlines } from './ComicEngine';
import {
  applyAdjustmentToImageData,
  applyCMYKSoftProof,
  applyScreentoneEffect,
  compositeCustomBlendMode,
} from './FilterEngine';
import { renderVectorObject } from './VectorEngine';

import { measureTextBounds } from './TransformEngine';

export function renderTextLayer(ctx: CanvasRenderingContext2D, td: TextLayerData): void {
  if (!td.text) return;
  ctx.save();
  ctx.globalAlpha *= td.opacity ?? 1;
  ctx.translate(td.x, td.y);
  if (td.rotation) ctx.rotate((td.rotation * Math.PI) / 180);
  const style = td.italic ? 'italic ' : '';
  const fs = Math.max(8, td.fontSize || 48);
  ctx.font = `${style}${td.fontWeight || 700} ${fs}px ${td.fontFamily || "'Pretendard Variable', 'Pretendard', sans-serif"}`;
  ctx.textAlign = td.align || 'left';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';

  // Optional background box / badge drawn behind text
  if (td.bgColor && td.bgColor !== 'transparent') {
    const localBounds = measureTextBounds({ ...td, x: 0, y: 0, rotation: 0 });
    const radius = Math.max(0, td.bgRadius ?? 6);
    ctx.save();
    ctx.fillStyle = td.bgColor;
    ctx.beginPath();
    ctx.roundRect(localBounds.x, localBounds.y, localBounds.width, localBounds.height, radius);
    ctx.fill();
    ctx.restore();
  }

  // Optional drop shadow on text glyphs
  const applyShadow = () => {
    if (td.shadowEnabled) {
      ctx.shadowColor = td.shadowColor || 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = td.shadowBlur ?? 10;
      ctx.shadowOffsetX = td.shadowOffsetX ?? 0;
      ctx.shadowOffsetY = td.shadowOffsetY ?? 4;
    }
  };
  const clearShadow = () => {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  };

  const decThick = Math.max(1.5, fs * 0.065);
  const lines = td.text.split('\n');
  if (td.vertical) {
    ctx.textAlign = 'center';
    const colW = fs * (td.lineHeight || 1.25);
    const charH = fs * (1.05 + td.letterSpacing / Math.max(12, fs));
    lines.forEach((line, ci) => {
      const chars = Array.from(line);
      const x = -ci * colW;
      chars.forEach((ch, ri) => {
        const y = ri * charH;
        if (td.outlineWidth > 0) {
          applyShadow();
          ctx.strokeStyle = td.outlineColor || '#ffffff';
          ctx.lineWidth = td.outlineWidth * 2;
          ctx.strokeText(ch, x, y);
          clearShadow();
        }
        if (td.outlineWidth <= 0) applyShadow();
        ctx.fillStyle = td.color || '#111317';
        ctx.fillText(ch, x, y);
        clearShadow();
      });
      if ((td.underline || td.strikethrough) && chars.length > 0) {
        ctx.save();
        ctx.strokeStyle = td.color || '#111317';
        ctx.lineWidth = decThick;
        const totalH = chars.length * charH;
        if (td.underline) {
          ctx.beginPath();
          ctx.moveTo(x + fs * 0.55, 0);
          ctx.lineTo(x + fs * 0.55, totalH);
          ctx.stroke();
        }
        if (td.strikethrough) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, totalH);
          ctx.stroke();
        }
        ctx.restore();
      }
    });
  } else {
    const lineH = fs * (td.lineHeight || 1.3);
    lines.forEach((line, i) => {
      const y = i * lineH;
      let lineW = 0;
      if (td.letterSpacing && td.letterSpacing !== 0) {
        const chars = Array.from(line);
        let total = 0;
        const widths = chars.map((ch) => {
          const w = ctx.measureText(ch).width;
          total += w + td.letterSpacing;
          return w;
        });
        total -= td.letterSpacing;
        lineW = Math.max(0, total);
        let cx = td.align === 'center' ? -total / 2 : td.align === 'right' ? -total : 0;
        const savedAlign = ctx.textAlign;
        ctx.textAlign = 'left';
        chars.forEach((ch, idx) => {
          if (td.outlineWidth > 0) {
            applyShadow();
            ctx.strokeStyle = td.outlineColor || '#ffffff';
            ctx.lineWidth = td.outlineWidth * 2;
            ctx.strokeText(ch, cx, y);
            clearShadow();
          }
          if (td.outlineWidth <= 0) applyShadow();
          ctx.fillStyle = td.color || '#111317';
          ctx.fillText(ch, cx, y);
          clearShadow();
          cx += widths[idx] + td.letterSpacing;
        });
        ctx.textAlign = savedAlign;
      } else {
        lineW = ctx.measureText(line).width;
        if (td.outlineWidth > 0) {
          applyShadow();
          ctx.strokeStyle = td.outlineColor || '#ffffff';
          ctx.lineWidth = td.outlineWidth * 2;
          ctx.strokeText(line, 0, y);
          clearShadow();
        }
        if (td.outlineWidth <= 0) applyShadow();
        ctx.fillStyle = td.color || '#111317';
        ctx.fillText(line, 0, y);
        clearShadow();
      }
      if ((td.underline || td.strikethrough) && lineW > 0) {
        const startX = td.align === 'center' ? -lineW / 2 : td.align === 'right' ? -lineW : 0;
        ctx.save();
        ctx.strokeStyle = td.color || '#111317';
        ctx.lineWidth = decThick;
        if (td.underline) {
          const uy = y + fs * 0.98;
          ctx.beginPath();
          ctx.moveTo(startX, uy);
          ctx.lineTo(startX + lineW, uy);
          ctx.stroke();
        }
        if (td.strikethrough) {
          const sy = y + fs * 0.52;
          ctx.beginPath();
          ctx.moveTo(startX, sy);
          ctx.lineTo(startX + lineW, sy);
          ctx.stroke();
        }
        ctx.restore();
      }
    });
  }
  ctx.restore();
}

export class Compositor {
  private buffers: BufferManager;
  private master: HTMLCanvasElement;
  private checkerPatternCanvas: HTMLCanvasElement;

  constructor(buffers: BufferManager) {
    this.buffers = buffers;
    this.master = document.createElement('canvas');
    this.checkerPatternCanvas = this.createCheckerTile();
  }

  private createCheckerTile(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#d4d8df';
      ctx.fillRect(0, 0, 24, 24);
      ctx.fillStyle = '#edf0f4';
      ctx.fillRect(0, 0, 12, 12);
      ctx.fillRect(12, 12, 12, 12);
    }
    return c;
  }

  getMasterCanvas(): HTMLCanvasElement {
    return this.master;
  }

  private renderLayerContent(
    layer: Layer,
    doc: CanvasCutDocument,
    outCanvas: HTMLCanvasElement,
    frameOverride?: number
  ): boolean {
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return false;
    ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);

    const frame = frameOverride ?? doc.animation.currentFrame;
    let hasContent = false;

    const key = this.buffers.getBufferKey(layer.id, layer.isAnimated, frame, false);
    const buf = this.buffers.get(key);
    if (buf) {
      ctx.drawImage(buf, 0, 0);
      hasContent = true;
    }
    if (layer.comicPanels?.length) {
      renderComicPanels(ctx, layer.comicPanels);
      hasContent = true;
    }
    if (layer.vectorObjects?.length) {
      for (const obj of layer.vectorObjects) {
        if (!obj.visible) continue;
        renderVectorObject(ctx, obj);
        hasContent = true;
      }
    }
    if (layer.speedlineData) {
      renderSpeedlines(ctx, layer.speedlineData, doc.width, doc.height);
      hasContent = true;
    }
    if (layer.comicBubbles?.length) {
      for (const b of layer.comicBubbles) {
        renderSpeechBubble(ctx, b);
        hasContent = true;
      }
    }
    if (layer.textData) {
      renderTextLayer(ctx, layer.textData);
      hasContent = true;
    }

    if (!hasContent) return false;

    // Screentone effect
    if (layer.effects?.screentone?.enabled) {
      const toneCanvas = this.buffers.getScratch('screentone', doc.width, doc.height);
      applyScreentoneEffect(outCanvas, toneCanvas, layer.effects.screentone);
      ctx.clearRect(0, 0, doc.width, doc.height);
      ctx.drawImage(toneCanvas, 0, 0);
    }

    // Layer mask
    if (layer.maskEnabled) {
      const mask = this.buffers.get(`mask:${layer.id}`);
      if (mask) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(mask, 0, 0);
        ctx.restore();
      }
    }

    return true;
  }

  private applyEffectsToTarget(
    targetCtx: CanvasRenderingContext2D,
    layerCanvas: HTMLCanvasElement,
    layer: Layer,
    opacity: number
  ): void {
    const fx = layer.effects;
    if (!fx) return;

    // Drop Shadow
    if (fx.dropShadow?.enabled) {
      targetCtx.save();
      targetCtx.globalAlpha = opacity * (fx.dropShadow.opacity ?? 0.45);
      targetCtx.shadowColor = fx.dropShadow.color;
      targetCtx.shadowBlur = fx.dropShadow.blur;
      targetCtx.shadowOffsetX = fx.dropShadow.offsetX;
      targetCtx.shadowOffsetY = fx.dropShadow.offsetY;
      targetCtx.drawImage(layerCanvas, 0, 0);
      targetCtx.restore();
    }

    // Outer Glow
    if (fx.outerGlow?.enabled) {
      targetCtx.save();
      targetCtx.globalAlpha = opacity * (fx.outerGlow.opacity ?? 0.7);
      targetCtx.shadowColor = fx.outerGlow.color;
      targetCtx.shadowBlur = fx.outerGlow.blur;
      targetCtx.shadowOffsetX = 0;
      targetCtx.shadowOffsetY = 0;
      targetCtx.drawImage(layerCanvas, 0, 0);
      targetCtx.restore();
    }

    // Border / Outline effect (8-way stamped solid color silhouette)
    if (fx.border?.enabled && fx.border.width > 0) {
      const bCanvas = this.buffers.getScratch('border', layerCanvas.width, layerCanvas.height);
      const bctx = bCanvas.getContext('2d');
      if (bctx) {
        bctx.clearRect(0, 0, bCanvas.width, bCanvas.height);
        const w = fx.border.width;
        const dirs = 12;
        for (let i = 0; i < dirs; i++) {
          const a = (i / dirs) * Math.PI * 2;
          bctx.drawImage(layerCanvas, Math.cos(a) * w, Math.sin(a) * w);
        }
        bctx.globalCompositeOperation = 'source-in';
        bctx.fillStyle = fx.border.color || '#ffffff';
        bctx.fillRect(0, 0, bCanvas.width, bCanvas.height);
        bctx.globalCompositeOperation = 'source-over';
        targetCtx.save();
        targetCtx.globalAlpha = opacity;
        targetCtx.drawImage(bCanvas, 0, 0);
        targetCtx.restore();
      }
    }
  }

  render(
    doc: CanvasCutDocument,
    options: { includeChecker?: boolean; frameOverride?: number; transparentBg?: boolean; showOnionSkin?: boolean } = {}
  ): HTMLCanvasElement {
    const { width, height } = doc;
    if (this.master.width !== width || this.master.height !== height) {
      this.master.width = width;
      this.master.height = height;
    }
    const ctx = this.master.getContext('2d');
    if (!ctx) return this.master;

    ctx.clearRect(0, 0, width, height);

    const isTransparent = options.transparentBg || doc.backgroundColor === 'transparent';
    if (options.includeChecker && isTransparent) {
      const pat = ctx.createPattern(this.checkerPatternCanvas, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, width, height);
      }
    } else if (!isTransparent && doc.backgroundColor) {
      ctx.fillStyle = doc.backgroundColor;
      ctx.fillRect(0, 0, width, height);
    }

    // Build lookup for folder visibility / opacity
    const folderMap = new Map<string, Layer>();
    for (const l of doc.layers) {
      if (l.type === 'folder') folderMap.set(l.id, l);
    }

    const isLayerVisible = (l: Layer): { visible: boolean; opacity: number } => {
      if (!l.visible) return { visible: false, opacity: 0 };
      let op = l.opacity;
      let pid = l.parentId;
      let guard = 0;
      while (pid && guard < 10) {
        const parent = folderMap.get(pid);
        if (!parent) break;
        if (!parent.visible) return { visible: false, opacity: 0 };
        op *= parent.opacity;
        pid = parent.parentId;
        guard++;
      }
      return { visible: true, opacity: op };
    };

    const layerScratch = this.buffers.getScratch('layerRender', width, height);
    const clipScratch = this.buffers.getScratch('clipRender', width, height);
    const frame = options.frameOverride ?? doc.animation.currentFrame;

    // Bottom-to-top render (doc.layers[0] is bottom-most)
    for (let i = 0; i < doc.layers.length; i++) {
      const layer = doc.layers[i];
      if (layer.type === 'folder') continue;
      const vis = isLayerVisible(layer);
      if (!vis.visible || vis.opacity <= 0.001) continue;

      if (layer.type === 'adjustment' && layer.adjustmentData) {
        const img = ctx.getImageData(0, 0, width, height);
        applyAdjustmentToImageData(img, layer.adjustmentData);
        // Apply opacity blend if < 1
        if (vis.opacity < 0.999) {
          const orig = this.buffers.getScratch('adjOrig', width, height);
          const octx = orig.getContext('2d');
          octx?.drawImage(this.master, 0, 0);
          ctx.putImageData(img, 0, 0);
          ctx.save();
          ctx.globalAlpha = 1 - vis.opacity;
          ctx.drawImage(orig, 0, 0);
          ctx.restore();
        } else {
          ctx.putImageData(img, 0, 0);
        }
        continue;
      }

      // Skip standalone clipping mask layers (they are rendered on top of their base layer)
      if (layer.clippingMask) continue;

      const hasBase = this.renderLayerContent(layer, doc, layerScratch, frame);
      if (!hasBase) continue;

      // Check if next layers are clipping masks attached to this base layer
      let nextIdx = i + 1;
      const hasClipped = nextIdx < doc.layers.length && doc.layers[nextIdx].clippingMask;
      if (hasClipped) {
        const clipCtx = clipScratch.getContext('2d');
        if (clipCtx) {
          clipCtx.clearRect(0, 0, width, height);
          clipCtx.drawImage(layerScratch, 0, 0);

          const singleScratch = this.buffers.getScratch('singleClip', width, height);
          const clipStep = this.buffers.getScratch('clipStep', width, height);
          while (nextIdx < doc.layers.length && doc.layers[nextIdx].clippingMask) {
            const cl = doc.layers[nextIdx];
            const cvis = isLayerVisible(cl);
            if (cvis.visible && cvis.opacity > 0.001 && this.renderLayerContent(cl, doc, singleScratch, frame)) {
              if (cl.blendMode === 'source-over') {
                clipCtx.save();
                clipCtx.globalAlpha = cvis.opacity;
                clipCtx.globalCompositeOperation = 'source-atop';
                clipCtx.drawImage(singleScratch, 0, 0);
                clipCtx.restore();
              } else {
                const stepCtx = clipStep.getContext('2d');
                if (stepCtx) {
                  stepCtx.save();
                  stepCtx.globalCompositeOperation = 'source-over';
                  stepCtx.globalAlpha = 1;
                  stepCtx.clearRect(0, 0, width, height);
                  stepCtx.drawImage(clipScratch, 0, 0);
                  if (NATIVE_BLEND_MODES.has(cl.blendMode)) {
                    stepCtx.globalAlpha = cvis.opacity;
                    stepCtx.globalCompositeOperation = cl.blendMode as GlobalCompositeOperation;
                    stepCtx.drawImage(singleScratch, 0, 0);
                  } else {
                    compositeCustomBlendMode(stepCtx, singleScratch, cl.blendMode, cvis.opacity);
                  }
                  stepCtx.globalAlpha = 1;
                  stepCtx.globalCompositeOperation = 'destination-in';
                  stepCtx.drawImage(layerScratch, 0, 0);
                  stepCtx.restore();

                  clipCtx.save();
                  clipCtx.globalCompositeOperation = 'source-over';
                  clipCtx.globalAlpha = 1;
                  clipCtx.clearRect(0, 0, width, height);
                  clipCtx.drawImage(clipStep, 0, 0);
                  clipCtx.restore();
                }
              }
            }
            nextIdx++;
          }
          // Replace layerScratch contents with combined clip result
          const lctx = layerScratch.getContext('2d');
          if (lctx) {
            lctx.clearRect(0, 0, width, height);
            lctx.drawImage(clipScratch, 0, 0);
          }
        }
      }

      this.applyEffectsToTarget(ctx, layerScratch, layer, vis.opacity);

      if (NATIVE_BLEND_MODES.has(layer.blendMode)) {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.globalAlpha = vis.opacity;
        ctx.globalCompositeOperation = layer.blendMode as GlobalCompositeOperation;
        ctx.drawImage(layerScratch, 0, 0);
        ctx.restore();
      } else {
        compositeCustomBlendMode(ctx, layerScratch, layer.blendMode, vis.opacity);
      }
    }

    // Onion skin pass for animated cel layers
    if (options.showOnionSkin && doc.animation.enabled && doc.animation.onionSkin.enabled) {
      const os = doc.animation.onionSkin;
      const tintCanvas = this.buffers.getScratch('onionTint', width, height);
      const tctx = tintCanvas.getContext('2d');
      if (tctx) {
        const drawOnion = (f: number, color: string, alpha: number) => {
          if (f < 0 || f >= doc.animation.frameCount || f === frame) return;
          for (const l of doc.layers) {
            if (!l.visible || !l.isAnimated || !isDrawableLayer(l)) continue;
            const buf = this.buffers.get(`${l.id}:${f}`);
            if (!buf) continue;
            tctx.clearRect(0, 0, width, height);
            tctx.globalCompositeOperation = 'source-over';
            tctx.drawImage(buf, 0, 0);
            tctx.globalCompositeOperation = 'source-in';
            tctx.fillStyle = color;
            tctx.fillRect(0, 0, width, height);
            tctx.globalCompositeOperation = 'source-over';
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(tintCanvas, 0, 0);
            ctx.restore();
          }
        };
        for (let k = 1; k <= os.prevFrames; k++) {
          drawOnion(frame - k, os.prevColor, os.prevOpacity / k);
        }
        for (let k = 1; k <= os.nextFrames; k++) {
          drawOnion(frame + k, os.nextColor, os.nextOpacity / k);
        }
      }
    }

    if (doc.cmykProof) {
      applyCMYKSoftProof(this.master);
    }

    return this.master;
  }

  renderReference(doc: CanvasCutDocument, frameOverride?: number): HTMLCanvasElement | null {
    const folderMap = new Map<string, Layer>();
    for (const l of doc.layers) {
      if (l.type === 'folder') folderMap.set(l.id, l);
    }
    const isLayerVisible = (l: Layer): { visible: boolean; opacity: number } => {
      if (!l.visible) return { visible: false, opacity: 0 };
      let op = l.opacity;
      let pid = l.parentId;
      let guard = 0;
      while (pid && guard < 10) {
        const parent = folderMap.get(pid);
        if (!parent) break;
        if (!parent.visible) return { visible: false, opacity: 0 };
        op *= parent.opacity;
        pid = parent.parentId;
        guard++;
      }
      return { visible: true, opacity: op };
    };

    const hasRef = doc.layers.some((l) => l.type !== 'folder' && l.isReference && isLayerVisible(l).visible);
    if (!hasRef) return null;

    const { width, height } = doc;
    const refCanvas = this.buffers.getScratch('refRender', width, height);
    const ctx = refCanvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, width, height);

    const layerScratch = this.buffers.getScratch('refLayerScratch', width, height);
    const frame = frameOverride ?? doc.animation.currentFrame;

    for (let i = 0; i < doc.layers.length; i++) {
      const layer = doc.layers[i];
      if (layer.type === 'folder' || layer.type === 'adjustment' || !layer.isReference) continue;
      const vis = isLayerVisible(layer);
      if (!vis.visible || vis.opacity <= 0.001) continue;
      if (!this.renderLayerContent(layer, doc, layerScratch, frame)) continue;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = vis.opacity;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(layerScratch, 0, 0);
      ctx.restore();
    }

    return refCanvas;
  }

  renderLayerThumb(
    layer: Layer,
    doc: CanvasCutDocument,
    frame: number,
    maxW = 32,
    maxH = 26
  ): HTMLCanvasElement | null {
    if (!isDrawableLayer(layer)) return null;
    const scratch = this.buffers.getScratch('layerThumb', doc.width, doc.height);
    const has = this.renderLayerContent(layer, doc, scratch, frame);
    if (!has) return null;
    const scale = Math.min(maxW / doc.width, maxH / doc.height);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(doc.width * scale));
    out.height = Math.max(1, Math.round(doc.height * scale));
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(scratch, 0, 0, out.width, out.height);
    return out;
  }

  renderFrameThumbnail(doc: CanvasCutDocument, frame: number, maxW = 112, maxH = 76): string {
    const scale = Math.min(maxW / doc.width, maxH / doc.height);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(doc.width * scale));
    out.height = Math.max(1, Math.round(doc.height * scale));
    const savedMaster = this.master;
    this.master = this.buffers.getScratch('thumbMaster', doc.width, doc.height);
    try {
      const rendered = this.render(doc, { frameOverride: frame, includeChecker: true, showOnionSkin: false });
      const ctx = out.getContext('2d');
      ctx?.drawImage(rendered, 0, 0, out.width, out.height);
    } finally {
      this.master = savedMaster;
    }
    return out.toDataURL('image/jpeg', 0.72);
  }
}

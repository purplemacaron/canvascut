import type { CanvasCutDocument, Layer, RulerConfig } from '../types/document';
import type { BufferManager } from './BufferManager';

export function cloneBufferMap(buffers: BufferManager): Map<string, HTMLCanvasElement> {
  const map = new Map<string, HTMLCanvasElement>();
  for (const key of buffers.keys()) {
    const src = buffers.get(key);
    if (!src) continue;
    const copy = document.createElement('canvas');
    copy.width = src.width;
    copy.height = src.height;
    copy.getContext('2d')?.drawImage(src, 0, 0);
    map.set(key, copy);
  }
  return map;
}

function restoreBufferMap(buffers: BufferManager, snapshot: Map<string, HTMLCanvasElement>, w: number, h: number): void {
  buffers.setDimensions(w, h);
  buffers.clearAll();
  for (const [key, src] of snapshot.entries()) {
    const copy = document.createElement('canvas');
    copy.width = src.width;
    copy.height = src.height;
    copy.getContext('2d')?.drawImage(src, 0, 0);
    buffers.set(key, copy);
  }
}

export interface HistoryEntry {
  id: string;
  label: string;
  timestamp: number;
  kind: 'raster' | 'doc' | 'resize';
  // For raster patch undo
  bufferKey?: string;
  rect?: { x: number; y: number; w: number; h: number };
  before?: ImageData;
  after?: ImageData;
  // For doc/metadata undo
  layersBefore?: Layer[];
  layersAfter?: Layer[];
  bgBefore?: string;
  bgAfter?: string;
  // For undoable canvas resize
  widthBefore?: number;
  heightBefore?: number;
  widthAfter?: number;
  heightAfter?: number;
  rulersBefore?: RulerConfig;
  rulersAfter?: RulerConfig;
  buffersBefore?: Map<string, HTMLCanvasElement>;
  buffersAfter?: Map<string, HTMLCanvasElement>;
}

export class HistoryManager {
  entries: HistoryEntry[] = [];
  index = -1;
  maxEntries = 50;

  clear(): void {
    this.entries = [];
    this.index = -1;
  }

  push(entry: Omit<HistoryEntry, 'id' | 'timestamp'>): void {
    // Discard redo tail
    if (this.index < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.index + 1);
    }
    this.entries.push({
      ...entry,
      id: `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    });
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    } else {
      this.index++;
    }
  }

  canUndo(): boolean {
    return this.index >= 0;
  }

  canRedo(): boolean {
    return this.index < this.entries.length - 1;
  }

  undo(doc: CanvasCutDocument, buffers: BufferManager): CanvasCutDocument | null {
    if (!this.canUndo()) return null;
    const entry = this.entries[this.index--];
    if (entry.kind === 'raster' && entry.bufferKey && entry.rect && entry.before) {
      const c = buffers.getOrCreate(entry.bufferKey, doc.width, doc.height);
      const ctx = c.getContext('2d');
      ctx?.putImageData(entry.before, entry.rect.x, entry.rect.y);
      return { ...doc, updatedAt: Date.now() };
    }
    if (entry.kind === 'doc' && entry.layersBefore) {
      return {
        ...doc,
        layers: structuredClone(entry.layersBefore),
        backgroundColor: entry.bgBefore ?? doc.backgroundColor,
        updatedAt: Date.now(),
      };
    }
    if (entry.kind === 'resize' && entry.widthBefore && entry.heightBefore && entry.buffersBefore && entry.layersBefore) {
      restoreBufferMap(buffers, entry.buffersBefore, entry.widthBefore, entry.heightBefore);
      return {
        ...doc,
        width: entry.widthBefore,
        height: entry.heightBefore,
        layers: structuredClone(entry.layersBefore),
        rulers: entry.rulersBefore ? structuredClone(entry.rulersBefore) : doc.rulers,
        updatedAt: Date.now(),
      };
    }
    return null;
  }

  redo(doc: CanvasCutDocument, buffers: BufferManager): CanvasCutDocument | null {
    if (!this.canRedo()) return null;
    const entry = this.entries[++this.index];
    if (entry.kind === 'raster' && entry.bufferKey && entry.rect && entry.after) {
      const c = buffers.getOrCreate(entry.bufferKey, doc.width, doc.height);
      const ctx = c.getContext('2d');
      ctx?.putImageData(entry.after, entry.rect.x, entry.rect.y);
      return { ...doc, updatedAt: Date.now() };
    }
    if (entry.kind === 'doc' && entry.layersAfter) {
      return {
        ...doc,
        layers: structuredClone(entry.layersAfter),
        backgroundColor: entry.bgAfter ?? doc.backgroundColor,
        updatedAt: Date.now(),
      };
    }
    if (entry.kind === 'resize' && entry.widthAfter && entry.heightAfter && entry.buffersAfter && entry.layersAfter) {
      restoreBufferMap(buffers, entry.buffersAfter, entry.widthAfter, entry.heightAfter);
      return {
        ...doc,
        width: entry.widthAfter,
        height: entry.heightAfter,
        layers: structuredClone(entry.layersAfter),
        rulers: entry.rulersAfter ? structuredClone(entry.rulersAfter) : doc.rulers,
        updatedAt: Date.now(),
      };
    }
    return null;
  }
}

export class TimelapseRecorder {
  frames: string[] = [];
  maxFrames = 240;
  private strokeCounter = 0;

  clear(): void {
    this.frames = [];
    this.strokeCounter = 0;
  }

  capture(sourceCanvas: HTMLCanvasElement, force = false): void {
    this.strokeCounter++;
    if (!force && this.strokeCounter % 2 !== 0 && this.frames.length > 0) return;
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
    const tmp = document.createElement('canvas');
    tmp.width = Math.max(1, Math.round(sourceCanvas.width * scale));
    tmp.height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const ctx = tmp.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(sourceCanvas, 0, 0, tmp.width, tmp.height);
    this.frames.push(tmp.toDataURL('image/jpeg', 0.72));
    if (this.frames.length > this.maxFrames) {
      // Thin older frames by dropping every other even frame
      this.frames = this.frames.filter((_, i) => i % 2 === 0 || i > this.frames.length - 40);
    }
  }
}

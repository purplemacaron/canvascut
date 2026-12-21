export class BufferManager {
  private buffers = new Map<string, HTMLCanvasElement>();
  private scratch = new Map<string, HTMLCanvasElement>();
  width = 1600;
  height = 1200;

  setDimensions(width: number, height: number): void {
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
    this.scratch.clear();
  }

  getBufferKey(layerId: string, isAnimated?: boolean, frame?: number, editingMask?: boolean): string {
    if (editingMask) return `mask:${layerId}`;
    if (isAnimated && typeof frame === 'number') return `${layerId}:${frame}`;
    return layerId;
  }

  getOrCreate(key: string, width = this.width, height = this.height): HTMLCanvasElement {
    let c = this.buffers.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      this.buffers.set(key, c);
      if (key.startsWith('mask:')) {
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
        }
      }
    } else if (c.width !== width || c.height !== height) {
      const next = document.createElement('canvas');
      next.width = width;
      next.height = height;
      const nctx = next.getContext('2d');
      nctx?.drawImage(c, 0, 0);
      this.buffers.set(key, next);
      c = next;
    }
    return c;
  }

  get(key: string): HTMLCanvasElement | undefined {
    return this.buffers.get(key);
  }

  has(key: string): boolean {
    return this.buffers.has(key);
  }

  set(key: string, canvas: HTMLCanvasElement): void {
    this.buffers.set(key, canvas);
  }

  delete(key: string): void {
    this.buffers.delete(key);
  }

  deleteLayerBuffers(layerId: string): void {
    for (const key of Array.from(this.buffers.keys())) {
      if (key === layerId || key.startsWith(`${layerId}:`) || key === `mask:${layerId}`) {
        this.buffers.delete(key);
      }
    }
  }

  clearAll(): void {
    this.buffers.clear();
  }

  clearKey(key: string, fillWhite = false): void {
    const c = this.getOrCreate(key);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (fillWhite) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
    }
  }

  duplicateKey(srcKey: string, dstKey: string): void {
    const src = this.buffers.get(srcKey);
    const dst = this.getOrCreate(dstKey, src?.width ?? this.width, src?.height ?? this.height);
    const ctx = dst.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, dst.width, dst.height);
    if (src) ctx.drawImage(src, 0, 0);
  }

  getScratch(name: string, width = this.width, height = this.height): HTMLCanvasElement {
    let c = this.scratch.get(name);
    if (!c) {
      c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      this.scratch.set(name, c);
    } else if (c.width !== width || c.height !== height) {
      c.width = width;
      c.height = height;
    } else {
      const ctx = c.getContext('2d');
      ctx?.clearRect(0, 0, c.width, c.height);
    }
    return c;
  }

  keys(): string[] {
    return Array.from(this.buffers.keys());
  }

  serializeAll(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [key, canvas] of this.buffers.entries()) {
      out[key] = canvas.toDataURL('image/png');
    }
    return out;
  }

  async hydrateAll(data: Record<string, string>): Promise<void> {
    this.buffers.clear();
    const entries = Object.entries(data);
    await Promise.all(
      entries.map(
        ([key, dataUrl]) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              const c = document.createElement('canvas');
              c.width = img.width || this.width;
              c.height = img.height || this.height;
              const ctx = c.getContext('2d');
              ctx?.drawImage(img, 0, 0);
              this.buffers.set(key, c);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = dataUrl;
          })
      )
    );
  }

  generateThumb(key: string, maxW = 68, maxH = 56): HTMLCanvasElement | null {
    const src = this.buffers.get(key);
    if (!src) return null;
    const scale = Math.min(maxW / src.width, maxH / src.height);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(src.width * scale));
    out.height = Math.max(1, Math.round(src.height * scale));
    const ctx = out.getContext('2d');
    ctx?.drawImage(src, 0, 0, out.width, out.height);
    return out;
  }
}

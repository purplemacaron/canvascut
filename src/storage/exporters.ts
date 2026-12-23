import { readPsd, writePsd, type BlendMode as PsdBlendMode, type Layer as PsdLayer } from 'ag-psd';
import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import type {
  BlendMode,
  CanvasCutDocument,
  Layer,
  SerializedCanvasCutFile,
} from '../types/document';
import { createDefaultAnimation, createDefaultRulers, createLayer, uid } from '../types/document';
import type { BufferManager } from '../engine/BufferManager';
import type { Compositor } from '../engine/Compositor';
import { exportDocumentToSVG } from '../engine/VectorEngine';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function safeName(name: string): string {
  return (name || 'canvascut').replace(/[\\/:*?"<>|]/g, '_').trim() || 'canvascut';
}

export function serializeDocument(
  doc: CanvasCutDocument,
  buffers: BufferManager,
  compositor: Compositor
): SerializedCanvasCutFile {
  const rendered = compositor.render(doc, { includeChecker: false });
  const scale = Math.min(1, 320 / Math.max(doc.width, doc.height));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = Math.max(1, Math.round(doc.width * scale));
  thumbCanvas.height = Math.max(1, Math.round(doc.height * scale));
  const tctx = thumbCanvas.getContext('2d');
  tctx?.drawImage(rendered, 0, 0, thumbCanvas.width, thumbCanvas.height);

  return {
    format: 'canvascut',
    version: 1,
    doc: structuredClone(doc),
    rasterData: buffers.serializeAll(),
    thumbnail: thumbCanvas.toDataURL('image/jpeg', 0.78),
  };
}

export function downloadProjectFile(payload: SerializedCanvasCutFile): void {
  const json = JSON.stringify(payload);
  const blob = new Blob([json], { type: 'application/json' });
  triggerDownload(blob, `${safeName(payload.doc.name)}.ccut`);
}

export async function parseProjectFile(file: File): Promise<SerializedCanvasCutFile> {
  const text = await file.text();
  const data = JSON.parse(text) as SerializedCanvasCutFile;
  if (!data || data.format !== 'canvascut' || !data.doc) {
    throw new Error('유효한 .ccut 프로젝트 파일이 아닙니다.');
  }
  return data;
}

export async function exportImage(
  doc: CanvasCutDocument,
  compositor: Compositor,
  format: 'png' | 'jpeg' | 'webp',
  scale = 1,
  quality = 0.92,
  transparentBg = false
): Promise<void> {
  const rendered = compositor.render(doc, {
    includeChecker: false,
    transparentBg: format !== 'jpeg' && transparentBg,
    showOnionSkin: false,
  });
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(doc.width * scale));
  out.height = Math.max(1, Math.round(doc.height * scale));
  const ctx = out.getContext('2d');
  if (!ctx) return;
  if (format === 'jpeg') {
    ctx.fillStyle = doc.backgroundColor === 'transparent' ? '#ffffff' : doc.backgroundColor;
    ctx.fillRect(0, 0, out.width, out.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(rendered, 0, 0, out.width, out.height);

  const mime = `image/${format}`;
  const ext = format === 'jpeg' ? 'jpg' : format;
  await new Promise<void>((resolve) => {
    out.toBlob(
      (blob) => {
        if (blob) triggerDownload(blob, `${safeName(doc.name)}.${ext}`);
        resolve();
      },
      mime,
      quality
    );
  });
}

export function exportSVG(doc: CanvasCutDocument, buffers: BufferManager): void {
  const svg = exportDocumentToSVG(doc, buffers);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${safeName(doc.name)}.svg`);
}

function toPsdBlendMode(mode: BlendMode): PsdBlendMode {
  const map: Partial<Record<BlendMode, PsdBlendMode>> = {
    'source-over': 'normal',
    multiply: 'multiply',
    screen: 'screen',
    overlay: 'overlay',
    darken: 'darken',
    lighten: 'lighten',
    'color-dodge': 'color dodge',
    'color-burn': 'color burn',
    'hard-light': 'hard light',
    'soft-light': 'soft light',
    difference: 'difference',
    exclusion: 'exclusion',
    hue: 'hue',
    saturation: 'saturation',
    color: 'color',
    luminosity: 'luminosity',
    'linear-burn': 'linear burn',
    'linear-light': 'linear light',
    'pin-light': 'pin light',
    subtract: 'subtract',
    divide: 'divide',
  };
  return map[mode] ?? 'normal';
}

function fromPsdBlendMode(mode?: string): BlendMode {
  const map: Record<string, BlendMode> = {
    normal: 'source-over',
    multiply: 'multiply',
    screen: 'screen',
    overlay: 'overlay',
    darken: 'darken',
    lighten: 'lighten',
    'color dodge': 'color-dodge',
    'color burn': 'color-burn',
    'hard light': 'hard-light',
    'soft light': 'soft-light',
    difference: 'difference',
    exclusion: 'exclusion',
    hue: 'hue',
    saturation: 'saturation',
    color: 'color',
    luminosity: 'luminosity',
    'linear burn': 'linear-burn',
    'linear light': 'linear-light',
    'pin light': 'pin-light',
    subtract: 'subtract',
    divide: 'divide',
  };
  return (mode && map[mode]) || 'source-over';
}

export function exportPSD(
  doc: CanvasCutDocument,
  buffers: BufferManager,
  compositor: Compositor
): void {
  const children: PsdLayer[] = [];
  for (const layer of doc.layers) {
    if (layer.type === 'folder' || layer.type === 'adjustment') continue;
    const hasCompositePayload = Boolean(
      layer.vectorObjects?.length ||
      layer.textData ||
      layer.comicPanels?.length ||
      layer.comicBubbles?.length ||
      layer.speedlineData ||
      layer.effects?.border?.enabled ||
      layer.effects?.dropShadow?.enabled ||
      layer.effects?.outerGlow?.enabled ||
      layer.effects?.screentone?.enabled ||
      layer.maskEnabled
    );
    let layerCanvas: HTMLCanvasElement;
    if (layer.type === 'raster' && !hasCompositePayload) {
      const key = buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
      const src = buffers.get(key);
      if (!src) continue;
      layerCanvas = src;
    } else {
      // Rasterize composite/mixed layer cleanly for PSD compatibility
      const singleDoc: CanvasCutDocument = {
        ...doc,
        backgroundColor: 'transparent',
        layers: [layer],
      };
      const tmpComp = document.createElement('canvas');
      tmpComp.width = doc.width;
      tmpComp.height = doc.height;
      const rendered = compositor.render(singleDoc, { transparentBg: true, includeChecker: false });
      tmpComp.getContext('2d')?.drawImage(rendered, 0, 0);
      layerCanvas = tmpComp;
    }
    children.push({
      name: layer.name,
      hidden: !layer.visible,
      opacity: layer.opacity,
      blendMode: toPsdBlendMode(layer.blendMode),
      clipping: layer.clippingMask,
      canvas: layerCanvas,
    });
  }

  const fullCanvas = compositor.render(doc, { includeChecker: false });
  const psdBuf = writePsd({
    width: doc.width,
    height: doc.height,
    canvas: fullCanvas,
    children,
  });
  const blob = new Blob([psdBuf], { type: 'application/octet-stream' });
  triggerDownload(blob, `${safeName(doc.name)}.psd`);
}

export async function importPSD(file: File, buffers: BufferManager): Promise<CanvasCutDocument> {
  const arr = await file.arrayBuffer();
  const psd = readPsd(arr);
  const w = psd.width || 1280;
  const h = psd.height || 720;
  buffers.setDimensions(w, h);
  buffers.clearAll();

  const layers: Layer[] = [];
  const srcChildren = psd.children && psd.children.length > 0 ? psd.children : psd.canvas ? [{ name: 'Background', canvas: psd.canvas }] : [];

  for (const ch of srcChildren) {
    if (!ch.canvas) continue;
    const l = createLayer('raster', ch.name || 'Layer', {
      visible: !ch.hidden,
      opacity: ch.opacity ?? 1,
      blendMode: fromPsdBlendMode(ch.blendMode),
      clippingMask: !!ch.clipping,
    });
    const dest = buffers.getOrCreate(l.id, w, h);
    const dctx = dest.getContext('2d');
    dctx?.drawImage(ch.canvas as HTMLCanvasElement, ch.left ?? 0, ch.top ?? 0);
    layers.push(l);
  }

  if (layers.length === 0) {
    layers.push(createLayer('raster', 'Layer 1'));
  }

  return {
    id: uid('doc'),
    name: file.name.replace(/\.psd$/i, '') || 'PSD Import',
    width: w,
    height: h,
    dpi: 300,
    backgroundColor: '#ffffff',
    cmykProof: false,
    layers,
    rulers: createDefaultRulers(w, h),
    animation: createDefaultAnimation(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function exportAnimatedGIF(
  doc: CanvasCutDocument,
  compositor: Compositor,
  scale = 0.5
): Promise<void> {
  const gif = GIFEncoder();
  const w = Math.max(16, Math.round(doc.width * scale));
  const h = Math.max(16, Math.round(doc.height * scale));
  const delay = Math.max(20, Math.round(1000 / Math.max(1, doc.animation.fps)));

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d');
  if (!ctx) return;

  for (let f = 0; f < doc.animation.frameCount; f++) {
    const rendered = compositor.render(doc, {
      frameOverride: f,
      includeChecker: false,
      showOnionSkin: false,
    });
    ctx.fillStyle = doc.backgroundColor === 'transparent' ? '#ffffff' : doc.backgroundColor;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(rendered, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, w, h, { palette, delay });
  }
  gif.finish();
  const bytes = gif.bytes();
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: 'image/gif' });
  triggerDownload(blob, `${safeName(doc.name)}.gif`);
}

export function exportSpriteSheet(
  doc: CanvasCutDocument,
  compositor: Compositor,
  scale = 0.5
): void {
  const count = Math.max(1, doc.animation.frameCount);
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const fw = Math.max(1, Math.round(doc.width * scale));
  const fh = Math.max(1, Math.round(doc.height * scale));

  const sheet = document.createElement('canvas');
  sheet.width = cols * fw;
  sheet.height = rows * fh;
  const ctx = sheet.getContext('2d');
  if (!ctx) return;

  for (let f = 0; f < count; f++) {
    const rendered = compositor.render(doc, {
      frameOverride: f,
      includeChecker: false,
      transparentBg: true,
      showOnionSkin: false,
    });
    const c = f % cols;
    const r = Math.floor(f / cols);
    ctx.drawImage(rendered, c * fw, r * fh, fw, fh);
  }
  sheet.toBlob((blob) => {
    if (blob) triggerDownload(blob, `${safeName(doc.name)}_spritesheet.png`);
  }, 'image/png');
}

export async function exportFramesToWebM(
  frameDataUrls: string[],
  width: number,
  height: number,
  fps: number,
  filename: string
): Promise<boolean> {
  if (frameDataUrls.length === 0 || typeof MediaRecorder === 'undefined') return false;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const stream = canvas.captureStream(fps);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType: mime });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  recorder.start();
  const delay = Math.max(30, Math.round(1000 / Math.max(1, fps)));
  for (const url of frameDataUrls) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        setTimeout(resolve, delay);
      };
      img.onerror = () => resolve();
      img.src = url;
    });
  }
  return new Promise<boolean>((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      triggerDownload(blob, `${safeName(filename)}.webm`);
      resolve(true);
    };
    recorder.stop();
  });
}

export function loadImageFileToCanvas(file: File): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      c.getContext('2d')?.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve(c);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('이미지를 불러올 수 없습니다.'));
    };
    img.src = url;
  });
}

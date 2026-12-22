import React, { useRef, useState } from 'react';
import {
  Contrast,
  FlipHorizontal,
  ImagePlus,
  Minus,
  Pipette,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { t } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';

const SIZES = [
  { label: 'S', w: 184, h: 200 },
  { label: 'M', w: 244, h: 268 },
  { label: 'L', w: 324, h: 356 },
];

export const ReferenceWindow: React.FC = () => {
  const show = useStudioStore((s) => s.showReferenceWindow);
  const imageUrl = useStudioStore((s) => s.referenceImageUrl);
  const lang = useStudioStore((s) => s.lang);
  const setShow = useStudioStore((s) => s.setShowReferenceWindow);
  const setImageUrl = useStudioStore((s) => s.setReferenceImageUrl);
  const setPrimaryColor = useStudioStore((s) => s.setPrimaryColor);
  const showToast = useStudioStore((s) => s.showToast);

  const [pos, setPos] = useState({ x: 88, y: 92 });
  const [sizeIdx, setSizeIdx] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [flipH, setFlipH] = useState(false);
  const [grayscale, setGrayscale] = useState(false);
  const [pickMode, setPickMode] = useState(false);

  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  if (!show) return null;

  const dims = SIZES[sizeIdx];

  const onHeaderDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
  };

  const onHeaderMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const nx = Math.max(8, Math.min(window.innerWidth - 140, dragRef.current.ox + (e.clientX - dragRef.current.sx)));
    const ny = Math.max(42, Math.min(window.innerHeight - 100, dragRef.current.oy + (e.clientY - dragRef.current.sy)));
    setPos({ x: nx, y: ny });
  };

  const onHeaderUp = () => {
    dragRef.current = null;
  };

  const handleLoadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setZoom(1);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePickColor = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!pickMode || !imgRef.current) return;
    const img = imgRef.current;
    const rect = img.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return;
    const sx = Math.floor((flipH ? 1 - rx : rx) * img.naturalWidth);
    const sy = Math.floor(ry * img.naturalHeight);
    if (!sampleCanvasRef.current) sampleCanvasRef.current = document.createElement('canvas');
    const c = sampleCanvasRef.current;
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(
      Math.max(0, Math.min(c.width - 1, sx)),
      Math.max(0, Math.min(c.height - 1, sy)),
      1,
      1
    ).data;
    const hex = `#${[d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    setPrimaryColor(hex);
    showToast(hex.toUpperCase());
  };

  return (
    <div
      className="ref-window"
      id="reference-window"
      style={{ left: pos.x, top: pos.y, width: dims.w }}
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadFile(f);
          e.target.value = '';
        }}
      />

      <div
        className="ref-window-head"
        onPointerDown={onHeaderDown}
        onPointerMove={onHeaderMove}
        onPointerUp={onHeaderUp}
        onPointerCancel={onHeaderUp}
      >
        <span className="ref-window-title">{t(lang, 'referenceWindow')}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <button
            className="chip"
            style={{ height: 18, padding: '0 5px', fontSize: 9.5 }}
            onClick={() => setSizeIdx((i) => (i + 1) % SIZES.length)}
            title="Size"
          >
            {dims.label}
          </button>
          <button className="icon-btn sm" onClick={() => setShow(false)} aria-label="Close reference">
            <X size={12} />
          </button>
        </div>
      </div>

      <div className="ref-window-body" style={{ height: dims.h }}>
        {!imageUrl ? (
          <button className="ref-empty-btn" onClick={() => fileRef.current?.click()}>
            <ImagePlus size={20} />
            <span>{lang === 'ko' ? '참고 이미지 열기' : 'Load reference image'}</span>
          </button>
        ) : (
          <img
            ref={imgRef}
            src={imageUrl}
            alt="Reference"
            draggable={false}
            onPointerDown={handlePickColor}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              transform: `scale(${flipH ? -zoom : zoom}, ${zoom})`,
              filter: grayscale ? 'grayscale(1)' : 'none',
              cursor: pickMode ? 'crosshair' : 'default',
            }}
          />
        )}
      </div>

      <div className="ref-window-bar">
        <button className="icon-btn sm" onClick={() => fileRef.current?.click()} title={lang === 'ko' ? '이미지 변경' : 'Change image'}>
          <ImagePlus size={13} />
        </button>
        <button className="icon-btn sm" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} title="Zoom out">
          <Minus size={12} />
        </button>
        <button className="icon-btn sm" onClick={() => setZoom(1)} title="Reset zoom">
          <RotateCcw size={11} />
        </button>
        <button className="icon-btn sm" onClick={() => setZoom((z) => Math.min(4, z + 0.25))} title="Zoom in">
          <Plus size={12} />
        </button>
        <button className={`icon-btn sm ${flipH ? 'active' : ''}`} onClick={() => setFlipH((v) => !v)} title={t(lang, 'flipH')}>
          <FlipHorizontal size={13} />
        </button>
        <button className={`icon-btn sm ${grayscale ? 'active' : ''}`} onClick={() => setGrayscale((v) => !v)} title={lang === 'ko' ? '흑백 명암 확인' : 'Grayscale'}>
          <Contrast size={13} />
        </button>
        <button className={`icon-btn sm ${pickMode ? 'active' : ''}`} onClick={() => setPickMode((v) => !v)} title={t(lang, 'toolEyedropper')}>
          <Pipette size={13} />
        </button>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { GRADIENT_MAP_PRESETS } from '../../data/colorPalettes';
import {
  applyAdjustmentToImageData,
  applyChromaticAberration,
  applyEdgeDetect,
  applyFilmNoise,
  applyGaussianBlur,
  applyHalftone,
  applyLineExtraction,
  applyMosaic,
  applyMotionBlur,
  applySharpen,
  applyVignette,
  buildCurveLUT,
  computeHistogram,
} from '../../engine/FilterEngine';
import { t } from '../../i18n/translations';
import { engine, useStudioStore } from '../../store/useStudioStore';
import { isDrawableLayer, type AdjustmentData, type AdjustmentKind, type CurvePoints } from '../../types/document';
import { NumberField } from '../NumberField';

type FilterId =
  | AdjustmentKind
  | 'blur'
  | 'sharpen'
  | 'chromatic'
  | 'line-extract'
  | 'mosaic'
  | 'halftone'
  | 'noise'
  | 'vignette'
  | 'edge-detect'
  | 'motion-blur';

const DEFAULT_CURVES = (): CurvePoints => ({
  master: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
  r: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
  g: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
  b: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
});

export const FilterModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const lang = useStudioStore((s) => s.lang);
  const doc = useStudioStore((s) => s.doc);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const close = () => useStudioStore.getState().setActiveModal(null);

  const [filterId, setFilterId] = useState<FilterId>('curves');
  const [channel, setChannel] = useState<'master' | 'r' | 'g' | 'b'>('master');
  const [curves, setCurves] = useState<CurvePoints>(DEFAULT_CURVES);
  const [hsl, setHsl] = useState({ hue: 0, saturation: 0, lightness: 0 });
  const [levels, setLevels] = useState({ black: 0, gamma: 1, white: 255, outBlack: 0, outWhite: 255 });
  const [bc, setBc] = useState({ brightness: 0, contrast: 0 });
  const [balance, setBalance] = useState({
    shadows: [0, 0, 0] as [number, number, number],
    midtones: [0, 0, 0] as [number, number, number],
    highlights: [0, 0, 0] as [number, number, number],
  });
  const [gradPresetId, setGradPresetId] = useState(GRADIENT_MAP_PRESETS[0].id);
  const [posterizeLevels, setPosterizeLevels] = useState(5);
  const [blurRadius, setBlurRadius] = useState(4);
  const [sharpenAmt, setSharpenAmt] = useState(0.6);
  const [chromaticPx, setChromaticPx] = useState(5);
  const [lineThreshold, setLineThreshold] = useState(215);
  const [mosaicBlock, setMosaicBlock] = useState(12);
  const [halftoneDot, setHalftoneDot] = useState(8);
  const [halftoneAngle, setHalftoneAngle] = useState(45);
  const [noiseAmt, setNoiseAmt] = useState(24);
  const [noiseMono, setNoiseMono] = useState(true);
  const [vignetteStrength, setVignetteStrength] = useState(0.55);
  const [vignetteSoft, setVignetteSoft] = useState(0.65);
  const [edgeStrength, setEdgeStrength] = useState(1.4);
  const [edgeInvert, setEdgeInvert] = useState(true);
  const [motionDist, setMotionDist] = useState(12);
  const [motionAngle, setMotionAngle] = useState(0);

  const curveCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragIdxRef = useRef<number | null>(null);

  const basePreview = useMemo(() => {
    if (activeModal !== 'filter') return null;
    const master = engine.compositor.render(doc, { includeChecker: false });
    const scale = Math.min(1, 360 / Math.max(doc.width, doc.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(doc.width * scale));
    c.height = Math.max(1, Math.round(doc.height * scale));
    c.getContext('2d')?.drawImage(master, 0, 0, c.width, c.height);
    return c;
  }, [activeModal, doc]);

  const histogram = useMemo(() => (basePreview ? computeHistogram(basePreview) : null), [basePreview]);

  const buildAdj = (): AdjustmentData | null => {
    if (filterId === 'curves') return { kind: 'curves', curves };
    if (filterId === 'hsl') return { kind: 'hsl', hsl };
    if (filterId === 'levels') return { kind: 'levels', levels };
    if (filterId === 'brightness-contrast') return { kind: 'brightness-contrast', brightnessContrast: bc };
    if (filterId === 'color-balance') return { kind: 'color-balance', colorBalance: balance };
    if (filterId === 'gradient-map') {
      const p = GRADIENT_MAP_PRESETS.find((g) => g.id === gradPresetId) ?? GRADIENT_MAP_PRESETS[0];
      return { kind: 'gradient-map', gradientMap: { stops: p.stops } };
    }
    if (filterId === 'posterize') return { kind: 'posterize', posterize: { levels: posterizeLevels } };
    if (filterId === 'invert') return { kind: 'invert' };
    return null;
  };

  // Render live preview
  useEffect(() => {
    if (!basePreview || !previewCanvasRef.current) return;
    const dst = previewCanvasRef.current;
    dst.width = basePreview.width;
    dst.height = basePreview.height;
    const ctx = dst.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(basePreview, 0, 0);

    const adj = buildAdj();
    if (adj) {
      const img = ctx.getImageData(0, 0, dst.width, dst.height);
      applyAdjustmentToImageData(img, adj);
      ctx.putImageData(img, 0, 0);
    } else if (filterId === 'blur') {
      applyGaussianBlur(dst, blurRadius);
    } else if (filterId === 'sharpen') {
      applySharpen(dst, sharpenAmt);
    } else if (filterId === 'chromatic') {
      applyChromaticAberration(dst, chromaticPx);
    } else if (filterId === 'line-extract') {
      applyLineExtraction(dst, lineThreshold);
    } else if (filterId === 'mosaic') {
      applyMosaic(dst, mosaicBlock);
    } else if (filterId === 'halftone') {
      applyHalftone(dst, halftoneDot, halftoneAngle);
    } else if (filterId === 'noise') {
      applyFilmNoise(dst, noiseAmt, noiseMono);
    } else if (filterId === 'vignette') {
      applyVignette(dst, vignetteStrength, vignetteSoft);
    } else if (filterId === 'edge-detect') {
      applyEdgeDetect(dst, edgeStrength, edgeInvert);
    } else if (filterId === 'motion-blur') {
      applyMotionBlur(dst, motionDist, motionAngle);
    }
  }, [
    basePreview,
    filterId,
    curves,
    hsl,
    levels,
    bc,
    balance,
    gradPresetId,
    posterizeLevels,
    blurRadius,
    sharpenAmt,
    chromaticPx,
    lineThreshold,
    mosaicBlock,
    halftoneDot,
    halftoneAngle,
    noiseAmt,
    noiseMono,
    vignetteStrength,
    vignetteSoft,
    edgeStrength,
    edgeInvert,
    motionDist,
    motionAngle,
  ]);

  // Draw Tone Curve UI + live histogram
  useEffect(() => {
    if (filterId !== 'curves' || !curveCanvasRef.current) return;
    const c = curveCanvasRef.current;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const W = 256;
    const H = 256;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#14171c';
    ctx.fillRect(0, 0, W, H);

    // 4x4 grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((W * i) / 4, 0);
      ctx.lineTo((W * i) / 4, H);
      ctx.moveTo(0, (H * i) / 4);
      ctx.lineTo(W, (H * i) / 4);
      ctx.stroke();
    }

    // Histogram backdrop
    if (histogram) {
      const hist = histogram[channel === 'master' ? 'l' : channel];
      let maxVal = 1;
      for (let i = 0; i < 256; i++) if (hist[i] > maxVal) maxVal = hist[i];
      ctx.fillStyle =
        channel === 'r'
          ? 'rgba(239,68,68,0.28)'
          : channel === 'g'
            ? 'rgba(34,197,94,0.28)'
            : channel === 'b'
              ? 'rgba(59,130,246,0.28)'
              : 'rgba(232,236,242,0.18)';
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let i = 0; i < 256; i++) {
        ctx.lineTo(i, H - (hist[i] / maxVal) * (H * 0.85));
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    }

    // Diagonal baseline
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(W, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active spline
    const pts = curves[channel];
    const lut = buildCurveLUT(pts);
    ctx.strokeStyle =
      channel === 'r' ? '#ef4444' : channel === 'g' ? '#22c55e' : channel === 'b' ? '#3b82f6' : '#e8ecf2';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let x = 0; x < 256; x++) {
      const y = H - lut[x];
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Control points
    pts.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x * W, (1 - p.y) * H, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.strokeStyle = '#2f80ed';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }, [filterId, curves, channel, histogram]);

  const onCurvePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    const pts = [...curves[channel]];
    const hitIdx = pts.findIndex((p) => Math.hypot(p.x - px, p.y - py) < 0.06);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (hitIdx >= 0) {
      dragIdxRef.current = hitIdx;
    } else {
      pts.push({ x: px, y: py });
      pts.sort((a, b) => a.x - b.x);
      dragIdxRef.current = pts.findIndex((p) => p.x === px && p.y === py);
      setCurves({ ...curves, [channel]: pts });
    }
  };

  const onCurvePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragIdxRef.current === null || e.buttons !== 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    const idx = dragIdxRef.current;
    const pts = [...curves[channel]];
    const nx = idx === 0 ? 0 : idx === pts.length - 1 ? 1 : px;
    pts[idx] = { x: nx, y: py };
    setCurves({ ...curves, [channel]: pts });
  };

  const onCurveDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = 1 - (e.clientY - rect.top) / rect.height;
    const pts = [...curves[channel]];
    const hitIdx = pts.findIndex((p, i) => i > 0 && i < pts.length - 1 && Math.hypot(p.x - px, p.y - py) < 0.06);
    if (hitIdx > 0) {
      pts.splice(hitIdx, 1);
      setCurves({ ...curves, [channel]: pts });
    }
  };

  const applyToActiveLayer = () => {
    const st = useStudioStore.getState();
    const layer = st.doc.layers.find((l) => l.id === activeLayerId && isDrawableLayer(l));
    if (!layer) {
      const adj = buildAdj();
      if (adj) st.addAdjustmentLayer(adj, `보정: ${filterId}`);
      close();
      return;
    }
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, st.doc.animation.currentFrame, false);
    const canvas = engine.buffers.getOrCreate(key, st.doc.width, st.doc.height);
    const ctx = canvas.getContext('2d')!;
    const before = ctx.getImageData(0, 0, canvas.width, canvas.height);

    const adj = buildAdj();
    if (adj) {
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      applyAdjustmentToImageData(img, adj);
      ctx.putImageData(img, 0, 0);
    } else if (filterId === 'blur') applyGaussianBlur(canvas, blurRadius);
    else if (filterId === 'sharpen') applySharpen(canvas, sharpenAmt);
    else if (filterId === 'chromatic') applyChromaticAberration(canvas, chromaticPx);
    else if (filterId === 'line-extract') applyLineExtraction(canvas, lineThreshold);
    else if (filterId === 'mosaic') applyMosaic(canvas, mosaicBlock);
    else if (filterId === 'halftone') applyHalftone(canvas, halftoneDot, halftoneAngle);
    else if (filterId === 'noise') applyFilmNoise(canvas, noiseAmt, noiseMono);
    else if (filterId === 'vignette') applyVignette(canvas, vignetteStrength, vignetteSoft);
    else if (filterId === 'edge-detect') applyEdgeDetect(canvas, edgeStrength, edgeInvert);
    else if (filterId === 'motion-blur') applyMotionBlur(canvas, motionDist, motionAngle);

    const after = ctx.getImageData(0, 0, canvas.width, canvas.height);
    st.pushRasterHistory(`필터: ${filterId}`, key, { x: 0, y: 0, w: canvas.width, h: canvas.height }, before, after);
    st.bumpRender();
    close();
  };

  const addAsAdjLayer = () => {
    const adj = buildAdj();
    if (!adj) return;
    useStudioStore.getState().addAdjustmentLayer(adj, `보정: ${filterId}`);
    close();
  };

  if (activeModal !== 'filter') return null;

  const navItems: { id: FilterId; labelKey?: string; labelKo?: string; labelEn?: string }[] = [
    { id: 'curves', labelKey: 'filterCurves' },
    { id: 'hsl', labelKey: 'filterHsl' },
    { id: 'levels', labelKey: 'filterLevels' },
    { id: 'brightness-contrast', labelKey: 'filterBc' },
    { id: 'color-balance', labelKey: 'filterBalance' },
    { id: 'gradient-map', labelKey: 'filterGradMap' },
    { id: 'posterize', labelKey: 'filterPosterize' },
    { id: 'invert', labelKey: 'filterInvert' },
    { id: 'blur', labelKey: 'filterBlur' },
    { id: 'sharpen', labelKey: 'filterSharpen' },
    { id: 'chromatic', labelKey: 'filterChromatic' },
    { id: 'line-extract', labelKey: 'filterLineExtract' },
    { id: 'mosaic', labelKo: '모자이크 (픽셀)', labelEn: 'Mosaic' },
    { id: 'halftone', labelKo: '망점 (하프톤)', labelEn: 'Halftone' },
    { id: 'noise', labelKo: '필름 노이즈', labelEn: 'Film Noise' },
    { id: 'vignette', labelKo: '비네트', labelEn: 'Vignette' },
    { id: 'edge-detect', labelKo: '윤곽선 추출 (Sobel)', labelEn: 'Edge Detect' },
    { id: 'motion-blur', labelKo: '모션 블러', labelEn: 'Motion Blur' },
  ];

  const isAdjSupported = buildAdj() !== null;

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal-card" id="filter-modal" style={{ width: 'min(840px, calc(100vw - 24px))' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t(lang, 'filters')}</h2>
          <button className="icon-btn sm" onClick={close}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div className="filter-layout">
            <nav className="filter-nav">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  id={`filter-nav-${item.id}`}
                  className={`filter-nav-btn ${filterId === item.id ? 'active' : ''}`}
                  onClick={() => setFilterId(item.id)}
                >
                  {item.labelKey ? t(lang, item.labelKey) : lang === 'ko' ? item.labelKo : item.labelEn}
                </button>
              ))}
            </nav>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 270px', gap: 18, alignItems: 'start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>미리보기</div>
                <canvas
                  ref={previewCanvasRef}
                  style={{ width: '100%', maxHeight: 310, objectFit: 'contain', borderRadius: 4, background: 'var(--bg-input)' }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {filterId === 'curves' && (
                  <>
                    <div className="segmented">
                      {(['master', 'r', 'g', 'b'] as const).map((ch) => (
                        <button
                          key={ch}
                          className={`seg-btn ${channel === ch ? 'active' : ''}`}
                          onClick={() => setChannel(ch)}
                        >
                          {ch === 'master' ? 'RGB' : ch.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    <div className="curve-canvas-box">
                      <canvas
                        ref={curveCanvasRef}
                        width={256}
                        height={256}
                        style={{ display: 'block', cursor: 'crosshair' }}
                        onPointerDown={onCurvePointerDown}
                        onPointerMove={onCurvePointerMove}
                        onPointerUp={() => { dragIdxRef.current = null; }}
                        onDoubleClick={onCurveDoubleClick}
                      />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>클릭: 포인트 추가 · 더블클릭: 삭제</span>
                      <button className="btn sm" onClick={() => setCurves(DEFAULT_CURVES())}>초기화</button>
                    </div>
                  </>
                )}

                {filterId === 'hsl' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>색조</span><NumberField value={hsl.hue} min={-180} max={180} suffix="°" compact width={52} onChange={(v) => setHsl({ ...hsl, hue: v })} /></div>
                      <input type="range" className="slider" min={-180} max={180} value={hsl.hue} onChange={(e) => setHsl({ ...hsl, hue: Number(e.target.value) })} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>채도</span><NumberField value={hsl.saturation} min={-100} max={100} suffix="%" compact width={52} onChange={(v) => setHsl({ ...hsl, saturation: v })} /></div>
                      <input type="range" className="slider" min={-100} max={100} value={hsl.saturation} onChange={(e) => setHsl({ ...hsl, saturation: Number(e.target.value) })} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>명도</span><NumberField value={hsl.lightness} min={-100} max={100} suffix="%" compact width={52} onChange={(v) => setHsl({ ...hsl, lightness: v })} /></div>
                      <input type="range" className="slider" min={-100} max={100} value={hsl.lightness} onChange={(e) => setHsl({ ...hsl, lightness: Number(e.target.value) })} />
                    </div>
                  </>
                )}

                {filterId === 'levels' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>블랙 포인트</span><NumberField value={levels.black} min={0} max={240} compact width={46} onChange={(v) => setLevels({ ...levels, black: v })} /></div>
                      <input type="range" className="slider" min={0} max={240} value={levels.black} onChange={(e) => setLevels({ ...levels, black: Number(e.target.value) })} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>감마 (Mid)</span><NumberField value={levels.gamma} min={0.2} max={3} step={0.05} precision={2} compact width={50} onChange={(v) => setLevels({ ...levels, gamma: v })} /></div>
                      <input type="range" className="slider" min={0.2} max={3} step={0.05} value={levels.gamma} onChange={(e) => setLevels({ ...levels, gamma: Number(e.target.value) })} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>화이트 포인트</span><NumberField value={levels.white} min={15} max={255} compact width={46} onChange={(v) => setLevels({ ...levels, white: v })} /></div>
                      <input type="range" className="slider" min={15} max={255} value={levels.white} onChange={(e) => setLevels({ ...levels, white: Number(e.target.value) })} />
                    </div>
                  </>
                )}

                {filterId === 'brightness-contrast' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>밝기</span><NumberField value={bc.brightness} min={-100} max={100} compact width={48} onChange={(v) => setBc({ ...bc, brightness: v })} /></div>
                      <input type="range" className="slider" min={-100} max={100} value={bc.brightness} onChange={(e) => setBc({ ...bc, brightness: Number(e.target.value) })} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>대비</span><NumberField value={bc.contrast} min={-100} max={100} compact width={48} onChange={(v) => setBc({ ...bc, contrast: v })} /></div>
                      <input type="range" className="slider" min={-100} max={100} value={bc.contrast} onChange={(e) => setBc({ ...bc, contrast: Number(e.target.value) })} />
                    </div>
                  </>
                )}

                {filterId === 'color-balance' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>중간톤 R</span><NumberField value={balance.midtones[0]} min={-80} max={80} compact width={46} onChange={(v) => setBalance({ ...balance, midtones: [v, balance.midtones[1], balance.midtones[2]] })} /></div>
                      <input type="range" className="slider" min={-80} max={80} value={balance.midtones[0]} onChange={(e) => setBalance({ ...balance, midtones: [Number(e.target.value), balance.midtones[1], balance.midtones[2]] })} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>중간톤 G</span><NumberField value={balance.midtones[1]} min={-80} max={80} compact width={46} onChange={(v) => setBalance({ ...balance, midtones: [balance.midtones[0], v, balance.midtones[2]] })} /></div>
                      <input type="range" className="slider" min={-80} max={80} value={balance.midtones[1]} onChange={(e) => setBalance({ ...balance, midtones: [balance.midtones[0], Number(e.target.value), balance.midtones[2]] })} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>중간톤 B</span><NumberField value={balance.midtones[2]} min={-80} max={80} compact width={46} onChange={(v) => setBalance({ ...balance, midtones: [balance.midtones[0], balance.midtones[1], v] })} /></div>
                      <input type="range" className="slider" min={-80} max={80} value={balance.midtones[2]} onChange={(e) => setBalance({ ...balance, midtones: [balance.midtones[0], balance.midtones[1], Number(e.target.value)] })} />
                    </div>
                  </>
                )}

                {filterId === 'gradient-map' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {GRADIENT_MAP_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        className={`preset-card ${gradPresetId === p.id ? 'active' : ''}`}
                        onClick={() => setGradPresetId(p.id)}
                      >
                        <span style={{ fontSize: 12, fontWeight: 600 }}>{lang === 'ko' ? p.nameKo : p.nameEn}</span>
                        <div
                          style={{
                            height: 12,
                            borderRadius: 4,
                            background: `linear-gradient(90deg, ${p.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ')})`,
                          }}
                        />
                      </button>
                    ))}
                  </div>
                )}

                {filterId === 'posterize' && (
                  <div className="slider-row">
                    <div className="slider-row-head"><span>단계 수</span><NumberField value={posterizeLevels} min={2} max={16} compact width={44} onChange={setPosterizeLevels} /></div>
                    <input type="range" className="slider" min={2} max={16} value={posterizeLevels} onChange={(e) => setPosterizeLevels(Number(e.target.value))} />
                  </div>
                )}

                {filterId === 'blur' && (
                  <div className="slider-row">
                    <div className="slider-row-head"><span>블러 반경</span><NumberField id="input-filter-blur" value={blurRadius} min={1} max={32} suffix="px" compact width={50} onChange={setBlurRadius} /></div>
                    <input type="range" className="slider" min={1} max={32} value={blurRadius} onChange={(e) => setBlurRadius(Number(e.target.value))} />
                  </div>
                )}

                {filterId === 'sharpen' && (
                  <div className="slider-row">
                    <div className="slider-row-head"><span>강도</span><NumberField value={sharpenAmt} min={0.1} max={2.5} step={0.1} precision={2} compact width={50} onChange={setSharpenAmt} /></div>
                    <input type="range" className="slider" min={0.1} max={2.5} step={0.1} value={sharpenAmt} onChange={(e) => setSharpenAmt(Number(e.target.value))} />
                  </div>
                )}

                {filterId === 'chromatic' && (
                  <div className="slider-row">
                    <div className="slider-row-head"><span>RGB 오프셋</span><NumberField value={chromaticPx} min={1} max={24} suffix="px" compact width={50} onChange={setChromaticPx} /></div>
                    <input type="range" className="slider" min={1} max={24} value={chromaticPx} onChange={(e) => setChromaticPx(Number(e.target.value))} />
                  </div>
                )}

                {filterId === 'line-extract' && (
                  <div className="slider-row">
                    <div className="slider-row-head"><span>휘도 임계값</span><NumberField value={lineThreshold} min={60} max={255} compact width={46} onChange={setLineThreshold} /></div>
                    <input type="range" className="slider" min={60} max={255} value={lineThreshold} onChange={(e) => setLineThreshold(Number(e.target.value))} />
                  </div>
                )}

                {filterId === 'mosaic' && (
                  <div className="slider-row">
                    <div className="slider-row-head"><span>블록 크기</span><NumberField id="input-filter-mosaic" value={mosaicBlock} min={2} max={80} suffix="px" compact width={50} onChange={setMosaicBlock} /></div>
                    <input type="range" className="slider" min={2} max={80} value={mosaicBlock} onChange={(e) => setMosaicBlock(Number(e.target.value))} />
                  </div>
                )}

                {filterId === 'halftone' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>망점 크기</span><NumberField id="input-filter-halftone-dot" value={halftoneDot} min={3} max={32} suffix="px" compact width={50} onChange={setHalftoneDot} /></div>
                      <input type="range" className="slider" min={3} max={32} value={halftoneDot} onChange={(e) => setHalftoneDot(Number(e.target.value))} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>각도</span><NumberField value={halftoneAngle} min={0} max={180} suffix="°" compact width={50} onChange={setHalftoneAngle} /></div>
                      <input type="range" className="slider" min={0} max={180} value={halftoneAngle} onChange={(e) => setHalftoneAngle(Number(e.target.value))} />
                    </div>
                  </>
                )}

                {filterId === 'noise' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>강도</span><NumberField id="input-filter-noise" value={noiseAmt} min={1} max={100} compact width={46} onChange={setNoiseAmt} /></div>
                      <input type="range" className="slider" min={1} max={100} value={noiseAmt} onChange={(e) => setNoiseAmt(Number(e.target.value))} />
                    </div>
                    <div className="toggle-row">
                      <span>흑백 그레인</span>
                      <input type="checkbox" checked={noiseMono} onChange={(e) => setNoiseMono(e.target.checked)} />
                    </div>
                  </>
                )}

                {filterId === 'vignette' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>어둡기</span><NumberField value={Math.round(vignetteStrength * 100)} min={5} max={100} suffix="%" compact width={50} onChange={(v) => setVignetteStrength(v / 100)} /></div>
                      <input type="range" className="slider" min={0.05} max={1} step={0.05} value={vignetteStrength} onChange={(e) => setVignetteStrength(Number(e.target.value))} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>부드러움</span><NumberField value={Math.round(vignetteSoft * 100)} min={10} max={100} suffix="%" compact width={50} onChange={(v) => setVignetteSoft(v / 100)} /></div>
                      <input type="range" className="slider" min={0.1} max={1} step={0.05} value={vignetteSoft} onChange={(e) => setVignetteSoft(Number(e.target.value))} />
                    </div>
                  </>
                )}

                {filterId === 'edge-detect' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>선 강도</span><NumberField value={edgeStrength} min={0.4} max={4} step={0.1} precision={1} compact width={48} onChange={setEdgeStrength} /></div>
                      <input type="range" className="slider" min={0.4} max={4} step={0.1} value={edgeStrength} onChange={(e) => setEdgeStrength(Number(e.target.value))} />
                    </div>
                    <div className="toggle-row">
                      <span>흰 배경 검정선</span>
                      <input type="checkbox" checked={edgeInvert} onChange={(e) => setEdgeInvert(e.target.checked)} />
                    </div>
                  </>
                )}

                {filterId === 'motion-blur' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>거리</span><NumberField id="input-filter-motion" value={motionDist} min={2} max={60} suffix="px" compact width={50} onChange={setMotionDist} /></div>
                      <input type="range" className="slider" min={2} max={60} value={motionDist} onChange={(e) => setMotionDist(Number(e.target.value))} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-row-head"><span>방향 각도</span><NumberField value={motionAngle} min={-180} max={180} suffix="°" compact width={52} onChange={setMotionAngle} /></div>
                      <input type="range" className="slider" min={-180} max={180} value={motionAngle} onChange={(e) => setMotionAngle(Number(e.target.value))} />
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="modal-footer">
          {!isAdjSupported && !doc.layers.some((l) => l.id === activeLayerId && isDrawableLayer(l)) && (
            <span style={{ marginRight: 'auto', fontSize: 11, color: 'var(--text-muted)' }}>
              {lang === 'ko' ? '작업 가능한 레이어를 선택하세요' : 'Select a drawable layer'}
            </span>
          )}
          <button className="btn" onClick={close}>{t(lang, 'cancel')}</button>
          {isAdjSupported && (
            <button className="btn" onClick={addAsAdjLayer}>{t(lang, 'addAsAdjLayer')}</button>
          )}
          <button
            className="btn primary"
            disabled={!isAdjSupported && !doc.layers.some((l) => l.id === activeLayerId && isDrawableLayer(l))}
            onClick={applyToActiveLayer}
          >
            {t(lang, 'applyFilter')}
          </button>
        </div>
      </div>
    </div>
  );
};

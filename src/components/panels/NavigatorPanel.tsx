import React, { useEffect, useRef } from 'react';
import { FlipHorizontal, FlipVertical, RotateCcw } from 'lucide-react';
import { t } from '../../i18n/translations';
import { engine, useStudioStore } from '../../store/useStudioStore';
import { NumberField } from '../NumberField';

export const NavigatorPanel: React.FC = () => {
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const viewport = useStudioStore((s) => s.viewport);
  const renderVersion = useStudioStore((s) => s.renderVersion);
  const historyVersion = useStudioStore((s) => s.historyVersion);

  const canvasSmoothing = useStudioStore((s) => s.canvasSmoothing);
  const showReferenceWindow = useStudioStore((s) => s.showReferenceWindow);
  const stylusOnly = useStudioStore((s) => s.stylusOnly);

  const setViewport = useStudioStore((s) => s.setViewport);
  const requestFitView = useStudioStore((s) => s.requestFitView);
  const toggleCMYKProof = useStudioStore((s) => s.toggleCMYKProof);
  const setCanvasSmoothing = useStudioStore((s) => s.setCanvasSmoothing);
  const setShowReferenceWindow = useStudioStore((s) => s.setShowReferenceWindow);
  const setStylusOnly = useStudioStore((s) => s.setStylusOnly);
  const jumpToHistoryIndex = useStudioStore((s) => s.jumpToHistoryIndex);

  const ref = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const scale = Math.min(248 / doc.width, 132 / doc.height);
    el.width = Math.max(1, Math.round(doc.width * scale));
    el.height = Math.max(1, Math.round(doc.height * scale));
    const rendered = engine.compositor.render(doc, { includeChecker: true });
    const ctx = el.getContext('2d');
    ctx?.drawImage(rendered, 0, 0, el.width, el.height);
  }, [doc, renderVersion]);

  const panToThumbnailEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const cx = rx * doc.width;
    const cy = ry * doc.height;
    setViewport({
      panX: (doc.width / 2 - cx) * viewport.zoom,
      panY: (doc.height / 2 - cy) * viewport.zoom,
    });
  };

  void historyVersion;
  const entries = engine.history.entries;
  const curIdx = engine.history.index;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg-input)',
          borderRadius: 4,
          border: 'none',
          padding: 6,
          minHeight: 112,
        }}
      >
        <canvas
          ref={ref}
          title={lang === 'ko' ? '클릭·드래그로 화면 이동' : 'Click or drag to pan'}
          style={{ maxWidth: '100%', maxHeight: 128, borderRadius: 2, boxShadow: 'var(--shadow-sm)', cursor: 'crosshair', touchAction: 'none' }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            draggingRef.current = true;
            panToThumbnailEvent(e);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) panToThumbnailEvent(e);
          }}
          onPointerUp={() => { draggingRef.current = false; }}
          onPointerCancel={() => { draggingRef.current = false; }}
        />
      </div>

      <div className="slider-row">
        <div className="slider-row-head">
          <span>확대/축소</span>
          <NumberField id="input-nav-zoom" value={Math.round(viewport.zoom * 100)} min={10} max={800} suffix="%" compact width={56} onChange={(v) => setViewport({ zoom: v / 100 })} />
        </div>
        <input
          type="range"
          className="slider"
          min={0.1}
          max={4}
          step={0.05}
          value={Math.min(4, viewport.zoom)}
          onChange={(e) => setViewport({ zoom: Number(e.target.value) })}
        />
      </div>

      <div className="slider-row">
        <div className="slider-row-head">
          <span>캔버스 회전</span>
          <NumberField id="input-nav-rotation" value={Math.round(viewport.rotation)} min={-180} max={180} suffix="°" compact width={56} onChange={(v) => setViewport({ rotation: v })} />
        </div>
        <input
          type="range"
          className="slider"
          min={-180}
          max={180}
          step={1}
          value={viewport.rotation}
          onChange={(e) => setViewport({ rotation: Number(e.target.value) })}
        />
      </div>

      <div className="prop-grid-3">
        <button className={`btn sm ${viewport.flipH ? 'active' : ''}`} onClick={() => setViewport({ flipH: !viewport.flipH })}>
          <FlipHorizontal size={12} />좌우
        </button>
        <button className={`btn sm ${viewport.flipV ? 'active' : ''}`} onClick={() => setViewport({ flipV: !viewport.flipV })}>
          <FlipVertical size={12} />상하
        </button>
        <button className="btn sm" onClick={requestFitView}>
          <RotateCcw size={12} />맞춤
        </button>
      </div>

      <div className="slider-row">
        <div className="slider-row-head"><span>{t(lang, 'displayAA')}</span></div>
        <div className="prop-grid-3">
          {(['auto', 'smooth', 'crisp'] as const).map((mode) => (
            <button
              key={mode}
              className={`chip ${canvasSmoothing === mode ? 'active' : ''}`}
              onClick={() => setCanvasSmoothing(mode)}
            >
              {mode === 'auto' ? t(lang, 'smoothAuto') : mode === 'smooth' ? t(lang, 'smoothOn') : t(lang, 'smoothOff')}
            </button>
          ))}
        </div>
      </div>

      <div className="toggle-row">
        <span>{t(lang, 'referenceWindow')}</span>
        <input type="checkbox" checked={showReferenceWindow} onChange={() => setShowReferenceWindow(!showReferenceWindow)} />
      </div>

      <div className="toggle-row">
        <span>{t(lang, 'stylusOnly')}</span>
        <input type="checkbox" checked={stylusOnly} onChange={() => setStylusOnly(!stylusOnly)} />
      </div>

      <div className="toggle-row">
        <span>{t(lang, 'cmykProof')}</span>
        <input type="checkbox" checked={doc.cmykProof} onChange={toggleCMYKProof} />
      </div>

      <div className="divider-h" />

      <div className="panel-section">
        <div className="panel-title">
          <span>{t(lang, 'history')}</span>
          <span className="mono">{curIdx + 1}/{entries.length}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 180, overflowY: 'auto' }}>
          {entries.length === 0 ? (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '6px 0' }}>기록 없음</div>
          ) : (
            entries.map((entry, idx) => (
              <button
                key={entry.id}
                onClick={() => jumpToHistoryIndex(idx)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '5px 8px',
                  borderRadius: 4,
                  fontSize: 11,
                  border: 'none',
                  cursor: 'pointer',
                  background: idx === curIdx ? 'var(--accent-soft)' : 'var(--bg-panel)',
                  color: idx === curIdx ? 'var(--accent)' : idx > curIdx ? 'var(--text-muted)' : 'var(--text-primary)',
                }}
              >
                {entry.label}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

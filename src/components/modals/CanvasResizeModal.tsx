import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Lock, Maximize2, Unlock, X } from 'lucide-react';
import { CANVAS_PRESETS } from '../../data/canvasPresets';
import type { Anchor9 } from '../../engine/TransformEngine';
import { t } from '../../i18n/translations';
import { useStudioStore } from '../../store/useStudioStore';

const ANCHORS: Anchor9[] = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];

export const CanvasResizeModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const resizeCanvas = useStudioStore((s) => s.resizeCanvas);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const setResizingCanvasFrame = useStudioStore((s) => s.setResizingCanvasFrame);

  const [w, setW] = useState(doc.width);
  const [h, setH] = useState(doc.height);
  const [lockRatio, setLockRatio] = useState(false);
  const [mode, setMode] = useState<'scale' | 'crop'>('scale');
  const [anchor, setAnchor] = useState<Anchor9>('mc');

  useEffect(() => {
    if (activeModal === 'resize') {
      setW(doc.width);
      setH(doc.height);
    }
  }, [activeModal, doc.width, doc.height]);

  if (activeModal !== 'resize') return null;

  const ratio = doc.height > 0 ? doc.width / doc.height : 1;

  const handleWidthChange = (next: number) => {
    const clamped = Math.max(1, Math.min(6000, Math.round(next || 0)));
    setW(clamped);
    if (lockRatio && ratio > 0) {
      setH(Math.max(64, Math.min(6000, Math.round(clamped / ratio))));
    }
  };

  const handleHeightChange = (next: number) => {
    const clamped = Math.max(1, Math.min(6000, Math.round(next || 0)));
    setH(clamped);
    if (lockRatio && ratio > 0) {
      setW(Math.max(64, Math.min(6000, Math.round(clamped * ratio))));
    }
  };

  const handleSwap = () => {
    setW(h);
    setH(w);
  };

  const handleApply = () => {
    resizeCanvas(Math.max(64, w), Math.max(64, h), mode, anchor);
  };

  const featuredPresets = CANVAS_PRESETS.filter((p) =>
    ['insta-square', 'reels-story', 'youtube-thumb', 'presentation-fhd', 'webtoon-strip', 'manga-b4', 'a4-print', 'illustration-hd'].includes(p.id)
  );

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setActiveModal(null)}>
      <div className="modal-card" id="canvas-resize-modal" style={{ width: 540 }}>
        <div className="modal-header">
          <h2>{t(lang, 'canvasResizeTitle')}</h2>
          <button className="icon-btn sm" onClick={() => setActiveModal(null)} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Dimensions Row */}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
            <label className="prop-field" style={{ flex: 1 }}>
              <span>{lang === 'ko' ? '너비 (W · px)' : 'Width (px)'}</span>
              <input
                id="input-resize-w"
                type="number"
                className="input mono"
                style={{ height: 30, fontSize: 13 }}
                min={64}
                max={6000}
                value={w}
                onChange={(e) => handleWidthChange(Number(e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && handleApply()}
              />
            </label>

            <button
              className={`icon-btn ${lockRatio ? 'active' : ''}`}
              style={{ height: 30, width: 30, background: lockRatio ? 'var(--accent-soft)' : 'var(--bg-input)' }}
              title={t(lang, 'lockAspect')}
              onClick={() => setLockRatio((v) => !v)}
            >
              {lockRatio ? <Lock size={14} /> : <Unlock size={14} />}
            </button>

            <label className="prop-field" style={{ flex: 1 }}>
              <span>{lang === 'ko' ? '높이 (H · px)' : 'Height (px)'}</span>
              <input
                id="input-resize-h"
                type="number"
                className="input mono"
                style={{ height: 30, fontSize: 13 }}
                min={64}
                max={6000}
                value={h}
                onChange={(e) => handleHeightChange(Number(e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && handleApply()}
              />
            </label>

            <button
              className="btn"
              style={{ height: 30 }}
              title={t(lang, 'swapWH')}
              onClick={handleSwap}
            >
              <ArrowLeftRight size={13} />
              <span>{lang === 'ko' ? '전환' : 'Swap'}</span>
            </button>
          </div>

          {/* Mode Toggle + Anchor */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div className="segmented">
              <button
                className={`seg-btn ${mode === 'scale' ? 'active' : ''}`}
                onClick={() => setMode('scale')}
              >
                {t(lang, 'resizeModeScale')}
              </button>
              <button
                className={`seg-btn ${mode === 'crop' ? 'active' : ''}`}
                onClick={() => setMode('crop')}
              >
                {t(lang, 'resizeModeCrop')}
              </button>
            </div>

            {mode === 'crop' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{lang === 'ko' ? '기준점' : 'Anchor'}</span>
                <div className="resize-anchor-grid">
                  {ANCHORS.map((a) => (
                    <button
                      key={a}
                      className={`resize-anchor-btn ${anchor === a ? 'active' : ''}`}
                      onClick={() => setAnchor(a)}
                      title={a.toUpperCase()}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Canva-style Preset Grid */}
          <div className="panel-section">
            <div className="panel-title">{lang === 'ko' ? '자주 쓰는 크기 프리셋' : 'Presets'}</div>
            <div className="preset-pill-grid">
              {featuredPresets.map((p) => {
                const active = w === p.width && h === p.height;
                return (
                  <button
                    key={p.id}
                    id={`btn-resize-preset-${p.id}`}
                    className={`preset-card ${active ? 'active' : ''}`}
                    onClick={() => {
                      setW(p.width);
                      setH(p.height);
                      setLockRatio(false);
                    }}
                  >
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: active ? 'var(--accent)' : 'var(--text-primary)' }}>
                      {lang === 'ko' ? p.nameKo : p.nameEn}
                    </span>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      {p.width} × {p.height} px
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            id="btn-start-canvas-drag"
            className="btn ghost"
            onClick={() => {
              setActiveModal(null);
              setActiveTool('vector-select');
              setResizingCanvasFrame(true);
            }}
          >
            <Maximize2 size={13} />
            {t(lang, 'dragCanvasBorder')}
          </button>

          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn" onClick={() => setActiveModal(null)}>
              {t(lang, 'cancel')}
            </button>
            <button id="btn-apply-canvas-resize" className="btn primary" onClick={handleApply}>
              {lang === 'ko' ? '크기 적용' : 'Apply Resize'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

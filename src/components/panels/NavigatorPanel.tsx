import React, { useEffect, useRef } from 'react';
import { FlipHorizontal, FlipVertical, RotateCcw } from 'lucide-react';
import { t } from '../../i18n/translations';
import { engine, useStudioStore } from '../../store/useStudioStore';

export const NavigatorPanel: React.FC = () => {
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const viewport = useStudioStore((s) => s.viewport);
  const renderVersion = useStudioStore((s) => s.renderVersion);
  const historyVersion = useStudioStore((s) => s.historyVersion);

  const setViewport = useStudioStore((s) => s.setViewport);
  const requestFitView = useStudioStore((s) => s.requestFitView);
  const toggleCMYKProof = useStudioStore((s) => s.toggleCMYKProof);

  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const scale = Math.min(264 / doc.width, 160 / doc.height);
    el.width = Math.max(1, Math.round(doc.width * scale));
    el.height = Math.max(1, Math.round(doc.height * scale));
    const rendered = engine.compositor.render(doc, { includeChecker: true });
    const ctx = el.getContext('2d');
    ctx?.drawImage(rendered, 0, 0, el.width, el.height);
  }, [doc, renderVersion]);

  void historyVersion;
  const entries = engine.history.entries;
  const curIdx = engine.history.index;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg-input)',
          borderRadius: 8,
          border: '1px solid var(--border-subtle)',
          padding: 8,
          minHeight: 140,
        }}
      >
        <canvas ref={ref} style={{ maxWidth: '100%', maxHeight: 150, borderRadius: 4, boxShadow: 'var(--shadow-sm)' }} />
      </div>

      <div className="slider-row">
        <div className="slider-row-head"><span>확대/축소</span><strong>{Math.round(viewport.zoom * 100)}%</strong></div>
        <input
          type="range"
          className="slider"
          min={0.1}
          max={4}
          step={0.05}
          value={viewport.zoom}
          onChange={(e) => setViewport({ zoom: Number(e.target.value) })}
        />
      </div>

      <div className="slider-row">
        <div className="slider-row-head"><span>캔버스 회전</span><strong>{Math.round(viewport.rotation)}°</strong></div>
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 200, overflowY: 'auto' }}>
          {entries.length === 0 ? (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '6px 0' }}>기록 없음</div>
          ) : (
            entries.map((entry, idx) => (
              <div
                key={entry.id}
                style={{
                  padding: '5px 8px',
                  borderRadius: 5,
                  fontSize: 11,
                  background: idx === curIdx ? 'var(--accent-soft)' : 'var(--bg-panel)',
                  color: idx > curIdx ? 'var(--text-muted)' : 'var(--text-primary)',
                  border: idx === curIdx ? '1px solid var(--accent-border)' : '1px solid transparent',
                }}
              >
                {entry.label}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

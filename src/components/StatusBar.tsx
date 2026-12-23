import React, { useEffect, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { t } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';

import { NumberField } from './NumberField';

type CoordListener = (x: number, y: number) => void;
let coordListener: CoordListener | null = null;

export function setStatusCursorCoords(x: number, y: number): void {
  coordListener?.(x, y);
}

export const StatusBar: React.FC = () => {
  const doc = useStudioStore((s) => s.doc);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const viewport = useStudioStore((s) => s.viewport);
  const lang = useStudioStore((s) => s.lang);
  const saveStatus = useStudioStore((s) => s.saveStatus);
  const requestFitView = useStudioStore((s) => s.requestFitView);
  const setViewport = useStudioStore((s) => s.setViewport);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const persistNow = useStudioStore((s) => s.persistNow);

  const coordRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    coordListener = (x, y) => {
      if (coordRef.current) {
        coordRef.current.textContent = `X ${Math.round(x)}  Y ${Math.round(y)}`;
      }
    };
    return () => {
      coordListener = null;
    };
  }, []);

  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);
  const saveLabel =
    saveStatus === 'saving'
      ? t(lang, 'saving')
      : saveStatus === 'dirty'
        ? `${t(lang, 'unsaved')}*`
        : t(lang, 'saved');

  return (
    <footer className="statusbar" id="studio-statusbar">
      <div className="statusbar-group">
        <button
          id="btn-status-resize"
          className="statusbar-item statusbar-btn"
          onClick={() => setActiveModal('resize')}
          title={t(lang, 'canvasResizeTitle')}
        >
          {doc.width} × {doc.height} px
        </button>
        <span className="statusbar-item">{doc.dpi} dpi</span>
        <span className="statusbar-item" ref={coordRef}>X 0  Y 0</span>
        {activeLayer && (
          <span className="statusbar-item text">{activeLayer.name}</span>
        )}
        <button
          id="btn-save-status"
          className="statusbar-item statusbar-btn text"
          onClick={() => void persistNow(true)}
          title={lang === 'ko' ? '클릭하여 로컬 저장' : 'Click to save locally'}
          style={saveStatus === 'dirty' ? { color: 'var(--accent)' } : undefined}
        >
          {saveLabel}
        </button>
      </div>
      <div className="statusbar-group">
        {doc.cmykProof && <span className="statusbar-item">CMYK</span>}
        {viewport.flipH && <span className="statusbar-item">H</span>}
        {viewport.flipV && <span className="statusbar-item">V</span>}
        <NumberField
          id="input-status-rotation"
          value={Math.round(viewport.rotation)}
          min={-180}
          max={180}
          suffix="°"
          compact
          width={50}
          ariaLabel="Rotation"
          onChange={(v) => setViewport({ rotation: v })}
        />
        <div className="statusbar-zoom">
          <button
            className="statusbar-btn"
            aria-label="Zoom out"
            onClick={() => setViewport({ zoom: Math.max(0.1, viewport.zoom / 1.15) })}
          >
            <Minus size={11} />
          </button>
          <input
            type="range"
            className="slider statusbar-zoom-slider"
            min={0.1}
            max={4}
            step={0.05}
            value={Math.min(4, viewport.zoom)}
            onChange={(e) => setViewport({ zoom: Number(e.target.value) })}
          />
          <button
            className="statusbar-btn"
            aria-label="Zoom in"
            onClick={() => setViewport({ zoom: Math.min(8, viewport.zoom * 1.15) })}
          >
            <Plus size={11} />
          </button>
          <NumberField
            id="input-status-zoom"
            value={Math.round(viewport.zoom * 100)}
            min={10}
            max={800}
            suffix="%"
            compact
            width={52}
            ariaLabel="Zoom"
            onChange={(v) => setViewport({ zoom: v / 100 })}
          />
          <button className="statusbar-btn text" onClick={requestFitView}>
            {lang === 'ko' ? '맞춤' : 'Fit'}
          </button>
        </div>
      </div>
    </footer>
  );
};

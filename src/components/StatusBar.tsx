import React, { useEffect, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { t } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';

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
  const requestFitView = useStudioStore((s) => s.requestFitView);
  const setViewport = useStudioStore((s) => s.setViewport);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);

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
      </div>
      <div className="statusbar-group">
        {doc.cmykProof && <span className="statusbar-item">CMYK</span>}
        {viewport.flipH && <span className="statusbar-item">H</span>}
        {viewport.flipV && <span className="statusbar-item">V</span>}
        <span className="statusbar-item">{Math.round(viewport.rotation)}°</span>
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
          <button className="statusbar-item statusbar-btn" onClick={requestFitView} title={t(lang, 'resetView')}>
            {Math.round(viewport.zoom * 100)}%
          </button>
          <button className="statusbar-btn text" onClick={requestFitView}>
            {lang === 'ko' ? '맞춤' : 'Fit'}
          </button>
        </div>
      </div>
    </footer>
  );
};

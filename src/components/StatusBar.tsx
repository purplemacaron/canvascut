import React, { useEffect, useRef } from 'react';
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
        <span className="statusbar-item">{doc.width} × {doc.height} px</span>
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
        <button className="statusbar-item" onClick={requestFitView} title={t(lang, 'resetView')} style={{ cursor: 'pointer', color: 'var(--text-secondary)' }}>
          {Math.round(viewport.zoom * 100)}%
        </button>
      </div>
    </footer>
  );
};

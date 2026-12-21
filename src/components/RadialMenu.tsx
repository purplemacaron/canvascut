import React from 'react';
import {
  Brush,
  Compass,
  Eraser,
  FlipHorizontal,
  PaintBucket,
  Pipette,
  Redo2,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';
import { t } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';

export const RadialMenu: React.FC = () => {
  const show = useStudioStore((s) => s.showRadialMenu);
  const pos = useStudioStore((s) => s.radialPos);
  const lang = useStudioStore((s) => s.lang);
  const viewport = useStudioStore((s) => s.viewport);

  const close = useStudioStore((s) => s.closeRadialMenu);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const setViewport = useStudioStore((s) => s.setViewport);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const updateRulers = useStudioStore((s) => s.updateRulers);

  if (!show) return null;

  const items = [
    { label: t(lang, 'toolBrush'), icon: <Brush size={16} />, action: () => setActiveTool('brush') },
    { label: t(lang, 'toolEraser'), icon: <Eraser size={16} />, action: () => setActiveTool('eraser') },
    { label: t(lang, 'toolFill'), icon: <PaintBucket size={16} />, action: () => setActiveTool('fill') },
    { label: t(lang, 'toolEyedropper'), icon: <Pipette size={16} />, action: () => setActiveTool('eyedropper') },
    { label: t(lang, 'redo'), icon: <Redo2 size={16} />, action: redo },
    { label: t(lang, 'flipH'), icon: <FlipHorizontal size={16} />, action: () => setViewport({ flipH: !viewport.flipH }) },
    { label: t(lang, 'filters'), icon: <SlidersHorizontal size={16} />, action: () => setActiveModal('filter') },
    { label: t(lang, 'undo'), icon: <Undo2 size={16} />, action: undo },
  ];

  // Clamp inside viewport so it never clips off-screen
  const cx = Math.max(140, Math.min(window.innerWidth - 140, pos.x));
  const cy = Math.max(140, Math.min(window.innerHeight - 140, pos.y));
  const radius = 92;

  return (
    <div className="radial-backdrop" onClick={close} onContextMenu={(e) => { e.preventDefault(); close(); }}>
      <div className="radial-menu" id="quick-radial-menu" style={{ left: cx, top: cy }}>
        {items.map((item, i) => {
          const angle = (i / items.length) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          return (
            <button
              key={i}
              className="radial-item"
              style={{ transform: `translate(${x}px, ${y}px)` }}
              onClick={(e) => {
                e.stopPropagation();
                item.action();
                close();
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          className="radial-center"
          onClick={(e) => {
            e.stopPropagation();
            updateRulers((r) => ({
              ...r,
              symmetry: { ...r.symmetry, mode: r.symmetry.mode === 'none' ? 'vertical' : 'none' },
            }));
            close();
          }}
          title={t(lang, 'symmetry')}
        >
          <Compass size={16} />
        </button>
      </div>
    </div>
  );
};

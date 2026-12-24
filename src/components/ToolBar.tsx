import React, { useRef } from 'react';
import {
  Blend,
  BoxSelect,
  Brush,
  Circle,
  CircleDot,
  Eraser,
  Frame,
  Hand,
  ImagePlus,
  Lasso,
  Layers,
  LayoutGrid,
  Maximize,
  MessageSquare,
  MousePointer2,
  Move,
  PaintBucket,
  PenTool,
  Pipette,
  RotateCw,
  Scissors,
  Shapes,
  Sliders,
  Spline,
  Type,
  Wand2,
  Waves,
  ZoomIn,
} from 'lucide-react';
import { formatShortcut, type ShortcutActionId } from '../data/shortcuts';
import { t } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';
import type { ToolId } from '../types/tools';

interface ToolDef {
  id: ToolId;
  labelKey: string;
  shortcut: string;
  icon: React.ReactNode;
}

interface ActionDef {
  action: 'import-image' | 'fit-view' | 'assets';
  labelKo: string;
  labelEn: string;
  icon: React.ReactNode;
}

type RailEntry = ToolDef | ActionDef;

interface RailGroup {
  labelKo: string;
  labelEn: string;
  items: RailEntry[];
}

const GradientToolIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 17 L17 3" />
    <path d="M9 21 L21 9" />
    <path d="M15 21 L21 15" />
  </svg>
);

const STUDIO_GROUPS: RailGroup[] = [
  {
    labelKo: '기본',
    labelEn: 'Basic',
    items: [
      { id: 'vector-select', labelKey: 'toolVectorSelect', shortcut: 'V', icon: <MousePointer2 size={14} /> },
      { id: 'transform', labelKey: 'toolTransform', shortcut: 'Ctrl+T', icon: <Move size={14} /> },
      { id: 'brush', labelKey: 'toolBrush', shortcut: 'B', icon: <Brush size={14} /> },
      { id: 'eraser', labelKey: 'toolEraser', shortcut: 'E', icon: <Eraser size={14} /> },
      { id: 'smudge', labelKey: 'toolSmudge', shortcut: 'S', icon: <Blend size={14} /> },
      { id: 'fill', labelKey: 'toolFill', shortcut: 'G', icon: <PaintBucket size={14} /> },
      { id: 'gradient', labelKey: 'toolGradient', shortcut: 'Shift+G', icon: <GradientToolIcon /> },
      { id: 'eyedropper', labelKey: 'toolEyedropper', shortcut: 'I', icon: <Pipette size={14} /> },
      { id: 'liquify', labelKey: 'toolLiquify', shortcut: 'Y', icon: <Waves size={14} /> },
    ],
  },
  {
    labelKo: '도형·글',
    labelEn: 'Vector',
    items: [
      { id: 'shape', labelKey: 'toolShape', shortcut: 'U', icon: <Shapes size={14} /> },
      { id: 'text', labelKey: 'toolText', shortcut: 'T', icon: <Type size={14} /> },
      { id: 'pen', labelKey: 'toolPen', shortcut: 'P', icon: <PenTool size={14} /> },
      { id: 'node-edit', labelKey: 'toolNodeEdit', shortcut: 'A', icon: <Spline size={14} /> },
      { id: 'frame', labelKey: 'toolFrame', shortcut: 'F', icon: <Frame size={14} /> },
      { action: 'assets', labelKo: '소재 라이브러리', labelEn: 'Assets Library', icon: <LayoutGrid size={14} /> },
      { action: 'import-image', labelKo: '파일 업로드', labelEn: 'Upload Files', icon: <ImagePlus size={14} /> },
    ],
  },
  {
    labelKo: '만화',
    labelEn: 'Comic',
    items: [
      { id: 'panel-knife', labelKey: 'toolPanelKnife', shortcut: 'K', icon: <Scissors size={14} /> },
      { id: 'bubble', labelKey: 'toolBubble', shortcut: 'O', icon: <MessageSquare size={14} /> },
    ],
  },
  {
    labelKo: '선택·뷰',
    labelEn: 'Select',
    items: [
      { id: 'select-rect', labelKey: 'toolSelectRect', shortcut: 'M', icon: <BoxSelect size={14} /> },
      { id: 'select-ellipse', labelKey: 'toolSelectEllipse', shortcut: 'J', icon: <Circle size={14} /> },
      { id: 'lasso', labelKey: 'toolLasso', shortcut: 'L', icon: <Lasso size={14} /> },
      { id: 'magic-wand', labelKey: 'toolMagicWand', shortcut: 'W', icon: <Wand2 size={14} /> },
      { id: 'hand', labelKey: 'toolHand', shortcut: 'H', icon: <Hand size={14} /> },
      { id: 'zoom', labelKey: 'toolZoom', shortcut: 'Z', icon: <ZoomIn size={14} /> },
      { id: 'rotate', labelKey: 'toolRotate', shortcut: 'R', icon: <RotateCw size={14} /> },
      { action: 'fit-view', labelKo: '화면 맞춤', labelEn: 'Fit View', icon: <Maximize size={14} /> },
    ],
  },
];

const SIMPLE_TOOLS: ToolDef[] = [
  { id: 'vector-select', labelKey: 'toolVectorSelect', shortcut: 'V', icon: <MousePointer2 size={16} /> },
  { id: 'brush', labelKey: 'toolBrush', shortcut: 'B', icon: <Brush size={16} /> },
  { id: 'eraser', labelKey: 'toolEraser', shortcut: 'E', icon: <Eraser size={16} /> },
  { id: 'smudge', labelKey: 'toolSmudge', shortcut: 'S', icon: <Blend size={16} /> },
  { id: 'fill', labelKey: 'toolFill', shortcut: 'G', icon: <PaintBucket size={16} /> },
  { id: 'gradient', labelKey: 'toolGradient', shortcut: 'Shift+G', icon: <GradientToolIcon /> },
  { id: 'shape', labelKey: 'toolShape', shortcut: 'U', icon: <Shapes size={16} /> },
  { id: 'text', labelKey: 'toolText', shortcut: 'T', icon: <Type size={16} /> },
  { id: 'panel-knife', labelKey: 'toolPanelKnife', shortcut: 'K', icon: <Scissors size={16} /> },
  { id: 'eyedropper', labelKey: 'toolEyedropper', shortcut: 'I', icon: <Pipette size={16} /> },
];

const VerticalScrub: React.FC<{
  value: number;
  min: number;
  max: number;
  label: string;
  onChange: (val: number) => void;
}> = ({ value, min, max, label, onChange }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    onChange(min + ratio * (max - min));
  };

  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <div className="v-slider-wrap">
      <span className="v-slider-label">{label}</span>
      <div
        ref={trackRef}
        className="v-slider-track"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientY(e.clientY);
        }}
        onPointerUp={() => { draggingRef.current = false; }}
        onPointerCancel={() => { draggingRef.current = false; }}
      >
        <div className="v-slider-fill" style={{ height: `${pct}%` }} />
      </div>
    </div>
  );
};

export const ToolBar: React.FC = () => {
  const uiMode = useStudioStore((s) => s.uiMode);
  const activeTool = useStudioStore((s) => s.activeTool);
  const lang = useStudioStore((s) => s.lang);
  const primaryColor = useStudioStore((s) => s.primaryColor);
  const secondaryColor = useStudioStore((s) => s.secondaryColor);
  const transparentColor = useStudioStore((s) => s.transparentColor);
  const brushSettings = useStudioStore((s) => s.brushSettings);
  const simplePopover = useStudioStore((s) => s.simplePopover);

  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const swapColors = useStudioStore((s) => s.swapColors);
  const updateBrushSettings = useStudioStore((s) => s.updateBrushSettings);
  const setSimplePopover = useStudioStore((s) => s.setSimplePopover);
  const openRadialMenu = useStudioStore((s) => s.openRadialMenu);
  const requestFitView = useStudioStore((s) => s.requestFitView);
  const importFiles = useStudioStore((s) => s.importFiles);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const shortcuts = useStudioStore((s) => s.shortcuts);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const toolShortcutLabel = (id: ToolId, fallback: string) => {
    const combo = shortcuts[`tool:${id}` as ShortcutActionId];
    return formatShortcut(combo ?? fallback);
  };
  const radialLabel = formatShortcut(shortcuts['view:radial-menu']);
  const swapLabel = formatShortcut(shortcuts['color:swap']);

  if (uiMode === 'simple') {
    return (
      <>
        <div className="simple-dock" id="simple-tool-dock">
          {SIMPLE_TOOLS.map((tool) => {
            const sc = toolShortcutLabel(tool.id, tool.shortcut);
            return (
              <button
                key={tool.id}
                id={`simple-tool-${tool.id}`}
                className={`tool-btn ${activeTool === tool.id ? 'active' : ''}`}
                title={sc ? `${t(lang, tool.labelKey)} (${sc})` : t(lang, tool.labelKey)}
                onClick={() => setActiveTool(tool.id)}
              >
                {tool.icon}
              </button>
            );
          })}
          <div className="toolrail-sep" style={{ width: 22 }} />
          <button
            className="tool-btn"
            title={radialLabel ? `Quick Menu (${radialLabel})` : 'Quick Menu'}
            onClick={() => openRadialMenu(window.innerWidth / 2, window.innerHeight / 2)}
          >
            <CircleDot size={15} />
          </button>
        </div>

        <div className="edge-sliders" id="simple-edge-sliders">
          <VerticalScrub
            value={brushSettings.size}
            min={1}
            max={200}
            label={`${Math.round(brushSettings.size)}px`}
            onChange={(v) => updateBrushSettings({ size: Math.round(v) })}
          />
          <VerticalScrub
            value={brushSettings.opacity * 100}
            min={5}
            max={100}
            label={`${Math.round(brushSettings.opacity * 100)}%`}
            onChange={(v) => updateBrushSettings({ opacity: v / 100 })}
          />
        </div>

        <div className="simple-right-pills" id="simple-right-pills">
          <button
            className={`icon-btn ${simplePopover === 'brush' ? 'active' : ''}`}
            title={t(lang, 'tabBrush')}
            onClick={() => setSimplePopover(simplePopover === 'brush' ? null : 'brush')}
          >
            <Sliders size={15} />
          </button>
          <button
            className={`icon-btn ${simplePopover === 'layers' ? 'active' : ''}`}
            title={t(lang, 'tabLayers')}
            onClick={() => setSimplePopover(simplePopover === 'layers' ? null : 'layers')}
          >
            <Layers size={15} />
          </button>
          <button
            id="simple-color-dot"
            title={t(lang, 'tabColor')}
            onClick={() => setSimplePopover(simplePopover === 'color' ? null : 'color')}
            style={{
              width: 22,
              height: 22,
              borderRadius: 4,
              background: transparentColor ? 'transparent' : primaryColor,
              boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.22)',
            }}
          />
        </div>
      </>
    );
  }

  return (
    <aside className="toolrail" id="studio-tool-rail">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.avif,.psd,.ccut,.json,.ttf,.otf,.woff,.woff2"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files, { mode: 'new-layer' });
          e.target.value = '';
        }}
      />

      {STUDIO_GROUPS.map((group, gi) => (
        <React.Fragment key={gi}>
          {gi > 0 && <div className="toolrail-sep" />}
          <span className="toolrail-group-label">{lang === 'ko' ? group.labelKo : group.labelEn}</span>
          <div className="toolrail-grid">
            {group.items.map((entry, ei) => {
              if ('action' in entry) {
                return (
                  <button
                    key={entry.action}
                    id={entry.action === 'assets' ? 'btn-open-assets' : `tool-action-${entry.action}`}
                    className="tool-btn"
                    title={lang === 'ko' ? entry.labelKo : entry.labelEn}
                    onClick={() => {
                      if (entry.action === 'import-image') fileInputRef.current?.click();
                      else if (entry.action === 'assets') setActiveModal('assets');
                      else requestFitView();
                    }}
                  >
                    {entry.icon}
                  </button>
                );
              }
              const sc = toolShortcutLabel(entry.id, entry.shortcut);
              return (
                <button
                  key={`${entry.id}-${ei}`}
                  id={`tool-${entry.id}`}
                  className={`tool-btn ${activeTool === entry.id ? 'active' : ''}`}
                  title={sc ? `${t(lang, entry.labelKey)} (${sc})` : t(lang, entry.labelKey)}
                  onClick={() => setActiveTool(entry.id)}
                >
                  {entry.icon}
                </button>
              );
            })}
          </div>
        </React.Fragment>
      ))}

      <div className="swatch-pair" onClick={swapColors} title={swapLabel ? `색상 전환 (${swapLabel})` : '색상 전환'}>
        <div className="swatch-bg" style={{ background: secondaryColor }} />
        <div
          className={`swatch-fg ${transparentColor ? 'transparent-active' : ''}`}
          style={{ background: transparentColor ? undefined : primaryColor }}
        />
      </div>
    </aside>
  );
};

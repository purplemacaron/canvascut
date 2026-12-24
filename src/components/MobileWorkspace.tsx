import React, { useRef } from 'react';
import {
  Blend,
  BoxSelect,
  Brush,
  Circle,
  ClipboardCopy,
  ClipboardPaste,
  Compass,
  Download,
  Eraser,
  Film,
  Frame,
  Grid3x3,
  Hand,
  HelpCircle,
  ImagePlus,
  Keyboard,
  Lasso,
  Layers,
  LayoutGrid,
  Maximize,
  Maximize2,
  Menu,
  MessageSquare,
  Minus,
  MonitorDown,
  Moon,
  MousePointer2,
  Move,
  PaintBucket,
  PenTool,
  Pipette,
  RotateCw,
  Scissors,
  Shapes,
  Sliders,
  SlidersHorizontal,
  Spline,
  Sun,
  Type,
  Upload,
  Wand2,
  Waves,
  X,
  ZoomIn,
} from 'lucide-react';
import { t } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';
import type { AntiAliasLevel, CanvasSmoothingMode, MobileSheetId, ToolId } from '../types/tools';
import { REPO_URL } from '../utils/pwaInstall';
import { GitHubIcon } from './GitHubIcon';
import { NumberField } from './NumberField';
import { BrushPanel } from './panels/BrushPanel';
import { ColorPanel } from './panels/ColorPanel';
import { LayersPanel } from './panels/LayersPanel';
import { NavigatorPanel } from './panels/NavigatorPanel';
import { PropertiesPanel } from './panels/PropertiesPanel';

interface ToolItem {
  id: ToolId;
  labelKey: string;
  icon: React.ReactNode;
}

const TOOL_GROUPS: { titleKo: string; titleEn: string; items: ToolItem[] }[] = [
  {
    titleKo: '기본',
    titleEn: 'Basic',
    items: [
      { id: 'vector-select', labelKey: 'toolVectorSelect', icon: <MousePointer2 size={17} /> },
      { id: 'transform', labelKey: 'toolTransform', icon: <Move size={17} /> },
      { id: 'brush', labelKey: 'toolBrush', icon: <Brush size={17} /> },
      { id: 'eraser', labelKey: 'toolEraser', icon: <Eraser size={17} /> },
      { id: 'smudge', labelKey: 'toolSmudge', icon: <Blend size={17} /> },
      { id: 'fill', labelKey: 'toolFill', icon: <PaintBucket size={17} /> },
      { id: 'gradient', labelKey: 'toolGradient', icon: <ContrastIcon /> },
      { id: 'eyedropper', labelKey: 'toolEyedropper', icon: <Pipette size={17} /> },
      { id: 'liquify', labelKey: 'toolLiquify', icon: <Waves size={17} /> },
    ],
  },
  {
    titleKo: '도형 · 텍스트',
    titleEn: 'Vector',
    items: [
      { id: 'shape', labelKey: 'toolShape', icon: <Shapes size={17} /> },
      { id: 'text', labelKey: 'toolText', icon: <Type size={17} /> },
      { id: 'pen', labelKey: 'toolPen', icon: <PenTool size={17} /> },
      { id: 'node-edit', labelKey: 'toolNodeEdit', icon: <Spline size={17} /> },
      { id: 'frame', labelKey: 'toolFrame', icon: <Frame size={17} /> },
    ],
  },
  {
    titleKo: '만화',
    titleEn: 'Comic',
    items: [
      { id: 'panel-knife', labelKey: 'toolPanelKnife', icon: <Scissors size={17} /> },
      { id: 'bubble', labelKey: 'toolBubble', icon: <MessageSquare size={17} /> },
    ],
  },
  {
    titleKo: '선택 · 보기',
    titleEn: 'Select & View',
    items: [
      { id: 'select-rect', labelKey: 'toolSelectRect', icon: <BoxSelect size={17} /> },
      { id: 'select-ellipse', labelKey: 'toolSelectEllipse', icon: <Circle size={17} /> },
      { id: 'lasso', labelKey: 'toolLasso', icon: <Lasso size={17} /> },
      { id: 'magic-wand', labelKey: 'toolMagicWand', icon: <Wand2 size={17} /> },
      { id: 'hand', labelKey: 'toolHand', icon: <Hand size={17} /> },
      { id: 'zoom', labelKey: 'toolZoom', icon: <ZoomIn size={17} /> },
      { id: 'rotate', labelKey: 'toolRotate', icon: <RotateCw size={17} /> },
    ],
  },
];

function ContrastIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 17 L17 3" />
      <path d="M9 21 L21 9" />
      <path d="M15 21 L21 15" />
    </svg>
  );
}

const TouchVerticalSlider: React.FC<{
  id?: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (val: number) => void;
}> = ({ id, value, min, max, suffix, onChange }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const applyY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    onChange(min + ratio * (max - min));
  };

  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <div className="mobile-vslider">
      <NumberField
        id={id}
        value={Math.round(value)}
        min={min}
        max={max}
        suffix={suffix}
        compact
        width={suffix ? 42 : 34}
        onChange={onChange}
      />
      <div
        ref={trackRef}
        className="mobile-vslider-track"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          applyY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          e.stopPropagation();
          applyY(e.clientY);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        <div className="mobile-vslider-fill" style={{ height: `${pct}%` }} />
        <div className="mobile-vslider-thumb" style={{ bottom: `calc(${pct}% - 7px)` }} />
      </div>
    </div>
  );
};

export const MobileWorkspace: React.FC<{ isMobile: boolean }> = ({ isMobile }) => {
  const lang = useStudioStore((s) => s.lang);
  const theme = useStudioStore((s) => s.theme);
  const activeTool = useStudioStore((s) => s.activeTool);
  const brushSettings = useStudioStore((s) => s.brushSettings);
  const primaryColor = useStudioStore((s) => s.primaryColor);
  const transparentColor = useStudioStore((s) => s.transparentColor);
  const straightLineBrush = useStudioStore((s) => s.straightLineBrush);
  const stylusOnly = useStudioStore((s) => s.stylusOnly);
  const canvasSmoothing = useStudioStore((s) => s.canvasSmoothing);
  const showTimeline = useStudioStore((s) => s.showTimeline);
  const showReferenceWindow = useStudioStore((s) => s.showReferenceWindow);
  const mobileSheet = useStudioStore((s) => s.mobileSheet);
  const showMobileSliders = useStudioStore((s) => s.showMobileSliders);

  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const updateBrushSettings = useStudioStore((s) => s.updateBrushSettings);
  const toggleTransparentColor = useStudioStore((s) => s.toggleTransparentColor);
  const setStraightLineBrush = useStudioStore((s) => s.setStraightLineBrush);
  const setStylusOnly = useStudioStore((s) => s.setStylusOnly);
  const setCanvasSmoothing = useStudioStore((s) => s.setCanvasSmoothing);
  const setShowTimeline = useStudioStore((s) => s.setShowTimeline);
  const setShowReferenceWindow = useStudioStore((s) => s.setShowReferenceWindow);
  const setMobileSheet = useStudioStore((s) => s.setMobileSheet);
  const setShowMobileSliders = useStudioStore((s) => s.setShowMobileSliders);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const requestFitView = useStudioStore((s) => s.requestFitView);
  const importFiles = useStudioStore((s) => s.importFiles);
  const toggleUniformBrush = useStudioStore((s) => s.toggleUniformBrush);
  const startTutorial = useStudioStore((s) => s.startTutorial);
  const copySelection = useStudioStore((s) => s.copySelection);
  const cutSelection = useStudioStore((s) => s.cutSelection);
  const pasteClipboard = useStudioStore((s) => s.pasteClipboard);
  const mergeVisibleLayers = useStudioStore((s) => s.mergeVisibleLayers);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const toggleLang = useStudioStore((s) => s.toggleLang);
  const updateRulers = useStudioStore((s) => s.updateRulers);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeLayerFileInputRef = useRef<HTMLInputElement>(null);

  if (!isMobile) return null;

  const isBrushLike = activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge';
  const isUniform = !brushSettings.pressureSize && !brushSettings.pressureOpacity;
  const toggleSheet = (id: Exclude<MobileSheetId, null>) => setMobileSheet(mobileSheet === id ? null : id);

  const sheetTitles: Record<Exclude<MobileSheetId, null>, string> = {
    tools: t(lang, 'tools'),
    color: t(lang, 'tabColor'),
    brush: t(lang, 'tabBrush'),
    layers: t(lang, 'tabLayers'),
    properties: t(lang, 'tabProperties'),
    navigator: t(lang, 'tabNavigator'),
    menu: t(lang, 'moreMenu'),
  };

  return (
    <>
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
      <input
        ref={activeLayerFileInputRef}
        type="file"
        multiple
        accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.avif,.psd,.ccut,.json,.ttf,.otf,.woff,.woff2"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files, { mode: 'active-layer' });
          e.target.value = '';
        }}
      />

      {/* Left-edge Floating Brush Size / Opacity Sliders */}
      {isBrushLike && showMobileSliders && !mobileSheet && (
        <div className="mobile-edge-sliders" id="mobile-edge-sliders">
          <TouchVerticalSlider
            id="input-mobile-brush-size"
            value={brushSettings.size}
            min={1}
            max={200}
            onChange={(v) => updateBrushSettings({ size: Math.round(v) })}
          />
          <TouchVerticalSlider
            id="input-mobile-brush-opacity"
            value={brushSettings.opacity * 100}
            min={5}
            max={100}
            suffix="%"
            onChange={(v) => updateBrushSettings({ opacity: v / 100 })}
          />
          <button
            id="m-btn-uniform-brush"
            className={`mobile-edge-btn ${isUniform ? 'active' : ''}`}
            onClick={toggleUniformBrush}
            title={lang === 'ko' ? '일정 굵기' : 'Uniform width'}
            aria-label="Uniform brush"
          >
            <span style={{ fontSize: 9.5, fontWeight: 700 }}>{lang === 'ko' ? '일정' : 'EQ'}</span>
          </button>
          <button
            className="mobile-edge-btn"
            onClick={() => setActiveTool('eyedropper')}
            title={t(lang, 'toolEyedropper')}
            aria-label="Eyedropper"
          >
            <Pipette size={14} />
          </button>
          <button
            className={`mobile-edge-btn ${transparentColor ? 'active' : ''}`}
            onClick={toggleTransparentColor}
            title={t(lang, 'transparentPaint')}
            aria-label="Transparent paint"
          >
            <span style={{ fontSize: 10, fontWeight: 700 }}>투</span>
          </button>
          <button
            className={`mobile-edge-btn ${straightLineBrush ? 'active' : ''}`}
            onClick={() => setStraightLineBrush(!straightLineBrush)}
            title={t(lang, 'straightLine')}
            aria-label="Straight line"
          >
            <Minus size={14} style={{ transform: 'rotate(-35deg)' }} />
          </button>
        </div>
      )}

      {/* Slide-up Bottom Sheet */}
      {mobileSheet && (
        <div className="mobile-sheet-backdrop" onClick={() => setMobileSheet(null)}>
          <div className="mobile-bottom-sheet" id="mobile-bottom-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-sheet-handle-row">
              <span className="mobile-sheet-title">{sheetTitles[mobileSheet]}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {(mobileSheet === 'properties' || mobileSheet === 'navigator') && (
                  <button
                    className={`chip ${mobileSheet === 'navigator' ? 'active' : ''}`}
                    onClick={() => setMobileSheet(mobileSheet === 'navigator' ? 'properties' : 'navigator')}
                  >
                    {mobileSheet === 'navigator' ? t(lang, 'tabProperties') : t(lang, 'tabNavigator')}
                  </button>
                )}
                <button className="icon-btn" onClick={() => setMobileSheet(null)} aria-label="Close">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="mobile-sheet-content">
              {mobileSheet === 'color' && <ColorPanel />}
              {mobileSheet === 'brush' && <BrushPanel />}
              {mobileSheet === 'layers' && <LayersPanel />}
              {mobileSheet === 'properties' && <PropertiesPanel />}
              {mobileSheet === 'navigator' && <NavigatorPanel />}

              {mobileSheet === 'tools' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {TOOL_GROUPS.map((grp) => (
                    <div key={grp.titleEn} className="panel-section">
                      <div className="panel-title">{lang === 'ko' ? grp.titleKo : grp.titleEn}</div>
                      <div className="mobile-tools-grid">
                        {grp.items.map((item) => (
                          <button
                            key={item.id}
                            className={`mobile-tool-tile ${activeTool === item.id ? 'active' : ''}`}
                            onClick={() => {
                              setActiveTool(item.id);
                              setMobileSheet(null);
                            }}
                          >
                            {item.icon}
                            <span>{t(lang, item.labelKey)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className="prop-grid-2">
                    <button
                      className="btn"
                      style={{ height: 36 }}
                      onClick={() => {
                        fileInputRef.current?.click();
                        setMobileSheet(null);
                      }}
                    >
                      <ImagePlus size={15} />{lang === 'ko' ? '새 레이어 업로드' : 'Upload New'}
                    </button>
                    <button
                      className="btn"
                      style={{ height: 36 }}
                      onClick={() => {
                        requestFitView();
                        setMobileSheet(null);
                      }}
                    >
                      <Maximize size={15} />{t(lang, 'resetView')}
                    </button>
                  </div>
                </div>
              )}

              {mobileSheet === 'menu' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="mobile-menu-grid">
                    <button className="mobile-menu-item" onClick={() => { setMobileSheet(null); void useStudioStore.getState().goHome(); }}>
                      <Grid3x3 size={16} /><span>{lang === 'ko' ? '내 캔버스' : 'Canvases'}</span>
                    </button>
                    <button id="m-btn-upload-new-layer" className="mobile-menu-item" onClick={() => { setMobileSheet(null); fileInputRef.current?.click(); }}>
                      <Upload size={16} /><span>{lang === 'ko' ? '새 레이어 업로드' : 'Upload New'}</span>
                    </button>
                    <button id="m-btn-upload-active-layer" className="mobile-menu-item" onClick={() => { setMobileSheet(null); activeLayerFileInputRef.current?.click(); }}>
                      <ImagePlus size={16} /><span>{lang === 'ko' ? '현재 레이어에' : 'To Layer'}</span>
                    </button>
                    <button id="m-btn-assets" className="mobile-menu-item" onClick={() => { setMobileSheet(null); setActiveModal('assets'); }}>
                      <LayoutGrid size={16} /><span>{lang === 'ko' ? '소재' : 'Assets'}</span>
                    </button>
                    <button id="m-btn-tutorial" className="mobile-menu-item" onClick={() => { setMobileSheet(null); startTutorial(); }}>
                      <HelpCircle size={16} /><span>{lang === 'ko' ? '가이드' : 'Guide'}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { setMobileSheet(null); setActiveModal('resize'); }}>
                      <Maximize2 size={16} /><span>{t(lang, 'resizeCanvas')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { setMobileSheet(null); setActiveModal('export'); }}>
                      <Download size={16} /><span>{t(lang, 'export')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { copySelection(); setMobileSheet(null); }}>
                      <ClipboardCopy size={16} /><span>{t(lang, 'copy')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { cutSelection(); setMobileSheet(null); }}>
                      <Scissors size={16} /><span>{t(lang, 'cut')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { pasteClipboard(); setMobileSheet(null); }}>
                      <ClipboardPaste size={16} /><span>{t(lang, 'paste')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { mergeVisibleLayers(); setMobileSheet(null); }}>
                      <Layers size={16} /><span>{t(lang, 'mergeVisible')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { setMobileSheet(null); setActiveModal('filter'); }}>
                      <SlidersHorizontal size={16} /><span>{t(lang, 'filters')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { setShowTimeline(!showTimeline); setMobileSheet(null); }}>
                      <Film size={16} /><span>{t(lang, 'timeline')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { setShowReferenceWindow(!showReferenceWindow); setMobileSheet(null); }}>
                      <Compass size={16} /><span>{t(lang, 'referenceWindow')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { setMobileSheet('properties'); }}>
                      <Sliders size={16} /><span>{t(lang, 'tabProperties')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { setMobileSheet('navigator'); }}>
                      <Compass size={16} /><span>{t(lang, 'tabNavigator')}</span>
                    </button>
                    <button className="mobile-menu-item" onClick={() => { setMobileSheet(null); setActiveModal('shortcuts'); }}>
                      <Keyboard size={16} /><span>{lang === 'ko' ? '단축키' : 'Shortcuts'}</span>
                    </button>
                  </div>

                  <div className="divider-h" />

                  <div className="panel-section">
                    <div className="panel-title">{t(lang, 'antiAliasing')}</div>
                    <div className="prop-grid-4">
                      {(['none', 'weak', 'medium', 'strong'] as AntiAliasLevel[]).map((lvl) => (
                        <button
                          key={lvl}
                          className={`chip ${brushSettings.antiAliasing === lvl ? 'active' : ''}`}
                          style={{ height: 32 }}
                          onClick={() => updateBrushSettings({ antiAliasing: lvl })}
                        >
                          {lvl === 'none' ? t(lang, 'aaNone') : lvl === 'weak' ? t(lang, 'aaWeak') : lvl === 'medium' ? t(lang, 'aaMedium') : t(lang, 'aaStrong')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="panel-section">
                    <div className="panel-title">{t(lang, 'displayAA')}</div>
                    <div className="prop-grid-3">
                      {(['auto', 'smooth', 'crisp'] as CanvasSmoothingMode[]).map((mode) => (
                        <button
                          key={mode}
                          className={`chip ${canvasSmoothing === mode ? 'active' : ''}`}
                          style={{ height: 32 }}
                          onClick={() => setCanvasSmoothing(mode)}
                        >
                          {mode === 'auto' ? t(lang, 'smoothAuto') : mode === 'smooth' ? t(lang, 'smoothOn') : t(lang, 'smoothOff')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="prop-grid-2">
                    <button
                      className={`btn ${stylusOnly ? 'active' : ''}`}
                      style={{ height: 36 }}
                      onClick={() => setStylusOnly(!stylusOnly)}
                    >
                      {t(lang, 'stylusOnly')}
                    </button>
                    <button
                      className={`btn ${showMobileSliders ? 'active' : ''}`}
                      style={{ height: 36 }}
                      onClick={() => setShowMobileSliders(!showMobileSliders)}
                    >
                      {lang === 'ko' ? '좌측 슬라이더' : 'Edge Sliders'}
                    </button>
                    <button
                      className="btn"
                      style={{ height: 36 }}
                      onClick={() => updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, mode: r.symmetry.mode === 'none' ? 'vertical' : 'none' } }))}
                    >
                      {t(lang, 'symmetry')}
                    </button>
                    <button
                      className="btn"
                      style={{ height: 36 }}
                      onClick={() => updateRulers((r) => ({ ...r, grid: { ...r.grid, enabled: !r.grid.enabled } }))}
                    >
                      {t(lang, 'grid')}
                    </button>
                    <button className="btn" style={{ height: 36 }} onClick={toggleTheme}>
                      {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                      {theme === 'dark' ? 'Light' : 'Dark'}
                    </button>
                    <button className="btn" style={{ height: 36 }} onClick={toggleLang}>
                      {lang === 'ko' ? 'English' : '한국어'}
                    </button>
                    <button
                      id="m-btn-download"
                      className="btn"
                      style={{ height: 36 }}
                      onClick={() => {
                        setMobileSheet(null);
                        setActiveModal('download');
                      }}
                    >
                      <MonitorDown size={14} />
                      {lang === 'ko' ? '다운로드' : 'Download'}
                    </button>
                    <a
                      id="m-btn-github"
                      className="btn"
                      style={{ height: 36, textDecoration: 'none' }}
                      href={REPO_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <GitHubIcon size={14} />
                      GitHub
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact Mobile Bottom Action Bar */}
      <nav className="mobile-bottom-bar" id="mobile-bottom-bar" aria-label="Mobile tools">
        <button
          id="m-btn-select"
          className={`mobile-bar-btn ${activeTool === 'vector-select' && !mobileSheet ? 'active' : ''}`}
          onClick={() => { setActiveTool('vector-select'); setMobileSheet(null); }}
        >
          <MousePointer2 size={18} />
          <span>{lang === 'ko' ? '선택' : 'Select'}</span>
        </button>
        <button
          id="m-btn-brush"
          className={`mobile-bar-btn ${activeTool === 'brush' && !mobileSheet ? 'active' : ''}`}
          onClick={() => { setActiveTool('brush'); setMobileSheet(null); }}
        >
          <Brush size={18} />
          <span>{lang === 'ko' ? '브러시' : 'Brush'}</span>
        </button>
        <button
          id="m-btn-eraser"
          className={`mobile-bar-btn ${activeTool === 'eraser' && !mobileSheet ? 'active' : ''}`}
          onClick={() => { setActiveTool('eraser'); setMobileSheet(null); }}
        >
          <Eraser size={18} />
          <span>{lang === 'ko' ? '지우개' : 'Erase'}</span>
        </button>
        <button
          id="m-btn-tools"
          className={`mobile-bar-btn ${mobileSheet === 'tools' ? 'active' : ''}`}
          onClick={() => toggleSheet('tools')}
        >
          <Shapes size={18} />
          <span>{t(lang, 'tools')}</span>
        </button>
        <button
          id="m-btn-color"
          className={`mobile-bar-btn ${mobileSheet === 'color' ? 'active' : ''}`}
          onClick={() => toggleSheet('color')}
        >
          <span
            className="mobile-color-swatch"
            style={{
              background: transparentColor
                ? 'repeating-conic-gradient(#777 0% 25%, #444 0% 50%) 50%/8px 8px'
                : primaryColor,
            }}
          />
          <span>{t(lang, 'tabColor')}</span>
        </button>
        <button
          id="m-btn-brush-sheet"
          className={`mobile-bar-btn ${mobileSheet === 'brush' ? 'active' : ''}`}
          onClick={() => toggleSheet('brush')}
        >
          <Sliders size={18} />
          <span>{lang === 'ko' ? '설정' : 'Brush'}</span>
        </button>
        <button
          id="m-btn-layers"
          className={`mobile-bar-btn ${mobileSheet === 'layers' ? 'active' : ''}`}
          onClick={() => toggleSheet('layers')}
        >
          <Layers size={18} />
          <span>{t(lang, 'tabLayers')}</span>
        </button>
        <button
          id="m-btn-menu"
          className={`mobile-bar-btn ${mobileSheet === 'menu' ? 'active' : ''}`}
          onClick={() => toggleSheet('menu')}
        >
          <Menu size={18} />
          <span>{t(lang, 'moreMenu')}</span>
        </button>
      </nav>
    </>
  );
};

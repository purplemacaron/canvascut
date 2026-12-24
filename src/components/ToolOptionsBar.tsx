import React from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Combine,
  Columns2,
  FlipHorizontal,
  FlipVertical,
  Maximize2,
  MinusSquare,
  Move,
  Plus,
  Rows2,
  SquareDot,
  Trash2,
} from 'lucide-react';
import { formatShortcut } from '../data/shortcuts';
import { CANVAS_FONTS, TEXT_STYLE_PRESETS } from '../data/typography';
import { getComicPanelBounds } from '../engine/TransformEngine';
import { computePathBounds, dashArrayFromKind, dashKindFromArray } from '../engine/VectorEngine';
import { t } from '../i18n/translations';
import { BRUSH_PRESETS, useStudioStore } from '../store/useStudioStore';
import type { BubbleStyle, SymmetryMode, TextLayerData } from '../types/document';
import type {
  AntiAliasLevel,
  LiquifyMode,
  ShapeCreationKind,
  ShapeFillMode,
  StrokeCapKind,
  StrokeDashKind,
  ToolId,
} from '../types/tools';
import { NumberField } from './NumberField';

const TOOL_LABEL_KEYS: Record<ToolId, string> = {
  brush: 'toolBrush',
  eraser: 'toolEraser',
  smudge: 'toolSmudge',
  fill: 'toolFill',
  gradient: 'toolGradient',
  eyedropper: 'toolEyedropper',
  liquify: 'toolLiquify',
  'select-rect': 'toolSelectRect',
  'select-ellipse': 'toolSelectEllipse',
  lasso: 'toolLasso',
  'magic-wand': 'toolMagicWand',
  transform: 'toolTransform',
  'vector-select': 'toolVectorSelect',
  'node-edit': 'toolNodeEdit',
  pen: 'toolPen',
  shape: 'toolShape',
  frame: 'toolFrame',
  text: 'toolText',
  'panel-knife': 'toolPanelKnife',
  bubble: 'toolBubble',
  hand: 'toolHand',
  zoom: 'toolZoom',
  rotate: 'toolRotate',
};

const QUICK_TEXT_PRESET_IDS = ['title', 'body', 'webtoon', 'sfx', 'caption', 'badge'];

export const ToolOptionsBar: React.FC = () => {
  const uiMode = useStudioStore((s) => s.uiMode);
  const lang = useStudioStore((s) => s.lang);
  const doc = useStudioStore((s) => s.doc);
  const activeTool = useStudioStore((s) => s.activeTool);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const primaryColor = useStudioStore((s) => s.primaryColor);
  const brushPresetId = useStudioStore((s) => s.brushPresetId);
  const brushSettings = useStudioStore((s) => s.brushSettings);
  const transparentColor = useStudioStore((s) => s.transparentColor);
  const liquifyMode = useStudioStore((s) => s.liquifyMode);
  const liquifyStrength = useStudioStore((s) => s.liquifyStrength);
  const shapeKind = useStudioStore((s) => s.shapeKind);
  const shapeFillMode = useStudioStore((s) => s.shapeFillMode);
  const shapeStrokeWidth = useStudioStore((s) => s.shapeStrokeWidth);
  const shapeStrokeDash = useStudioStore((s) => s.shapeStrokeDash);
  const shapeCornerRadius = useStudioStore((s) => s.shapeCornerRadius);
  const penFillMode = useStudioStore((s) => s.penFillMode);
  const penStrokeWidth = useStudioStore((s) => s.penStrokeWidth);
  const penStrokeDash = useStudioStore((s) => s.penStrokeDash);
  const penStrokeCap = useStudioStore((s) => s.penStrokeCap);
  const textDefaults = useStudioStore((s) => s.textDefaults);
  const bubbleStyle = useStudioStore((s) => s.bubbleStyle);
  const fillTolerance = useStudioStore((s) => s.fillTolerance);
  const fillExpand = useStudioStore((s) => s.fillExpand);
  const fillSampleMode = useStudioStore((s) => s.fillSampleMode);
  const fillAntiAlias = useStudioStore((s) => s.fillAntiAlias);
  const fillCloseGap = useStudioStore((s) => s.fillCloseGap);
  const selectionAntiAlias = useStudioStore((s) => s.selectionAntiAlias);
  const selectionFeather = useStudioStore((s) => s.selectionFeather);
  const gradientKind = useStudioStore((s) => s.gradientKind);
  const gradientColorMode = useStudioStore((s) => s.gradientColorMode);
  const straightLineBrush = useStudioStore((s) => s.straightLineBrush);
  const comicGutter = useStudioStore((s) => s.comicGutter);
  const linkComicGutters = useStudioStore((s) => s.linkComicGutters);
  const resizingCanvasFrame = useStudioStore((s) => s.resizingCanvasFrame);
  const selectedObjectIds = useStudioStore((s) => s.selectedObjectIds);
  const selectedNodeIndex = useStudioStore((s) => s.selectedNodeIndex);
  const selectedPanelRef = useStudioStore((s) => s.selectedPanelRef);

  const selectBrushPreset = useStudioStore((s) => s.selectBrushPreset);
  const updateBrushSettings = useStudioStore((s) => s.updateBrushSettings);
  const toggleUniformBrush = useStudioStore((s) => s.toggleUniformBrush);
  const customFonts = useStudioStore((s) => s.customFonts);
  const toggleTransparentColor = useStudioStore((s) => s.toggleTransparentColor);
  const setLiquifyMode = useStudioStore((s) => s.setLiquifyMode);
  const setLiquifyStrength = useStudioStore((s) => s.setLiquifyStrength);
  const setShapeKind = useStudioStore((s) => s.setShapeKind);
  const setShapeOptions = useStudioStore((s) => s.setShapeOptions);
  const setPenOptions = useStudioStore((s) => s.setPenOptions);
  const setTextDefaults = useStudioStore((s) => s.setTextDefaults);
  const applyTextStylePreset = useStudioStore((s) => s.applyTextStylePreset);
  const setBubbleStyle = useStudioStore((s) => s.setBubbleStyle);
  const setFillOptions = useStudioStore((s) => s.setFillOptions);
  const setSelectionOptions = useStudioStore((s) => s.setSelectionOptions);
  const setGradientOptions = useStudioStore((s) => s.setGradientOptions);
  const setStraightLineBrush = useStudioStore((s) => s.setStraightLineBrush);
  const setComicGutter = useStudioStore((s) => s.setComicGutter);
  const setLinkComicGutters = useStudioStore((s) => s.setLinkComicGutters);
  const setResizingCanvasFrame = useStudioStore((s) => s.setResizingCanvasFrame);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const triggerRasterTransform = useStudioStore((s) => s.triggerRasterTransform);
  const addComicPanel = useStudioStore((s) => s.addComicPanel);
  const applyComicLayout = useStudioStore((s) => s.applyComicLayout);
  const updateRulers = useStudioStore((s) => s.updateRulers);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const updateVectorObject = useStudioStore((s) => s.updateVectorObject);
  const convertSelectedToPath = useStudioStore((s) => s.convertSelectedToPath);
  const setSelectedNodeIndex = useStudioStore((s) => s.setSelectedNodeIndex);
  const alignSelectedObjects = useStudioStore((s) => s.alignSelectedObjects);
  const autoLayoutSelectedObjects = useStudioStore((s) => s.autoLayoutSelectedObjects);
  const booleanSelectedObjects = useStudioStore((s) => s.booleanSelectedObjects);
  const deleteSelectedObjects = useStudioStore((s) => s.deleteSelectedObjects);
  const setViewport = useStudioStore((s) => s.setViewport);
  const viewport = useStudioStore((s) => s.viewport);
  const shortcuts = useStudioStore((s) => s.shortcuts);
  const transparentShortcut = formatShortcut(shortcuts['color:transparent']);

  if (uiMode === 'simple') return null;

  if (resizingCanvasFrame) {
    return (
      <div className="optbar" id="tool-options-bar">
        <span className="opt-tool-name" style={{ color: 'var(--accent)' }}>
          {t(lang, 'canvasResizeTitle')}
        </span>
        <div className="divider-v" />
        <span className="opt-item" style={{ color: 'var(--text-secondary)' }}>
          {lang === 'ko'
            ? '캔버스 테두리·모서리를 드래그해 크기 조절 (Shift 비율 고정 · Alt 콘텐츠 스케일)'
            : 'Drag canvas edges or corners (Shift ratio lock · Alt scale content)'}
        </span>
        <button className="btn sm" onClick={() => setActiveModal('resize')}>
          <Maximize2 size={12} />
          {lang === 'ko' ? '프리셋 · 수치 입력...' : 'Presets...'}
        </button>
        <button className="btn sm primary" onClick={() => setResizingCanvasFrame(false)}>
          {lang === 'ko' ? '완료' : 'Done'}
        </button>
      </div>
    );
  }

  const isBrushLike = activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge';
  const isSelectionTool = activeTool === 'select-rect' || activeTool === 'select-ellipse' || activeTool === 'lasso';
  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);
  const selectedVec = activeLayer?.vectorObjects?.find((o) => o.id === selectedObjectIds[0]);
  const selectedPanel = selectedPanelRef
    ? doc.layers.find((l) => l.id === selectedPanelRef.layerId)?.comicPanels?.find((p) => p.id === selectedPanelRef.panelId)
    : undefined;

  const activeTextStyle: Omit<TextLayerData, 'text' | 'x' | 'y'> = activeLayer?.textData
    ? activeLayer.textData
    : { ...textDefaults, color: textDefaults.color || primaryColor };

  const patchTextStyle = (patch: Partial<Omit<TextLayerData, 'text' | 'x' | 'y'>>) => {
    setTextDefaults(patch);
    if (activeLayer?.textData) {
      updateLayer(activeLayer.id, { textData: { ...activeLayer.textData, ...patch } });
    }
  };

  const shapeIsLinear = shapeKind === 'line' || shapeKind === 'arrow';
  const shapeHasStroke = shapeIsLinear || shapeFillMode !== 'fill';

  const setNodeSmooth = (smooth: boolean) => {
    if (!selectedVec?.nodes || selectedNodeIndex === null) return;
    const nodes = selectedVec.nodes.map((n, i) => {
      if (i !== selectedNodeIndex) return n;
      if (!smooth) {
        return { ...n, type: 'corner' as const, cp1x: undefined, cp1y: undefined, cp2x: undefined, cp2y: undefined };
      }
      const prev = selectedVec.nodes![(i - 1 + selectedVec.nodes!.length) % selectedVec.nodes!.length];
      const next = selectedVec.nodes![(i + 1) % selectedVec.nodes!.length];
      const dx = (next.x - prev.x) * 0.25;
      const dy = (next.y - prev.y) * 0.25;
      const tx = Math.abs(dx) + Math.abs(dy) < 4 ? 36 : dx;
      const ty = Math.abs(dx) + Math.abs(dy) < 4 ? 0 : dy;
      return { ...n, type: 'smooth' as const, cp1x: n.x - tx, cp1y: n.y - ty, cp2x: n.x + tx, cp2y: n.y + ty };
    });
    updateVectorObject(selectedVec.id, { nodes }, true);
  };

  const addNodeMidpoint = () => {
    if (!selectedVec?.nodes || selectedVec.nodes.length < 2) return;
    const nodes = [...selectedVec.nodes];
    const idx = selectedNodeIndex !== null ? Math.min(selectedNodeIndex, nodes.length - 1) : nodes.length - 1;
    const nextIdx = selectedVec.closed ? (idx + 1) % nodes.length : Math.min(idx + 1, nodes.length - 1);
    const a = nodes[idx];
    const b = idx === nextIdx ? nodes[Math.max(0, idx - 1)] : nodes[nextIdx];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, type: 'corner' as const };
    const insertAt = idx === nextIdx ? idx : idx + 1;
    nodes.splice(insertAt, 0, mid);
    const bounds = computePathBounds(nodes);
    updateVectorObject(selectedVec.id, { nodes, x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }, true);
    setSelectedNodeIndex(insertAt);
  };

  const deleteSelectedNode = () => {
    if (!selectedVec?.nodes || selectedNodeIndex === null || selectedVec.nodes.length <= 2) return;
    const nodes = selectedVec.nodes.filter((_, i) => i !== selectedNodeIndex);
    const bounds = computePathBounds(nodes);
    updateVectorObject(selectedVec.id, { nodes, x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }, true);
    setSelectedNodeIndex(Math.min(selectedNodeIndex, nodes.length - 1));
  };

  return (
    <div className="optbar" id="tool-options-bar">
      <span className="opt-tool-name">{t(lang, TOOL_LABEL_KEYS[activeTool])}</span>
      <div className="divider-v" />

      {isBrushLike && (
        <>
          <select
            className="select"
            style={{ maxWidth: 108 }}
            value={brushPresetId}
            onChange={(e) => selectBrushPreset(e.target.value)}
            aria-label="Brush Preset"
          >
            {BRUSH_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {lang === 'ko' ? p.nameKo : p.nameEn}
              </option>
            ))}
          </select>
          <label className="opt-item">
            <span>{t(lang, 'size')}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={1}
              max={240}
              value={Math.min(240, brushSettings.size)}
              onChange={(e) => updateBrushSettings({ size: Number(e.target.value) })}
            />
            <NumberField
              id="input-opt-brush-size"
              value={Math.round(brushSettings.size)}
              min={1}
              max={400}
              suffix="px"
              compact
              width={50}
              onChange={(v) => updateBrushSettings({ size: v })}
            />
          </label>
          <label className="opt-item">
            <span>{t(lang, 'opacity')}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={0.05}
              max={1}
              step={0.01}
              value={brushSettings.opacity}
              onChange={(e) => updateBrushSettings({ opacity: Number(e.target.value) })}
            />
            <NumberField
              id="input-opt-brush-opacity"
              value={Math.round(brushSettings.opacity * 100)}
              min={5}
              max={100}
              suffix="%"
              compact
              width={48}
              onChange={(v) => updateBrushSettings({ opacity: v / 100 })}
            />
          </label>
          <label className="opt-item">
            <span>{t(lang, 'stabilization')}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={0}
              max={10}
              step={1}
              value={brushSettings.stabilization}
              onChange={(e) => updateBrushSettings({ stabilization: Number(e.target.value) })}
            />
            <NumberField
              id="input-opt-stabilization"
              value={brushSettings.stabilization}
              min={0}
              max={10}
              compact
              width={36}
              onChange={(v) => updateBrushSettings({ stabilization: v })}
            />
          </label>
          <div className="divider-v" />
          <div className="opt-item" style={{ gap: 2 }}>
            <span>AA</span>
            {(['none', 'weak', 'medium', 'strong'] as AntiAliasLevel[]).map((lvl) => (
              <button
                key={lvl}
                id={`aa-btn-${lvl}`}
                className={`chip ${brushSettings.antiAliasing === lvl ? 'active' : ''}`}
                style={{ padding: '0 5px', height: 20, fontSize: 10 }}
                onClick={() => updateBrushSettings({ antiAliasing: lvl })}
              >
                {lvl === 'none' ? t(lang, 'aaNone') : lvl === 'weak' ? t(lang, 'aaWeak') : lvl === 'medium' ? t(lang, 'aaMedium') : t(lang, 'aaStrong')}
              </button>
            ))}
          </div>
          <button
            id="btn-brush-uniform"
            className={`chip ${!brushSettings.pressureSize && !brushSettings.pressureOpacity ? 'active' : ''}`}
            onClick={toggleUniformBrush}
            title={lang === 'ko' ? '필압·속도·테이퍼 없이 일정한 굵기' : 'Constant stroke width'}
          >
            {lang === 'ko' ? '일정 굵기' : 'Uniform'}
          </button>
          <button
            id="btn-straight-line"
            className={`chip ${straightLineBrush ? 'active' : ''}`}
            onClick={() => setStraightLineBrush(!straightLineBrush)}
          >
            {t(lang, 'straightLine')}
          </button>
          <button
            className={`chip ${transparentColor ? 'active' : ''}`}
            onClick={toggleTransparentColor}
            title={transparentShortcut}
          >
            {t(lang, 'transparentPaint')}
          </button>
          <div className="divider-v" />
          <label className="opt-item">
            <span>{t(lang, 'symmetry')}</span>
            <select
              className="select"
              value={doc.rulers.symmetry.mode}
              onChange={(e) =>
                updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, mode: e.target.value as SymmetryMode } }))
              }
            >
              <option value="none">OFF</option>
              <option value="vertical">수직</option>
              <option value="horizontal">수평</option>
              <option value="quadrant">4분면</option>
              <option value="radial">방사형</option>
              <option value="kaleidoscope">만화경</option>
            </select>
          </label>
          <label className="opt-item">
            <span>{t(lang, 'perspective')}</span>
            <select
              className="select"
              value={doc.rulers.perspective.mode}
              onChange={(e) =>
                updateRulers((r) => ({
                  ...r,
                  perspective: { ...r.perspective, mode: e.target.value as 'none' | '1pt' | '2pt' | '3pt' },
                }))
              }
            >
              <option value="none">OFF</option>
              <option value="1pt">1점</option>
              <option value="2pt">2점</option>
              <option value="3pt">3점</option>
            </select>
          </label>
        </>
      )}

      {activeTool === 'gradient' && (
        <>
          <button
            className={`chip ${gradientKind === 'linear' ? 'active' : ''}`}
            onClick={() => setGradientOptions({ gradientKind: 'linear' })}
          >
            {t(lang, 'gradientLinear')}
          </button>
          <button
            className={`chip ${gradientKind === 'radial' ? 'active' : ''}`}
            onClick={() => setGradientOptions({ gradientKind: 'radial' })}
          >
            {t(lang, 'gradientRadial')}
          </button>
          <div className="divider-v" />
          <button
            className={`chip ${gradientColorMode === 'fg-bg' ? 'active' : ''}`}
            onClick={() => setGradientOptions({ gradientColorMode: 'fg-bg' })}
          >
            {t(lang, 'gradientFgBg')}
          </button>
          <button
            className={`chip ${gradientColorMode === 'fg-transparent' ? 'active' : ''}`}
            onClick={() => setGradientOptions({ gradientColorMode: 'fg-transparent' })}
          >
            {t(lang, 'gradientFgTrans')}
          </button>
          <span className="opt-item" style={{ color: 'var(--text-muted)' }}>
            {lang === 'ko' ? '드래그로 방향·길이 지정 (Shift 15° 스냅)' : 'Drag direction (Shift 15° snap)'}
          </span>
        </>
      )}

      {activeTool === 'liquify' && (
        <>
          <label className="opt-item">
            <span>{t(lang, 'size')}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={20}
              max={260}
              value={Math.min(260, brushSettings.size)}
              onChange={(e) => updateBrushSettings({ size: Number(e.target.value) })}
            />
            <NumberField value={Math.round(brushSettings.size)} min={20} max={400} suffix="px" compact width={52} onChange={(v) => updateBrushSettings({ size: v })} />
          </label>
          <label className="opt-item">
            <span>강도</span>
            <input
              type="range"
              className="slider opt-slider"
              min={0.1}
              max={1}
              step={0.05}
              value={liquifyStrength}
              onChange={(e) => setLiquifyStrength(Number(e.target.value))}
            />
            <NumberField value={Math.round(liquifyStrength * 100)} min={10} max={100} suffix="%" compact width={46} onChange={(v) => setLiquifyStrength(v / 100)} />
          </label>
          {(['push', 'bloat', 'pinch', 'twirl-cw', 'twirl-ccw', 'reconstruct'] as LiquifyMode[]).map((m) => (
            <button
              key={m}
              className={`chip ${liquifyMode === m ? 'active' : ''}`}
              onClick={() => setLiquifyMode(m)}
            >
              {t(
                lang,
                m === 'push'
                  ? 'liquifyPush'
                  : m === 'bloat'
                    ? 'liquifyBloat'
                    : m === 'pinch'
                      ? 'liquifyPinch'
                      : m === 'twirl-cw'
                        ? 'liquifyTwirlCW'
                        : m === 'twirl-ccw'
                          ? 'liquifyTwirlCCW'
                          : 'liquifyReconstruct'
              )}
            </button>
          ))}
        </>
      )}

      {(activeTool === 'fill' || activeTool === 'magic-wand') && (
        <>
          <label className="opt-item">
            <span>{t(lang, 'tolerance')}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={1}
              max={120}
              value={fillTolerance}
              onChange={(e) => setFillOptions({ fillTolerance: Number(e.target.value) })}
            />
            <NumberField value={fillTolerance} min={1} max={120} compact width={42} onChange={(v) => setFillOptions({ fillTolerance: v })} />
          </label>
          <label className="opt-item">
            <span>{t(lang, 'expand')}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={0}
              max={4}
              value={fillExpand}
              onChange={(e) => setFillOptions({ fillExpand: Number(e.target.value) })}
            />
            <NumberField value={fillExpand} min={0} max={8} suffix="px" compact width={44} onChange={(v) => setFillOptions({ fillExpand: v })} />
          </label>
          {activeTool === 'fill' && (
            <>
              <label className="opt-item">
                <span>{t(lang, 'closeGap')}</span>
                <input
                  id="slider-close-gap"
                  type="range"
                  className="slider opt-slider"
                  min={0}
                  max={5}
                  step={1}
                  value={fillCloseGap}
                  onChange={(e) => setFillOptions({ fillCloseGap: Number(e.target.value) })}
                />
                <NumberField value={fillCloseGap} min={0} max={8} suffix="px" compact width={44} onChange={(v) => setFillOptions({ fillCloseGap: v })} />
              </label>
              <button
                className={`chip ${fillAntiAlias ? 'active' : ''}`}
                onClick={() => setFillOptions({ fillAntiAlias: !fillAntiAlias })}
              >
                AA
              </button>
            </>
          )}
          <div className="divider-v" />
          <div className="opt-item" style={{ gap: 2 }}>
            {(['all', 'reference', 'current'] as const).map((m) => (
              <button
                key={m}
                id={`sample-mode-${m}`}
                className={`chip ${fillSampleMode === m ? 'active' : ''}`}
                style={{ padding: '0 6px', height: 20, fontSize: 10 }}
                onClick={() => setFillOptions({ fillSampleMode: m })}
                title={
                  m === 'all'
                    ? (lang === 'ko' ? '모든 표시 레이어 참조' : 'Sample all visible layers')
                    : m === 'reference'
                      ? (lang === 'ko' ? '참조(REF)로 지정된 레이어만 참조' : 'Sample reference layers only')
                      : (lang === 'ko' ? '현재 레이어만 참조' : 'Sample current layer only')
                }
              >
                {m === 'all' ? t(lang, 'sampleAll') : m === 'reference' ? t(lang, 'sampleRef') : t(lang, 'sampleCurrent')}
              </button>
            ))}
          </div>
        </>
      )}

      {isSelectionTool && (
        <>
          <button
            className={`chip ${selectionAntiAlias ? 'active' : ''}`}
            onClick={() => setSelectionOptions({ selectionAntiAlias: !selectionAntiAlias })}
          >
            AA
          </button>
          <label className="opt-item">
            <span>{t(lang, 'feather')}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={0}
              max={24}
              step={1}
              value={selectionFeather}
              onChange={(e) => setSelectionOptions({ selectionFeather: Number(e.target.value) })}
            />
            <NumberField value={selectionFeather} min={0} max={64} suffix="px" compact width={46} onChange={(v) => setSelectionOptions({ selectionFeather: v })} />
          </label>
        </>
      )}

      {activeTool === 'shape' && (
        <>
          {(['rect', 'ellipse', 'polygon', 'star', 'line', 'arrow'] as ShapeCreationKind[]).map((k) => (
            <button
              key={k}
              id={`shape-kind-${k}`}
              className={`chip ${shapeKind === k ? 'active' : ''}`}
              onClick={() => setShapeKind(k)}
            >
              {t(lang, `shape${k.charAt(0).toUpperCase()}${k.slice(1)}`)}
            </button>
          ))}
          {!shapeIsLinear && (
            <>
              <div className="divider-v" />
              {(
                [
                  ['fill', lang === 'ko' ? '채우기' : 'Fill'],
                  ['stroke', lang === 'ko' ? '테두리만' : 'Outline'],
                  ['both', lang === 'ko' ? '채우기+선' : 'Both'],
                ] as [ShapeFillMode, string][]
              ).map(([mode, lbl]) => (
                <button
                  key={mode}
                  id={`shape-fill-${mode}`}
                  className={`chip ${shapeFillMode === mode ? 'active' : ''}`}
                  onClick={() => setShapeOptions({ shapeFillMode: mode })}
                >
                  {lbl}
                </button>
              ))}
            </>
          )}
          {shapeHasStroke && (
            <>
              <label className="opt-item">
                <span>{lang === 'ko' ? '두께' : 'W'}</span>
                <NumberField
                  id="input-opt-shape-stroke"
                  value={shapeStrokeWidth}
                  min={1}
                  max={60}
                  suffix="px"
                  compact
                  width={48}
                  onChange={(v) => setShapeOptions({ shapeStrokeWidth: v })}
                />
              </label>
              <div className="opt-item" style={{ gap: 2 }}>
                {(
                  [
                    ['solid', lang === 'ko' ? '실선' : 'Solid'],
                    ['dashed', lang === 'ko' ? '점선' : 'Dash'],
                    ['dotted', lang === 'ko' ? '도트' : 'Dot'],
                  ] as [StrokeDashKind, string][]
                ).map(([dk, dl]) => (
                  <button
                    key={dk}
                    id={`shape-dash-${dk}`}
                    className={`chip ${shapeStrokeDash === dk ? 'active' : ''}`}
                    style={{ padding: '0 5px', height: 20, fontSize: 10 }}
                    onClick={() => setShapeOptions({ shapeStrokeDash: dk })}
                  >
                    {dl}
                  </button>
                ))}
              </div>
            </>
          )}
          {shapeKind === 'rect' && (
            <label className="opt-item">
              <span>{lang === 'ko' ? '모서리' : 'R'}</span>
              <NumberField
                id="input-opt-shape-radius"
                value={shapeCornerRadius}
                min={0}
                max={120}
                suffix="px"
                compact
                width={48}
                onChange={(v) => setShapeOptions({ shapeCornerRadius: v })}
              />
            </label>
          )}
        </>
      )}

      {activeTool === 'pen' && (
        <>
          <div className="opt-item" style={{ gap: 2 }}>
            {(
              [
                ['stroke', lang === 'ko' ? '테두리만' : 'Stroke'],
                ['fill', lang === 'ko' ? '채우기' : 'Fill'],
                ['both', lang === 'ko' ? '채우기+선' : 'Both'],
              ] as [ShapeFillMode, string][]
            ).map(([mode, lbl]) => (
              <button
                key={mode}
                id={`pen-fill-${mode}`}
                className={`chip ${penFillMode === mode ? 'active' : ''}`}
                onClick={() => setPenOptions({ penFillMode: mode })}
              >
                {lbl}
              </button>
            ))}
          </div>
          <label className="opt-item">
            <span>{lang === 'ko' ? '선 두께' : 'Stroke'}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={1}
              max={60}
              value={penStrokeWidth}
              onChange={(e) => setPenOptions({ penStrokeWidth: Number(e.target.value) })}
            />
            <NumberField
              id="input-opt-pen-stroke"
              value={penStrokeWidth}
              min={1}
              max={60}
              suffix="px"
              compact
              width={48}
              onChange={(v) => setPenOptions({ penStrokeWidth: v })}
            />
          </label>
          <div className="opt-item" style={{ gap: 2 }}>
            {(
              [
                ['solid', lang === 'ko' ? '실선' : 'Solid'],
                ['dashed', lang === 'ko' ? '점선' : 'Dash'],
                ['dotted', lang === 'ko' ? '도트' : 'Dot'],
              ] as [StrokeDashKind, string][]
            ).map(([dk, dl]) => (
              <button
                key={dk}
                id={`pen-dash-${dk}`}
                className={`chip ${penStrokeDash === dk ? 'active' : ''}`}
                style={{ padding: '0 5px', height: 20, fontSize: 10 }}
                onClick={() => setPenOptions({ penStrokeDash: dk })}
              >
                {dl}
              </button>
            ))}
          </div>
          <div className="opt-item" style={{ gap: 2 }}>
            {(
              [
                ['round', lang === 'ko' ? '둥글게' : 'Round'],
                ['butt', lang === 'ko' ? '직각' : 'Butt'],
                ['square', lang === 'ko' ? '사각' : 'Square'],
              ] as [StrokeCapKind, string][]
            ).map(([ck, cl]) => (
              <button
                key={ck}
                className={`chip ${penStrokeCap === ck ? 'active' : ''}`}
                style={{ padding: '0 5px', height: 20, fontSize: 10 }}
                onClick={() => setPenOptions({ penStrokeCap: ck })}
              >
                {cl}
              </button>
            ))}
          </div>
          <span className="opt-item" style={{ color: 'var(--text-muted)' }}>
            {lang === 'ko' ? '클릭: 직선 · 드래그: 곡선 · Backspace: 이전 점 · Enter: 완료' : 'Click: corner · Drag: curve · Enter: done'}
          </span>
        </>
      )}

      {activeTool === 'node-edit' && (
        <>
          {selectedVec?.kind === 'path' ? (
            <>
              <button id="btn-node-smooth" className="chip" disabled={selectedNodeIndex === null} onClick={() => setNodeSmooth(true)}>
                {lang === 'ko' ? '부드럽게' : 'Smooth'}
              </button>
              <button id="btn-node-corner" className="chip" disabled={selectedNodeIndex === null} onClick={() => setNodeSmooth(false)}>
                {lang === 'ko' ? '꺾임' : 'Corner'}
              </button>
              <button id="btn-node-add" className="chip" onClick={addNodeMidpoint}>
                {lang === 'ko' ? '노드 추가' : 'Add Node'}
              </button>
              <button
                id="btn-node-delete"
                className="chip"
                disabled={selectedNodeIndex === null || (selectedVec.nodes?.length ?? 0) <= 2}
                onClick={deleteSelectedNode}
              >
                {lang === 'ko' ? '노드 삭제' : 'Del Node'}
              </button>
              <button
                id="btn-path-toggle-closed"
                className={`chip ${selectedVec.closed ? 'active' : ''}`}
                onClick={() => updateVectorObject(selectedVec.id, { closed: !selectedVec.closed }, true)}
              >
                {selectedVec.closed ? (lang === 'ko' ? '열기' : 'Open') : (lang === 'ko' ? '닫기' : 'Close')}
              </button>
              <div className="divider-v" />
              <label className="opt-item">
                <span>{lang === 'ko' ? '선' : 'W'}</span>
                <NumberField
                  value={selectedVec.strokeWidth}
                  min={0}
                  max={60}
                  suffix="px"
                  compact
                  width={48}
                  onChange={(v) => {
                    const dk = dashKindFromArray(selectedVec.strokeDash);
                    updateVectorObject(selectedVec.id, { strokeWidth: v, strokeDash: dashArrayFromKind(dk, v) }, true);
                  }}
                />
              </label>
              <button className="btn sm primary" onClick={() => setActiveTool('vector-select')}>
                {lang === 'ko' ? '완료' : 'Done'}
              </button>
            </>
          ) : selectedVec ? (
            <>
              <span className="opt-item" style={{ color: 'var(--text-secondary)' }}>
                {selectedVec.name}
              </span>
              <button id="btn-convert-to-path" className="btn sm primary" onClick={convertSelectedToPath}>
                {lang === 'ko' ? '패스로 변환 (노드 편집)' : 'Convert to Path'}
              </button>
            </>
          ) : (
            <span className="opt-item" style={{ color: 'var(--text-muted)' }}>
              {lang === 'ko' ? '패스나 도형을 클릭해 노드와 곡선 핸들을 조정하세요' : 'Click a path or shape to edit nodes'}
            </span>
          )}
        </>
      )}

      {activeTool === 'text' && (
        <>
          <select
            id="select-opt-text-font"
            className="select"
            style={{ maxWidth: 162 }}
            value={activeTextStyle.fontFamily}
            onChange={(e) => patchTextStyle({ fontFamily: e.target.value })}
          >
            {[...CANVAS_FONTS, ...customFonts].map((f) => (
              <option key={f.id} value={f.stack} style={{ fontFamily: f.stack }}>
                {lang === 'ko' ? f.labelKo : f.labelEn}
              </option>
            ))}
          </select>
          <NumberField
            id="input-opt-text-size"
            value={activeTextStyle.fontSize}
            min={8}
            max={300}
            suffix="px"
            compact
            width={52}
            onChange={(v) => patchTextStyle({ fontSize: v })}
          />
          <select
            className="select"
            style={{ width: 64 }}
            value={activeTextStyle.fontWeight}
            onChange={(e) => patchTextStyle({ fontWeight: Number(e.target.value) })}
          >
            {[300, 400, 500, 600, 700, 800, 900].map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
          <div className="opt-item" style={{ gap: 2 }}>
            <button className={`chip ${activeTextStyle.italic ? 'active' : ''}`} style={{ padding: '0 6px', height: 20, fontStyle: 'italic' }} onClick={() => patchTextStyle({ italic: !activeTextStyle.italic })}>I</button>
            <button className={`chip ${activeTextStyle.underline ? 'active' : ''}`} style={{ padding: '0 6px', height: 20, textDecoration: 'underline' }} onClick={() => patchTextStyle({ underline: !activeTextStyle.underline })}>U</button>
            <button className={`chip ${activeTextStyle.strikethrough ? 'active' : ''}`} style={{ padding: '0 6px', height: 20, textDecoration: 'line-through' }} onClick={() => patchTextStyle({ strikethrough: !activeTextStyle.strikethrough })}>S</button>
            <button className={`chip ${activeTextStyle.vertical ? 'active' : ''}`} style={{ padding: '0 5px', height: 20, fontSize: 10 }} onClick={() => patchTextStyle({ vertical: !activeTextStyle.vertical })}>{lang === 'ko' ? '세로' : 'Vert'}</button>
          </div>
          <div className="opt-item" style={{ gap: 2 }}>
            {(['left', 'center', 'right'] as const).map((al) => (
              <button
                key={al}
                className={`chip ${activeTextStyle.align === al ? 'active' : ''}`}
                style={{ padding: '0 5px', height: 20, fontSize: 10 }}
                onClick={() => patchTextStyle({ align: al })}
              >
                {al === 'left' ? '좌' : al === 'center' ? '중' : '우'}
              </button>
            ))}
          </div>
          <label className="opt-item">
            <span>{lang === 'ko' ? '외곽' : 'Out'}</span>
            <NumberField
              id="input-opt-text-outline"
              value={activeTextStyle.outlineWidth}
              min={0}
              max={24}
              suffix="px"
              compact
              width={44}
              onChange={(v) => patchTextStyle({ outlineWidth: v })}
            />
          </label>
          <div className="divider-v" />
          <div className="opt-item" style={{ gap: 2 }}>
            {QUICK_TEXT_PRESET_IDS.map((pid) => {
              const p = TEXT_STYLE_PRESETS.find((x) => x.id === pid);
              if (!p) return null;
              return (
                <button
                  key={p.id}
                  id={`opt-text-preset-${p.id}`}
                  className="chip"
                  style={{ padding: '0 5px', height: 20, fontSize: 10 }}
                  onClick={() => applyTextStylePreset(p.id, false)}
                >
                  {lang === 'ko' ? p.nameKo : p.nameEn}
                </button>
              );
            })}
          </div>
        </>
      )}

      {(activeTool === 'vector-select' || activeTool === 'transform' || activeTool === 'frame') && (
        <>
          {selectedVec ? (
            <span className="opt-item mono">
              {selectedVec.name} · {Math.round(selectedVec.width)} × {Math.round(selectedVec.height)}
            </span>
          ) : selectedPanel ? (() => {
            const b = getComicPanelBounds(selectedPanel);
            return (
              <span className="opt-item mono">
                {lang === 'ko' ? '만화 컷' : 'Panel'} · {Math.round(b.width)} × {Math.round(b.height)}
              </span>
            );
          })() : (
            <span className="opt-item" style={{ color: 'var(--text-muted)' }}>
              {lang === 'ko' ? '객체 클릭·드래그로 이동 및 크기 조절 (Alt 복제)' : 'Click any object to move or resize'}
            </span>
          )}

          <button className="btn sm" onClick={triggerRasterTransform}>
            <Move size={11} />
            {lang === 'ko' ? '현재 레이어 변형 (Ctrl+T)' : 'Transform Layer'}
          </button>
          <button className="btn sm" onClick={() => setActiveModal('resize')}>
            <Maximize2 size={11} />
            {t(lang, 'resizeCanvas')}
          </button>

          {selectedObjectIds.length >= 2 && (
            <>
              <div className="divider-v" />
              <button className="icon-btn sm" title="Left" onClick={() => alignSelectedObjects('left')}><AlignStartVertical size={14} /></button>
              <button className="icon-btn sm" title="Center X" onClick={() => alignSelectedObjects('center-x')}><AlignCenterVertical size={14} /></button>
              <button className="icon-btn sm" title="Right" onClick={() => alignSelectedObjects('right')}><AlignEndVertical size={14} /></button>
              <button className="icon-btn sm" title="Top" onClick={() => alignSelectedObjects('top')}><AlignStartHorizontal size={14} /></button>
              <button className="icon-btn sm" title="Center Y" onClick={() => alignSelectedObjects('center-y')}><AlignCenterHorizontal size={14} /></button>
              <button className="icon-btn sm" title="Bottom" onClick={() => alignSelectedObjects('bottom')}><AlignEndHorizontal size={14} /></button>
              <div className="divider-v" />
              <button className="btn sm" onClick={() => autoLayoutSelectedObjects('row')}><Rows2 size={12} />{t(lang, 'autoLayoutH')}</button>
              <button className="btn sm" onClick={() => autoLayoutSelectedObjects('column')}><Columns2 size={12} />{t(lang, 'autoLayoutV')}</button>
              <div className="divider-v" />
              <button className="btn sm" onClick={() => booleanSelectedObjects('union')}><Combine size={12} />{t(lang, 'union')}</button>
              <button className="btn sm" onClick={() => booleanSelectedObjects('subtract')}><MinusSquare size={12} />{t(lang, 'subtract')}</button>
              <button className="btn sm" onClick={() => booleanSelectedObjects('intersect')}><SquareDot size={12} />{t(lang, 'intersect')}</button>
            </>
          )}
          {selectedObjectIds.length > 0 && (
            <button className="btn sm danger" onClick={deleteSelectedObjects}>
              <Trash2 size={12} />
            </button>
          )}
        </>
      )}

      {(activeTool === 'panel-knife' || selectedPanel) && activeTool !== 'vector-select' && (
        <>
          <button className="chip" onClick={() => applyComicLayout('4koma')}>{t(lang, 'layout4koma')}</button>
          <button className="chip" onClick={() => applyComicLayout('manga5')}>{t(lang, 'layoutManga5')}</button>
          <button className="chip" onClick={() => applyComicLayout('action')}>{t(lang, 'layoutAction')}</button>
          <button className="chip" onClick={() => applyComicLayout('webtoon')}>{t(lang, 'layoutWebtoon')}</button>
          <div className="divider-v" />
          <label className="opt-item">
            <span>{t(lang, 'gutterWidth')}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={4}
              max={64}
              value={comicGutter}
              onChange={(e) => setComicGutter(Number(e.target.value))}
            />
            <NumberField value={comicGutter} min={4} max={64} suffix="px" compact width={46} onChange={setComicGutter} />
          </label>
          <button className="btn sm" onClick={() => addComicPanel()}>
            <Plus size={11} />
            {lang === 'ko' ? '새 컷' : 'Add Panel'}
          </button>
          <button
            className={`chip ${linkComicGutters ? 'active' : ''}`}
            onClick={() => setLinkComicGutters(!linkComicGutters)}
          >
            {t(lang, 'linkGutters')}
          </button>
          <span className="opt-item" style={{ color: 'var(--text-muted)' }}>
            {lang === 'ko' ? '드래그: 컷 분할 · 클릭: 컷 편집' : 'Drag: slice · Click: edit'}
          </span>
        </>
      )}

      {activeTool === 'bubble' && (
        <>
          <span className="opt-item">{t(lang, 'bubbleStyle')}:</span>
          {(['oval', 'round-rect', 'shout', 'cloud', 'flash', 'narration'] as BubbleStyle[]).map((st) => (
            <button
              key={st}
              className={`chip ${bubbleStyle === st ? 'active' : ''}`}
              onClick={() => setBubbleStyle(st)}
            >
              {t(lang, `bubble${st === 'round-rect' ? 'Round' : st.charAt(0).toUpperCase() + st.slice(1)}`)}
            </button>
          ))}
        </>
      )}

      {/* Always show quick canvas flips on right end */}
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
        <button
          className={`icon-btn sm ${viewport.flipH ? 'active' : ''}`}
          title={t(lang, 'flipH')}
          onClick={() => setViewport({ flipH: !viewport.flipH })}
        >
          <FlipHorizontal size={14} />
        </button>
        <button
          className={`icon-btn sm ${viewport.flipV ? 'active' : ''}`}
          title={t(lang, 'flipV')}
          onClick={() => setViewport({ flipV: !viewport.flipV })}
        >
          <FlipVertical size={14} />
        </button>
      </div>
    </div>
  );
};

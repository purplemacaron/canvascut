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
import { getComicPanelBounds } from '../engine/TransformEngine';
import { t } from '../i18n/translations';
import { BRUSH_PRESETS, useStudioStore } from '../store/useStudioStore';
import type { BubbleStyle, SymmetryMode } from '../types/document';
import type { LiquifyMode, ShapeCreationKind, ToolId } from '../types/tools';

const TOOL_LABEL_KEYS: Record<ToolId, string> = {
  brush: 'toolBrush',
  eraser: 'toolEraser',
  smudge: 'toolSmudge',
  fill: 'toolFill',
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

export const ToolOptionsBar: React.FC = () => {
  const uiMode = useStudioStore((s) => s.uiMode);
  const lang = useStudioStore((s) => s.lang);
  const doc = useStudioStore((s) => s.doc);
  const activeTool = useStudioStore((s) => s.activeTool);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const brushPresetId = useStudioStore((s) => s.brushPresetId);
  const brushSettings = useStudioStore((s) => s.brushSettings);
  const transparentColor = useStudioStore((s) => s.transparentColor);
  const liquifyMode = useStudioStore((s) => s.liquifyMode);
  const liquifyStrength = useStudioStore((s) => s.liquifyStrength);
  const shapeKind = useStudioStore((s) => s.shapeKind);
  const bubbleStyle = useStudioStore((s) => s.bubbleStyle);
  const fillTolerance = useStudioStore((s) => s.fillTolerance);
  const fillExpand = useStudioStore((s) => s.fillExpand);
  const fillSampleAll = useStudioStore((s) => s.fillSampleAll);
  const comicGutter = useStudioStore((s) => s.comicGutter);
  const linkComicGutters = useStudioStore((s) => s.linkComicGutters);
  const resizingCanvasFrame = useStudioStore((s) => s.resizingCanvasFrame);
  const selectedObjectIds = useStudioStore((s) => s.selectedObjectIds);
  const selectedPanelRef = useStudioStore((s) => s.selectedPanelRef);

  const selectBrushPreset = useStudioStore((s) => s.selectBrushPreset);
  const updateBrushSettings = useStudioStore((s) => s.updateBrushSettings);
  const toggleTransparentColor = useStudioStore((s) => s.toggleTransparentColor);
  const setLiquifyMode = useStudioStore((s) => s.setLiquifyMode);
  const setLiquifyStrength = useStudioStore((s) => s.setLiquifyStrength);
  const setShapeKind = useStudioStore((s) => s.setShapeKind);
  const setBubbleStyle = useStudioStore((s) => s.setBubbleStyle);
  const setFillOptions = useStudioStore((s) => s.setFillOptions);
  const setComicGutter = useStudioStore((s) => s.setComicGutter);
  const setLinkComicGutters = useStudioStore((s) => s.setLinkComicGutters);
  const setResizingCanvasFrame = useStudioStore((s) => s.setResizingCanvasFrame);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const triggerRasterTransform = useStudioStore((s) => s.triggerRasterTransform);
  const addComicPanel = useStudioStore((s) => s.addComicPanel);
  const applyComicLayout = useStudioStore((s) => s.applyComicLayout);
  const updateRulers = useStudioStore((s) => s.updateRulers);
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
  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);
  const selectedVec = activeLayer?.vectorObjects?.find((o) => o.id === selectedObjectIds[0]);
  const selectedPanel = selectedPanelRef
    ? doc.layers.find((l) => l.id === selectedPanelRef.layerId)?.comicPanels?.find((p) => p.id === selectedPanelRef.panelId)
    : undefined;

  return (
    <div className="optbar" id="tool-options-bar">
      <span className="opt-tool-name">{t(lang, TOOL_LABEL_KEYS[activeTool])}</span>
      <div className="divider-v" />

      {isBrushLike && (
        <>
          <select
            className="select"
            style={{ maxWidth: 112 }}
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
              value={brushSettings.size}
              onChange={(e) => updateBrushSettings({ size: Number(e.target.value) })}
            />
            <span className="mono">{Math.round(brushSettings.size)}px</span>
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
            <span className="mono">{Math.round(brushSettings.opacity * 100)}%</span>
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
            <span className="mono">{brushSettings.stabilization}</span>
          </label>
          <button
            className={`chip ${transparentColor ? 'active' : ''}`}
            onClick={toggleTransparentColor}
            title={transparentShortcut}
          >
            {t(lang, 'transparentPaint')}{transparentShortcut ? ` (${transparentShortcut})` : ''}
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

      {activeTool === 'liquify' && (
        <>
          <label className="opt-item">
            <span>{t(lang, 'size')}</span>
            <input
              type="range"
              className="slider opt-slider"
              min={20}
              max={260}
              value={brushSettings.size}
              onChange={(e) => updateBrushSettings({ size: Number(e.target.value) })}
            />
            <span className="mono">{Math.round(brushSettings.size)}px</span>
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
            <span className="mono">{fillTolerance}</span>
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
            <span className="mono">+{fillExpand}px</span>
          </label>
          <button
            className={`chip ${fillSampleAll ? 'active' : ''}`}
            onClick={() => setFillOptions({ fillSampleAll: !fillSampleAll })}
          >
            {t(lang, 'refAllLayers')}
          </button>
        </>
      )}

      {activeTool === 'shape' && (
        <>
          {(['rect', 'ellipse', 'polygon', 'star', 'line', 'arrow'] as ShapeCreationKind[]).map((k) => (
            <button
              key={k}
              className={`chip ${shapeKind === k ? 'active' : ''}`}
              onClick={() => setShapeKind(k)}
            >
              {t(lang, `shape${k.charAt(0).toUpperCase()}${k.slice(1)}`)}
            </button>
          ))}
          <span className="opt-item" style={{ color: 'var(--text-muted)' }}>
            {lang === 'ko' ? '클릭 또는 드래그 (Shift 정사각)' : 'Click or drag (Shift 1:1)'}
          </span>
        </>
      )}

      {(activeTool === 'vector-select' || activeTool === 'transform' || activeTool === 'node-edit' || activeTool === 'pen' || activeTool === 'frame') && (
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
            <span className="mono">{comicGutter}px</span>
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

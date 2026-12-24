import React, { useRef } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Columns2,
  Combine,
  Copy,
  Maximize2,
  MinusSquare,
  Plus,
  RefreshCw,
  Rows2,
  Spline,
  Square,
  SquareDot,
  Trash2,
  Upload,
} from 'lucide-react';
import { CANVAS_FONTS, TEXT_STYLE_PRESETS } from '../../data/typography';
import { getComicPanelBounds, scaleComicPanel } from '../../engine/TransformEngine';
import { dashArrayFromKind, dashKindFromArray } from '../../engine/VectorEngine';
import { t } from '../../i18n/translations';
import { useStudioStore } from '../../store/useStudioStore';
import { isDrawableLayer, type BubbleStyle, type PerspectiveMode, type ScreentonePattern, type SymmetryMode } from '../../types/document';
import type { StrokeCapKind, StrokeDashKind } from '../../types/tools';
import { NumberField } from '../NumberField';

export const PropertiesPanel: React.FC = () => {
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const activeTool = useStudioStore((s) => s.activeTool);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const selectedObjectIds = useStudioStore((s) => s.selectedObjectIds);
  const selectedBubbleId = useStudioStore((s) => s.selectedBubbleId);
  const selectedPanelRef = useStudioStore((s) => s.selectedPanelRef);
  const linkComicGutters = useStudioStore((s) => s.linkComicGutters);
  const primaryColor = useStudioStore((s) => s.primaryColor);
  const customFonts = useStudioStore((s) => s.customFonts);

  const updateLayer = useStudioStore((s) => s.updateLayer);
  const addLayer = useStudioStore((s) => s.addLayer);
  const updateVectorObject = useStudioStore((s) => s.updateVectorObject);
  const duplicateVectorObject = useStudioStore((s) => s.duplicateVectorObject);
  const convertSelectedToPath = useStudioStore((s) => s.convertSelectedToPath);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const alignSelectedObjects = useStudioStore((s) => s.alignSelectedObjects);
  const distributeSelectedObjects = useStudioStore((s) => s.distributeSelectedObjects);
  const autoLayoutSelectedObjects = useStudioStore((s) => s.autoLayoutSelectedObjects);
  const booleanSelectedObjects = useStudioStore((s) => s.booleanSelectedObjects);
  const applyComicLayout = useStudioStore((s) => s.applyComicLayout);
  const applyTextStylePreset = useStudioStore((s) => s.applyTextStylePreset);
  const updateSpeechBubble = useStudioStore((s) => s.updateSpeechBubble);
  const duplicateSpeechBubble = useStudioStore((s) => s.duplicateSpeechBubble);
  const deleteSpeechBubble = useStudioStore((s) => s.deleteSpeechBubble);
  const updateRulers = useStudioStore((s) => s.updateRulers);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const setLinkComicGutters = useStudioStore((s) => s.setLinkComicGutters);
  const addComicPanel = useStudioStore((s) => s.addComicPanel);
  const updateComicPanel = useStudioStore((s) => s.updateComicPanel);
  const duplicateComicPanel = useStudioStore((s) => s.duplicateComicPanel);
  const deleteComicPanel = useStudioStore((s) => s.deleteComicPanel);
  const splitComicPanelById = useStudioStore((s) => s.splitComicPanelById);
  const rectifyComicPanel = useStudioStore((s) => s.rectifyComicPanel);
  const applyStyleToAllPanels = useStudioStore((s) => s.applyStyleToAllPanels);
  const addCustomFontFile = useStudioStore((s) => s.addCustomFontFile);

  const fontInputRef = useRef<HTMLInputElement>(null);
  const allFonts = [...CANVAS_FONTS, ...customFonts];

  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);
  const selectedVector = activeLayer?.vectorObjects?.find((o) => o.id === selectedObjectIds[0]);
  const selectedBubble = activeLayer?.comicBubbles?.length
    ? activeLayer.comicBubbles.find((b) => b.id === (selectedBubbleId ?? activeLayer.comicBubbles?.[0]?.id))
    : undefined;
  const panelLayer = selectedPanelRef
    ? doc.layers.find((l) => l.id === selectedPanelRef.layerId)
    : activeLayer?.comicPanels?.length
      ? activeLayer
      : undefined;
  const selectedPanel = selectedPanelRef && panelLayer?.comicPanels
    ? panelLayer.comicPanels.find((p) => p.id === selectedPanelRef.panelId)
    : panelLayer?.comicPanels?.[0];

  const showTextPresetsLauncher = activeTool === 'text' && !activeLayer?.textData;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Canvas Size Quick Card */}
      <div className="panel-section">
        <div className="panel-title">
          <span>{lang === 'ko' ? '캔버스' : 'Canvas'}</span>
          <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            {doc.width} × {doc.height} px
          </span>
        </div>
        <button className="btn sm" onClick={() => setActiveModal('resize')}>
          <Maximize2 size={12} />
          {t(lang, 'canvasResizeTitle')}...
        </button>
      </div>

      {/* Selected Comic Panel Inspector */}
      {panelLayer && (
        <>
          <div className="divider-h" />
          <div className="panel-section">
            <div className="panel-title">
              <span>{lang === 'ko' ? '만화 컷 편집' : 'Comic Panel'}</span>
              <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                {panelLayer.comicPanels?.length ?? 0}컷
              </span>
            </div>

            {selectedPanel && (() => {
              const b = getComicPanelBounds(selectedPanel);
              return (
                <>
                  <div className="prop-grid-2">
                    <label className="prop-field">
                      <span>W</span>
                      <NumberField
                        value={Math.round(b.width)}
                        min={40}
                        max={8000}
                        suffix="px"
                        onChange={(nw) => {
                          const scaled = scaleComicPanel(selectedPanel, b, { ...b, width: nw });
                          updateComicPanel(panelLayer.id, selectedPanel.id, { points: scaled.points });
                        }}
                      />
                    </label>
                    <label className="prop-field">
                      <span>H</span>
                      <NumberField
                        value={Math.round(b.height)}
                        min={40}
                        max={8000}
                        suffix="px"
                        onChange={(nh) => {
                          const scaled = scaleComicPanel(selectedPanel, b, { ...b, height: nh });
                          updateComicPanel(panelLayer.id, selectedPanel.id, { points: scaled.points });
                        }}
                      />
                    </label>
                  </div>

                  <div className="slider-row">
                    <div className="slider-row-head">
                      <span>{lang === 'ko' ? '테두리 두께' : 'Border'}</span>
                      <NumberField
                        value={Math.round(selectedPanel.borderWidth)}
                        min={0}
                        max={24}
                        suffix="px"
                        compact
                        width={48}
                        onChange={(v) => updateComicPanel(panelLayer.id, selectedPanel.id, { borderWidth: v })}
                      />
                    </div>
                    <input
                      type="range"
                      className="slider"
                      min={0}
                      max={24}
                      value={selectedPanel.borderWidth}
                      onChange={(e) => updateComicPanel(panelLayer.id, selectedPanel.id, { borderWidth: Number(e.target.value) })}
                    />
                  </div>

                  <div className="prop-grid-2">
                    <label className="prop-field">
                      <span>{lang === 'ko' ? '선 색상' : 'Border Color'}</span>
                      <input
                        type="color"
                        className="input"
                        style={{ padding: 2 }}
                        value={selectedPanel.borderColor || '#111317'}
                        onChange={(e) => updateComicPanel(panelLayer.id, selectedPanel.id, { borderColor: e.target.value })}
                      />
                    </label>
                    <label className="prop-field">
                      <span>{lang === 'ko' ? '배경 채우기' : 'Fill'}</span>
                      <div style={{ display: 'flex', gap: 3 }}>
                        <input
                          type="color"
                          className="input"
                          style={{ padding: 2, flex: 1 }}
                          value={selectedPanel.fillColor?.startsWith('#') ? selectedPanel.fillColor : '#ffffff'}
                          onChange={(e) => updateComicPanel(panelLayer.id, selectedPanel.id, { fillColor: e.target.value })}
                        />
                        <button
                          className={`chip ${selectedPanel.fillColor === 'transparent' || selectedPanel.fillColor.endsWith(',0)') ? 'active' : ''}`}
                          onClick={() => updateComicPanel(panelLayer.id, selectedPanel.id, { fillColor: 'transparent' })}
                        >
                          투명
                        </button>
                      </div>
                    </label>
                  </div>

                  <div className="toggle-row">
                    <span>{t(lang, 'linkGutters')}</span>
                    <input
                      type="checkbox"
                      checked={linkComicGutters}
                      onChange={(e) => setLinkComicGutters(e.target.checked)}
                    />
                  </div>

                  <div className="prop-grid-3">
                    <button className="btn sm" onClick={() => splitComicPanelById(panelLayer.id, selectedPanel.id, 'horizontal')}>
                      <Rows2 size={11} />{t(lang, 'splitH')}
                    </button>
                    <button className="btn sm" onClick={() => splitComicPanelById(panelLayer.id, selectedPanel.id, 'vertical')}>
                      <Columns2 size={11} />{t(lang, 'splitV')}
                    </button>
                    <button className="btn sm" onClick={() => rectifyComicPanel(panelLayer.id, selectedPanel.id)}>
                      <Square size={11} />{lang === 'ko' ? '직각' : 'Rect'}
                    </button>
                  </div>

                  <div className="prop-grid-3">
                    <button className="btn sm" onClick={() => addComicPanel(panelLayer.id)}>
                      <Plus size={11} />{lang === 'ko' ? '새 컷' : 'Add'}
                    </button>
                    <button className="btn sm" onClick={() => duplicateComicPanel(panelLayer.id, selectedPanel.id)}>
                      <Copy size={11} />{t(lang, 'duplicate')}
                    </button>
                    <button className="btn sm danger" onClick={() => deleteComicPanel(panelLayer.id, selectedPanel.id)}>
                      <Trash2 size={11} />{t(lang, 'delete')}
                    </button>
                  </div>

                  <button
                    className="btn sm"
                    onClick={() =>
                      applyStyleToAllPanels(panelLayer.id, {
                        borderWidth: selectedPanel.borderWidth,
                        borderColor: selectedPanel.borderColor,
                        fillColor: selectedPanel.fillColor,
                      })
                    }
                  >
                    {t(lang, 'applyAllPanels')}
                  </button>
                </>
              );
            })()}
          </div>
        </>
      )}

      {/* Vector Object Properties */}
      {selectedVector && (() => {
        const dashKind = dashKindFromArray(selectedVector.strokeDash);
        const isLinear = selectedVector.kind === 'line' || selectedVector.kind === 'arrow';
        return (
          <>
            <div className="divider-h" />
            <div className="panel-section">
              <div className="panel-title">
                <span>도형 · {selectedVector.name}</span>
                <span style={{ display: 'flex', gap: 2 }}>
                  <button
                    className="icon-btn sm"
                    title={selectedVector.kind === 'path' ? '노드 편집' : '패스로 변환'}
                    onClick={() => (selectedVector.kind === 'path' ? setActiveTool('node-edit') : convertSelectedToPath())}
                  >
                    <Spline size={12} />
                  </button>
                  <button className="icon-btn sm" title={t(lang, 'duplicate')} onClick={() => duplicateVectorObject(selectedVector.id)}>
                    <Copy size={12} />
                  </button>
                </span>
              </div>
              <div className="prop-grid-2">
                <label className="prop-field">
                  <span>X</span>
                  <NumberField value={Math.round(selectedVector.x)} min={-4000} max={12000} suffix="px" onChange={(v) => updateVectorObject(selectedVector.id, { x: v })} />
                </label>
                <label className="prop-field">
                  <span>Y</span>
                  <NumberField value={Math.round(selectedVector.y)} min={-4000} max={12000} suffix="px" onChange={(v) => updateVectorObject(selectedVector.id, { y: v })} />
                </label>
                <label className="prop-field">
                  <span>W</span>
                  <NumberField value={Math.round(selectedVector.width)} min={4} max={8000} suffix="px" onChange={(v) => updateVectorObject(selectedVector.id, { width: v })} />
                </label>
                <label className="prop-field">
                  <span>H</span>
                  <NumberField value={Math.round(selectedVector.height)} min={4} max={8000} suffix="px" onChange={(v) => updateVectorObject(selectedVector.id, { height: v })} />
                </label>
              </div>
              <div className="slider-row">
                <div className="slider-row-head">
                  <span>{t(lang, 'angle')}</span>
                  <NumberField value={Math.round(selectedVector.rotation || 0)} min={-180} max={180} suffix="°" compact width={50} onChange={(v) => updateVectorObject(selectedVector.id, { rotation: v })} />
                </div>
                <input type="range" className="slider" min={-180} max={180} value={selectedVector.rotation || 0} onChange={(e) => updateVectorObject(selectedVector.id, { rotation: Number(e.target.value) })} />
              </div>
              <div className="slider-row">
                <div className="slider-row-head">
                  <span>{t(lang, 'opacity')}</span>
                  <NumberField value={Math.round((selectedVector.opacity ?? 1) * 100)} min={0} max={100} suffix="%" compact width={50} onChange={(v) => updateVectorObject(selectedVector.id, { opacity: v / 100 })} />
                </div>
                <input type="range" className="slider" min={0} max={1} step={0.01} value={selectedVector.opacity ?? 1} onChange={(e) => updateVectorObject(selectedVector.id, { opacity: Number(e.target.value) })} />
              </div>

              {!isLinear && (
                <div className="prop-field">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>{t(lang, 'fill')}</span>
                    <div style={{ display: 'flex', gap: 2 }}>
                      <button
                        id="btn-vec-fill-none"
                        className={`chip ${selectedVector.fill.type === 'none' ? 'active' : ''}`}
                        style={{ height: 18, padding: '0 6px', fontSize: 10 }}
                        onClick={() => updateVectorObject(selectedVector.id, { fill: { ...selectedVector.fill, type: 'none' } }, true)}
                      >
                        없음
                      </button>
                      <button
                        id="btn-vec-fill-solid"
                        className={`chip ${selectedVector.fill.type !== 'none' ? 'active' : ''}`}
                        style={{ height: 18, padding: '0 6px', fontSize: 10 }}
                        onClick={() =>
                          updateVectorObject(
                            selectedVector.id,
                            {
                              fill: {
                                ...selectedVector.fill,
                                type: 'solid',
                                color: selectedVector.fill.color?.startsWith('#') ? selectedVector.fill.color : primaryColor,
                              },
                            },
                            true
                          )
                        }
                      >
                        단색
                      </button>
                    </div>
                  </div>
                  {selectedVector.fill.type !== 'none' && (
                    <input
                      type="color"
                      className="input"
                      style={{ padding: 2 }}
                      value={selectedVector.fill.color?.startsWith('#') ? selectedVector.fill.color : primaryColor}
                      onChange={(e) => updateVectorObject(selectedVector.id, { fill: { ...selectedVector.fill, type: 'solid', color: e.target.value } })}
                    />
                  )}
                </div>
              )}

              <div className="prop-field">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>{t(lang, 'stroke')}</span>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button
                      className={`chip ${selectedVector.strokeWidth === 0 ? 'active' : ''}`}
                      style={{ height: 18, padding: '0 6px', fontSize: 10 }}
                      onClick={() => updateVectorObject(selectedVector.id, { strokeWidth: 0 }, true)}
                    >
                      없음
                    </button>
                    <input
                      type="color"
                      style={{ width: 22, height: 18, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
                      value={selectedVector.stroke?.startsWith('#') ? selectedVector.stroke : '#111317'}
                      onChange={(e) =>
                        updateVectorObject(selectedVector.id, {
                          stroke: e.target.value,
                          strokeWidth: selectedVector.strokeWidth > 0 ? selectedVector.strokeWidth : 4,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="slider-row">
                  <div className="slider-row-head">
                    <span>{t(lang, 'strokeWidth')}</span>
                    <NumberField
                      id="input-vec-stroke-width"
                      value={selectedVector.strokeWidth}
                      min={0}
                      max={60}
                      suffix="px"
                      compact
                      width={48}
                      onChange={(v) =>
                        updateVectorObject(selectedVector.id, {
                          strokeWidth: v,
                          strokeDash: dashArrayFromKind(dashKind, v),
                        })
                      }
                    />
                  </div>
                  <input
                    type="range"
                    className="slider"
                    min={0}
                    max={40}
                    value={Math.min(40, selectedVector.strokeWidth)}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      updateVectorObject(selectedVector.id, {
                        strokeWidth: v,
                        strokeDash: dashArrayFromKind(dashKind, v),
                      });
                    }}
                  />
                </div>
                {selectedVector.strokeWidth > 0 && (
                  <>
                    <div className="prop-grid-3">
                      {(['solid', 'dashed', 'dotted'] as StrokeDashKind[]).map((dk) => (
                        <button
                          key={dk}
                          className={`chip ${dashKind === dk ? 'active' : ''}`}
                          onClick={() => updateVectorObject(selectedVector.id, { strokeDash: dashArrayFromKind(dk, selectedVector.strokeWidth) }, true)}
                        >
                          {dk === 'solid' ? '실선' : dk === 'dashed' ? '점선' : '도트'}
                        </button>
                      ))}
                    </div>
                    <div className="prop-grid-3">
                      {(['round', 'butt', 'square'] as StrokeCapKind[]).map((ck) => (
                        <button
                          key={ck}
                          className={`chip ${(selectedVector.strokeCap ?? 'round') === ck ? 'active' : ''}`}
                          onClick={() => updateVectorObject(selectedVector.id, { strokeCap: ck }, true)}
                        >
                          {ck === 'round' ? '둥글게' : ck === 'butt' ? '직각' : '사각'}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {(selectedVector.kind === 'rect' || selectedVector.kind === 'frame') && (
                <div className="slider-row">
                  <div className="slider-row-head">
                    <span>{t(lang, 'cornerRadius')}</span>
                    <NumberField value={selectedVector.cornerRadius ?? 0} min={0} max={120} suffix="px" compact width={48} onChange={(v) => updateVectorObject(selectedVector.id, { cornerRadius: v })} />
                  </div>
                  <input type="range" className="slider" min={0} max={120} value={selectedVector.cornerRadius ?? 0} onChange={(e) => updateVectorObject(selectedVector.id, { cornerRadius: Number(e.target.value) })} />
                </div>
              )}

              {selectedVector.kind === 'polygon' && (
                <div className="slider-row">
                  <div className="slider-row-head">
                    <span>꼭짓점 수</span>
                    <NumberField value={selectedVector.sides ?? 6} min={3} max={24} compact width={44} onChange={(v) => updateVectorObject(selectedVector.id, { sides: v })} />
                  </div>
                  <input type="range" className="slider" min={3} max={24} value={selectedVector.sides ?? 6} onChange={(e) => updateVectorObject(selectedVector.id, { sides: Number(e.target.value) })} />
                </div>
              )}

              {selectedVector.kind === 'star' && (
                <>
                  <div className="slider-row">
                    <div className="slider-row-head">
                      <span>별 꼭짓점</span>
                      <NumberField value={selectedVector.points ?? 5} min={3} max={24} compact width={44} onChange={(v) => updateVectorObject(selectedVector.id, { points: v })} />
                    </div>
                    <input type="range" className="slider" min={3} max={24} value={selectedVector.points ?? 5} onChange={(e) => updateVectorObject(selectedVector.id, { points: Number(e.target.value) })} />
                  </div>
                  <div className="slider-row">
                    <div className="slider-row-head">
                      <span>안쪽 반경</span>
                      <NumberField value={Math.round((selectedVector.innerRatio ?? 0.45) * 100)} min={10} max={95} suffix="%" compact width={48} onChange={(v) => updateVectorObject(selectedVector.id, { innerRatio: v / 100 })} />
                    </div>
                    <input type="range" className="slider" min={0.1} max={0.95} step={0.01} value={selectedVector.innerRatio ?? 0.45} onChange={(e) => updateVectorObject(selectedVector.id, { innerRatio: Number(e.target.value) })} />
                  </div>
                </>
              )}

              {selectedVector.kind === 'path' ? (
                <div className="prop-grid-2">
                  <button
                    className={`chip ${selectedVector.closed ? 'active' : ''}`}
                    onClick={() => updateVectorObject(selectedVector.id, { closed: !selectedVector.closed }, true)}
                  >
                    {selectedVector.closed ? '패스 열기' : '패스 닫기'}
                  </button>
                  <button className="btn sm primary" onClick={() => setActiveTool('node-edit')}>
                    <Spline size={11} />노드 편집
                  </button>
                </div>
              ) : (
                <button className="btn sm" onClick={convertSelectedToPath}>
                  <Spline size={11} />패스로 변환 (노드 편집)
                </button>
              )}

              <div className="panel-title" style={{ marginTop: 2 }}>{t(lang, 'align')} & {t(lang, 'booleanOps')}</div>
              <div style={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <button className="icon-btn sm" onClick={() => alignSelectedObjects('left')}><AlignStartVertical size={13} /></button>
                <button className="icon-btn sm" onClick={() => alignSelectedObjects('center-x')}><AlignCenterVertical size={13} /></button>
                <button className="icon-btn sm" onClick={() => alignSelectedObjects('right')}><AlignEndVertical size={13} /></button>
                <button className="icon-btn sm" onClick={() => alignSelectedObjects('top')}><AlignStartHorizontal size={13} /></button>
                <button className="icon-btn sm" onClick={() => alignSelectedObjects('center-y')}><AlignCenterHorizontal size={13} /></button>
                <button className="icon-btn sm" onClick={() => alignSelectedObjects('bottom')}><AlignEndHorizontal size={13} /></button>
                <button className="chip" onClick={() => distributeSelectedObjects('x')}>분배X</button>
                <button className="chip" onClick={() => autoLayoutSelectedObjects('row')}>Row</button>
                <button className="chip" onClick={() => autoLayoutSelectedObjects('column')}>Col</button>
              </div>
              {selectedObjectIds.length >= 2 && (
                <div className="prop-grid-4">
                  <button className="btn sm" onClick={() => booleanSelectedObjects('union')}><Combine size={11} />합</button>
                  <button className="btn sm" onClick={() => booleanSelectedObjects('subtract')}><MinusSquare size={11} />차</button>
                  <button className="btn sm" onClick={() => booleanSelectedObjects('intersect')}><SquareDot size={11} />교</button>
                  <button className="btn sm" onClick={() => booleanSelectedObjects('exclude')}>XOR</button>
                </div>
              )}
            </div>
          </>
        );
      })()}

      {/* Text Style Preset Launcher (when Text tool active and active layer has no text yet) */}
      {showTextPresetsLauncher && (
        <>
          <div className="divider-h" />
          <div className="panel-section">
            <div className="panel-title">{lang === 'ko' ? '텍스트 스타일 추가' : 'Text Presets'}</div>
            <div className="text-preset-grid">
              {TEXT_STYLE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  id={`text-preset-${p.id}`}
                  className="text-preset-btn"
                  onClick={() => applyTextStylePreset(p.id, true)}
                >
                  <span
                    className="text-preset-sample"
                    style={{
                      fontFamily: p.style.fontFamily,
                      fontWeight: p.style.fontWeight ?? 700,
                      fontStyle: p.style.italic ? 'italic' : 'normal',
                      letterSpacing: p.style.letterSpacing ? `${Math.max(-1, p.style.letterSpacing * 0.25)}px` : undefined,
                      background: p.style.bgColor || undefined,
                      color: p.style.bgColor ? '#fff' : undefined,
                      padding: p.style.bgColor ? '1px 5px' : undefined,
                      borderRadius: p.style.bgColor ? 3 : undefined,
                    }}
                  >
                    {lang === 'ko' ? p.sampleKo.replace('\n', ' ') : p.sampleEn}
                  </span>
                  <span className="text-preset-label">{lang === 'ko' ? p.nameKo : p.nameEn}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Rich Typography Section */}
      {activeLayer?.textData && (() => {
        const td = activeLayer.textData;
        const patchText = (patch: Partial<typeof td>, hist?: string) =>
          updateLayer(activeLayer.id, { textData: { ...td, ...patch } }, hist);
        return (
          <>
            <div className="divider-h" />
            <div className="panel-section">
              <div className="panel-title">
                <span>타이포그래피</span>
                <button
                  className="btn sm"
                  style={{ height: 20, fontSize: 10, padding: '0 6px' }}
                  onClick={() => {
                    const created = addLayer('raster', undefined, {
                      textData: {
                        ...td,
                        text: lang === 'ko' ? '새 텍스트' : 'New Text',
                        x: td.x + 28,
                        y: td.y + 28,
                      },
                    });
                    useStudioStore.getState().setEditingTextLayer(created.id);
                  }}
                >
                  <Plus size={10} />텍스트
                </button>
              </div>

              <div className="text-preset-grid">
                {TEXT_STYLE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    id={`text-preset-${p.id}`}
                    className="text-preset-btn"
                    onClick={() => applyTextStylePreset(p.id, false)}
                  >
                    <span
                      className="text-preset-sample"
                      style={{
                        fontFamily: p.style.fontFamily,
                        fontWeight: p.style.fontWeight ?? 700,
                        fontStyle: p.style.italic ? 'italic' : 'normal',
                        background: p.style.bgColor || undefined,
                        color: p.style.bgColor ? '#fff' : undefined,
                        padding: p.style.bgColor ? '1px 5px' : undefined,
                        borderRadius: p.style.bgColor ? 3 : undefined,
                      }}
                    >
                      {lang === 'ko' ? p.sampleKo.replace('\n', ' ') : p.sampleEn}
                    </span>
                    <span className="text-preset-label">{lang === 'ko' ? p.nameKo : p.nameEn}</span>
                  </button>
                ))}
              </div>

              <textarea
                className="input"
                style={{ minHeight: 54, padding: 6, resize: 'vertical' }}
                value={td.text}
                onChange={(e) => patchText({ text: e.target.value })}
              />
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <select
                  id="select-prop-text-font"
                  className="select"
                  style={{ flex: 1, minWidth: 0 }}
                  value={td.fontFamily}
                  onChange={(e) => patchText({ fontFamily: e.target.value }, '글꼴 변경')}
                >
                  {allFonts.map((f) => (
                    <option key={f.id} value={f.stack} style={{ fontFamily: f.stack }}>
                      {lang === 'ko' ? f.labelKo : f.labelEn}
                    </option>
                  ))}
                  {!allFonts.some((f) => f.stack === td.fontFamily) && (
                    <option value={td.fontFamily}>{td.fontFamily}</option>
                  )}
                </select>
                <input
                  ref={fontInputRef}
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void addCustomFontFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  id="btn-upload-font"
                  className="btn sm"
                  style={{ height: 24, padding: '0 7px', flexShrink: 0 }}
                  title={lang === 'ko' ? '로컬 글꼴 파일 추가 (.ttf/.otf/.woff/.woff2)' : 'Upload local font file'}
                  onClick={() => fontInputRef.current?.click()}
                >
                  <Upload size={11} />
                  <span>{lang === 'ko' ? '글꼴' : 'Font'}</span>
                </button>
              </div>
              <input
                type="text"
                className="input"
                placeholder={lang === 'ko' ? '시스템 글꼴 직접 입력 (예: NanumGothic)' : 'Custom font name'}
                value={allFonts.some((f) => f.stack === td.fontFamily) ? '' : td.fontFamily}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (v) patchText({ fontFamily: v });
                }}
              />

              <div className="prop-grid-3">
                <label className="prop-field">
                  <span>X</span>
                  <NumberField value={Math.round(td.x)} min={-4000} max={12000} onChange={(v) => patchText({ x: v })} />
                </label>
                <label className="prop-field">
                  <span>Y</span>
                  <NumberField value={Math.round(td.y)} min={-4000} max={12000} onChange={(v) => patchText({ y: v })} />
                </label>
                <label className="prop-field">
                  <span>{t(lang, 'angle')}</span>
                  <NumberField value={Math.round(td.rotation || 0)} min={-180} max={180} suffix="°" onChange={(v) => patchText({ rotation: v })} />
                </label>
              </div>
              <div className="prop-grid-3">
                <label className="prop-field">
                  <span>{t(lang, 'size')}</span>
                  <NumberField id="input-text-size" value={td.fontSize} min={8} max={400} suffix="px" onChange={(v) => patchText({ fontSize: v })} />
                </label>
                <label className="prop-field">
                  <span>색상</span>
                  <input type="color" className="input" style={{ padding: 2 }} value={td.color?.startsWith('#') ? td.color : '#111317'} onChange={(e) => patchText({ color: e.target.value })} />
                </label>
                <label className="prop-field">
                  <span>{t(lang, 'opacity')}</span>
                  <NumberField value={Math.round((td.opacity ?? 1) * 100)} min={0} max={100} suffix="%" onChange={(v) => patchText({ opacity: v / 100 })} />
                </label>
              </div>

              <div className="prop-grid-2">
                <select className="select" value={td.fontWeight} onChange={(e) => patchText({ fontWeight: Number(e.target.value) })}>
                  {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
                <div className="segmented" style={{ width: '100%' }}>
                  {(['left', 'center', 'right'] as const).map((al) => (
                    <button key={al} className={`seg-btn ${td.align === al ? 'active' : ''}`} style={{ flex: 1, padding: 0 }} onClick={() => patchText({ align: al })}>
                      {al === 'left' ? '좌' : al === 'center' ? '중' : '우'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="prop-grid-4">
                <button className={`chip ${td.italic ? 'active' : ''}`} onClick={() => patchText({ italic: !td.italic })}>기울임</button>
                <button className={`chip ${td.underline ? 'active' : ''}`} onClick={() => patchText({ underline: !td.underline })}>밑줄</button>
                <button className={`chip ${td.strikethrough ? 'active' : ''}`} onClick={() => patchText({ strikethrough: !td.strikethrough })}>취소선</button>
                <button className={`chip ${td.vertical ? 'active' : ''}`} onClick={() => patchText({ vertical: !td.vertical })}>세로</button>
              </div>

              <div className="slider-row">
                <div className="slider-row-head">
                  <span>자간</span>
                  <NumberField id="input-text-spacing" value={td.letterSpacing} min={-20} max={80} suffix="px" compact width={50} onChange={(v) => patchText({ letterSpacing: v })} />
                </div>
                <input type="range" className="slider" min={-20} max={60} value={Math.min(60, td.letterSpacing)} onChange={(e) => patchText({ letterSpacing: Number(e.target.value) })} />
              </div>

              <div className="slider-row">
                <div className="slider-row-head">
                  <span>행간</span>
                  <NumberField id="input-text-lineheight" value={td.lineHeight} min={0.7} max={3} step={0.05} precision={2} compact width={48} onChange={(v) => patchText({ lineHeight: v })} />
                </div>
                <input type="range" className="slider" min={0.7} max={3} step={0.05} value={td.lineHeight} onChange={(e) => patchText({ lineHeight: Number(e.target.value) })} />
              </div>

              <div className="slider-row">
                <div className="slider-row-head">
                  <span>외곽선</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input type="color" style={{ width: 20, height: 18, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }} value={td.outlineColor?.startsWith('#') ? td.outlineColor : '#ffffff'} onChange={(e) => patchText({ outlineColor: e.target.value })} />
                    <NumberField value={td.outlineWidth} min={0} max={24} suffix="px" compact width={48} onChange={(v) => patchText({ outlineWidth: v })} />
                  </div>
                </div>
                <input type="range" className="slider" min={0} max={24} value={td.outlineWidth} onChange={(e) => patchText({ outlineWidth: Number(e.target.value) })} />
              </div>

              <div className="toggle-row">
                <span>배경 박스</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {Boolean(td.bgColor) && (
                    <input type="color" style={{ width: 20, height: 18, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }} value={td.bgColor?.startsWith('#') ? td.bgColor : '#1a1f29'} onChange={(e) => patchText({ bgColor: e.target.value })} />
                  )}
                  <input type="checkbox" checked={Boolean(td.bgColor)} onChange={(e) => patchText({ bgColor: e.target.checked ? '#1a1f29' : '', bgPadding: td.bgPadding ?? 12, bgRadius: td.bgRadius ?? 6 })} />
                </div>
              </div>
              {Boolean(td.bgColor) && (
                <div className="prop-grid-2">
                  <label className="prop-field">
                    <span>여백</span>
                    <NumberField value={td.bgPadding ?? 12} min={0} max={60} suffix="px" onChange={(v) => patchText({ bgPadding: v })} />
                  </label>
                  <label className="prop-field">
                    <span>둥글기</span>
                    <NumberField value={td.bgRadius ?? 6} min={0} max={48} suffix="px" onChange={(v) => patchText({ bgRadius: v })} />
                  </label>
                </div>
              )}

              <div className="toggle-row">
                <span>그림자</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {td.shadowEnabled && (
                    <input type="color" style={{ width: 20, height: 18, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }} value={td.shadowColor?.startsWith('#') ? td.shadowColor : '#000000'} onChange={(e) => patchText({ shadowColor: e.target.value })} />
                  )}
                  <input type="checkbox" checked={Boolean(td.shadowEnabled)} onChange={(e) => patchText({ shadowEnabled: e.target.checked, shadowBlur: td.shadowBlur ?? 10, shadowOffsetY: td.shadowOffsetY ?? 4 })} />
                </div>
              </div>
              {td.shadowEnabled && (
                <div className="prop-grid-3">
                  <label className="prop-field">
                    <span>흐림</span>
                    <NumberField value={td.shadowBlur ?? 10} min={0} max={60} suffix="px" onChange={(v) => patchText({ shadowBlur: v })} />
                  </label>
                  <label className="prop-field">
                    <span>X</span>
                    <NumberField value={td.shadowOffsetX ?? 0} min={-40} max={40} onChange={(v) => patchText({ shadowOffsetX: v })} />
                  </label>
                  <label className="prop-field">
                    <span>Y</span>
                    <NumberField value={td.shadowOffsetY ?? 4} min={-40} max={40} onChange={(v) => patchText({ shadowOffsetY: v })} />
                  </label>
                </div>
              )}
            </div>
          </>
        );
      })()}

      {/* Speech Bubble Properties */}
      {selectedBubble && activeLayer && (
        <>
          <div className="divider-h" />
          <div className="panel-section">
            <div className="panel-title">
              <span>말풍선 속성</span>
              <span style={{ display: 'flex', gap: 2 }}>
                <button className="icon-btn sm" onClick={() => duplicateSpeechBubble(activeLayer.id, selectedBubble.id)}><Copy size={12} /></button>
                <button className="icon-btn sm" onClick={() => deleteSpeechBubble(activeLayer.id, selectedBubble.id)}><Trash2 size={12} /></button>
              </span>
            </div>
            <textarea
              className="input"
              style={{ minHeight: 48, padding: 6 }}
              value={selectedBubble.text}
              onChange={(e) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { text: e.target.value })}
            />
            <select
              className="select"
              value={selectedBubble.style}
              onChange={(e) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { style: e.target.value as BubbleStyle })}
            >
              <option value="oval">{t(lang, 'bubbleOval')}</option>
              <option value="round-rect">{t(lang, 'bubbleRound')}</option>
              <option value="shout">{t(lang, 'bubbleShout')}</option>
              <option value="cloud">{t(lang, 'bubbleCloud')}</option>
              <option value="flash">{t(lang, 'bubbleFlash')}</option>
              <option value="narration">{t(lang, 'bubbleNarration')}</option>
            </select>
            <div className="prop-grid-3">
              <label className="prop-field">
                <span>W</span>
                <NumberField value={Math.round(selectedBubble.width)} min={56} max={2000} onChange={(v) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { width: v })} />
              </label>
              <label className="prop-field">
                <span>H</span>
                <NumberField value={Math.round(selectedBubble.height)} min={40} max={2000} onChange={(v) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { height: v })} />
              </label>
              <label className="prop-field">
                <span>글자</span>
                <NumberField value={Math.round(selectedBubble.fontSize)} min={10} max={120} onChange={(v) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { fontSize: v })} />
              </label>
            </div>
            <div className="prop-grid-2">
              <label className="prop-field">
                <span>채우기</span>
                <input type="color" className="input" style={{ padding: 2 }} value={selectedBubble.fillColor} onChange={(e) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { fillColor: e.target.value })} />
              </label>
              <label className="prop-field">
                <span>테두리</span>
                <input type="color" className="input" style={{ padding: 2 }} value={selectedBubble.strokeColor} onChange={(e) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { strokeColor: e.target.value })} />
              </label>
            </div>
            <div className="prop-grid-2">
              <button className={`chip ${selectedBubble.vertical ? 'active' : ''}`} onClick={() => updateSpeechBubble(activeLayer.id, selectedBubble.id, { vertical: !selectedBubble.vertical })}>
                {t(lang, 'verticalText')}
              </button>
              <button className={`chip ${selectedBubble.hasTail ? 'active' : ''}`} onClick={() => updateSpeechBubble(activeLayer.id, selectedBubble.id, { hasTail: !selectedBubble.hasTail })}>
                꼬리 표시
              </button>
            </div>
          </div>
        </>
      )}

      {/* Speedline Properties */}
      {activeLayer?.speedlineData && (
        <>
          <div className="divider-h" />
          <div className="panel-section">
            <div className="panel-title">집중선 / 스피드선</div>
            <div className="prop-grid-2">
              <button
                className={`chip ${activeLayer.speedlineData.kind === 'focus' ? 'active' : ''}`}
                onClick={() => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, kind: 'focus' } })}
              >
                {t(lang, 'focusLines')}
              </button>
              <button
                className={`chip ${activeLayer.speedlineData.kind === 'parallel' ? 'active' : ''}`}
                onClick={() => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, kind: 'parallel' } })}
              >
                {t(lang, 'parallelLines')}
              </button>
            </div>
            <div className="slider-row">
              <div className="slider-row-head">
                <span>{t(lang, 'density')}</span>
                <NumberField value={activeLayer.speedlineData.density} min={20} max={220} compact width={46} onChange={(v) => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, density: v } })} />
              </div>
              <input type="range" className="slider" min={20} max={220} value={activeLayer.speedlineData.density} onChange={(e) => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, density: Number(e.target.value) } })} />
            </div>
            <div className="slider-row">
              <div className="slider-row-head">
                <span>{t(lang, 'innerRadius')}</span>
                <NumberField value={Math.round(activeLayer.speedlineData.innerRadius)} min={20} max={1200} compact width={50} onChange={(v) => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, innerRadius: v } })} />
              </div>
              <input type="range" className="slider" min={40} max={600} value={Math.min(600, activeLayer.speedlineData.innerRadius)} onChange={(e) => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, innerRadius: Number(e.target.value) } })} />
            </div>
            <div className="slider-row">
              <div className="slider-row-head">
                <span>{t(lang, 'angle')}</span>
                <NumberField value={activeLayer.speedlineData.angle} min={-180} max={180} suffix="°" compact width={50} onChange={(v) => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, angle: v } })} />
              </div>
              <input type="range" className="slider" min={-180} max={180} value={activeLayer.speedlineData.angle} onChange={(e) => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, angle: Number(e.target.value) } })} />
            </div>
            <button
              className="btn sm"
              onClick={() => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, seed: Math.floor(Math.random() * 99999) } })}
            >
              <RefreshCw size={12} />{t(lang, 'regenerateSeed')}
            </button>
          </div>
        </>
      )}

      {/* Comic Layout Quick Templates */}
      <div className="divider-h" />
      <div className="panel-section">
        <div className="panel-title">
          <span>{t(lang, 'comicLayouts')}</span>
          <button className="btn sm" style={{ height: 20, fontSize: 10 }} onClick={() => addComicPanel()}>
            <Plus size={10} />{lang === 'ko' ? '새 컷' : 'Add'}
          </button>
        </div>
        <div className="prop-grid-2">
          <button className="btn sm" onClick={() => applyComicLayout('4koma')}>{t(lang, 'layout4koma')}</button>
          <button className="btn sm" onClick={() => applyComicLayout('manga5')}>{t(lang, 'layoutManga5')}</button>
          <button className="btn sm" onClick={() => applyComicLayout('action')}>{t(lang, 'layoutAction')}</button>
          <button className="btn sm" onClick={() => applyComicLayout('webtoon')}>{t(lang, 'layoutWebtoon')}</button>
        </div>
      </div>

      {/* Layer Effects */}
      {isDrawableLayer(activeLayer) && (
        <>
          <div className="divider-h" />
          <div className="panel-section">
            <div className="panel-title">레이어 효과</div>
            <div className="toggle-row">
              <span>{t(lang, 'screentone')}</span>
              <input
                type="checkbox"
                checked={activeLayer.effects.screentone.enabled}
                onChange={(e) =>
                  updateLayer(activeLayer.id, {
                    effects: { ...activeLayer.effects, screentone: { ...activeLayer.effects.screentone, enabled: e.target.checked } },
                  })
                }
              />
            </div>
            {activeLayer.effects.screentone.enabled && (
              <>
                <select
                  className="select"
                  value={activeLayer.effects.screentone.pattern}
                  onChange={(e) =>
                    updateLayer(activeLayer.id, {
                      effects: { ...activeLayer.effects, screentone: { ...activeLayer.effects.screentone, pattern: e.target.value as ScreentonePattern } },
                    })
                  }
                >
                  <option value="dot">망점 (Dot)</option>
                  <option value="line">선형 (Line)</option>
                  <option value="cross">크로스 해칭 (Cross)</option>
                  <option value="noise">노이즈 (Grain)</option>
                </select>
                <div className="prop-grid-2">
                  <label className="prop-field">
                    <span>선 수 (LPI)</span>
                    <NumberField value={activeLayer.effects.screentone.frequency} min={10} max={72} onChange={(v) => updateLayer(activeLayer.id, { effects: { ...activeLayer.effects, screentone: { ...activeLayer.effects.screentone, frequency: v } } })} />
                  </label>
                  <label className="prop-field">
                    <span>각도</span>
                    <NumberField value={activeLayer.effects.screentone.angle} min={0} max={180} suffix="°" onChange={(v) => updateLayer(activeLayer.id, { effects: { ...activeLayer.effects, screentone: { ...activeLayer.effects.screentone, angle: v } } })} />
                  </label>
                </div>
              </>
            )}

            <div className="toggle-row">
              <span>{t(lang, 'borderEffect')}</span>
              <input
                type="checkbox"
                checked={activeLayer.effects.border.enabled}
                onChange={(e) =>
                  updateLayer(activeLayer.id, {
                    effects: { ...activeLayer.effects, border: { ...activeLayer.effects.border, enabled: e.target.checked } },
                  })
                }
              />
            </div>
            {activeLayer.effects.border.enabled && (
              <div className="prop-grid-2">
                <label className="prop-field">
                  <span>두께</span>
                  <NumberField value={activeLayer.effects.border.width} min={1} max={32} suffix="px" onChange={(v) => updateLayer(activeLayer.id, { effects: { ...activeLayer.effects, border: { ...activeLayer.effects.border, width: v } } })} />
                </label>
                <label className="prop-field">
                  <span>색상</span>
                  <input type="color" className="input" style={{ padding: 2 }} value={activeLayer.effects.border.color} onChange={(e) => updateLayer(activeLayer.id, { effects: { ...activeLayer.effects, border: { ...activeLayer.effects.border, color: e.target.value } } })} />
                </label>
              </div>
            )}

            <div className="toggle-row">
              <span>{t(lang, 'dropShadow')}</span>
              <input
                type="checkbox"
                checked={activeLayer.effects.dropShadow.enabled}
                onChange={(e) =>
                  updateLayer(activeLayer.id, {
                    effects: { ...activeLayer.effects, dropShadow: { ...activeLayer.effects.dropShadow, enabled: e.target.checked } },
                  })
                }
              />
            </div>
            {activeLayer.effects.dropShadow.enabled && (
              <div className="prop-grid-3">
                <label className="prop-field">
                  <span>흐림</span>
                  <NumberField value={activeLayer.effects.dropShadow.blur} min={0} max={60} onChange={(v) => updateLayer(activeLayer.id, { effects: { ...activeLayer.effects, dropShadow: { ...activeLayer.effects.dropShadow, blur: v } } })} />
                </label>
                <label className="prop-field">
                  <span>X</span>
                  <NumberField value={activeLayer.effects.dropShadow.offsetX} min={-40} max={40} onChange={(v) => updateLayer(activeLayer.id, { effects: { ...activeLayer.effects, dropShadow: { ...activeLayer.effects.dropShadow, offsetX: v } } })} />
                </label>
                <label className="prop-field">
                  <span>Y</span>
                  <NumberField value={activeLayer.effects.dropShadow.offsetY} min={-40} max={40} onChange={(v) => updateLayer(activeLayer.id, { effects: { ...activeLayer.effects, dropShadow: { ...activeLayer.effects.dropShadow, offsetY: v } } })} />
                </label>
              </div>
            )}

            <div className="toggle-row">
              <span>{t(lang, 'outerGlow')}</span>
              <input
                type="checkbox"
                checked={activeLayer.effects.outerGlow.enabled}
                onChange={(e) =>
                  updateLayer(activeLayer.id, {
                    effects: { ...activeLayer.effects, outerGlow: { ...activeLayer.effects.outerGlow, enabled: e.target.checked } },
                  })
                }
              />
            </div>
            {activeLayer.effects.outerGlow.enabled && (
              <div className="prop-grid-2">
                <label className="prop-field">
                  <span>흐림</span>
                  <NumberField value={activeLayer.effects.outerGlow.blur} min={0} max={60} suffix="px" onChange={(v) => updateLayer(activeLayer.id, { effects: { ...activeLayer.effects, outerGlow: { ...activeLayer.effects.outerGlow, blur: v } } })} />
                </label>
                <label className="prop-field">
                  <span>색상</span>
                  <input type="color" className="input" style={{ padding: 2 }} value={activeLayer.effects.outerGlow.color} onChange={(e) => updateLayer(activeLayer.id, { effects: { ...activeLayer.effects, outerGlow: { ...activeLayer.effects.outerGlow, color: e.target.value } } })} />
                </label>
              </div>
            )}
          </div>
        </>
      )}

      {/* Rulers */}
      <div className="divider-h" />
      <div className="panel-section">
        <div className="panel-title">{t(lang, 'symmetry')} & {t(lang, 'perspective')}</div>
        <select
          className="select"
          value={doc.rulers.symmetry.mode}
          onChange={(e) => updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, mode: e.target.value as SymmetryMode } }))}
        >
          <option value="none">대칭 OFF</option>
          <option value="vertical">수직 대칭</option>
          <option value="horizontal">수평 대칭</option>
          <option value="quadrant">4분면 대칭</option>
          <option value="radial">방사형 (N분할)</option>
          <option value="kaleidoscope">만화경 (거울 N분할)</option>
        </select>
        {(doc.rulers.symmetry.mode === 'radial' || doc.rulers.symmetry.mode === 'kaleidoscope') && (
          <div className="slider-row">
            <div className="slider-row-head">
              <span>분할 수</span>
              <NumberField value={doc.rulers.symmetry.slices} min={2} max={16} compact width={44} onChange={(v) => updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, slices: v } }))} />
            </div>
            <input type="range" className="slider" min={2} max={16} value={doc.rulers.symmetry.slices} onChange={(e) => updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, slices: Number(e.target.value) } }))} />
          </div>
        )}
        <select
          className="select"
          value={doc.rulers.perspective.mode}
          onChange={(e) => updateRulers((r) => ({ ...r, perspective: { ...r.perspective, mode: e.target.value as PerspectiveMode } }))}
        >
          <option value="none">원근 자 OFF</option>
          <option value="1pt">1점 투시</option>
          <option value="2pt">2점 투시</option>
          <option value="3pt">3점 투시</option>
        </select>
        {doc.rulers.perspective.mode !== 'none' && (
          <div className="toggle-row">
            <span>브러시 투시선 스냅</span>
            <input
              type="checkbox"
              checked={doc.rulers.perspective.snapEnabled}
              onChange={(e) => updateRulers((r) => ({ ...r, perspective: { ...r.perspective, snapEnabled: e.target.checked } }))}
            />
          </div>
        )}
        <div className="toggle-row">
          <span>{lang === 'ko' ? '삼분할 구도 가이드' : 'Rule of Thirds'}</span>
          <input
            id="toggle-guide-thirds"
            type="checkbox"
            checked={Boolean(doc.rulers.guides?.ruleOfThirds)}
            onChange={(e) =>
              updateRulers((r) => ({
                ...r,
                guides: { ...(r.guides ?? { ruleOfThirds: false, centerCross: false, safeMargin: false }), ruleOfThirds: e.target.checked },
              }))
            }
          />
        </div>
        <div className="toggle-row">
          <span>{lang === 'ko' ? '중앙 십자 가이드' : 'Center Cross'}</span>
          <input
            id="toggle-guide-center"
            type="checkbox"
            checked={Boolean(doc.rulers.guides?.centerCross)}
            onChange={(e) =>
              updateRulers((r) => ({
                ...r,
                guides: { ...(r.guides ?? { ruleOfThirds: false, centerCross: false, safeMargin: false }), centerCross: e.target.checked },
              }))
            }
          />
        </div>
      </div>
    </div>
  );
};

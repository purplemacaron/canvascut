import React from 'react';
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
  Square,
  SquareDot,
  Trash2,
} from 'lucide-react';
import { getComicPanelBounds, scaleComicPanel } from '../../engine/TransformEngine';
import { t } from '../../i18n/translations';
import { useStudioStore } from '../../store/useStudioStore';
import type { BubbleStyle, PerspectiveMode, ScreentonePattern, SymmetryMode } from '../../types/document';

export const PropertiesPanel: React.FC = () => {
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const selectedObjectIds = useStudioStore((s) => s.selectedObjectIds);
  const selectedBubbleId = useStudioStore((s) => s.selectedBubbleId);
  const selectedPanelRef = useStudioStore((s) => s.selectedPanelRef);
  const linkComicGutters = useStudioStore((s) => s.linkComicGutters);

  const updateLayer = useStudioStore((s) => s.updateLayer);
  const updateVectorObject = useStudioStore((s) => s.updateVectorObject);
  const duplicateVectorObject = useStudioStore((s) => s.duplicateVectorObject);
  const alignSelectedObjects = useStudioStore((s) => s.alignSelectedObjects);
  const distributeSelectedObjects = useStudioStore((s) => s.distributeSelectedObjects);
  const autoLayoutSelectedObjects = useStudioStore((s) => s.autoLayoutSelectedObjects);
  const booleanSelectedObjects = useStudioStore((s) => s.booleanSelectedObjects);
  const applyComicLayout = useStudioStore((s) => s.applyComicLayout);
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

  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);
  const selectedVector =
    activeLayer?.type === 'vector'
      ? activeLayer.vectorObjects?.find((o) => o.id === selectedObjectIds[0])
      : undefined;
  const selectedBubble =
    activeLayer?.type === 'comic-bubble'
      ? activeLayer.comicBubbles?.find((b) => b.id === (selectedBubbleId ?? activeLayer.comicBubbles?.[0]?.id))
      : undefined;
  const panelLayer = selectedPanelRef
    ? doc.layers.find((l) => l.id === selectedPanelRef.layerId)
    : activeLayer?.type === 'comic-panel'
      ? activeLayer
      : undefined;
  const selectedPanel = selectedPanelRef && panelLayer?.comicPanels
    ? panelLayer.comicPanels.find((p) => p.id === selectedPanelRef.panelId)
    : panelLayer?.comicPanels?.[0];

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
                      <input
                        type="number"
                        className="input mono"
                        value={Math.round(b.width)}
                        onChange={(e) => {
                          const nw = Math.max(40, Number(e.target.value));
                          const scaled = scaleComicPanel(selectedPanel, b, { ...b, width: nw });
                          updateComicPanel(panelLayer.id, selectedPanel.id, { points: scaled.points });
                        }}
                      />
                    </label>
                    <label className="prop-field">
                      <span>H</span>
                      <input
                        type="number"
                        className="input mono"
                        value={Math.round(b.height)}
                        onChange={(e) => {
                          const nh = Math.max(40, Number(e.target.value));
                          const scaled = scaleComicPanel(selectedPanel, b, { ...b, height: nh });
                          updateComicPanel(panelLayer.id, selectedPanel.id, { points: scaled.points });
                        }}
                      />
                    </label>
                  </div>

                  <div className="slider-row">
                    <div className="slider-row-head">
                      <span>{lang === 'ko' ? '테두리 두께' : 'Border'}</span>
                      <strong>{Math.round(selectedPanel.borderWidth)}px</strong>
                    </div>
                    <input
                      type="range"
                      className="slider"
                      min={0}
                      max={20}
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
      {selectedVector && (
        <>
          <div className="divider-h" />
          <div className="panel-section">
            <div className="panel-title">
              <span>벡터 · {selectedVector.name}</span>
              <button className="icon-btn sm" title={t(lang, 'duplicate')} onClick={() => duplicateVectorObject(selectedVector.id)}>
                <Copy size={12} />
              </button>
            </div>
            <div className="prop-grid-2">
              <label className="prop-field">
                <span>X</span>
                <input type="number" className="input mono" value={Math.round(selectedVector.x)} onChange={(e) => updateVectorObject(selectedVector.id, { x: Number(e.target.value) })} />
              </label>
              <label className="prop-field">
                <span>Y</span>
                <input type="number" className="input mono" value={Math.round(selectedVector.y)} onChange={(e) => updateVectorObject(selectedVector.id, { y: Number(e.target.value) })} />
              </label>
              <label className="prop-field">
                <span>W</span>
                <input type="number" className="input mono" value={Math.round(selectedVector.width)} onChange={(e) => updateVectorObject(selectedVector.id, { width: Math.max(4, Number(e.target.value)) })} />
              </label>
              <label className="prop-field">
                <span>H</span>
                <input type="number" className="input mono" value={Math.round(selectedVector.height)} onChange={(e) => updateVectorObject(selectedVector.id, { height: Math.max(4, Number(e.target.value)) })} />
              </label>
            </div>
            <div className="slider-row">
              <div className="slider-row-head"><span>{t(lang, 'angle')}</span><strong>{Math.round(selectedVector.rotation || 0)}°</strong></div>
              <input type="range" className="slider" min={-180} max={180} value={selectedVector.rotation || 0} onChange={(e) => updateVectorObject(selectedVector.id, { rotation: Number(e.target.value) })} />
            </div>
            <div className="prop-grid-2">
              <label className="prop-field">
                <span>{t(lang, 'fill')}</span>
                <input
                  type="color"
                  className="input"
                  style={{ padding: 2 }}
                  value={selectedVector.fill.color?.startsWith('#') ? selectedVector.fill.color : '#2f80ed'}
                  onChange={(e) => updateVectorObject(selectedVector.id, { fill: { ...selectedVector.fill, type: 'solid', color: e.target.value } })}
                />
              </label>
              <label className="prop-field">
                <span>{t(lang, 'stroke')}</span>
                <input
                  type="color"
                  className="input"
                  style={{ padding: 2 }}
                  value={selectedVector.stroke || '#111317'}
                  onChange={(e) => updateVectorObject(selectedVector.id, { stroke: e.target.value })}
                />
              </label>
            </div>
            <div className="slider-row">
              <div className="slider-row-head"><span>{t(lang, 'strokeWidth')}</span><strong>{selectedVector.strokeWidth}px</strong></div>
              <input type="range" className="slider" min={0} max={24} value={selectedVector.strokeWidth} onChange={(e) => updateVectorObject(selectedVector.id, { strokeWidth: Number(e.target.value) })} />
            </div>
            {selectedVector.kind === 'rect' && (
              <div className="slider-row">
                <div className="slider-row-head"><span>{t(lang, 'cornerRadius')}</span><strong>{selectedVector.cornerRadius ?? 0}px</strong></div>
                <input type="range" className="slider" min={0} max={120} value={selectedVector.cornerRadius ?? 0} onChange={(e) => updateVectorObject(selectedVector.id, { cornerRadius: Number(e.target.value) })} />
              </div>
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
      )}

      {/* Text Layer Properties */}
      {activeLayer?.type === 'text' && activeLayer.textData && (
        <>
          <div className="divider-h" />
          <div className="panel-section">
            <div className="panel-title">타이포그래피</div>
            <textarea
              className="input"
              style={{ minHeight: 54, padding: 6, resize: 'vertical' }}
              value={activeLayer.textData.text}
              onChange={(e) =>
                updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, text: e.target.value } })
              }
            />
            <select
              className="select"
              value={activeLayer.textData.fontFamily}
              onChange={(e) =>
                updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, fontFamily: e.target.value } })
              }
            >
              <option value="'Pretendard Variable', 'Pretendard', sans-serif">Pretendard</option>
              <option value="'Pretendard Variable', sans-serif">고딕 (Sans)</option>
              <option value="Georgia, serif">명조 (Serif)</option>
              <option value="'Pretendard Variable', ui-monospace, monospace">고정폭 (Mono)</option>
            </select>
            <div className="prop-grid-3">
              <label className="prop-field">
                <span>X</span>
                <input
                  type="number"
                  className="input mono"
                  value={Math.round(activeLayer.textData.x)}
                  onChange={(e) => updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, x: Number(e.target.value) } })}
                />
              </label>
              <label className="prop-field">
                <span>Y</span>
                <input
                  type="number"
                  className="input mono"
                  value={Math.round(activeLayer.textData.y)}
                  onChange={(e) => updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, y: Number(e.target.value) } })}
                />
              </label>
              <label className="prop-field">
                <span>{t(lang, 'angle')}</span>
                <input
                  type="number"
                  className="input mono"
                  value={Math.round(activeLayer.textData.rotation || 0)}
                  onChange={(e) => updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, rotation: Number(e.target.value) } })}
                />
              </label>
            </div>
            <div className="prop-grid-2">
              <label className="prop-field">
                <span>{t(lang, 'size')}</span>
                <input
                  type="number"
                  className="input mono"
                  value={activeLayer.textData.fontSize}
                  onChange={(e) =>
                    updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, fontSize: Math.max(8, Number(e.target.value)) } })
                  }
                />
              </label>
              <label className="prop-field">
                <span>색상</span>
                <input
                  type="color"
                  className="input"
                  style={{ padding: 2 }}
                  value={activeLayer.textData.color}
                  onChange={(e) =>
                    updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, color: e.target.value } })
                  }
                />
              </label>
            </div>
            <div className="prop-grid-2">
              <select
                className="select"
                value={activeLayer.textData.fontWeight}
                onChange={(e) => updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, fontWeight: Number(e.target.value) } })}
              >
                <option value={400}>Regular (400)</option>
                <option value={500}>Medium (500)</option>
                <option value={600}>SemiBold (600)</option>
                <option value={700}>Bold (700)</option>
                <option value={800}>ExtraBold (800)</option>
                <option value={900}>Black (900)</option>
              </select>
              <div className="segmented" style={{ width: '100%' }}>
                {(['left', 'center', 'right'] as const).map((al) => (
                  <button
                    key={al}
                    className={`seg-btn ${activeLayer.textData!.align === al ? 'active' : ''}`}
                    style={{ flex: 1, padding: 0 }}
                    onClick={() => updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, align: al } })}
                  >
                    {al === 'left' ? '좌' : al === 'center' ? '중' : '우'}
                  </button>
                ))}
              </div>
            </div>
            <div className="slider-row">
              <div className="slider-row-head"><span>외곽선 두께</span><strong>{activeLayer.textData.outlineWidth}px</strong></div>
              <input
                type="range"
                className="slider"
                min={0}
                max={12}
                value={activeLayer.textData.outlineWidth}
                onChange={(e) =>
                  updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, outlineWidth: Number(e.target.value) } })
                }
              />
            </div>
            <button
              className={`chip ${activeLayer.textData.vertical ? 'active' : ''}`}
              onClick={() =>
                updateLayer(activeLayer.id, { textData: { ...activeLayer.textData!, vertical: !activeLayer.textData!.vertical } })
              }
            >
              {t(lang, 'verticalText')}
            </button>
          </div>
        </>
      )}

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
                <input type="number" className="input mono" value={Math.round(selectedBubble.width)} onChange={(e) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { width: Math.max(56, Number(e.target.value)) })} />
              </label>
              <label className="prop-field">
                <span>H</span>
                <input type="number" className="input mono" value={Math.round(selectedBubble.height)} onChange={(e) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { height: Math.max(40, Number(e.target.value)) })} />
              </label>
              <label className="prop-field">
                <span>글자</span>
                <input type="number" className="input mono" value={Math.round(selectedBubble.fontSize)} onChange={(e) => updateSpeechBubble(activeLayer.id, selectedBubble.id, { fontSize: Math.max(10, Number(e.target.value)) })} />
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
              <button
                className={`chip ${selectedBubble.vertical ? 'active' : ''}`}
                onClick={() => updateSpeechBubble(activeLayer.id, selectedBubble.id, { vertical: !selectedBubble.vertical })}
              >
                {t(lang, 'verticalText')}
              </button>
              <button
                className={`chip ${selectedBubble.hasTail ? 'active' : ''}`}
                onClick={() => updateSpeechBubble(activeLayer.id, selectedBubble.id, { hasTail: !selectedBubble.hasTail })}
              >
                꼬리 표시
              </button>
            </div>
          </div>
        </>
      )}

      {/* Speedline Properties */}
      {activeLayer?.type === 'speedline' && activeLayer.speedlineData && (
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
              <div className="slider-row-head"><span>{t(lang, 'density')}</span><strong>{activeLayer.speedlineData.density}</strong></div>
              <input type="range" className="slider" min={20} max={220} value={activeLayer.speedlineData.density} onChange={(e) => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, density: Number(e.target.value) } })} />
            </div>
            <div className="slider-row">
              <div className="slider-row-head"><span>{t(lang, 'innerRadius')}</span><strong>{Math.round(activeLayer.speedlineData.innerRadius)}</strong></div>
              <input type="range" className="slider" min={40} max={600} value={activeLayer.speedlineData.innerRadius} onChange={(e) => updateLayer(activeLayer.id, { speedlineData: { ...activeLayer.speedlineData!, innerRadius: Number(e.target.value) } })} />
            </div>
            <div className="slider-row">
              <div className="slider-row-head"><span>{t(lang, 'angle')}</span><strong>{activeLayer.speedlineData.angle}°</strong></div>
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
      {activeLayer && activeLayer.type !== 'folder' && activeLayer.type !== 'adjustment' && (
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
                <div className="slider-row">
                  <div className="slider-row-head"><span>선 수 (LPI)</span><strong>{activeLayer.effects.screentone.frequency}</strong></div>
                  <input
                    type="range"
                    className="slider"
                    min={10}
                    max={72}
                    value={activeLayer.effects.screentone.frequency}
                    onChange={(e) =>
                      updateLayer(activeLayer.id, {
                        effects: { ...activeLayer.effects, screentone: { ...activeLayer.effects.screentone, frequency: Number(e.target.value) } },
                      })
                    }
                  />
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
            <div className="slider-row-head"><span>분할 수</span><strong>{doc.rulers.symmetry.slices}</strong></div>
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
      </div>
    </div>
  );
};

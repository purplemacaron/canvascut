import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Film,
  Folder,
  Image as ImageIcon,
  Layers as LayersIcon,
  Lock,
  Merge,
  MessageSquare,
  Pencil,
  Plus,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Type,
  Unlock,
  Zap,
} from 'lucide-react';
import { blendLabel, t } from '../../i18n/translations';
import { engine, getBlendModeList, useStudioStore } from '../../store/useStudioStore';
import type { BlendMode, Layer, LayerType } from '../../types/document';

const LayerThumb: React.FC<{ layer: Layer; frame: number; version: number }> = ({ layer, frame, version }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || layer.type !== 'raster') return;
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, frame, false);
    const thumb = engine.buffers.generateThumb(key, 32, 26);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, el.width, el.height);
    if (thumb) ctx.drawImage(thumb, 0, 0, el.width, el.height);
  }, [layer.id, layer.type, layer.isAnimated, frame, version]);

  if (layer.type === 'raster') {
    return <canvas ref={ref} width={32} height={26} />;
  }
  const iconStyle = { color: 'var(--text-secondary)' };
  const iconMap: Record<LayerType, React.ReactNode> = {
    raster: <ImageIcon size={13} style={iconStyle} />,
    vector: <LayersIcon size={13} style={iconStyle} />,
    text: <Type size={13} style={iconStyle} />,
    'comic-panel': <Scissors size={13} style={iconStyle} />,
    'comic-bubble': <MessageSquare size={13} style={iconStyle} />,
    speedline: <Zap size={13} style={iconStyle} />,
    adjustment: <SlidersHorizontal size={13} style={iconStyle} />,
    folder: <Folder size={13} style={iconStyle} />,
  };
  return iconMap[layer.type];
};

export const LayersPanel: React.FC = () => {
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const editingMaskLayerId = useStudioStore((s) => s.editingMaskLayerId);
  const renderVersion = useStudioStore((s) => s.renderVersion);

  const selectLayer = useStudioStore((s) => s.selectLayer);
  const toggleEditingMask = useStudioStore((s) => s.toggleEditingMask);
  const addLayer = useStudioStore((s) => s.addLayer);
  const deleteLayer = useStudioStore((s) => s.deleteLayer);
  const duplicateLayer = useStudioStore((s) => s.duplicateLayer);
  const mergeLayerDown = useStudioStore((s) => s.mergeLayerDown);
  const mergeVisibleLayers = useStudioStore((s) => s.mergeVisibleLayers);
  const moveLayerStep = useStudioStore((s) => s.moveLayerStep);
  const reorderLayer = useStudioStore((s) => s.reorderLayer);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const setBackgroundColor = useStudioStore((s) => s.setBackgroundColor);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);

  const [showAddMenu, setShowAddMenu] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const commitRename = (layerId: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) updateLayer(layerId, { name: trimmed }, '레이어 이름 변경');
    setRenamingId(null);
  };

  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);
  const activeIdx = doc.layers.findIndex((l) => l.id === activeLayerId);
  const reversedLayers = [...doc.layers].reverse();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {activeLayer && (
        <div className="panel-section">
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select
              className="select"
              style={{ flex: 1 }}
              value={activeLayer.blendMode}
              onChange={(e) => updateLayer(activeLayer.id, { blendMode: e.target.value as BlendMode }, '블렌드 모드 변경')}
            >
              {getBlendModeList().map((m) => (
                <option key={m} value={m}>{blendLabel(lang, m)}</option>
              ))}
            </select>
            <span className="mono" style={{ width: 34, textAlign: 'right', fontSize: 10.5 }}>
              {Math.round(activeLayer.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            className="slider"
            min={0}
            max={1}
            step={0.01}
            value={activeLayer.opacity}
            onChange={(e) => updateLayer(activeLayer.id, { opacity: Number(e.target.value) })}
          />
          <div className="layer-toolbar">
            <button
              className={`chip ${activeLayer.clippingMask ? 'active' : ''}`}
              onClick={() => updateLayer(activeLayer.id, { clippingMask: !activeLayer.clippingMask }, '클리핑 마스크')}
            >
              {lang === 'ko' ? '클리핑' : 'Clip'}
            </button>
            <button
              className={`chip ${activeLayer.alphaLock ? 'active' : ''}`}
              onClick={() => updateLayer(activeLayer.id, { alphaLock: !activeLayer.alphaLock })}
            >
              {lang === 'ko' ? '알파' : 'Alpha'}
            </button>
            <button
              className={`chip ${activeLayer.maskEnabled ? 'active' : ''}`}
              onClick={() => {
                if (!activeLayer.maskEnabled) {
                  updateLayer(activeLayer.id, { maskEnabled: true }, '레이어 마스크 추가');
                }
                toggleEditingMask(activeLayer.id);
              }}
            >
              {editingMaskLayerId === activeLayer.id ? (lang === 'ko' ? '마스크*' : 'Mask*') : (lang === 'ko' ? '마스크' : 'Mask')}
            </button>
            <button
              id="btn-layer-ref"
              className={`chip ${activeLayer.isReference ? 'active' : ''}`}
              onClick={() => updateLayer(activeLayer.id, { isReference: !activeLayer.isReference }, '참조 레이어 토글')}
              title={lang === 'ko' ? '채우기·마술봉 참조 레이어로 지정' : 'Use as reference layer for Fill & Wand'}
            >
              {t(lang, 'refLayer')}
            </button>
            <button
              className={`chip ${activeLayer.effects?.screentone?.enabled ? 'active' : ''}`}
              onClick={() =>
                updateLayer(
                  activeLayer.id,
                  {
                    effects: {
                      ...activeLayer.effects,
                      screentone: {
                        ...activeLayer.effects.screentone,
                        enabled: !activeLayer.effects.screentone.enabled,
                      },
                    },
                  },
                  '스크린톤 토글'
                )
              }
            >
              {lang === 'ko' ? '톤' : 'Tone'}
            </button>
            <button
              className={`chip ${activeLayer.effects?.border?.enabled ? 'active' : ''}`}
              onClick={() =>
                updateLayer(
                  activeLayer.id,
                  {
                    effects: {
                      ...activeLayer.effects,
                      border: {
                        ...activeLayer.effects.border,
                        enabled: !activeLayer.effects.border.enabled,
                      },
                    },
                  },
                  '테두리 효과 토글'
                )
              }
            >
              {lang === 'ko' ? '외곽선' : 'Edge'}
            </button>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: 'wrap' }}>
        <button className="btn sm primary" id="btn-add-layer-menu" onClick={() => setShowAddMenu((v) => !v)}>
          <Plus size={12} />
          {lang === 'ko' ? '새 레이어' : 'New Layer'}
        </button>
        <div style={{ display: 'flex', gap: 1 }}>
          <button
            id="btn-layer-up"
            className="icon-btn sm"
            title={t(lang, 'moveLayerUp')}
            disabled={!activeLayer || activeIdx >= doc.layers.length - 1}
            onClick={() => activeLayer && moveLayerStep(activeLayer.id, 'up')}
          >
            <ChevronUp size={14} />
          </button>
          <button
            id="btn-layer-down"
            className="icon-btn sm"
            title={t(lang, 'moveLayerDown')}
            disabled={!activeLayer || activeIdx <= 0}
            onClick={() => activeLayer && moveLayerStep(activeLayer.id, 'down')}
          >
            <ChevronDown size={14} />
          </button>
          <button
            id="btn-layer-rename"
            className="icon-btn sm"
            title={t(lang, 'renameLayer')}
            disabled={!activeLayer}
            onClick={() => {
              if (!activeLayer) return;
              setRenamingId(activeLayer.id);
              setRenameDraft(activeLayer.name);
            }}
          >
            <Pencil size={12} />
          </button>
          <button
            className="icon-btn sm"
            title={t(lang, 'duplicate')}
            onClick={() => activeLayer && duplicateLayer(activeLayer.id)}
          >
            <Copy size={12} />
          </button>
          <button
            className="icon-btn sm"
            title={t(lang, 'mergeDown')}
            onClick={() => activeLayer && mergeLayerDown(activeLayer.id)}
          >
            <Merge size={12} />
          </button>
          <button
            id="btn-merge-visible"
            className="icon-btn sm"
            title={t(lang, 'mergeVisible')}
            onClick={() => mergeVisibleLayers()}
          >
            <LayersIcon size={12} />
          </button>
          <button
            className="icon-btn sm"
            title={t(lang, 'delete')}
            disabled={doc.layers.length <= 1}
            onClick={() => activeLayer && deleteLayer(activeLayer.id)}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      {showAddMenu && (
        <div className="add-layer-menu">
          <button className="btn sm" onClick={() => { addLayer('raster'); setShowAddMenu(false); }}><ImageIcon size={12} />{t(lang, 'addRaster')}</button>
          <button className="btn sm" onClick={() => { addLayer('vector'); setShowAddMenu(false); }}><LayersIcon size={12} />{t(lang, 'addVector')}</button>
          <button className="btn sm" onClick={() => { addLayer('text'); setShowAddMenu(false); }}><Type size={12} />{t(lang, 'addText')}</button>
          <button className="btn sm" onClick={() => { addLayer('comic-panel'); setShowAddMenu(false); }}><Scissors size={12} />{t(lang, 'addComicPanel')}</button>
          <button className="btn sm" onClick={() => { addLayer('comic-bubble'); setShowAddMenu(false); }}><MessageSquare size={12} />{t(lang, 'addComicBubble')}</button>
          <button className="btn sm" onClick={() => { addLayer('speedline'); setShowAddMenu(false); }}><Zap size={12} />{t(lang, 'addSpeedline')}</button>
          <button className="btn sm" onClick={() => { setActiveModal('filter'); setShowAddMenu(false); }}><SlidersHorizontal size={12} />{t(lang, 'addAdjustment')}</button>
          <button className="btn sm" onClick={() => { addLayer('folder'); setShowAddMenu(false); }}><Folder size={12} />{t(lang, 'addFolder')}</button>
        </div>
      )}

      <div className="layer-list">
        {reversedLayers.map((layer) => (
          <div
            key={layer.id}
            draggable={renamingId !== layer.id}
            onDragStart={() => setDragId(layer.id)}
            onDragOver={(e) => { e.preventDefault(); setDragOverId(layer.id); }}
            onDragLeave={() => setDragOverId(null)}
            onDrop={() => {
              if (dragId && dragId !== layer.id) reorderLayer(dragId, layer.id);
              setDragId(null);
              setDragOverId(null);
            }}
            className={`layer-row ${layer.id === activeLayerId ? 'active' : ''} ${layer.clippingMask ? 'clipped' : ''} ${dragOverId === layer.id ? 'drag-over' : ''}`}
            onClick={() => selectLayer(layer.id)}
          >
            <button
              className="icon-btn sm"
              onClick={(e) => {
                e.stopPropagation();
                updateLayer(layer.id, { visible: !layer.visible });
              }}
            >
              {layer.visible ? <Eye size={13} /> : <EyeOff size={13} style={{ opacity: 0.35 }} />}
            </button>

            <div className="layer-thumb">
              <LayerThumb layer={layer} frame={doc.animation.currentFrame} version={renderVersion} />
            </div>

            <div className="layer-meta">
              {renamingId === layer.id ? (
                <input
                  autoFocus
                  className="input"
                  style={{ height: 20, padding: '0 4px', fontSize: 11, width: '100%' }}
                  value={renameDraft}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => commitRename(layer.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename(layer.id);
                    else if (e.key === 'Escape') setRenamingId(null);
                  }}
                />
              ) : (
                <span
                  className="layer-name"
                  title={lang === 'ko' ? '더블클릭: 이름 변경' : 'Double-click to rename'}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setRenamingId(layer.id);
                    setRenameDraft(layer.name);
                  }}
                >
                  {layer.name}
                </span>
              )}
              <span className="layer-sub">
                <span>{blendLabel(lang, layer.blendMode)} · {Math.round(layer.opacity * 100)}%</span>
                {layer.isReference && <span className="layer-badge on">REF</span>}
                {layer.clippingMask && <span className="layer-badge on">CLIP</span>}
                {layer.alphaLock && <span className="layer-badge on">α</span>}
                {layer.maskEnabled && <span className="layer-badge on">M</span>}
                {layer.effects?.screentone?.enabled && <span className="layer-badge on">TONE</span>}
                {layer.isAnimated && <Film size={10} style={{ color: 'var(--accent)' }} />}
              </span>
            </div>

            <button
              className="icon-btn sm"
              onClick={(e) => {
                e.stopPropagation();
                updateLayer(layer.id, { locked: !layer.locked });
              }}
            >
              {layer.locked ? <Lock size={12} style={{ color: 'var(--accent)' }} /> : <Unlock size={12} style={{ opacity: 0.32 }} />}
            </button>
          </div>
        ))}

        <div className="layer-row" style={{ marginTop: 4 }}>
          <div className="layer-thumb" style={{ background: doc.backgroundColor === 'transparent' ? undefined : doc.backgroundColor }} />
          <div className="layer-meta">
            <span className="layer-name">{t(lang, 'background')}</span>
            <span className="layer-sub">{doc.backgroundColor === 'transparent' ? t(lang, 'transparentBg') : doc.backgroundColor}</span>
          </div>
          <input
            type="color"
            value={doc.backgroundColor === 'transparent' ? '#ffffff' : doc.backgroundColor}
            onChange={(e) => setBackgroundColor(e.target.value)}
            style={{ width: 20, height: 20, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
          />
          <button
            className={`chip ${doc.backgroundColor === 'transparent' ? 'active' : ''}`}
            onClick={() => setBackgroundColor(doc.backgroundColor === 'transparent' ? '#ffffff' : 'transparent')}
          >
            {lang === 'ko' ? '투명' : 'None'}
          </button>
        </div>
      </div>
    </div>
  );
};

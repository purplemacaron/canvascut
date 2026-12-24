import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Film,
  Folder,
  ImagePlus,
  Layers as LayersIcon,
  Lock,
  Merge,
  MoreHorizontal,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Upload,
  Zap,
} from 'lucide-react';
import { blendLabel, t } from '../../i18n/translations';
import { engine, getBlendModeList, useStudioStore } from '../../store/useStudioStore';
import { isDrawableLayer, type BlendMode, type Layer } from '../../types/document';
import { NumberField } from '../NumberField';

const LayerThumb: React.FC<{ layer: Layer; frame: number; version: number }> = ({ layer, frame, version }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const doc = useStudioStore((s) => s.doc);
  useEffect(() => {
    const el = ref.current;
    if (!el || !isDrawableLayer(layer)) return;
    const thumb = engine.compositor.renderLayerThumb(layer, doc, frame, 32, 26);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, el.width, el.height);
    if (thumb) ctx.drawImage(thumb, 0, 0, el.width, el.height);
  }, [layer, doc, frame, version]);

  const iconStyle = { color: 'var(--text-secondary)' };
  if (layer.type === 'folder') return <Folder size={13} style={iconStyle} />;
  if (layer.type === 'adjustment') return <SlidersHorizontal size={13} style={iconStyle} />;
  return <canvas ref={ref} width={32} height={26} />;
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
  const importFiles = useStudioStore((s) => s.importFiles);
  const rasterizeLayer = useStudioStore((s) => s.rasterizeLayer);
  const selectLayerAlpha = useStudioStore((s) => s.selectLayerAlpha);
  const flipLayer = useStudioStore((s) => s.flipLayer);
  const rotateLayer90 = useStudioStore((s) => s.rotateLayer90);

  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const newLayerUploadRef = useRef<HTMLInputElement>(null);
  const activeLayerUploadRef = useRef<HTMLInputElement>(null);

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
            <NumberField
              id="input-layer-opacity"
              value={Math.round(activeLayer.opacity * 100)}
              min={0}
              max={100}
              suffix="%"
              compact
              width={50}
              onChange={(v) => updateLayer(activeLayer.id, { opacity: v / 100 })}
            />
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
        <div className="split-add-layer">
          <button
            className="btn sm primary"
            id="btn-add-layer"
            onClick={() => {
              addLayer('raster');
              setShowAddMenu(false);
            }}
          >
            <Plus size={12} />
            {lang === 'ko' ? '새 레이어' : 'New Layer'}
          </button>
          <button
            className={`icon-btn sm ${showAddMenu ? 'active' : ''}`}
            id="btn-add-special-menu"
            title={lang === 'ko' ? '특수 레이어 추가' : 'Special layers'}
            onClick={() => setShowAddMenu((v) => !v)}
          >
            <ChevronDown size={13} />
          </button>
        </div>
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
            id="btn-layer-actions-menu"
            className={`icon-btn sm ${showActionsMenu ? 'active' : ''}`}
            title={lang === 'ko' ? '레이어 고급 작업' : 'Layer Actions'}
            disabled={!activeLayer}
            onClick={() => {
              setShowActionsMenu((v) => !v);
              setShowAddMenu(false);
            }}
          >
            <MoreHorizontal size={13} />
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

      {/* Dedicated Image/File Upload Bar */}
      <input
        ref={newLayerUploadRef}
        id="input-upload-new-layer"
        type="file"
        multiple
        accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.avif,.psd,.ccut,.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files, { mode: 'new-layer' });
          e.target.value = '';
        }}
      />
      <input
        ref={activeLayerUploadRef}
        id="input-upload-to-layer"
        type="file"
        multiple
        accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.avif"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files, { mode: 'active-layer' });
          e.target.value = '';
        }}
      />
      <div className="layer-upload-row">
        <button
          id="btn-upload-new-layer"
          className="btn sm"
          style={{ flex: 1, justifyContent: 'center' }}
          title={lang === 'ko' ? '파일을 새 레이어로 올리기' : 'Upload file as a new layer'}
          onClick={() => newLayerUploadRef.current?.click()}
        >
          <ImagePlus size={12} />
          {lang === 'ko' ? '새 레이어로 업로드' : 'New Layer'}
        </button>
        <button
          id="btn-upload-to-layer"
          className="btn sm"
          style={{ flex: 1, justifyContent: 'center' }}
          disabled={!activeLayer || !isDrawableLayer(activeLayer) || activeLayer.locked}
          title={lang === 'ko' ? '파일을 현재 선택된 레이어에 올리기' : 'Upload file onto active layer'}
          onClick={() => activeLayerUploadRef.current?.click()}
        >
          <Upload size={12} />
          {lang === 'ko' ? '현재 레이어에' : 'To Layer'}
        </button>
      </div>

      {showAddMenu && (
        <div className="add-layer-menu" id="special-layer-menu">
          <button className="btn sm" onClick={() => { addLayer('folder'); setShowAddMenu(false); }}><Folder size={12} />{t(lang, 'addFolder')}</button>
          <button className="btn sm" onClick={() => { setActiveModal('filter'); setShowAddMenu(false); }}><SlidersHorizontal size={12} />{t(lang, 'addAdjustment')}</button>
          <button className="btn sm" onClick={() => { addLayer('speedline'); setShowAddMenu(false); }}><Zap size={12} />{lang === 'ko' ? '집중선' : 'Speedlines'}</button>
        </div>
      )}

      {showActionsMenu && activeLayer && (
        <div className="add-layer-menu" id="layer-actions-menu">
          <button className="btn sm" onClick={() => { rasterizeLayer(activeLayer.id); setShowActionsMenu(false); }}>
            {lang === 'ko' ? '래스터화' : 'Rasterize'}
          </button>
          <button className="btn sm" onClick={() => { selectLayerAlpha(activeLayer.id); setShowActionsMenu(false); }}>
            {lang === 'ko' ? '투명도 선택' : 'Select Alpha'}
          </button>
          <button className="btn sm" onClick={() => { flipLayer(activeLayer.id, 'h'); setShowActionsMenu(false); }}>
            {lang === 'ko' ? '좌우 반전' : 'Flip H'}
          </button>
          <button className="btn sm" onClick={() => { flipLayer(activeLayer.id, 'v'); setShowActionsMenu(false); }}>
            {lang === 'ko' ? '상하 반전' : 'Flip V'}
          </button>
          <button className="btn sm" onClick={() => { rotateLayer90(activeLayer.id, true); setShowActionsMenu(false); }}>
            {lang === 'ko' ? '90° 회전' : 'Rotate 90°'}
          </button>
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
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                void importFiles(e.dataTransfer.files, { mode: 'active-layer', targetLayerId: layer.id });
              } else if (dragId && dragId !== layer.id) {
                reorderLayer(dragId, layer.id);
              }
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
                {(doc.animation.enabled || useStudioStore.getState().showTimeline) && isDrawableLayer(layer) ? (
                  <button
                    type="button"
                    className={`layer-badge-btn ${layer.isAnimated ? 'on' : ''}`}
                    title={
                      layer.isAnimated
                        ? (lang === 'ko' ? '프레임별 셀 애니메이션 (클릭: 고정 배경으로)' : 'Animated cel (click for static)')
                        : (lang === 'ko' ? '고정 배경 (클릭: 셀 애니메이션으로)' : 'Static layer (click for animated)')
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      useStudioStore.getState().toggleLayerAnimated(layer.id);
                    }}
                  >
                    <Film size={9} />
                    <span>{layer.isAnimated ? (lang === 'ko' ? '셀' : 'CEL') : (lang === 'ko' ? '고정' : 'FIX')}</span>
                  </button>
                ) : (
                  layer.isAnimated && <Film size={10} style={{ color: 'var(--accent)' }} />
                )}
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

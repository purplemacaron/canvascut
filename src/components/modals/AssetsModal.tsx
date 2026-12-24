import React, { useState } from 'react';
import { Layers, MessageSquare, Shapes, Type, X } from 'lucide-react';
import {
  PREBUILT_BGS,
  PREBUILT_COMIC,
  PREBUILT_SHAPES,
  PREBUILT_TEXT,
  type AssetCategory,
} from '../../data/prebuiltAssets';
import { useStudioStore } from '../../store/useStudioStore';
import { isDrawableLayer } from '../../types/document';

export const AssetsModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const addVectorObject = useStudioStore((s) => s.addVectorObject);
  const addLayer = useStudioStore((s) => s.addLayer);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const setSelectedBubbleId = useStudioStore((s) => s.setSelectedBubbleId);
  const applyBackgroundPreset = useStudioStore((s) => s.applyBackgroundPreset);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<AssetCategory>('shapes');

  if (activeModal !== 'assets') return null;

  const cx = Math.round(doc.width / 2);
  const cy = Math.round(doc.height / 2);
  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);

  const insertShape = (id: string) => {
    const asset = PREBUILT_SHAPES.find((s) => s.id === id);
    if (!asset) return;
    addVectorObject(asset.build(cx, cy));
    setActiveTool('vector-select');
    setActiveModal(null);
    showToast(lang === 'ko' ? `"${asset.nameKo}" 추가됨` : `Added "${asset.nameEn}"`);
  };

  const insertComic = (id: string) => {
    const asset = PREBUILT_COMIC.find((c) => c.id === id);
    if (!asset) return;
    if (asset.kind === 'bubble' && asset.buildBubble) {
      const b = asset.buildBubble(cx, cy);
      const target = isDrawableLayer(activeLayer) && !activeLayer.locked ? activeLayer : addLayer('raster');
      updateLayer(target.id, { comicBubbles: [...(target.comicBubbles ?? []), b] }, '말풍선 추가');
      useStudioStore.getState().selectLayer(target.id);
      setSelectedBubbleId(b.id);
      setActiveTool('vector-select');
    } else if (asset.kind === 'speedline' && asset.buildSpeedline) {
      addLayer('speedline', asset.nameKo, { speedlineData: asset.buildSpeedline(doc.width, doc.height) });
    } else if (asset.kind === 'sfx' && asset.buildText) {
      const td = asset.buildText(cx, cy);
      addLayer('raster', asset.nameKo, { textData: td });
      setActiveTool('vector-select');
    }
    setActiveModal(null);
    showToast(lang === 'ko' ? `"${asset.nameKo}" 추가됨` : `Added "${asset.nameEn}"`);
  };

  const insertText = (id: string) => {
    const asset = PREBUILT_TEXT.find((t) => t.id === id);
    if (!asset) return;
    const td = asset.build(cx, cy);
    addLayer('raster', asset.nameKo, { textData: td });
    setActiveTool('vector-select');
    setActiveModal(null);
    showToast(lang === 'ko' ? `"${asset.nameKo}" 추가됨` : `Added "${asset.nameEn}"`);
  };

  const insertBg = (id: string) => {
    applyBackgroundPreset(id);
    setActiveModal(null);
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setActiveModal(null)}>
      <div className="modal-card" id="assets-modal" style={{ width: 'min(600px, calc(100vw - 24px))' }}>
        <div className="modal-header">
          <h2>{lang === 'ko' ? '소재 · 프리셋 라이브러리' : 'Assets & Presets'}</h2>
          <button className="icon-btn sm" onClick={() => setActiveModal(null)} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="segmented" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
            <button className={`seg-btn ${tab === 'shapes' ? 'active' : ''}`} onClick={() => setTab('shapes')}>
              <Shapes size={12} />{lang === 'ko' ? '도형 · 프레임' : 'Shapes'}
            </button>
            <button className={`seg-btn ${tab === 'comic' ? 'active' : ''}`} onClick={() => setTab('comic')}>
              <MessageSquare size={12} />{lang === 'ko' ? '만화 · 웹툰' : 'Comic'}
            </button>
            <button className={`seg-btn ${tab === 'text' ? 'active' : ''}`} onClick={() => setTab('text')}>
              <Type size={12} />{lang === 'ko' ? '텍스트 조합' : 'Text'}
            </button>
            <button className={`seg-btn ${tab === 'backgrounds' ? 'active' : ''}`} onClick={() => setTab('backgrounds')}>
              <Layers size={12} />{lang === 'ko' ? '배경' : 'Backgrounds'}
            </button>
          </div>

          {tab === 'shapes' && (
            <div className="asset-grid">
              {PREBUILT_SHAPES.map((a) => (
                <button key={a.id} id={`asset-${a.id}`} className="asset-card" onClick={() => insertShape(a.id)}>
                  <div className="asset-preview">
                    {a.id === 'outline-rect-frame' && <div style={{ width: 48, height: 32, border: '3px solid currentColor', borderRadius: 4 }} />}
                    {a.id === 'outline-circle-frame' && <div style={{ width: 34, height: 34, border: '3px solid var(--accent)', borderRadius: '50%' }} />}
                    {a.id === 'dashed-box' && <div style={{ width: 48, height: 30, border: '2px dashed var(--text-secondary)', borderRadius: 5 }} />}
                    {a.id === 'accent-badge' && <div style={{ width: 48, height: 20, background: 'var(--accent)', borderRadius: 4 }} />}
                    {a.id === 'ui-card' && <div style={{ width: 46, height: 32, background: '#fff', borderRadius: 6, boxShadow: 'var(--shadow-sm)' }} />}
                    {a.id === 'star-sticker' && <span style={{ fontSize: 28, color: 'var(--accent)', lineHeight: 1 }}>★</span>}
                    {a.id === 'hexagon-outline' && <span style={{ fontSize: 28, lineHeight: 1 }}>⬡</span>}
                    {a.id === 'arrow-pointer' && <span style={{ fontSize: 26, color: 'var(--accent)', lineHeight: 1 }}>→</span>}
                  </div>
                  <span className="asset-label">{lang === 'ko' ? a.nameKo : a.nameEn}</span>
                </button>
              ))}
            </div>
          )}

          {tab === 'comic' && (
            <div className="asset-grid">
              {PREBUILT_COMIC.map((a) => (
                <button key={a.id} id={`asset-${a.id}`} className="asset-card" onClick={() => insertComic(a.id)}>
                  <div className="asset-preview">
                    {a.kind === 'bubble' && <MessageSquare size={22} />}
                    {a.kind === 'speedline' && <span className="mono" style={{ fontSize: 11, fontWeight: 700 }}>{a.id === 'spd-focus' ? '※ 집중선' : '≡ 스피드선'}</span>}
                    {a.kind === 'sfx' && (
                      <span
                        style={{
                          fontFamily: a.id === 'sfx-boom' ? "'Black Han Sans', sans-serif" : "'Nanum Brush Script', cursive",
                          fontSize: 22,
                        }}
                      >
                        {a.id === 'sfx-boom' ? '콰앙!' : '두근…'}
                      </span>
                    )}
                  </div>
                  <span className="asset-label">{lang === 'ko' ? a.nameKo : a.nameEn}</span>
                </button>
              ))}
            </div>
          )}

          {tab === 'text' && (
            <div className="asset-grid asset-grid-2">
              {PREBUILT_TEXT.map((a) => (
                <button key={a.id} id={`asset-${a.id}`} className="asset-card" onClick={() => insertText(a.id)}>
                  <div className="asset-preview" style={{ height: 48 }}>
                    <span
                      style={{
                        fontFamily: a.build(0, 0).fontFamily,
                        fontWeight: a.build(0, 0).fontWeight,
                        fontStyle: a.build(0, 0).italic ? 'italic' : 'normal',
                        fontSize: 16,
                        background: a.build(0, 0).bgColor || undefined,
                        color: a.build(0, 0).bgColor ? '#fff' : 'var(--text-primary)',
                        padding: a.build(0, 0).bgColor ? '3px 8px' : undefined,
                        borderRadius: 4,
                      }}
                    >
                      {a.sample}
                    </span>
                  </div>
                  <span className="asset-label">{lang === 'ko' ? a.nameKo : a.nameEn}</span>
                </button>
              ))}
            </div>
          )}

          {tab === 'backgrounds' && (
            <div className="asset-grid">
              {PREBUILT_BGS.map((a) => (
                <button key={a.id} id={`asset-${a.id}`} className="asset-card" onClick={() => insertBg(a.id)}>
                  <div className="asset-preview" style={{ background: a.previewCss, borderRadius: 4 }} />
                  <span className="asset-label">{lang === 'ko' ? a.nameKo : a.nameEn}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

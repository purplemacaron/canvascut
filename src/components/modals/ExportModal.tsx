import React, { useEffect, useState } from 'react';
import { Download, FileCode2, FileJson, Film, Image as ImageIcon, Layers, Play, X } from 'lucide-react';
import {
  downloadProjectFile,
  exportAnimatedGIF,
  exportFramesToWebM,
  exportImage,
  exportPSD,
  exportSpriteSheet,
  exportSVG,
  serializeDocument,
} from '../../storage/exporters';
import { t } from '../../i18n/translations';
import { engine, useStudioStore } from '../../store/useStudioStore';
import { NumberField } from '../NumberField';

export const ExportModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const exportTab = useStudioStore((s) => s.exportTab);
  const setExportTab = useStudioStore((s) => s.setExportTab);
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const close = () => useStudioStore.getState().setActiveModal(null);

  const tab = exportTab;
  const setTab = setExportTab;
  const [scale, setScale] = useState(1);
  const [animScale, setAnimScale] = useState(0.5);
  const [quality, setQuality] = useState(92);
  const [transparentBg, setTransparentBg] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [tlFrame, setTlFrame] = useState(0);
  const [tlPlaying, setTlPlaying] = useState(false);

  const tlFrames = engine.timelapse.frames;

  useEffect(() => {
    if (!tlPlaying || tlFrames.length <= 1) return;
    const id = window.setInterval(() => setTlFrame((f) => (f + 1) % tlFrames.length), 140);
    return () => window.clearInterval(id);
  }, [tlPlaying, tlFrames.length]);

  if (activeModal !== 'export') return null;

  const runTask = async (fn: () => Promise<void> | void, msg: string) => {
    setBusy(true);
    setStatusMsg('');
    try {
      await fn();
      setStatusMsg(msg);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : '내보내기 실패');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal-card" id="export-modal" style={{ width: 'min(620px, calc(100vw - 24px))' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t(lang, 'export')} · {doc.name}</h2>
          <button className="icon-btn sm" onClick={close}><X size={15} /></button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="segmented" style={{ alignSelf: 'flex-start' }}>
            <button id="export-tab-image" className={`seg-btn ${tab === 'image' ? 'active' : ''}`} onClick={() => setTab('image')}><ImageIcon size={12} />이미지</button>
            <button id="export-tab-vector" className={`seg-btn ${tab === 'vector' ? 'active' : ''}`} onClick={() => setTab('vector')}><Layers size={12} />PSD / SVG / .ccut</button>
            <button id="export-tab-anim" className={`seg-btn ${tab === 'anim' ? 'active' : ''}`} onClick={() => setTab('anim')}><Film size={12} />애니메이션</button>
            <button id="export-tab-timelapse" className={`seg-btn ${tab === 'timelapse' ? 'active' : ''}`} onClick={() => setTab('timelapse')}><Play size={12} />타임랩스</button>
          </div>

          {tab === 'image' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="prop-grid-2">
                <div className="prop-field">
                  <span id="export-dimensions-readout">
                    해상도 배율 ({Math.round(doc.width * scale)} × {Math.round(doc.height * scale)})
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <NumberField
                      id="input-export-scale"
                      value={scale}
                      min={0.25}
                      max={4}
                      step={0.25}
                      precision={2}
                      suffix="x"
                      width={64}
                      onChange={setScale}
                    />
                    {[0.5, 1, 2].map((preset) => (
                      <button
                        key={preset}
                        className={`chip ${scale === preset ? 'active' : ''}`}
                        onClick={() => setScale(preset)}
                      >
                        {preset}x
                      </button>
                    ))}
                  </div>
                </div>
                <div className="prop-field">
                  <span>JPG / WebP 품질</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="range"
                      className="slider"
                      style={{ flex: 1 }}
                      min={10}
                      max={100}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                    />
                    <NumberField
                      id="input-export-quality"
                      value={quality}
                      min={10}
                      max={100}
                      suffix="%"
                      compact
                      width={52}
                      onChange={setQuality}
                    />
                  </div>
                </div>
              </div>
              <label className="toggle-row" style={{ height: 24 }}>
                <span>투명 배경 유지 (PNG / WebP)</span>
                <input type="checkbox" checked={transparentBg} onChange={(e) => setTransparentBg(e.target.checked)} />
              </label>
              <div className="prop-grid-3">
                <button className="btn primary" disabled={busy} onClick={() => runTask(() => exportImage(doc, engine.compositor, 'png', scale, quality / 100, transparentBg), 'PNG 저장 완료')}>
                  <Download size={13} />PNG
                </button>
                <button className="btn" disabled={busy} onClick={() => runTask(() => exportImage(doc, engine.compositor, 'jpeg', scale, quality / 100, false), 'JPG 저장 완료')}>
                  <Download size={13} />JPG
                </button>
                <button className="btn" disabled={busy} onClick={() => runTask(() => exportImage(doc, engine.compositor, 'webp', scale, quality / 100, transparentBg), 'WebP 저장 완료')}>
                  <Download size={13} />WebP
                </button>
              </div>
            </div>
          )}

          {tab === 'vector' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                className="preset-card"
                onClick={() => runTask(() => downloadProjectFile(serializeDocument(doc, engine.buffers, engine.compositor)), '.ccut 저장 완료')}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}><FileJson size={14} style={{ color: 'var(--accent)' }} />CanvasCut 프로젝트 (.ccut)</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>원본 레이어·벡터·애니메이션 포함</span>
              </button>
              <button
                className="preset-card"
                onClick={() => runTask(() => exportPSD(doc, engine.buffers, engine.compositor), 'PSD 저장 완료')}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}><Layers size={14} style={{ color: 'var(--text-secondary)' }} />Photoshop 문서 (.psd)</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>레이어 이름, 불투명도, 블렌드 모드, 클리핑 포함</span>
              </button>
              <button
                className="preset-card"
                onClick={() => runTask(() => exportSVG(doc, engine.buffers), 'SVG 저장 완료')}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}><FileCode2 size={14} style={{ color: 'var(--text-secondary)' }} />벡터 그래픽 (.svg)</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>벡터 도형, 텍스트, 만화 컷 선화 유지</span>
              </button>
            </div>
          )}

          {tab === 'anim' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  {doc.animation.frameCount} 프레임 · {doc.animation.fps} FPS ({Math.round(doc.width * animScale)} × {Math.round(doc.height * animScale)})
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {[0.5, 1].map((s) => (
                    <button
                      key={s}
                      className={`chip ${animScale === s ? 'active' : ''}`}
                      onClick={() => setAnimScale(s)}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>
              <div className="prop-grid-3">
                <button className="btn primary" disabled={busy} onClick={() => runTask(() => exportAnimatedGIF(doc, engine.compositor, animScale), 'GIF 저장 완료')}>
                  <Download size={13} />GIF
                </button>
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    runTask(async () => {
                      const scale = Math.min(animScale, 1280 / doc.width, 720 / doc.height);
                      const vw = Math.max(2, Math.round((doc.width * scale) / 2) * 2);
                      const vh = Math.max(2, Math.round((doc.height * scale) / 2) * 2);
                      const urls = Array.from({ length: doc.animation.frameCount }, (_, f) =>
                        engine.compositor.renderFrameThumbnail(doc, f, vw, vh)
                      );
                      await exportFramesToWebM(urls, vw, vh, doc.animation.fps, doc.name);
                    }, 'WebM 저장 완료')
                  }
                >
                  <Download size={13} />WebM
                </button>
                <button className="btn" disabled={busy} onClick={() => runTask(() => exportSpriteSheet(doc, engine.compositor, animScale), '스프라이트 시트 저장 완료')}>
                  <Download size={13} />Sprite Sheet
                </button>
              </div>
            </div>
          )}

          {tab === 'timelapse' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {tlFrames.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                  기록된 타임랩스 프레임이 없습니다.
                </div>
              ) : (
                <>
                  <img
                    src={tlFrames[Math.min(tlFrame, tlFrames.length - 1)]}
                    alt="Timelapse preview"
                    style={{ width: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 4, background: 'var(--bg-input)' }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button className="btn sm" onClick={() => setTlPlaying((v) => !v)}>
                      {tlPlaying ? '일시정지' : '재생'}
                    </button>
                    <input
                      type="range"
                      className="slider"
                      min={0}
                      max={Math.max(0, tlFrames.length - 1)}
                      value={tlFrame}
                      onChange={(e) => setTlFrame(Number(e.target.value))}
                    />
                    <span className="mono">{tlFrame + 1}/{tlFrames.length}</span>
                  </div>
                  <button
                    className="btn primary"
                    disabled={busy}
                    onClick={() =>
                      runTask(async () => {
                        await exportFramesToWebM(tlFrames, 640, 480, 10, `${doc.name}_timelapse`);
                      }, '타임랩스 저장 완료')
                    }
                  >
                    <Download size={13} />타임랩스 영상 (.webm) 저장
                  </button>
                </>
              )}
            </div>
          )}

          {statusMsg && (
            <div style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 500 }}>{statusMsg}</div>
          )}
        </div>
      </div>
    </div>
  );
};

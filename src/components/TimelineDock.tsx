import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eraser,
  Film,
  Pause,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { isDrawableLayer } from '../types/document';
import { NumberField } from './NumberField';
import { t } from '../i18n/translations';
import { engine, useStudioStore } from '../store/useStudioStore';

const LayersGhost: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="9" cy="12" r="5" opacity="0.45" />
    <circle cx="15" cy="12" r="5" />
  </svg>
);

export const TimelineDock: React.FC = () => {
  const showTimeline = useStudioStore((s) => s.showTimeline);
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const activeLayerId = useStudioStore((s) => s.activeLayerId);
  const isPlaying = useStudioStore((s) => s.isPlayingAnimation);
  const renderVersion = useStudioStore((s) => s.renderVersion);

  const setShowTimeline = useStudioStore((s) => s.setShowTimeline);
  const setCurrentFrame = useStudioStore((s) => s.setCurrentFrame);
  const setAnimationFps = useStudioStore((s) => s.setAnimationFps);
  const toggleAnimationPlay = useStudioStore((s) => s.toggleAnimationPlay);
  const toggleLoop = useStudioStore((s) => s.toggleLoop);
  const toggleOnionSkin = useStudioStore((s) => s.toggleOnionSkin);
  const addAnimationFrame = useStudioStore((s) => s.addAnimationFrame);
  const duplicateAnimationFrame = useStudioStore((s) => s.duplicateAnimationFrame);
  const clearAnimationFrame = useStudioStore((s) => s.clearAnimationFrame);
  const moveAnimationFrame = useStudioStore((s) => s.moveAnimationFrame);
  const deleteAnimationFrame = useStudioStore((s) => s.deleteAnimationFrame);
  const toggleLayerAnimated = useStudioStore((s) => s.toggleLayerAnimated);
  const openAnimationExport = useStudioStore((s) => s.openAnimationExport);

  const thumbCacheRef = useRef<Map<number, string>>(new Map());
  const prevMetaRef = useRef<{ docId: string; frameCount: number; layersLen: number; shown: boolean }>({
    docId: '',
    frameCount: 0,
    layersLen: 0,
    shown: false,
  });
  const [thumbVersion, setThumbVersion] = useState(0);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const ms = Math.max(33, Math.round(1000 / Math.max(1, doc.animation.fps)));
    const timer = window.setInterval(() => {
      const state = useStudioStore.getState();
      const next = state.doc.animation.currentFrame + 1;
      if (next >= state.doc.animation.frameCount) {
        if (state.doc.animation.loop) state.setCurrentFrame(0);
        else state.toggleAnimationPlay();
      } else {
        state.setCurrentFrame(next);
      }
    }, ms);
    return () => window.clearInterval(timer);
  }, [isPlaying, doc.animation.fps]);

  // Keyboard frame stepping (, / .) while timeline is visible
  useEffect(() => {
    if (!showTimeline) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;
      if (useStudioStore.getState().isRecordingShortcut) return;
      if (e.key === ',') {
        e.preventDefault();
        const cur = useStudioStore.getState().doc.animation.currentFrame;
        setCurrentFrame(cur - 1);
      } else if (e.key === '.') {
        e.preventDefault();
        const cur = useStudioStore.getState().doc.animation.currentFrame;
        setCurrentFrame(cur + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showTimeline, setCurrentFrame]);

  // Incremental thumbnail cache: skip while playing for smooth FPS
  useEffect(() => {
    if (!showTimeline || isPlaying) return;
    const meta = prevMetaRef.current;
    const needsFull =
      !meta.shown ||
      meta.docId !== doc.id ||
      meta.frameCount !== doc.animation.frameCount ||
      meta.layersLen !== doc.layers.length;

    if (needsFull) {
      const next = new Map<number, string>();
      for (let f = 0; f < doc.animation.frameCount; f++) {
        next.set(f, engine.compositor.renderFrameThumbnail(doc, f, 108, 72));
      }
      thumbCacheRef.current = next;
      prevMetaRef.current = {
        docId: doc.id,
        frameCount: doc.animation.frameCount,
        layersLen: doc.layers.length,
        shown: true,
      };
    } else {
      const cur = doc.animation.currentFrame;
      thumbCacheRef.current.set(cur, engine.compositor.renderFrameThumbnail(doc, cur, 108, 72));
    }
    setThumbVersion((v) => v + 1);
  }, [showTimeline, isPlaying, doc.id, doc.animation.frameCount, doc.animation.currentFrame, doc.layers.length, renderVersion]);

  useEffect(() => {
    if (!showTimeline) {
      prevMetaRef.current.shown = false;
    }
  }, [showTimeline]);

  if (!showTimeline) return null;

  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);
  const frameCount = doc.animation.frameCount;
  const curFrame = doc.animation.currentFrame;
  void thumbVersion;

  return (
    <section className="timeline-dock" id="animation-timeline">
      <div className="timeline-toolbar">
        <div className="topbar-group timeline-group">
          <Film size={13} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
          <strong style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>{t(lang, 'timeline')}</strong>
          <div className="divider-v" />
          <button
            id="btn-anim-play"
            className={`icon-btn sm ${isPlaying ? 'active' : ''}`}
            onClick={toggleAnimationPlay}
            title={isPlaying ? t(lang, 'pause') : t(lang, 'play')}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            id="btn-anim-prev"
            className="icon-btn sm"
            onClick={() => setCurrentFrame(curFrame - 1)}
            title={lang === 'ko' ? '이전 프레임 (,)' : 'Previous Frame (,)'}
          >
            <ChevronLeft size={14} />
          </button>
          <span className="mono timeline-frame-readout" id="anim-frame-readout">
            {curFrame + 1} / {frameCount}
          </span>
          <button
            id="btn-anim-next"
            className="icon-btn sm"
            onClick={() => setCurrentFrame(curFrame + 1)}
            title={lang === 'ko' ? '다음 프레임 (.)' : 'Next Frame (.)'}
          >
            <ChevronRight size={14} />
          </button>
          <button
            id="btn-anim-loop"
            className={`icon-btn sm ${doc.animation.loop ? 'active' : ''}`}
            onClick={toggleLoop}
            title={t(lang, 'loop')}
          >
            <Repeat size={13} />
          </button>
          <label className="opt-item">
            <span>{t(lang, 'fps')}</span>
            <NumberField
              id="input-anim-fps"
              value={doc.animation.fps}
              min={1}
              max={30}
              compact
              width={44}
              onChange={setAnimationFps}
            />
          </label>
          <button
            id="btn-anim-onion"
            className={`chip ${doc.animation.onionSkin.enabled ? 'active' : ''}`}
            onClick={toggleOnionSkin}
            title={lang === 'ko' ? '이전/다음 프레임 반투명 비쳐보기' : 'Toggle Onion Skin'}
          >
            <LayersGhost size={12} />
            {t(lang, 'onionSkin')}
          </button>
          {isDrawableLayer(activeLayer) && (
            <button
              id="btn-anim-toggle-layer"
              className={`chip ${activeLayer.isAnimated ? 'active' : ''}`}
              onClick={() => toggleLayerAnimated(activeLayer.id)}
              title={
                activeLayer.isAnimated
                  ? (lang === 'ko' ? '클릭 시 고정 배경 레이어로 전환' : 'Click to make static background')
                  : (lang === 'ko' ? '클릭 시 프레임별 셀 애니메이션 레이어로 전환' : 'Click to convert to animated cel layer')
              }
            >
              {activeLayer.isAnimated
                ? (lang === 'ko' ? '셀 애니메이션' : 'Animated Cel')
                : (lang === 'ko' ? '고정 배경' : 'Static Layer')}
            </button>
          )}
        </div>

        <div className="topbar-group timeline-group">
          <button id="btn-anim-add-frame" className="btn sm" onClick={addAnimationFrame}>
            <Plus size={12} />
            {lang === 'ko' ? '빈 프레임' : 'Blank Frame'}
          </button>
          <button id="btn-anim-dup-frame" className="btn sm" onClick={duplicateAnimationFrame}>
            <Copy size={12} />
            {t(lang, 'dupFrame')}
          </button>
          <button
            id="btn-anim-clear-frame"
            className="btn sm"
            onClick={clearAnimationFrame}
            title={lang === 'ko' ? '현재 프레임 내용 지우기 (Undo 가능)' : 'Clear current frame'}
          >
            <Eraser size={12} />
            {lang === 'ko' ? '비우기' : 'Clear'}
          </button>
          <button
            id="btn-anim-move-left"
            className="icon-btn sm"
            onClick={() => moveAnimationFrame(-1)}
            disabled={curFrame <= 0}
            title={lang === 'ko' ? '프레임 왼쪽으로 이동' : 'Move frame left'}
          >
            <ArrowLeft size={12} />
          </button>
          <button
            id="btn-anim-move-right"
            className="icon-btn sm"
            onClick={() => moveAnimationFrame(1)}
            disabled={curFrame >= frameCount - 1}
            title={lang === 'ko' ? '프레임 오른쪽으로 이동' : 'Move frame right'}
          >
            <ArrowRight size={12} />
          </button>
          <button
            id="btn-anim-del-frame"
            className="btn sm danger"
            onClick={deleteAnimationFrame}
            disabled={frameCount <= 1}
            title={lang === 'ko' ? '프레임 삭제' : 'Delete frame'}
          >
            <Trash2 size={12} />
          </button>
          <button
            id="btn-anim-export"
            className="btn sm primary"
            onClick={openAnimationExport}
            title={lang === 'ko' ? 'GIF / WebM / 스프라이트 시트 내보내기' : 'Export GIF / WebM / Sprite Sheet'}
          >
            <Download size={12} />
            {lang === 'ko' ? 'GIF / 영상' : 'Export'}
          </button>
          <button className="icon-btn sm" onClick={() => setShowTimeline(false)} aria-label="Close timeline">
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="timeline-frames">
        {Array.from({ length: frameCount }, (_, idx) => {
          const url = thumbCacheRef.current.get(idx);
          return (
            <button
              key={idx}
              type="button"
              data-frame-index={idx}
              className={`frame-card ${curFrame === idx ? 'active' : ''}`}
              onClick={() => setCurrentFrame(idx)}
            >
              {url && <img src={url} alt={`Frame ${idx + 1}`} />}
              <span className="frame-num">{idx + 1}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

import React, { useEffect, useMemo } from 'react';
import { Copy, Film, Pause, Play, Plus, Repeat, Trash2, X } from 'lucide-react';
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
  const deleteAnimationFrame = useStudioStore((s) => s.deleteAnimationFrame);
  const toggleLayerAnimated = useStudioStore((s) => s.toggleLayerAnimated);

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

  const activeLayer = doc.layers.find((l) => l.id === activeLayerId);

  const thumbs = useMemo(() => {
    if (!showTimeline) return [];
    const list: string[] = [];
    for (let f = 0; f < doc.animation.frameCount; f++) {
      list.push(engine.compositor.renderFrameThumbnail(doc, f, 108, 72));
    }
    return list;
  }, [showTimeline, doc.animation.frameCount, renderVersion, doc.layers]);

  if (!showTimeline) return null;

  return (
    <section className="timeline-dock" id="animation-timeline">
      <div className="timeline-toolbar">
        <div className="topbar-group">
          <Film size={13} style={{ color: 'var(--text-secondary)' }} />
          <strong style={{ fontSize: 11.5 }}>{t(lang, 'timeline')}</strong>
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
              width={46}
              onChange={setAnimationFps}
            />
          </label>
          <button
            className={`chip ${doc.animation.onionSkin.enabled ? 'active' : ''}`}
            onClick={toggleOnionSkin}
          >
            <LayersGhost size={12} />
            {t(lang, 'onionSkin')}
          </button>
          {isDrawableLayer(activeLayer) && (
            <button
              className={`chip ${activeLayer.isAnimated ? 'active' : ''}`}
              onClick={() => toggleLayerAnimated(activeLayer.id)}
            >
              {t(lang, 'convertAnimated')}
            </button>
          )}
        </div>

        <div className="topbar-group">
          <button className="btn sm" onClick={addAnimationFrame}>
            <Plus size={12} />
            {t(lang, 'addFrame')}
          </button>
          <button className="btn sm" onClick={duplicateAnimationFrame}>
            <Copy size={12} />
            {t(lang, 'dupFrame')}
          </button>
          <button
            className="btn sm danger"
            onClick={deleteAnimationFrame}
            disabled={doc.animation.frameCount <= 1}
          >
            <Trash2 size={12} />
          </button>
          <button className="icon-btn sm" onClick={() => setShowTimeline(false)}>
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="timeline-frames">
        {thumbs.map((url, idx) => (
          <div
            key={idx}
            className={`frame-card ${doc.animation.currentFrame === idx ? 'active' : ''}`}
            onClick={() => setCurrentFrame(idx)}
          >
            <img src={url} alt={`Frame ${idx + 1}`} />
            <span className="frame-num">{idx + 1}</span>
          </div>
        ))}
      </div>
    </section>
  );
};

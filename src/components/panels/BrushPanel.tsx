import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import { BRUSH_PRESETS } from '../../data/brushPresets';
import { renderBrushPreviewStrip } from '../../engine/BrushEngine';
import { t } from '../../i18n/translations';
import { useStudioStore } from '../../store/useStudioStore';
import type { BrushCategory, BrushPreset, BrushTextureKind } from '../../types/tools';
import { NumberField } from '../NumberField';

const BrushPreviewCanvas: React.FC<{ preset: BrushPreset; color: string }> = ({ preset, color }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const strip = renderBrushPreviewStrip(preset.settings, color);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.drawImage(strip, 0, 0, el.width, el.height);
  }, [preset, color]);
  return <canvas ref={ref} width={240} height={36} className="brush-stroke-preview" />;
};

export const BrushPanel: React.FC = () => {
  const lang = useStudioStore((s) => s.lang);
  const theme = useStudioStore((s) => s.theme);
  const brushPresetId = useStudioStore((s) => s.brushPresetId);
  const brushSettings = useStudioStore((s) => s.brushSettings);
  const selectBrushPreset = useStudioStore((s) => s.selectBrushPreset);
  const updateBrushSettings = useStudioStore((s) => s.updateBrushSettings);
  const toggleUniformBrush = useStudioStore((s) => s.toggleUniformBrush);

  const [category, setCategory] = useState<BrushCategory>('all');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const previewColor = theme === 'dark' ? '#e8ecf2' : '#141923';
  const isUniform = !brushSettings.pressureSize && !brushSettings.pressureOpacity;

  const categories: { id: BrushCategory; labelKey: string }[] = [
    { id: 'all', labelKey: 'catAll' },
    { id: 'ink', labelKey: 'catInk' },
    { id: 'pencil', labelKey: 'catPencil' },
    { id: 'paint', labelKey: 'catPaint' },
    { id: 'airbrush', labelKey: 'catAirbrush' },
    { id: 'special', labelKey: 'catSpecial' },
    { id: 'eraser', labelKey: 'catEraser' },
  ];

  const filtered = category === 'all' ? BRUSH_PRESETS : BRUSH_PRESETS.filter((p) => p.category === category);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {categories.map((c) => (
          <button
            key={c.id}
            className={`chip ${category === c.id ? 'active' : ''}`}
            onClick={() => setCategory(c.id)}
          >
            {t(lang, c.labelKey)}
          </button>
        ))}
      </div>

      <div className="brush-list">
        {filtered.map((preset) => (
          <button
            key={preset.id}
            className={`brush-card ${brushPresetId === preset.id ? 'active' : ''}`}
            onClick={() => selectBrushPreset(preset.id)}
          >
            <div className="brush-card-top">
              <span>{lang === 'ko' ? preset.nameKo : preset.nameEn}</span>
              <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                {preset.settings.size}px
              </span>
            </div>
            <BrushPreviewCanvas preset={preset} color={previewColor} />
          </button>
        ))}
      </div>

      <div className="divider-h" />

      <div className="panel-section">
        <div className="panel-title">
          <span>{lang === 'ko' ? '브러시 · 펜 설정' : 'Brush / Pen'}</span>
          <button
            className="btn sm"
            style={{ height: 20, fontSize: 10, padding: '0 6px' }}
            onClick={() => selectBrushPreset(brushPresetId)}
            title={lang === 'ko' ? '프리셋 기본값 복원' : 'Reset preset'}
          >
            <RotateCcw size={10} />
            {lang === 'ko' ? '초기화' : 'Reset'}
          </button>
        </div>

        <div className="prop-grid-3">
          <button
            id="btn-panel-brush-uniform"
            className={`chip ${isUniform ? 'active' : ''}`}
            onClick={toggleUniformBrush}
            title={lang === 'ko' ? '필압·속도·테이퍼 없이 일정한 굵기로 그리기' : 'Draw with constant width'}
          >
            {lang === 'ko' ? '일정 굵기' : 'Uniform'}
          </button>
          <button
            className={`chip ${brushSettings.pressureSize ? 'active' : ''}`}
            onClick={() => updateBrushSettings({ pressureSize: !brushSettings.pressureSize })}
          >
            {t(lang, 'pressureSize')}
          </button>
          <button
            className={`chip ${brushSettings.pressureOpacity ? 'active' : ''}`}
            onClick={() => updateBrushSettings({ pressureOpacity: !brushSettings.pressureOpacity })}
          >
            {t(lang, 'pressureOpacity')}
          </button>
        </div>

        <div className="slider-row">
          <div className="slider-row-head">
            <span>{t(lang, 'size')}</span>
            <NumberField id="input-brush-size" value={brushSettings.size} min={1} max={400} suffix="px" compact width={58} onChange={(v) => updateBrushSettings({ size: v })} />
          </div>
          <input type="range" className="slider" min={1} max={300} value={Math.min(300, brushSettings.size)} onChange={(e) => updateBrushSettings({ size: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head">
            <span>{t(lang, 'opacity')}</span>
            <NumberField id="input-brush-opacity" value={Math.round(brushSettings.opacity * 100)} min={5} max={100} suffix="%" compact width={52} onChange={(v) => updateBrushSettings({ opacity: v / 100 })} />
          </div>
          <input type="range" className="slider" min={0.05} max={1} step={0.01} value={brushSettings.opacity} onChange={(e) => updateBrushSettings({ opacity: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head">
            <span>{t(lang, 'flow')}</span>
            <NumberField value={Math.round(brushSettings.flow * 100)} min={5} max={100} suffix="%" compact width={52} onChange={(v) => updateBrushSettings({ flow: v / 100 })} />
          </div>
          <input type="range" className="slider" min={0.05} max={1} step={0.01} value={brushSettings.flow} onChange={(e) => updateBrushSettings({ flow: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head">
            <span>{t(lang, 'hardness')}</span>
            <NumberField value={Math.round(brushSettings.hardness * 100)} min={2} max={100} suffix="%" compact width={52} onChange={(v) => updateBrushSettings({ hardness: v / 100 })} />
          </div>
          <input type="range" className="slider" min={0.02} max={1} step={0.01} value={brushSettings.hardness} onChange={(e) => updateBrushSettings({ hardness: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head">
            <span>{t(lang, 'stabilization')}</span>
            <NumberField value={brushSettings.stabilization} min={0} max={10} step={1} compact width={44} onChange={(v) => updateBrushSettings({ stabilization: v })} />
          </div>
          <input type="range" className="slider" min={0} max={10} step={1} value={brushSettings.stabilization} onChange={(e) => updateBrushSettings({ stabilization: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head">
            <span>{t(lang, 'taper')}</span>
            <NumberField value={Math.round(brushSettings.taper * 100)} min={0} max={100} suffix="%" compact width={52} onChange={(v) => updateBrushSettings({ taper: v / 100 })} />
          </div>
          <input type="range" className="slider" min={0} max={1} step={0.05} value={brushSettings.taper} onChange={(e) => updateBrushSettings({ taper: Number(e.target.value) })} />
        </div>

        <div className="slider-row" style={{ marginTop: 2 }}>
          <div className="slider-row-head"><span>{t(lang, 'antiAliasing')}</span></div>
          <div className="prop-grid-4">
            {(['none', 'weak', 'medium', 'strong'] as const).map((lvl) => (
              <button
                key={lvl}
                className={`chip ${brushSettings.antiAliasing === lvl ? 'active' : ''}`}
                onClick={() => updateBrushSettings({ antiAliasing: lvl })}
              >
                {lvl === 'none' ? t(lang, 'aaNone') : lvl === 'weak' ? t(lang, 'aaWeak') : lvl === 'medium' ? t(lang, 'aaMedium') : t(lang, 'aaStrong')}
              </button>
            ))}
          </div>
        </div>

        <button
          id="btn-brush-advanced"
          className="brush-adv-toggle"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
        >
          {showAdvanced ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <span>{lang === 'ko' ? '고급 펜촉 설정' : 'Advanced Nib Settings'}</span>
        </button>

        {showAdvanced && (
          <div className="brush-adv-body">
            <div className="slider-row">
              <div className="slider-row-head">
                <span>{t(lang, 'spacing')}</span>
                <NumberField value={Math.round(brushSettings.spacing * 100)} min={4} max={120} suffix="%" compact width={54} onChange={(v) => updateBrushSettings({ spacing: v / 100 })} />
              </div>
              <input type="range" className="slider" min={0.04} max={1.2} step={0.01} value={brushSettings.spacing} onChange={(e) => updateBrushSettings({ spacing: Number(e.target.value) })} />
            </div>

            <div className="slider-row">
              <div className="slider-row-head">
                <span>{lang === 'ko' ? '펜촉 각도' : 'Nib Angle'}</span>
                <NumberField id="input-brush-angle" value={brushSettings.angle} min={-180} max={180} suffix="°" compact width={56} onChange={(v) => updateBrushSettings({ angle: v })} />
              </div>
              <input type="range" className="slider" min={-180} max={180} step={1} value={brushSettings.angle} onChange={(e) => updateBrushSettings({ angle: Number(e.target.value) })} />
            </div>

            <div className="slider-row">
              <div className="slider-row-head">
                <span>{lang === 'ko' ? '펜촉 비율' : 'Nib Ratio'}</span>
                <NumberField id="input-brush-ratio" value={Math.round(brushSettings.aspectRatio * 100)} min={12} max={100} suffix="%" compact width={52} onChange={(v) => updateBrushSettings({ aspectRatio: v / 100 })} />
              </div>
              <input type="range" className="slider" min={0.12} max={1} step={0.01} value={brushSettings.aspectRatio} onChange={(e) => updateBrushSettings({ aspectRatio: Number(e.target.value) })} />
            </div>

            <div className="slider-row">
              <div className="slider-row-head">
                <span>{t(lang, 'wetness')}</span>
                <NumberField value={Math.round(brushSettings.wetness * 100)} min={0} max={100} suffix="%" compact width={52} onChange={(v) => updateBrushSettings({ wetness: v / 100 })} />
              </div>
              <input type="range" className="slider" min={0} max={1} step={0.05} value={brushSettings.wetness} onChange={(e) => updateBrushSettings({ wetness: Number(e.target.value) })} />
            </div>

            <div className="slider-row">
              <div className="slider-row-head">
                <span>{lang === 'ko' ? '혼색' : 'Color Mix'}</span>
                <NumberField id="input-brush-mix" value={Math.round(brushSettings.mix * 100)} min={0} max={100} suffix="%" compact width={52} onChange={(v) => updateBrushSettings({ mix: v / 100 })} />
              </div>
              <input type="range" className="slider" min={0} max={1} step={0.05} value={brushSettings.mix} onChange={(e) => updateBrushSettings({ mix: Number(e.target.value) })} />
            </div>

            <div className="slider-row">
              <div className="slider-row-head">
                <span>{t(lang, 'scatter')}</span>
                <NumberField value={Math.round(brushSettings.scatter * 100)} min={0} max={100} suffix="%" compact width={52} onChange={(v) => updateBrushSettings({ scatter: v / 100 })} />
              </div>
              <input type="range" className="slider" min={0} max={1} step={0.05} value={brushSettings.scatter} onChange={(e) => updateBrushSettings({ scatter: Number(e.target.value) })} />
            </div>

            <label className="prop-field">
              <span>{lang === 'ko' ? '텍스처' : 'Texture'}</span>
              <select
                id="select-brush-texture"
                className="select"
                value={brushSettings.texture}
                onChange={(e) => updateBrushSettings({ texture: e.target.value as BrushTextureKind })}
              >
                <option value="none">{lang === 'ko' ? '없음' : 'None'}</option>
                <option value="paper">{lang === 'ko' ? '종이 (Paper)' : 'Paper'}</option>
                <option value="charcoal">{lang === 'ko' ? '목탄 (Charcoal)' : 'Charcoal'}</option>
                <option value="chalk">{lang === 'ko' ? '분필 (Chalk)' : 'Chalk'}</option>
                <option value="speckle">{lang === 'ko' ? '입자 (Speckle)' : 'Speckle'}</option>
                <option value="pixel">{lang === 'ko' ? '픽셀 (Pixel)' : 'Pixel'}</option>
              </select>
            </label>

            <button
              className={`chip ${brushSettings.pixelMode ? 'active' : ''}`}
              onClick={() => updateBrushSettings({ pixelMode: !brushSettings.pixelMode })}
            >
              {t(lang, 'pixelMode')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

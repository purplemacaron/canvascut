import React, { useEffect, useRef, useState } from 'react';
import { BRUSH_PRESETS } from '../../data/brushPresets';
import { renderBrushPreviewStrip } from '../../engine/BrushEngine';
import { t } from '../../i18n/translations';
import { useStudioStore } from '../../store/useStudioStore';
import type { BrushCategory, BrushPreset } from '../../types/tools';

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

  const [category, setCategory] = useState<BrushCategory>('all');
  const previewColor = theme === 'dark' ? '#e8ecf2' : '#141923';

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
        <div className="panel-title">브러시 설정</div>

        <div className="slider-row">
          <div className="slider-row-head"><span>{t(lang, 'size')}</span><strong>{Math.round(brushSettings.size)}px</strong></div>
          <input type="range" className="slider" min={1} max={300} value={brushSettings.size} onChange={(e) => updateBrushSettings({ size: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head"><span>{t(lang, 'opacity')}</span><strong>{Math.round(brushSettings.opacity * 100)}%</strong></div>
          <input type="range" className="slider" min={0.05} max={1} step={0.01} value={brushSettings.opacity} onChange={(e) => updateBrushSettings({ opacity: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head"><span>{t(lang, 'flow')}</span><strong>{Math.round(brushSettings.flow * 100)}%</strong></div>
          <input type="range" className="slider" min={0.05} max={1} step={0.01} value={brushSettings.flow} onChange={(e) => updateBrushSettings({ flow: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head"><span>{t(lang, 'hardness')}</span><strong>{Math.round(brushSettings.hardness * 100)}%</strong></div>
          <input type="range" className="slider" min={0.02} max={1} step={0.01} value={brushSettings.hardness} onChange={(e) => updateBrushSettings({ hardness: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head"><span>{t(lang, 'spacing')}</span><strong>{Math.round(brushSettings.spacing * 100)}%</strong></div>
          <input type="range" className="slider" min={0.04} max={1.2} step={0.01} value={brushSettings.spacing} onChange={(e) => updateBrushSettings({ spacing: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head"><span>{t(lang, 'stabilization')}</span><strong>{brushSettings.stabilization}</strong></div>
          <input type="range" className="slider" min={0} max={10} step={1} value={brushSettings.stabilization} onChange={(e) => updateBrushSettings({ stabilization: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head"><span>{t(lang, 'taper')}</span><strong>{Math.round(brushSettings.taper * 100)}%</strong></div>
          <input type="range" className="slider" min={0} max={1} step={0.05} value={brushSettings.taper} onChange={(e) => updateBrushSettings({ taper: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head"><span>{t(lang, 'wetness')}</span><strong>{Math.round(brushSettings.wetness * 100)}%</strong></div>
          <input type="range" className="slider" min={0} max={1} step={0.05} value={brushSettings.wetness} onChange={(e) => updateBrushSettings({ wetness: Number(e.target.value) })} />
        </div>

        <div className="slider-row">
          <div className="slider-row-head"><span>{t(lang, 'scatter')}</span><strong>{Math.round(brushSettings.scatter * 100)}%</strong></div>
          <input type="range" className="slider" min={0} max={1} step={0.05} value={brushSettings.scatter} onChange={(e) => updateBrushSettings({ scatter: Number(e.target.value) })} />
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

        <div className="prop-grid-2" style={{ marginTop: 4 }}>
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
      </div>
    </div>
  );
};

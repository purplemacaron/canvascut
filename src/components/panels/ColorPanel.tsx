import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { computeColorHarmony, hexToHsv, hexToRgb, hsvToHex, rgbToHex } from '../../engine/math';
import { t } from '../../i18n/translations';
import { useStudioStore } from '../../store/useStudioStore';
import { NumberField } from '../NumberField';

export const ColorPanel: React.FC = () => {
  const primaryColor = useStudioStore((s) => s.primaryColor);
  const secondaryColor = useStudioStore((s) => s.secondaryColor);
  const transparentColor = useStudioStore((s) => s.transparentColor);
  const palettes = useStudioStore((s) => s.palettes);
  const activePaletteId = useStudioStore((s) => s.activePaletteId);
  const recentColors = useStudioStore((s) => s.recentColors);
  const lang = useStudioStore((s) => s.lang);

  const setPrimaryColor = useStudioStore((s) => s.setPrimaryColor);
  const swapColors = useStudioStore((s) => s.swapColors);
  const toggleTransparentColor = useStudioStore((s) => s.toggleTransparentColor);
  const addSwatchToPalette = useStudioStore((s) => s.addSwatchToPalette);
  const setActivePaletteId = useStudioStore((s) => s.setActivePaletteId);

  const [harmonyMode, setHarmonyMode] = useState<'complementary' | 'analogous' | 'triadic' | 'split'>('analogous');
  const [sliderMode, setSliderMode] = useState<'rgb' | 'hsb'>('rgb');
  const [hexDraft, setHexDraft] = useState(primaryColor);
  const wheelRef = useRef<HTMLCanvasElement>(null);
  const dragMode = useRef<'none' | 'hue' | 'sv'>('none');

  const [hue, sat, val] = hexToHsv(primaryColor);
  const [r, g, b] = hexToRgb(primaryColor);

  useEffect(() => {
    setHexDraft(primaryColor);
  }, [primaryColor]);

  // Draw HSV Color Wheel + inner SV Square
  useEffect(() => {
    const canvas = wheelRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 156;
    const cx = size / 2;
    const cy = size / 2;
    const outerR = 74;
    const innerR = 59;
    ctx.clearRect(0, 0, size, size);

    // Hue ring
    for (let a = 0; a < 360; a++) {
      const start = ((a - 1) * Math.PI) / 180;
      const end = ((a + 1) * Math.PI) / 180;
      ctx.beginPath();
      ctx.arc(cx, cy, (outerR + innerR) / 2, start, end);
      ctx.strokeStyle = `hsl(${a}, 100%, 50%)`;
      ctx.lineWidth = outerR - innerR;
      ctx.stroke();
    }

    // Inner SV Square
    const sq = Math.floor(innerR * 1.28);
    const sqX = cx - sq / 2;
    const sqY = cy - sq / 2;
    ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
    ctx.fillRect(sqX, sqY, sq, sq);

    const wGrad = ctx.createLinearGradient(sqX, sqY, sqX + sq, sqY);
    wGrad.addColorStop(0, 'rgba(255,255,255,1)');
    wGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = wGrad;
    ctx.fillRect(sqX, sqY, sq, sq);

    const bGrad = ctx.createLinearGradient(sqX, sqY, sqX, sqY + sq);
    bGrad.addColorStop(0, 'rgba(0,0,0,0)');
    bGrad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = bGrad;
    ctx.fillRect(sqX, sqY, sq, sq);

    // Hue indicator dot
    const hr = (outerR + innerR) / 2;
    const ha = (hue * Math.PI) / 180;
    const hx = cx + Math.cos(ha) * hr;
    const hy = cy + Math.sin(ha) * hr;
    ctx.beginPath();
    ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx, hy, 6.7, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // SV indicator dot
    const sx = sqX + sat * sq;
    const sy = sqY + (1 - val) * sq;
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.strokeStyle = val > 0.5 && sat < 0.4 ? '#111' : '#fff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }, [hue, sat, val]);

  const handleWheelPointer = (e: React.PointerEvent<HTMLCanvasElement>, start: boolean) => {
    const canvas = wheelRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (156 / Math.max(1, rect.width));
    const y = (e.clientY - rect.top) * (156 / Math.max(1, rect.height));
    const cx = 78;
    const cy = 78;
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    const innerR = 59;
    const sq = Math.floor(innerR * 1.28);
    const sqX = cx - sq / 2;
    const sqY = cy - sq / 2;

    if (start) {
      e.currentTarget.setPointerCapture(e.pointerId);
      if (d >= innerR - 4 && d <= 78) dragMode.current = 'hue';
      else if (x >= sqX - 6 && x <= sqX + sq + 6 && y >= sqY - 6 && y <= sqY + sq + 6) dragMode.current = 'sv';
      else dragMode.current = 'none';
    }

    if (dragMode.current === 'hue') {
      const a = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
      setPrimaryColor(hsvToHex(a, sat, val));
    } else if (dragMode.current === 'sv') {
      const ns = Math.max(0, Math.min(1, (x - sqX) / sq));
      const nv = Math.max(0, Math.min(1, 1 - (y - sqY) / sq));
      setPrimaryColor(hsvToHex(hue, ns, nv));
    }
  };

  const activePalette = palettes.find((p) => p.id === activePaletteId) ?? palettes[0];
  const harmony = computeColorHarmony(primaryColor, harmonyMode);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* FG / BG / Transparent bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <div
          style={{
            flex: 1,
            height: 22,
            borderRadius: 4,
            background: transparentColor ? 'repeating-conic-gradient(#555 0% 25%, #333 0% 50%) 50%/10px 10px' : primaryColor,
            border: 'none',
          }}
        />
        <button
          className="btn sm"
          onClick={swapColors}
          style={{ width: 26, height: 22, background: secondaryColor, border: 'none' }}
          title="배경색 전환 (X)"
        />
        <button
          className={`chip ${transparentColor ? 'active' : ''}`}
          style={{ height: 22 }}
          onClick={toggleTransparentColor}
        >
          {t(lang, 'transparentPaint')}
        </button>
      </div>

      {/* HSV Wheel + SV Square */}
      <div className="color-wheel-box">
        <canvas
          ref={wheelRef}
          width={156}
          height={156}
          style={{ width: 156, height: 156, cursor: 'crosshair', touchAction: 'none' }}
          onPointerDown={(e) => handleWheelPointer(e, true)}
          onPointerMove={(e) => {
            if (dragMode.current !== 'none') handleWheelPointer(e, false);
          }}
          onPointerUp={() => { dragMode.current = 'none'; }}
          onPointerCancel={() => { dragMode.current = 'none'; }}
        />
      </div>

      {/* 7-step Shade / Tint Ramp */}
      <div className="color-ramp-row" id="color-ramp-row">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const factor = (i - 3) / 3; // -1 dark .. 0 base .. +1 light
          const nv = factor < 0 ? Math.max(0.08, val * (1 + factor * 0.72)) : Math.min(1, val + (1 - val) * factor * 0.8);
          const ns = factor > 0 ? Math.max(0.04, sat * (1 - factor * 0.7)) : Math.min(1, sat + (1 - sat) * Math.abs(factor) * 0.15);
          const col = hsvToHex(hue, ns, nv);
          return (
            <button
              key={i}
              className={`color-ramp-swatch ${i === 3 ? 'current' : ''}`}
              style={{ background: col }}
              title={col.toUpperCase()}
              onClick={() => setPrimaryColor(col)}
            />
          );
        })}
      </div>

      {/* HEX & RGB/HSB sliders */}
      <div className="panel-section">
        <div className="prop-grid-2">
          <label className="prop-field">
            <span>HEX</span>
            <input
              id="input-color-hex"
              className="input mono"
              value={hexDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setHexDraft(raw);
                const clean = raw.trim().replace(/^#/, '');
                if (/^[0-9a-fA-F]{6}$/.test(clean)) setPrimaryColor(`#${clean.toLowerCase()}`);
              }}
              onBlur={() => {
                const clean = hexDraft.trim().replace(/^#/, '');
                if (/^[0-9a-fA-F]{3}$/.test(clean)) {
                  const full = `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toLowerCase();
                  setPrimaryColor(full);
                  setHexDraft(full);
                } else if (/^[0-9a-fA-F]{6}$/.test(clean)) {
                  const full = `#${clean.toLowerCase()}`;
                  setPrimaryColor(full);
                  setHexDraft(full);
                } else {
                  setHexDraft(primaryColor);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
              }}
            />
          </label>
          <div className="prop-field">
            <span>{lang === 'ko' ? '모드' : 'Mode'}</span>
            <div className="segmented" style={{ width: '100%' }}>
              <button
                id="btn-color-mode-rgb"
                className={`seg-btn ${sliderMode === 'rgb' ? 'active' : ''}`}
                style={{ flex: 1, padding: 0 }}
                onClick={() => setSliderMode('rgb')}
              >
                RGB
              </button>
              <button
                id="btn-color-mode-hsb"
                className={`seg-btn ${sliderMode === 'hsb' ? 'active' : ''}`}
                style={{ flex: 1, padding: 0 }}
                onClick={() => setSliderMode('hsb')}
              >
                HSB
              </button>
            </div>
          </div>
        </div>

        {sliderMode === 'rgb' ? (
          <>
            <div className="slider-row">
              <div className="slider-row-head">
                <span>R</span>
                <NumberField id="input-color-r" value={r} min={0} max={255} compact width={46} onChange={(v) => setPrimaryColor(rgbToHex(v, g, b))} />
              </div>
              <input type="range" className="slider" min={0} max={255} value={r} onChange={(e) => setPrimaryColor(rgbToHex(Number(e.target.value), g, b))} />
            </div>
            <div className="slider-row">
              <div className="slider-row-head">
                <span>G</span>
                <NumberField id="input-color-g" value={g} min={0} max={255} compact width={46} onChange={(v) => setPrimaryColor(rgbToHex(r, v, b))} />
              </div>
              <input type="range" className="slider" min={0} max={255} value={g} onChange={(e) => setPrimaryColor(rgbToHex(r, Number(e.target.value), b))} />
            </div>
            <div className="slider-row">
              <div className="slider-row-head">
                <span>B</span>
                <NumberField id="input-color-b" value={b} min={0} max={255} compact width={46} onChange={(v) => setPrimaryColor(rgbToHex(r, g, v))} />
              </div>
              <input type="range" className="slider" min={0} max={255} value={b} onChange={(e) => setPrimaryColor(rgbToHex(r, g, Number(e.target.value)))} />
            </div>
          </>
        ) : (
          <>
            <div className="slider-row">
              <div className="slider-row-head">
                <span>H</span>
                <NumberField id="input-color-h" value={Math.round(hue)} min={0} max={360} suffix="°" compact width={50} onChange={(v) => setPrimaryColor(hsvToHex(v, sat, val))} />
              </div>
              <input type="range" className="slider" min={0} max={360} value={Math.round(hue)} onChange={(e) => setPrimaryColor(hsvToHex(Number(e.target.value), sat, val))} />
            </div>
            <div className="slider-row">
              <div className="slider-row-head">
                <span>S</span>
                <NumberField id="input-color-s" value={Math.round(sat * 100)} min={0} max={100} suffix="%" compact width={50} onChange={(v) => setPrimaryColor(hsvToHex(hue, v / 100, val))} />
              </div>
              <input type="range" className="slider" min={0} max={100} value={Math.round(sat * 100)} onChange={(e) => setPrimaryColor(hsvToHex(hue, Number(e.target.value) / 100, val))} />
            </div>
            <div className="slider-row">
              <div className="slider-row-head">
                <span>B</span>
                <NumberField id="input-color-v" value={Math.round(val * 100)} min={0} max={100} suffix="%" compact width={50} onChange={(v) => setPrimaryColor(hsvToHex(hue, sat, v / 100))} />
              </div>
              <input type="range" className="slider" min={0} max={100} value={Math.round(val * 100)} onChange={(e) => setPrimaryColor(hsvToHex(hue, sat, Number(e.target.value) / 100))} />
            </div>
          </>
        )}
      </div>

      <div className="divider-h" />

      {/* Recent Colors */}
      <div className="panel-section" id="recent-colors-section">
        <div className="panel-title">
          <span>{t(lang, 'recentColors')}</span>
        </div>
        <div className="swatch-grid">
          {recentColors.map((c, i) => (
            <button
              key={`${c}-${i}`}
              className="swatch-cell"
              style={{ background: c }}
              title={c.toUpperCase()}
              onClick={() => setPrimaryColor(c)}
            />
          ))}
        </div>
      </div>

      <div className="divider-h" />

      {/* Color Harmony */}
      <div className="panel-section">
        <div className="panel-title">
          <span>{t(lang, 'colorHarmony')}</span>
          <select
            className="select"
            style={{ height: 22, fontSize: 10.5 }}
            value={harmonyMode}
            onChange={(e) => setHarmonyMode(e.target.value as typeof harmonyMode)}
          >
            <option value="analogous">{t(lang, 'harmonyAnalog')}</option>
            <option value="complementary">{t(lang, 'harmonyComp')}</option>
            <option value="triadic">{t(lang, 'harmonyTriad')}</option>
            <option value="split">{t(lang, 'harmonySplit')}</option>
          </select>
        </div>
        <div className="harmony-strip">
          {harmony.map((c, i) => (
            <button
              key={i}
              className="harmony-chip"
              style={{ background: c }}
              title={c}
              onClick={() => setPrimaryColor(c)}
            />
          ))}
        </div>
      </div>

      <div className="divider-h" />

      {/* Palette Swatches */}
      <div className="panel-section">
        <div className="panel-title">
          <span>{t(lang, 'palette')}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <select
              className="select"
              style={{ height: 22, fontSize: 10.5 }}
              value={activePaletteId}
              onChange={(e) => setActivePaletteId(e.target.value)}
            >
              {palettes.map((p) => (
                <option key={p.id} value={p.id}>{lang === 'ko' ? p.nameKo : p.nameEn}</option>
              ))}
            </select>
            <button className="icon-btn sm" title={t(lang, 'addSwatch')} onClick={() => addSwatchToPalette(primaryColor)}>
              <Plus size={13} />
            </button>
          </div>
        </div>
        <div className="swatch-grid">
          {activePalette.colors.map((c, i) => (
            <button
              key={i}
              className="swatch-cell"
              style={{ background: c }}
              title={c}
              onClick={() => setPrimaryColor(c)}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

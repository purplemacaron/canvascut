import React, { useRef, useState } from 'react';
import { Brush, ChevronDown, ChevronRight, Compass, Layers, Palette, Sliders } from 'lucide-react';
import { t } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';
import type { RightPanelTab } from '../types/tools';
import { BrushPanel } from './panels/BrushPanel';
import { ColorPanel } from './panels/ColorPanel';
import { LayersPanel } from './panels/LayersPanel';
import { NavigatorPanel } from './panels/NavigatorPanel';
import { PropertiesPanel } from './panels/PropertiesPanel';

export const RightDock: React.FC = () => {
  const uiMode = useStudioStore((s) => s.uiMode);
  const lang = useStudioStore((s) => s.lang);
  const activeTab = useStudioStore((s) => s.activeRightTab);
  const simplePopover = useStudioStore((s) => s.simplePopover);
  const layerCount = useStudioStore((s) => s.doc.layers.length);
  const setActiveRightTab = useStudioStore((s) => s.setActiveRightTab);

  const dockRef = useRef<HTMLElement>(null);
  const [splitPct, setSplitPct] = useState(54);
  const [layersCollapsed, setLayersCollapsed] = useState(false);

  // In Simple Mode, render only the active floating popover
  if (uiMode === 'simple') {
    if (!simplePopover) return null;
    return (
      <div className="simple-popover" id="simple-popover">
        <div className="dock-content">
          {simplePopover === 'color' && <ColorPanel />}
          {simplePopover === 'brush' && <BrushPanel />}
          {simplePopover === 'layers' && <LayersPanel />}
        </div>
      </div>
    );
  }

  const topTabs: { id: RightPanelTab; label: string; icon: React.ReactNode }[] = [
    { id: 'color', label: t(lang, 'tabColor'), icon: <Palette size={14} /> },
    { id: 'brush', label: t(lang, 'tabBrush'), icon: <Brush size={14} /> },
    { id: 'properties', label: t(lang, 'tabProperties'), icon: <Sliders size={14} /> },
    { id: 'navigator', label: t(lang, 'tabNavigator'), icon: <Compass size={14} /> },
  ];

  const effectiveTopTab = activeTab === 'layers' ? 'color' : activeTab;

  const startSplitDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = dockRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent) => {
      const pct = ((ev.clientY - rect.top) / Math.max(200, rect.height)) * 100;
      setSplitPct(Math.max(25, Math.min(75, pct)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <aside className="rightdock" id="studio-right-dock" ref={dockRef}>
      <div
        className="rightdock-top"
        style={{ height: layersCollapsed ? 'calc(100% - 30px)' : `${splitPct}%` }}
      >
        <div className="dock-tabs">
          {topTabs.map((tab) => (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              className={`dock-tab ${effectiveTopTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveRightTab(tab.id)}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
        <div className="dock-content">
          {effectiveTopTab === 'color' && <ColorPanel />}
          {effectiveTopTab === 'brush' && <BrushPanel />}
          {effectiveTopTab === 'properties' && <PropertiesPanel />}
          {effectiveTopTab === 'navigator' && <NavigatorPanel />}
        </div>
      </div>

      {!layersCollapsed && (
        <div
          className="rightdock-splitter"
          title={lang === 'ko' ? '드래그로 패널 비율 조절' : 'Drag to resize'}
          onPointerDown={startSplitDrag}
        />
      )}

      <div className={`rightdock-bottom ${layersCollapsed ? 'collapsed' : ''}`} id="dock-layers-pane">
        <button
          className="rightdock-bottom-head"
          id="tab-layers"
          onClick={() => setLayersCollapsed((v) => !v)}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {layersCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
            <Layers size={13} />
            <span>{t(lang, 'tabLayers')}</span>
          </span>
          <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{layerCount}</span>
        </button>
        {!layersCollapsed && (
          <div className="dock-content" style={{ paddingTop: 6 }}>
            <LayersPanel />
          </div>
        )}
      </div>
    </aside>
  );
};

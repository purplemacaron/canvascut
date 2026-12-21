import React from 'react';
import { Brush, Compass, Layers, Palette, Sliders } from 'lucide-react';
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
  const setActiveRightTab = useStudioStore((s) => s.setActiveRightTab);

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

  const tabs: { id: RightPanelTab; label: string; icon: React.ReactNode }[] = [
    { id: 'color', label: t(lang, 'tabColor'), icon: <Palette size={15} /> },
    { id: 'brush', label: t(lang, 'tabBrush'), icon: <Brush size={15} /> },
    { id: 'layers', label: t(lang, 'tabLayers'), icon: <Layers size={15} /> },
    { id: 'properties', label: t(lang, 'tabProperties'), icon: <Sliders size={15} /> },
    { id: 'navigator', label: t(lang, 'tabNavigator'), icon: <Compass size={15} /> },
  ];

  return (
    <aside className="rightdock" id="studio-right-dock">
      <div className="dock-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            className={`dock-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveRightTab(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>
      <div className="dock-content">
        {activeTab === 'color' && <ColorPanel />}
        {activeTab === 'brush' && <BrushPanel />}
        {activeTab === 'layers' && <LayersPanel />}
        {activeTab === 'properties' && <PropertiesPanel />}
        {activeTab === 'navigator' && <NavigatorPanel />}
      </div>
    </aside>
  );
};

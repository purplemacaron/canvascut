import React, { useEffect } from 'react';
import { CanvasViewport } from './components/CanvasViewport';
import { CommandPalette } from './components/CommandPalette';
import { ExportModal } from './components/modals/ExportModal';
import { FilterModal } from './components/modals/FilterModal';
import { ProjectGalleryModal } from './components/modals/ProjectGalleryModal';
import { RadialMenu } from './components/RadialMenu';
import { RightDock } from './components/RightDock';
import { StatusBar } from './components/StatusBar';
import { TimelineDock } from './components/TimelineDock';
import { ToolBar } from './components/ToolBar';
import { ToolOptionsBar } from './components/ToolOptionsBar';
import { TopBar } from './components/TopBar';
import { engine, useStudioStore } from './store/useStudioStore';

export const App: React.FC = () => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
      const mod = e.ctrlKey || e.metaKey;
      const st = useStudioStore.getState();

      if (e.key === 'Escape') {
        if (st.showCommandPalette) {
          st.setShowCommandPalette(false);
          return;
        }
        if (st.showRadialMenu) {
          st.closeRadialMenu();
          return;
        }
        if (st.activeModal) {
          st.setActiveModal(null);
          return;
        }
      }

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        st.setShowCommandPalette(!st.showCommandPalette);
        return;
      }
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        st.setActiveModal('gallery');
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void st.persistNow();
        return;
      }
      if (mod && e.key.toLowerCase() === 'z' && !isInput) {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y' && !isInput) {
        e.preventDefault();
        st.redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a' && !isInput) {
        e.preventDefault();
        engine.selection.selectAll();
        st.bumpRender();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd' && !isInput) {
        e.preventDefault();
        engine.selection.clear();
        st.bumpRender();
        return;
      }

      if (isInput) return;

      const key = e.key.toLowerCase();
      if (key === 'b') st.setActiveTool('brush');
      else if (key === 'e') st.setActiveTool('eraser');
      else if (key === 's') st.setActiveTool('smudge');
      else if (key === 'g') st.setActiveTool('fill');
      else if (key === 'y') st.setActiveTool('liquify');
      else if (key === 'i') st.setActiveTool('eyedropper');
      else if (key === 'v') st.setActiveTool('vector-select');
      else if (key === 'a') st.setActiveTool('node-edit');
      else if (key === 'p') st.setActiveTool('pen');
      else if (key === 'u') st.setActiveTool('shape');
      else if (key === 'f') st.setActiveTool('frame');
      else if (key === 't') st.setActiveTool('text');
      else if (key === 'k') st.setActiveTool('panel-knife');
      else if (key === 'o') st.setActiveTool('bubble');
      else if (key === 'm') st.setActiveTool('select-rect');
      else if (key === 'j') st.setActiveTool('select-ellipse');
      else if (key === 'l') st.setActiveTool('lasso');
      else if (key === 'w') st.setActiveTool('magic-wand');
      else if (key === 'h') st.setActiveTool('hand');
      else if (key === 'z') st.setActiveTool('zoom');
      else if (key === 'r') st.setActiveTool('rotate');
      else if (key === 'x') st.swapColors();
      else if (key === 'c') st.toggleTransparentColor();
      else if (key === '[') st.updateBrushSettings({ size: Math.max(1, st.brushSettings.size - Math.max(1, Math.round(st.brushSettings.size * 0.14))) });
      else if (key === ']') st.updateBrushSettings({ size: Math.min(300, st.brushSettings.size + Math.max(2, Math.round(st.brushSettings.size * 0.14))) });
      else if (key === 'q') st.openRadialMenu(window.innerWidth / 2, window.innerHeight / 2);
      else if (key === 'tab') {
        e.preventDefault();
        st.setUIMode(st.uiMode === 'simple' ? 'studio' : 'simple');
      } else if (key === 'delete' || key === 'backspace') {
        if (st.selectedObjectIds.length > 0) st.deleteSelectedObjects();
        else if (st.activeTool.startsWith('select') || st.activeTool === 'lasso' || st.activeTool === 'magic-wand') {
          st.clearActiveLayer();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="app-shell">
      <TopBar />
      <ToolOptionsBar />
      <div className="studio-body">
        <ToolBar />
        <div className="studio-center">
          <CanvasViewport />
          <TimelineDock />
        </div>
        <RightDock />
      </div>
      <StatusBar />

      <RadialMenu />
      <CommandPalette />
      <FilterModal />
      <ExportModal />
      <ProjectGalleryModal />
    </div>
  );
};

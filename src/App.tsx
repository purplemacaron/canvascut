import React, { useEffect, useState } from 'react';
import { CanvasViewport } from './components/CanvasViewport';
import { CommandPalette } from './components/CommandPalette';
import { HomeScreen } from './components/HomeScreen';
import { MobileWorkspace } from './components/MobileWorkspace';
import { AssetsModal } from './components/modals/AssetsModal';
import { CanvasResizeModal } from './components/modals/CanvasResizeModal';
import { DownloadModal } from './components/modals/DownloadModal';
import { ExportModal } from './components/modals/ExportModal';
import { FilterModal } from './components/modals/FilterModal';
import { ProjectGalleryModal } from './components/modals/ProjectGalleryModal';
import { ShortcutsModal } from './components/modals/ShortcutsModal';
import { TutorialOverlay } from './components/modals/TutorialOverlay';
import { RadialMenu } from './components/RadialMenu';
import { ReferenceWindow } from './components/ReferenceWindow';
import { RightDock } from './components/RightDock';
import { StatusBar } from './components/StatusBar';
import { TimelineDock } from './components/TimelineDock';
import { ToolBar } from './components/ToolBar';
import { ToolOptionsBar } from './components/ToolOptionsBar';
import { TopBar } from './components/TopBar';
import { eventToCombo, SHORTCUT_ACTIONS, type ShortcutActionId } from './data/shortcuts';
import { getRasterContentBounds } from './engine/TransformEngine';
import { engine, useStudioStore } from './store/useStudioStore';
import type { ToolId } from './types/tools';

export const App: React.FC = () => {
  const viewMode = useStudioStore((s) => s.viewMode);
  const toastMessage = useStudioStore((s) => s.toastMessage);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 860px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    void useStudioStore.getState().hydrateShortcuts();

    const executeAction = (actionId: ShortcutActionId, e: KeyboardEvent) => {
      const st = useStudioStore.getState();
      if (actionId.startsWith('tool:')) {
        st.setActiveTool(actionId.slice(5) as ToolId);
        return;
      }
      switch (actionId) {
        case 'brush:size-down':
          st.updateBrushSettings({ size: Math.max(1, st.brushSettings.size - Math.max(1, Math.round(st.brushSettings.size * 0.14))) });
          break;
        case 'brush:size-up':
          st.updateBrushSettings({ size: Math.min(300, st.brushSettings.size + Math.max(2, Math.round(st.brushSettings.size * 0.14))) });
          break;
        case 'color:swap':
          st.swapColors();
          break;
        case 'color:transparent':
          st.toggleTransparentColor();
          break;
        case 'edit:undo':
          e.preventDefault();
          st.undo();
          break;
        case 'edit:redo':
        case 'edit:redo-alt':
          e.preventDefault();
          st.redo();
          break;
        case 'edit:copy':
          e.preventDefault();
          st.copySelection();
          break;
        case 'edit:cut':
          e.preventDefault();
          st.cutSelection();
          break;
        case 'edit:paste':
          // Allow native mod+v to fire the paste event so external OS clipboard images can be inspected
          if (st.shortcuts['edit:paste'] !== 'mod+v') {
            e.preventDefault();
            st.pasteClipboard();
          }
          break;
        case 'edit:select-all':
          e.preventDefault();
          engine.selection.selectAll();
          st.bumpRender();
          break;
        case 'edit:deselect':
          e.preventDefault();
          engine.selection.clear();
          st.bumpRender();
          break;
        case 'edit:invert-selection':
          e.preventDefault();
          engine.selection.invert();
          st.bumpRender();
          break;
        case 'edit:clear': {
          if (st.selectedObjectIds.length > 0) {
            st.deleteSelectedObjects();
          } else if (st.selectedPanelRef) {
            st.deleteComicPanel(st.selectedPanelRef.layerId, st.selectedPanelRef.panelId);
          } else if (st.selectedBubbleId) {
            const bl = st.doc.layers.find((l) => l.id === st.activeLayerId && Boolean(l.comicBubbles?.length));
            if (bl) st.deleteSpeechBubble(bl.id, st.selectedBubbleId);
          } else {
            const al = st.doc.layers.find((l) => l.id === st.activeLayerId);
            if (al?.textData && st.activeTool === 'vector-select') {
              const key = engine.buffers.getBufferKey(al.id, al.isAnimated, st.doc.animation.currentFrame, false);
              const buf = engine.buffers.get(key);
              const hasOtherContent =
                Boolean(al.vectorObjects?.length) ||
                Boolean(al.comicPanels?.length) ||
                Boolean(al.comicBubbles?.length) ||
                Boolean(al.speedlineData) ||
                Boolean(buf && getRasterContentBounds(buf));
              if (hasOtherContent || st.doc.layers.length <= 1) {
                st.updateLayer(al.id, { textData: undefined }, '텍스트 삭제');
              } else {
                st.deleteLayer(al.id);
              }
            } else if (engine.selection.active || st.activeTool.startsWith('select') || st.activeTool === 'lasso' || st.activeTool === 'magic-wand') {
              st.clearActiveLayer();
            }
          }
          break;
        }
        case 'canvas:resize':
          e.preventDefault();
          st.setActiveModal(st.activeModal === 'resize' ? null : 'resize');
          break;
        case 'file:open':
          e.preventDefault();
          void st.goHome();
          break;
        case 'file:save':
          e.preventDefault();
          void st.persistNow(true);
          break;
        case 'file:export':
          e.preventDefault();
          st.setActiveModal('export');
          break;
        case 'ui:command-palette':
          e.preventDefault();
          st.setShowCommandPalette(!st.showCommandPalette);
          break;
        case 'ui:shortcuts':
          e.preventDefault();
          st.setActiveModal(st.activeModal === 'shortcuts' ? null : 'shortcuts');
          break;
        case 'view:radial-menu':
          st.openRadialMenu(window.innerWidth / 2, window.innerHeight / 2);
          break;
        case 'view:toggle-simple':
          e.preventDefault();
          st.setUIMode(st.uiMode === 'simple' ? 'studio' : 'simple');
          break;
        case 'view:fit':
          e.preventDefault();
          st.requestFitView();
          break;
        case 'view:flip-h':
          st.setViewport({ flipH: !st.viewport.flipH });
          break;
        case 'view:flip-v':
          st.setViewport({ flipV: !st.viewport.flipV });
          break;
        case 'view:timeline':
          e.preventDefault();
          st.setShowTimeline(!st.showTimeline);
          break;
        case 'view:filter':
          e.preventDefault();
          st.setActiveModal('filter');
          break;
        case 'view:reference':
          e.preventDefault();
          st.setShowReferenceWindow(!st.showReferenceWindow);
          break;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const st = useStudioStore.getState();
      if (st.isRecordingShortcut) return;

      if (e.key === 'Escape' && st.activeModal) {
        st.setActiveModal(null);
        return;
      }
      if (e.key === 'Escape' && st.tutorialStep !== null) {
        st.setTutorialStep(null);
        return;
      }

      if (st.viewMode === 'home') return;

      if (e.key === 'Escape') {
        if (st.showCommandPalette) {
          st.setShowCommandPalette(false);
          return;
        }
        if (st.showRadialMenu) {
          st.closeRadialMenu();
          return;
        }
      }

      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';

      const combo = eventToCombo(e);
      if (!combo) return;

      let matched = SHORTCUT_ACTIONS.find((a) => st.shortcuts[a.id] === combo);
      if (!matched && combo === 'backspace' && st.shortcuts['edit:clear'] === 'delete') {
        matched = SHORTCUT_ACTIONS.find((a) => a.id === 'edit:clear');
      }
      if (!matched) return;
      if (isInput && !matched.allowInInput) return;

      executeAction(matched.id, e);
    };

    const onPaste = (e: ClipboardEvent) => {
      const st = useStudioStore.getState();
      if (st.viewMode === 'home') return;
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      const items = e.clipboardData?.items;
      let externalBlob: File | null = null;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const blob = item.getAsFile();
            if (blob) {
              externalBlob = blob;
              break;
            }
          }
        }
      }
      if (externalBlob && (engine.clipboardPreferExternal || !engine.clipboard)) {
        e.preventDefault();
        void st.importImageFile(externalBlob, st.lang === 'ko' ? '붙여넣은 이미지' : 'Pasted Image');
        st.showToast(st.lang === 'ko' ? '외부 이미지를 붙여넣었습니다' : 'Pasted external image');
        return;
      }
      if (engine.clipboard) {
        e.preventDefault();
        st.pasteClipboard();
        return;
      }
      if (externalBlob) {
        e.preventDefault();
        void st.importImageFile(externalBlob, st.lang === 'ko' ? '붙여넣은 이미지' : 'Pasted Image');
        return;
      }
      st.pasteClipboard();
    };

    const onWindowFocus = () => {
      engine.clipboardPreferExternal = true;
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const st = useStudioStore.getState();
      if (st.saveStatus === 'dirty' && st.hasDrawn) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  if (viewMode === 'home') {
    return (
      <>
        <HomeScreen isMobile={isMobile} />
        <DownloadModal />
        {toastMessage && (
          <div
            className="canvas-toast"
            id="canvas-toast"
            key={toastMessage.id}
            style={{ position: 'fixed', top: 'auto', bottom: 20, left: '50%', transform: 'translateX(-50%)', zIndex: 1000 }}
          >
            {toastMessage.text}
          </div>
        )}
      </>
    );
  }

  return (
    <div className={`app-shell ${isMobile ? 'is-mobile' : ''}`}>
      <TopBar isMobile={isMobile} />
      <ToolOptionsBar />
      <div className="studio-body">
        {!isMobile && <ToolBar />}
        <div className="studio-center">
          <CanvasViewport />
          <TimelineDock />
        </div>
        {!isMobile && <RightDock />}
      </div>
      {!isMobile && <StatusBar />}

      <MobileWorkspace isMobile={isMobile} />
      <ReferenceWindow />
      <RadialMenu />
      <CommandPalette />
      <FilterModal />
      <ExportModal />
      <ProjectGalleryModal />
      <ShortcutsModal />
      <CanvasResizeModal />
      <DownloadModal />
      <AssetsModal />
      <TutorialOverlay />
    </div>
  );
};

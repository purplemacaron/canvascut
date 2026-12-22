import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  Maximize2,
  Moon,
  Redo2,
  SlidersHorizontal,
  Sun,
  Undo2,
} from 'lucide-react';
import { formatShortcut } from '../data/shortcuts';
import { t } from '../i18n/translations';
import { engine, useStudioStore } from '../store/useStudioStore';
import type { StudioPreset } from '../types/tools';

type MenuKey = 'file' | 'edit' | 'layer' | 'filter' | 'view';

interface MenuEntry {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  sep?: boolean;
  onClick?: () => void;
}

export const TopBar: React.FC = () => {
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const theme = useStudioStore((s) => s.theme);
  const uiMode = useStudioStore((s) => s.uiMode);
  const studioPreset = useStudioStore((s) => s.studioPreset);
  const saveStatus = useStudioStore((s) => s.saveStatus);
  const viewport = useStudioStore((s) => s.viewport);
  const showTimeline = useStudioStore((s) => s.showTimeline);
  const historyVersion = useStudioStore((s) => s.historyVersion);
  const shortcuts = useStudioStore((s) => s.shortcuts);

  const renameDocument = useStudioStore((s) => s.renameDocument);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const setUIMode = useStudioStore((s) => s.setUIMode);
  const applyStudioPreset = useStudioStore((s) => s.applyStudioPreset);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const toggleLang = useStudioStore((s) => s.toggleLang);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const setShowCommandPalette = useStudioStore((s) => s.setShowCommandPalette);
  const setShowTimeline = useStudioStore((s) => s.setShowTimeline);
  const requestFitView = useStudioStore((s) => s.requestFitView);
  const updateRulers = useStudioStore((s) => s.updateRulers);
  const importImageFile = useStudioStore((s) => s.importImageFile);

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const menuBarRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (!menuBarRef.current?.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  void historyVersion;
  const canUndo = engine.history.canUndo();
  const canRedo = engine.history.canRedo();

  const st = useStudioStore.getState();
  const activeLayer = doc.layers.find((l) => l.id === st.activeLayerId);

  const menus: Record<MenuKey, { title: string; items: MenuEntry[] }> = {
    file: {
      title: lang === 'ko' ? '파일' : 'File',
      items: [
        { label: lang === 'ko' ? '새 문서...' : 'New...', onClick: () => setActiveModal('gallery') },
        { label: lang === 'ko' ? '최근 문서 / 열기...' : 'Open / Recent...', shortcut: formatShortcut(shortcuts['file:open']), onClick: () => setActiveModal('gallery') },
        { label: lang === 'ko' ? '이미지 가져오기...' : 'Import Image...', onClick: () => imageInputRef.current?.click() },
        { label: lang === 'ko' ? '예제 파일 열기' : 'Open Sample', onClick: () => st.loadShowcase() },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '캔버스 크기 조정...' : 'Resize Canvas...', shortcut: formatShortcut(shortcuts['canvas:resize']), onClick: () => setActiveModal('resize') },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '저장' : 'Save', shortcut: formatShortcut(shortcuts['file:save']), onClick: () => void st.persistNow() },
        { label: lang === 'ko' ? '내보내기...' : 'Export...', shortcut: formatShortcut(shortcuts['file:export']), onClick: () => setActiveModal('export') },
      ],
    },
    edit: {
      title: lang === 'ko' ? '편집' : 'Edit',
      items: [
        { label: t(lang, 'undo'), shortcut: formatShortcut(shortcuts['edit:undo']), disabled: !canUndo, onClick: undo },
        { label: t(lang, 'redo'), shortcut: formatShortcut(shortcuts['edit:redo']), disabled: !canRedo, onClick: redo },
        { sep: true, label: '' },
        { label: t(lang, 'clear'), shortcut: formatShortcut(shortcuts['edit:clear']), onClick: () => st.clearActiveLayer() },
        { sep: true, label: '' },
        { label: t(lang, 'selectAll'), shortcut: formatShortcut(shortcuts['edit:select-all']), onClick: () => { engine.selection.selectAll(); st.bumpRender(); } },
        { label: t(lang, 'deselect'), shortcut: formatShortcut(shortcuts['edit:deselect']), onClick: () => { engine.selection.clear(); st.bumpRender(); } },
        { label: t(lang, 'invertSelection'), shortcut: formatShortcut(shortcuts['edit:invert-selection']), onClick: () => { engine.selection.invert(); st.bumpRender(); } },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '단축키 설정...' : 'Keyboard Shortcuts...', shortcut: formatShortcut(shortcuts['ui:shortcuts']), onClick: () => setActiveModal('shortcuts') },
      ],
    },
    layer: {
      title: lang === 'ko' ? '레이어' : 'Layer',
      items: [
        { label: t(lang, 'addRaster'), onClick: () => st.addLayer('raster') },
        { label: t(lang, 'addVector'), onClick: () => st.addLayer('vector') },
        { label: t(lang, 'addText'), onClick: () => st.addLayer('text') },
        { label: t(lang, 'addComicPanel'), onClick: () => st.addLayer('comic-panel') },
        { label: t(lang, 'addComicBubble'), onClick: () => st.addLayer('comic-bubble') },
        { label: t(lang, 'addSpeedline'), onClick: () => st.addLayer('speedline') },
        { label: t(lang, 'addFolder'), onClick: () => st.addLayer('folder') },
        { sep: true, label: '' },
        { label: t(lang, 'duplicate'), disabled: !activeLayer, onClick: () => activeLayer && st.duplicateLayer(activeLayer.id) },
        { label: t(lang, 'mergeDown'), disabled: !activeLayer, onClick: () => activeLayer && st.mergeLayerDown(activeLayer.id) },
      ],
    },
    filter: {
      title: lang === 'ko' ? '필터' : 'Filter',
      items: [
        { label: lang === 'ko' ? '색보정 · 필터...' : 'Adjustments & Filters...', shortcut: formatShortcut(shortcuts['view:filter']), onClick: () => setActiveModal('filter') },
      ],
    },
    view: {
      title: lang === 'ko' ? '보기' : 'View',
      items: [
        { label: t(lang, 'resetView'), shortcut: formatShortcut(shortcuts['view:fit']), onClick: requestFitView },
        { label: t(lang, 'flipH'), shortcut: formatShortcut(shortcuts['view:flip-h']), onClick: () => st.setViewport({ flipH: !viewport.flipH }) },
        { label: t(lang, 'flipV'), shortcut: formatShortcut(shortcuts['view:flip-v']), onClick: () => st.setViewport({ flipV: !viewport.flipV }) },
        { sep: true, label: '' },
        { label: t(lang, 'symmetry'), onClick: () => updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, mode: r.symmetry.mode === 'none' ? 'vertical' : 'none' } })) },
        { label: t(lang, 'perspective'), onClick: () => updateRulers((r) => ({ ...r, perspective: { ...r.perspective, mode: r.perspective.mode === 'none' ? '2pt' : 'none' } })) },
        { label: t(lang, 'grid'), onClick: () => updateRulers((r) => ({ ...r, grid: { ...r.grid, enabled: !r.grid.enabled } })) },
        { label: t(lang, 'cmykProof'), onClick: () => st.toggleCMYKProof() },
        { label: t(lang, 'timeline'), shortcut: formatShortcut(shortcuts['view:timeline']), onClick: () => setShowTimeline(!showTimeline) },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '언어 전환 (한국어 / EN)' : 'Language (KO / EN)', onClick: toggleLang },
        { label: lang === 'ko' ? '빠른 명령 검색...' : 'Search Commands...', shortcut: formatShortcut(shortcuts['ui:command-palette']), onClick: () => setShowCommandPalette(true) },
      ],
    },
  };

  const modePresets: { id: 'simple' | StudioPreset; label: string }[] = [
    { id: 'simple', label: t(lang, 'simpleMode') },
    { id: 'illustration', label: t(lang, 'presetIllustration') },
    { id: 'design', label: t(lang, 'presetDesign') },
    { id: 'comic', label: t(lang, 'presetComic') },
    { id: 'animation', label: lang === 'ko' ? '애니' : 'Anim' },
  ];

  return (
    <header className="topbar" id="studio-topbar">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importImageFile(f);
          e.target.value = '';
        }}
      />

      {/* Left: Brand, Menus, Title, Resize */}
      <div className="topbar-group">
        <div className="brand-mark">
          <img src="./logo.png" alt="CanvasCut" className="brand-icon" />
          <span>CanvasCut</span>
        </div>

        <nav className="menu-bar" ref={menuBarRef} aria-label="Main Menu">
          {(Object.keys(menus) as MenuKey[]).map((key) => {
            const m = menus[key];
            const isOpen = openMenu === key;
            return (
              <div className="menu-anchor" key={key}>
                <button
                  id={`menu-trigger-${key}`}
                  className={`menu-trigger ${isOpen ? 'open' : ''}`}
                  onClick={() => setOpenMenu(isOpen ? null : key)}
                  onMouseEnter={() => openMenu && setOpenMenu(key)}
                >
                  {m.title}
                </button>
                {isOpen && (
                  <div className="menu-dropdown" role="menu">
                    {m.items.map((entry, idx) =>
                      entry.sep ? (
                        <div className="menu-sep" key={idx} />
                      ) : (
                        <button
                          key={idx}
                          className="menu-item"
                          disabled={entry.disabled}
                          onClick={() => {
                            setOpenMenu(null);
                            entry.onClick?.();
                          }}
                        >
                          <span>{entry.label}</span>
                          {entry.shortcut && <span className="menu-shortcut">{entry.shortcut}</span>}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="divider-v" />

        <div className="doc-title-wrap">
          <input
            id="input-doc-title"
            className="doc-title-input"
            type="text"
            value={doc.name}
            onChange={(e) => renameDocument(e.target.value)}
            aria-label="Document Title"
          />
          {saveStatus === 'dirty' && <span className="doc-dirty-mark">*</span>}
        </div>

        <button
          id="btn-canvas-resize"
          className="btn ghost sm"
          title={shortcuts['canvas:resize'] ? `${t(lang, 'canvasResizeTitle')} (${formatShortcut(shortcuts['canvas:resize'])})` : t(lang, 'canvasResizeTitle')}
          onClick={() => setActiveModal('resize')}
        >
          <Maximize2 size={12} />
          <span>{t(lang, 'resizeCanvas')}</span>
        </button>
      </div>

      {/* Center: Single unified flat mode bar */}
      <div className="topbar-group">
        <div className="segmented" role="tablist" aria-label="Workspace">
          {modePresets.map((mp) => {
            const active = mp.id === 'simple' ? uiMode === 'simple' : uiMode === 'studio' && studioPreset === mp.id;
            return (
              <button
                key={mp.id}
                id={mp.id === 'simple' ? 'btn-mode-simple' : `btn-preset-${mp.id}`}
                className={`seg-btn ${active ? 'active' : ''}`}
                onClick={() => {
                  if (mp.id === 'simple') setUIMode('simple');
                  else applyStudioPreset(mp.id);
                }}
              >
                {mp.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Undo/Redo, Filter, Timeline, Theme, Export */}
      <div className="topbar-group">
        <button id="btn-undo" className="icon-btn sm" onClick={undo} disabled={!canUndo} title={shortcuts['edit:undo'] ? `${t(lang, 'undo')} (${formatShortcut(shortcuts['edit:undo'])})` : t(lang, 'undo')}>
          <Undo2 size={14} />
        </button>
        <button id="btn-redo" className="icon-btn sm" onClick={redo} disabled={!canRedo} title={shortcuts['edit:redo'] ? `${t(lang, 'redo')} (${formatShortcut(shortcuts['edit:redo'])})` : t(lang, 'redo')}>
          <Redo2 size={14} />
        </button>

        <div className="divider-v" />

        <button
          id="btn-open-filters"
          className="icon-btn sm"
          title={t(lang, 'filters')}
          onClick={() => setActiveModal('filter')}
        >
          <SlidersHorizontal size={14} />
        </button>
        <button
          id="btn-toggle-timeline"
          className={`icon-btn sm ${showTimeline ? 'active' : ''}`}
          title={t(lang, 'timeline')}
          onClick={() => setShowTimeline(!showTimeline)}
        >
          <Film size={14} />
        </button>
        <button id="btn-toggle-theme" className="icon-btn sm" onClick={toggleTheme} title="Dark / Light Theme">
          {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
        </button>

        <button id="btn-export" className="btn sm primary" onClick={() => setActiveModal('export')}>
          <Download size={12} />
          {t(lang, 'export')}
        </button>
      </div>
    </header>
  );
};

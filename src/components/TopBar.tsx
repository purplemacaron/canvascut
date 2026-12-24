import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  HelpCircle,
  Maximize2,
  Menu,
  MonitorDown,
  Moon,
  PenTool,
  Redo2,
  SlidersHorizontal,
  Sun,
  Undo2,
  Upload,
} from 'lucide-react';
import { formatShortcut } from '../data/shortcuts';
import { t } from '../i18n/translations';
import { engine, useStudioStore } from '../store/useStudioStore';
import { isDrawableLayer } from '../types/document';
import type { CanvasSmoothingMode, StudioPreset } from '../types/tools';
import { REPO_URL } from '../utils/pwaInstall';
import { GitHubIcon } from './GitHubIcon';

type MenuKey = 'file' | 'edit' | 'layer' | 'filter' | 'view' | 'upload';

interface MenuEntry {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  sep?: boolean;
  onClick?: () => void;
}

const WIDE_ACCEPT =
  'image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.avif,.psd,.ccut,.json,.ttf,.otf,.woff,.woff2';

export const TopBar: React.FC<{ isMobile?: boolean }> = ({ isMobile = false }) => {
  const doc = useStudioStore((s) => s.doc);
  const lang = useStudioStore((s) => s.lang);
  const theme = useStudioStore((s) => s.theme);
  const uiMode = useStudioStore((s) => s.uiMode);
  const studioPreset = useStudioStore((s) => s.studioPreset);
  const saveStatus = useStudioStore((s) => s.saveStatus);
  const viewport = useStudioStore((s) => s.viewport);
  const showTimeline = useStudioStore((s) => s.showTimeline);
  const showReferenceWindow = useStudioStore((s) => s.showReferenceWindow);
  const stylusOnly = useStudioStore((s) => s.stylusOnly);
  const canvasSmoothing = useStudioStore((s) => s.canvasSmoothing);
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
  const setShowReferenceWindow = useStudioStore((s) => s.setShowReferenceWindow);
  const setStylusOnly = useStudioStore((s) => s.setStylusOnly);
  const setCanvasSmoothing = useStudioStore((s) => s.setCanvasSmoothing);
  const setMobileSheet = useStudioStore((s) => s.setMobileSheet);
  const requestFitView = useStudioStore((s) => s.requestFitView);
  const updateRulers = useStudioStore((s) => s.updateRulers);
  const importFiles = useStudioStore((s) => s.importFiles);
  const startTutorial = useStudioStore((s) => s.startTutorial);
  const rasterizeLayer = useStudioStore((s) => s.rasterizeLayer);
  const selectLayerAlpha = useStudioStore((s) => s.selectLayerAlpha);
  const flipLayer = useStudioStore((s) => s.flipLayer);
  const rotateLayer90 = useStudioStore((s) => s.rotateLayer90);

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const menuBarRef = useRef<HTMLDivElement>(null);
  const uploadAnchorRef = useRef<HTMLDivElement>(null);
  const newLayerInputRef = useRef<HTMLInputElement>(null);
  const activeLayerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!menuBarRef.current?.contains(target) && !uploadAnchorRef.current?.contains(target)) {
        setOpenMenu(null);
      }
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
  const guides = doc.rulers.guides ?? { ruleOfThirds: false, centerCross: false, safeMargin: false };

  const cycleSmoothing = () => {
    const order: CanvasSmoothingMode[] = ['auto', 'smooth', 'crisp'];
    const next = order[(order.indexOf(canvasSmoothing) + 1) % order.length];
    setCanvasSmoothing(next);
    st.showToast(`${t(lang, 'displayAA')}: ${next === 'auto' ? t(lang, 'smoothAuto') : next === 'smooth' ? t(lang, 'smoothOn') : t(lang, 'smoothOff')}`);
  };

  if (isMobile) {
    return (
      <header className="topbar topbar-mobile" id="studio-topbar">
        <div className="topbar-group">
          <button
            id="btn-mobile-menu"
            className="icon-btn"
            onClick={() => setMobileSheet('menu')}
            aria-label="Menu"
          >
            <Menu size={18} />
          </button>
          <button
            id="btn-go-home"
            className="brand-mark brand-home-btn"
            onClick={() => void st.goHome()}
            title={lang === 'ko' ? '시작 화면 · 내 캔버스' : 'Start Screen · Canvases'}
          >
            <img src="./logo.png" alt="CanvasCut" className="brand-icon" />
            <span>CanvasCut</span>
          </button>
        </div>

        <div className="topbar-group" style={{ gap: 2 }}>
          <button id="btn-undo" className="icon-btn mobile-top-btn" onClick={undo} disabled={!canUndo} aria-label="Undo">
            <Undo2 size={17} />
          </button>
          <button id="btn-redo" className="icon-btn mobile-top-btn" onClick={redo} disabled={!canRedo} aria-label="Redo">
            <Redo2 size={17} />
          </button>
          <button
            id="btn-mobile-stylus"
            className={`icon-btn mobile-top-btn ${stylusOnly ? 'active' : ''}`}
            onClick={() => {
              const next = !stylusOnly;
              setStylusOnly(next);
              st.showToast(next ? (lang === 'ko' ? '펜 전용 켜짐' : 'Stylus only ON') : (lang === 'ko' ? '손가락 그리기 켜짐' : 'Touch draw ON'));
            }}
            title={t(lang, 'stylusOnly')}
            aria-label="Stylus only"
          >
            <PenTool size={16} />
          </button>
          <button
            id="btn-canvas-resize"
            className="icon-btn mobile-top-btn"
            onClick={() => setActiveModal('resize')}
            title={t(lang, 'canvasResizeTitle')}
            aria-label="Resize canvas"
          >
            <Maximize2 size={16} />
          </button>
          <button
            id="btn-export"
            className="icon-btn mobile-top-btn primary-icon"
            onClick={() => setActiveModal('export')}
            title={t(lang, 'export')}
            aria-label="Export"
          >
            <Download size={16} />
          </button>
        </div>
      </header>
    );
  }

  const smoothingLabel =
    canvasSmoothing === 'auto'
      ? t(lang, 'smoothAuto')
      : canvasSmoothing === 'smooth'
        ? t(lang, 'smoothOn')
        : t(lang, 'smoothOff');

  const menus: Record<Exclude<MenuKey, 'upload'>, { title: string; items: MenuEntry[] }> = {
    file: {
      title: lang === 'ko' ? '파일' : 'File',
      items: [
        { label: lang === 'ko' ? '시작 화면 (내 캔버스)...' : 'Start Screen (Canvases)...', shortcut: formatShortcut(shortcuts['file:open']), onClick: () => void st.goHome() },
        { label: lang === 'ko' ? '새 문서...' : 'New...', onClick: () => setActiveModal('gallery') },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '새 레이어로 파일 업로드...' : 'Upload as New Layer...', onClick: () => newLayerInputRef.current?.click() },
        { label: lang === 'ko' ? '현재 레이어에 파일 업로드...' : 'Upload to Current Layer...', onClick: () => activeLayerInputRef.current?.click() },
        { label: lang === 'ko' ? '예제 파일 열기' : 'Open Sample', onClick: () => st.loadShowcase() },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '캔버스 크기 조정...' : 'Resize Canvas...', shortcut: formatShortcut(shortcuts['canvas:resize']), onClick: () => setActiveModal('resize') },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '저장' : 'Save', shortcut: formatShortcut(shortcuts['file:save']), onClick: () => void st.persistNow(true) },
        { label: lang === 'ko' ? '내보내기...' : 'Export...', shortcut: formatShortcut(shortcuts['file:export']), onClick: () => setActiveModal('export') },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '다운로드 / 앱 설치...' : 'Download / Install App...', onClick: () => setActiveModal('download') },
        { label: lang === 'ko' ? 'GitHub 저장소' : 'GitHub Repository', onClick: () => window.open(REPO_URL, '_blank', 'noopener,noreferrer') },
      ],
    },
    edit: {
      title: lang === 'ko' ? '편집' : 'Edit',
      items: [
        { label: t(lang, 'undo'), shortcut: formatShortcut(shortcuts['edit:undo']), disabled: !canUndo, onClick: undo },
        { label: t(lang, 'redo'), shortcut: formatShortcut(shortcuts['edit:redo']), disabled: !canRedo, onClick: redo },
        { sep: true, label: '' },
        { label: t(lang, 'copy'), shortcut: formatShortcut(shortcuts['edit:copy']), onClick: () => st.copySelection() },
        { label: t(lang, 'cut'), shortcut: formatShortcut(shortcuts['edit:cut']), onClick: () => st.cutSelection() },
        { label: t(lang, 'paste'), shortcut: formatShortcut(shortcuts['edit:paste']), onClick: () => st.pasteClipboard() },
        { sep: true, label: '' },
        { label: t(lang, 'clear'), shortcut: formatShortcut(shortcuts['edit:clear']), onClick: () => st.clearActiveLayer() },
        { sep: true, label: '' },
        { label: t(lang, 'selectAll'), shortcut: formatShortcut(shortcuts['edit:select-all']), onClick: () => { engine.selection.selectAll(); st.bumpRender(); } },
        { label: t(lang, 'deselect'), shortcut: formatShortcut(shortcuts['edit:deselect']), onClick: () => { engine.selection.clear(); st.bumpRender(); } },
        { label: t(lang, 'invertSelection'), shortcut: formatShortcut(shortcuts['edit:invert-selection']), onClick: () => { engine.selection.invert(); st.bumpRender(); } },
        { label: lang === 'ko' ? '선택 확장 (+2px)' : 'Expand Selection (+2px)', onClick: () => st.expandSelection(2) },
        { label: lang === 'ko' ? '선택 축소 (-2px)' : 'Shrink Selection (-2px)', onClick: () => st.expandSelection(-2) },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '단축키 설정...' : 'Keyboard Shortcuts...', shortcut: formatShortcut(shortcuts['ui:shortcuts']), onClick: () => setActiveModal('shortcuts') },
      ],
    },
    layer: {
      title: lang === 'ko' ? '레이어' : 'Layer',
      items: [
        { label: lang === 'ko' ? '새 레이어' : 'New Layer', onClick: () => st.addLayer('raster') },
        { label: t(lang, 'addFolder'), onClick: () => st.addLayer('folder') },
        { label: lang === 'ko' ? '보정 레이어...' : 'Adjustment Layer...', onClick: () => setActiveModal('filter') },
        { label: lang === 'ko' ? '집중선' : 'Speedlines', onClick: () => st.addLayer('speedline') },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '래스터화 (합성)' : 'Rasterize Layer', disabled: !isDrawableLayer(activeLayer), onClick: () => activeLayer && rasterizeLayer(activeLayer.id) },
        { label: lang === 'ko' ? '투명도 선택 영역' : 'Select Alpha', disabled: !isDrawableLayer(activeLayer), onClick: () => activeLayer && selectLayerAlpha(activeLayer.id) },
        { label: lang === 'ko' ? '좌우 반전' : 'Flip Horizontal', disabled: !isDrawableLayer(activeLayer), onClick: () => activeLayer && flipLayer(activeLayer.id, 'h') },
        { label: lang === 'ko' ? '상하 반전' : 'Flip Vertical', disabled: !isDrawableLayer(activeLayer), onClick: () => activeLayer && flipLayer(activeLayer.id, 'v') },
        { label: lang === 'ko' ? '90° 회전' : 'Rotate 90° CW', disabled: !isDrawableLayer(activeLayer), onClick: () => activeLayer && rotateLayer90(activeLayer.id, true) },
        { sep: true, label: '' },
        { label: t(lang, 'duplicate'), disabled: !activeLayer, onClick: () => activeLayer && st.duplicateLayer(activeLayer.id) },
        { label: t(lang, 'mergeDown'), disabled: !activeLayer, onClick: () => activeLayer && st.mergeLayerDown(activeLayer.id) },
        { label: t(lang, 'mergeVisible'), onClick: () => st.mergeVisibleLayers() },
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
        { label: `${t(lang, 'displayAA')}: ${smoothingLabel}`, onClick: cycleSmoothing },
        { label: `${t(lang, 'referenceWindow')}${showReferenceWindow ? ' ✓' : ''}`, shortcut: formatShortcut(shortcuts['view:reference']), onClick: () => setShowReferenceWindow(!showReferenceWindow) },
        { label: `${t(lang, 'stylusOnly')}${stylusOnly ? ' ✓' : ''}`, onClick: () => setStylusOnly(!stylusOnly) },
        { sep: true, label: '' },
        {
          label: `${lang === 'ko' ? '삼분할 구도 가이드' : 'Rule of Thirds Guide'}${guides.ruleOfThirds ? ' ✓' : ''}`,
          onClick: () => updateRulers((r) => ({ ...r, guides: { ...(r.guides ?? { ruleOfThirds: false, centerCross: false, safeMargin: false }), ruleOfThirds: !(r.guides?.ruleOfThirds) } })),
        },
        {
          label: `${lang === 'ko' ? '중앙 십자 가이드' : 'Center Cross Guide'}${guides.centerCross ? ' ✓' : ''}`,
          onClick: () => updateRulers((r) => ({ ...r, guides: { ...(r.guides ?? { ruleOfThirds: false, centerCross: false, safeMargin: false }), centerCross: !(r.guides?.centerCross) } })),
        },
        { label: t(lang, 'symmetry'), onClick: () => updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, mode: r.symmetry.mode === 'none' ? 'vertical' : 'none' } })) },
        { label: t(lang, 'perspective'), onClick: () => updateRulers((r) => ({ ...r, perspective: { ...r.perspective, mode: r.perspective.mode === 'none' ? '2pt' : 'none' } })) },
        { label: t(lang, 'grid'), onClick: () => updateRulers((r) => ({ ...r, grid: { ...r.grid, enabled: !r.grid.enabled } })) },
        { label: t(lang, 'cmykProof'), onClick: () => st.toggleCMYKProof() },
        { label: t(lang, 'timeline'), shortcut: formatShortcut(shortcuts['view:timeline']), onClick: () => setShowTimeline(!showTimeline) },
        { sep: true, label: '' },
        { label: lang === 'ko' ? '사용 가이드 보기' : 'Show Tutorial', onClick: () => startTutorial() },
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
        ref={newLayerInputRef}
        type="file"
        multiple
        accept={WIDE_ACCEPT}
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files, { mode: 'new-layer' });
          e.target.value = '';
        }}
      />
      <input
        ref={activeLayerInputRef}
        type="file"
        multiple
        accept={WIDE_ACCEPT}
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files, { mode: 'active-layer' });
          e.target.value = '';
        }}
      />

      {/* Left: Brand, Menus, Title, Resize */}
      <div className="topbar-group">
        <button
          id="btn-go-home"
          className="brand-mark brand-home-btn"
          onClick={() => void st.goHome()}
          title={lang === 'ko' ? '시작 화면 · 내 캔버스' : 'Start Screen · Canvases'}
        >
          <img src="./logo.png" alt="CanvasCut" className="brand-icon" />
          <span>CanvasCut</span>
        </button>

        <nav className="menu-bar" ref={menuBarRef} aria-label="Main Menu">
          {(Object.keys(menus) as Exclude<MenuKey, 'upload'>[]).map((key) => {
            const m = menus[key];
            const isOpen = openMenu === key;
            return (
              <div className="menu-anchor" key={key}>
                <button
                  id={`menu-trigger-${key}`}
                  className={`menu-trigger ${isOpen ? 'open' : ''}`}
                  onClick={() => setOpenMenu(isOpen ? null : key)}
                  onMouseEnter={() => openMenu && openMenu !== 'upload' && setOpenMenu(key)}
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

      {/* Right: Undo/Redo, Upload, Filter, Timeline, Tutorial, Theme, Export */}
      <div className="topbar-group">
        <button id="btn-undo" className="icon-btn sm" onClick={undo} disabled={!canUndo} title={shortcuts['edit:undo'] ? `${t(lang, 'undo')} (${formatShortcut(shortcuts['edit:undo'])})` : t(lang, 'undo')}>
          <Undo2 size={14} />
        </button>
        <button id="btn-redo" className="icon-btn sm" onClick={redo} disabled={!canRedo} title={shortcuts['edit:redo'] ? `${t(lang, 'redo')} (${formatShortcut(shortcuts['edit:redo'])})` : t(lang, 'redo')}>
          <Redo2 size={14} />
        </button>

        <div className="divider-v" />

        <div className="menu-anchor" ref={uploadAnchorRef}>
          <button
            id="btn-topbar-upload"
            className={`icon-btn sm ${openMenu === 'upload' ? 'active' : ''}`}
            title={lang === 'ko' ? '파일 업로드 (새 레이어 / 현재 레이어)' : 'Upload Files'}
            aria-label="Upload Files"
            onClick={() => setOpenMenu(openMenu === 'upload' ? null : 'upload')}
          >
            <Upload size={14} />
          </button>
          {openMenu === 'upload' && (
            <div className="menu-dropdown menu-dropdown-right" role="menu">
              <button
                id="menu-upload-new-layer"
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  newLayerInputRef.current?.click();
                }}
              >
                <span>{lang === 'ko' ? '새 레이어로 파일 업로드...' : 'Upload as New Layer...'}</span>
              </button>
              <button
                id="menu-upload-active-layer"
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  activeLayerInputRef.current?.click();
                }}
              >
                <span>{lang === 'ko' ? '현재 레이어에 파일 업로드...' : 'Upload to Current Layer...'}</span>
              </button>
              <div className="menu-sep" />
              <button
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  newLayerInputRef.current?.click();
                }}
              >
                <span>{lang === 'ko' ? 'PSD / .ccut / 글꼴 열기...' : 'Open PSD / .ccut / Font...'}</span>
              </button>
            </div>
          )}
        </div>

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
        <button
          id="btn-topbar-tutorial"
          className="icon-btn sm"
          title={lang === 'ko' ? '사용 가이드' : 'Tutorial'}
          aria-label="Tutorial"
          onClick={() => startTutorial()}
        >
          <HelpCircle size={14} />
        </button>
        <button id="btn-toggle-theme" className="icon-btn sm" onClick={toggleTheme} title="Dark / Light Theme">
          {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
        </button>
        <button
          id="btn-topbar-download"
          className="icon-btn sm"
          onClick={() => setActiveModal('download')}
          title={lang === 'ko' ? '다운로드 · 앱 설치' : 'Download · Install App'}
          aria-label="Download"
        >
          <MonitorDown size={14} />
        </button>
        <a
          id="btn-topbar-github"
          className="icon-btn sm"
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          title={lang === 'ko' ? 'GitHub 저장소' : 'GitHub Repository'}
          aria-label="GitHub Repository"
        >
          <GitHubIcon size={14} />
        </a>

        <button id="btn-export" className="btn sm primary" onClick={() => setActiveModal('export')}>
          <Download size={12} />
          {t(lang, 'export')}
        </button>
      </div>
    </header>
  );
};

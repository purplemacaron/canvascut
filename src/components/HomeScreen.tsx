import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  FileImage,
  FolderUp,
  HelpCircle,
  MonitorDown,
  Moon,
  Pencil,
  Plus,
  Search,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { CANVAS_PRESETS, type CanvasPreset } from '../data/canvasPresets';
import { STUDIO_TEMPLATES, type StudioTemplate, type TemplateCategory } from '../data/templates';
import { downloadProjectFile, importPSD, parseProjectFile } from '../storage/exporters';
import {
  deleteProjectFromDB,
  deleteProjectsFromDB,
  duplicateProjectInDB,
  listProjectsFromDB,
  loadProjectFromDB,
  renameProjectInDB,
  togglePinProjectInDB,
} from '../storage/projectDB';
import { engine, useStudioStore } from '../store/useStudioStore';
import type { ProjectSummary } from '../types/document';
import { classifyUploadedFile, decodeImageFile } from '../utils/fileDecode';
import { REPO_URL } from '../utils/pwaInstall';
import { GitHubIcon } from './GitHubIcon';
import { NumberField } from './NumberField';

type PresetFilter = 'all' | CanvasPreset['category'];
type NewCanvasTab = 'templates' | 'blank';
type SortMode = 'updated' | 'name' | 'size';

function TemplateMiniPreview({ tpl }: { tpl: StudioTemplate }) {
  const accent = tpl.accentPreview;
  switch (tpl.previewKind) {
    case 'youtube':
      return (
        <div className="home-tpl-art" style={{ background: `linear-gradient(135deg, #101827 0%, ${accent} 100%)` }}>
          <div className="home-tpl-bar" style={{ width: '58%', height: 7, background: '#fff', left: 10, top: 18 }} />
          <div className="home-tpl-bar" style={{ width: '38%', height: 5, background: 'rgba(255,255,255,0.65)', left: 10, top: 29 }} />
          <div className="home-tpl-badge" style={{ background: '#ffd43b', right: 10, bottom: 10 }} />
        </div>
      );
    case 'insta':
      return (
        <div className="home-tpl-art" style={{ background: '#f5f2eb' }}>
          <div className="home-tpl-bar" style={{ width: '24%', height: 4, background: accent, left: 10, top: 12 }} />
          <div className="home-tpl-bar" style={{ width: '68%', height: 7, background: '#171a21', left: 10, top: 22 }} />
          <div className="home-tpl-bar" style={{ width: '52%', height: 5, background: '#68707d', left: 10, top: 34 }} />
          <div className="home-tpl-rect" style={{ width: '80%', height: 14, background: '#fff', left: 10, bottom: 8 }} />
        </div>
      );
    case 'reels':
      return (
        <div className="home-tpl-art" style={{ background: `linear-gradient(180deg, #111827 0%, ${accent} 100%)` }}>
          <div className="home-tpl-rect" style={{ width: 34, height: '82%', left: '50%', transform: 'translateX(-50%)', top: '9%', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.3)' }} />
          <div className="home-tpl-bar" style={{ width: 22, height: 4, background: '#fff', left: '50%', transform: 'translateX(-50%)', top: '42%' }} />
        </div>
      );
    case 'webtoon':
      return (
        <div className="home-tpl-art" style={{ background: '#f3f4f6' }}>
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: '50%',
                transform: 'translateX(-50%)',
                width: 44,
                height: 11,
                top: 6 + i * 14,
                background: i === 2 ? '#e9f2fe' : '#fff',
                border: '1.5px solid #1e2430',
              }}
            />
          ))}
        </div>
      );
    case 'manga':
      return (
        <div className="home-tpl-art" style={{ background: '#ffffff' }}>
          <div style={{ position: 'absolute', left: 18, right: 18, top: 6, height: 16, border: '1.5px solid #111', background: '#f8fafc' }} />
          <div style={{ position: 'absolute', left: 18, width: 26, top: 25, height: 16, border: '1.5px solid #111', background: '#1e2430' }} />
          <div style={{ position: 'absolute', right: 18, left: 48, top: 25, height: 16, border: '1.5px solid #111', background: '#fff' }} />
          <div style={{ position: 'absolute', left: 18, right: 18, top: 44, height: 14, border: '1.5px solid #111', background: '#e5e7eb' }} />
        </div>
      );
    case 'poster':
      return (
        <div className="home-tpl-art" style={{ background: '#12161f' }}>
          <div style={{ position: 'absolute', width: 34, height: 34, borderRadius: '50%', background: accent, opacity: 0.9, right: 12, top: 8 }} />
          <div className="home-tpl-bar" style={{ width: '56%', height: 6, background: '#fff', left: 12, bottom: 18 }} />
          <div className="home-tpl-bar" style={{ width: '36%', height: 4, background: 'rgba(255,255,255,0.6)', left: 12, bottom: 10 }} />
        </div>
      );
    case 'card':
      return (
        <div className="home-tpl-art" style={{ background: '#e5e7eb' }}>
          <div style={{ position: 'absolute', left: 14, right: 14, top: 14, bottom: 14, background: '#14171c', padding: 6, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ width: 10, height: 3, background: accent }} />
            <div style={{ width: '62%', height: 4, background: '#fff' }} />
          </div>
        </div>
      );
    case 'slide':
      return (
        <div className="home-tpl-art" style={{ background: '#ffffff' }}>
          <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, background: accent }} />
          <div className="home-tpl-bar" style={{ width: '58%', height: 6, background: '#111827', left: 16, top: 18 }} />
          <div className="home-tpl-bar" style={{ width: '44%', height: 4, background: '#6b7280', left: 16, top: 29 }} />
          <div className="home-tpl-rect" style={{ width: 30, height: 18, right: 12, bottom: 12, background: '#edf2f7' }} />
        </div>
      );
    case 'charsheet':
      return (
        <div className="home-tpl-art" style={{ background: '#f8f9fb' }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                top: 10,
                bottom: 14,
                left: 14 + i * 24,
                width: 18,
                border: '1px dashed #9ca3af',
                background: '#fff',
              }}
            />
          ))}
          <div style={{ position: 'absolute', left: 14, right: 14, bottom: 6, height: 4, background: accent, opacity: 0.7 }} />
        </div>
      );
    case 'sketch':
      return (
        <div
          className="home-tpl-art"
          style={{
            background: '#faf8f3',
            backgroundImage:
              'linear-gradient(rgba(47,128,237,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(47,128,237,0.16) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        >
          <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1, background: 'rgba(47,128,237,0.5)' }} />
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, background: 'rgba(47,128,237,0.5)' }} />
        </div>
      );
    case 'mobile-ui':
      return (
        <div className="home-tpl-art" style={{ background: '#111419' }}>
          <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: 5, bottom: 5, width: 32, background: '#f8fafc', borderRadius: 4, border: '1px solid #374151', padding: 3 }}>
            <div style={{ height: 12, background: accent, borderRadius: 2, marginBottom: 3 }} />
            <div style={{ height: 8, background: '#e5e7eb', borderRadius: 2, marginBottom: 3 }} />
            <div style={{ height: 8, background: '#e5e7eb', borderRadius: 2 }} />
          </div>
        </div>
      );
    case 'anim-bounce':
      return (
        <div className="home-tpl-art" style={{ background: '#f5f7fa' }}>
          <div style={{ position: 'absolute', left: 10, right: 10, bottom: 14, height: 2, background: '#cbd5e1' }} />
          {[0.25, 0.5, 0.78].map((rx, i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: `${rx * 100}%`,
                bottom: i === 1 ? 16 : i === 0 ? 36 : 26,
                width: i === 1 ? 22 : 16,
                height: i === 1 ? 14 : 16,
                borderRadius: '50%',
                transform: 'translateX(-50%)',
                background: accent,
                opacity: i === 2 ? 1 : i === 0 ? 0.28 : 0.55,
              }}
            />
          ))}
        </div>
      );
    default:
      return (
        <div className="home-tpl-art" style={{ background: 'linear-gradient(180deg, #1b2845 0%, #c86f51 62%, #f4b266 100%)' }}>
          <div style={{ position: 'absolute', width: 22, height: 22, borderRadius: '50%', background: '#ffe4a8', left: '50%', transform: 'translateX(-50%)', bottom: 14 }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 16, background: '#161b2e' }} />
        </div>
      );
  }
}

function formatRelativeTime(ts: number, lang: 'ko' | 'en'): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return lang === 'ko' ? '방금 전' : 'Just now';
  if (mins < 60) return lang === 'ko' ? `${mins}분 전` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === 'ko' ? `${hrs}시간 전` : `${hrs}h ago`;
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}`;
}

export const HomeScreen: React.FC<{ isMobile?: boolean }> = ({ isMobile = false }) => {
  const lang = useStudioStore((s) => s.lang);
  const theme = useStudioStore((s) => s.theme);
  const doc = useStudioStore((s) => s.doc);
  const hasOpenedProject = useStudioStore((s) => s.hasOpenedProject);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const toggleLang = useStudioStore((s) => s.toggleLang);
  const enterStudio = useStudioStore((s) => s.enterStudio);
  const newProject = useStudioStore((s) => s.newProject);
  const loadShowcase = useStudioStore((s) => s.loadShowcase);
  const loadTemplate = useStudioStore((s) => s.loadTemplate);
  const startTutorial = useStudioStore((s) => s.startTutorial);
  const addCustomFontFile = useStudioStore((s) => s.addCustomFontFile);
  const loadProjectById = useStudioStore((s) => s.loadProjectById);
  const markCurrentProjectDeleted = useStudioStore((s) => s.markCurrentProjectDeleted);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTab, setNewTab] = useState<NewCanvasTab>('templates');
  const [templateCat, setTemplateCat] = useState<TemplateCategory>('all');
  const [presetCat, setPresetCat] = useState<PresetFilter>('all');
  const [newName, setNewName] = useState(lang === 'ko' ? '무제 문서' : 'Untitled');
  const [newW, setNewW] = useState(1600);
  const [newH, setNewH] = useState(1200);
  const [newDpi, setNewDpi] = useState(300);
  const [newBg, setNewBg] = useState('#ffffff');
  const [newBgTransparent, setNewBgTransparent] = useState(false);

  const [search, setSearch] = useState('');
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('updated');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importError, setImportError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    try {
      setProjects(await listProjectsFromDB());
    } catch {
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const filteredTemplates = useMemo(
    () => (templateCat === 'all' ? STUDIO_TEMPLATES : STUDIO_TEMPLATES.filter((tpl) => tpl.category === templateCat)),
    [templateCat]
  );

  const filteredPresets = useMemo(
    () => (presetCat === 'all' ? CANVAS_PRESETS : CANVAS_PRESETS.filter((p) => p.category === presetCat)),
    [presetCat]
  );

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (onlyPinned && !p.pinned) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      if (sortMode === 'name') return a.name.localeCompare(b.name, lang === 'ko' ? 'ko' : 'en');
      if (sortMode === 'size') return b.width * b.height - a.width * a.height;
      return b.updatedAt - a.updatedAt;
    });
  }, [projects, search, onlyPinned, sortMode, lang]);

  const handleFileImport = async (file: File) => {
    setImportError('');
    try {
      const kind = classifyUploadedFile(file);
      if (kind === 'ccut') {
        const parsed = await parseProjectFile(file);
        await useStudioStore.getState().loadSerializedProject(parsed);
      } else if (kind === 'psd') {
        const psdDoc = await importPSD(file, engine.buffers);
        useStudioStore.getState().replaceDocument(psdDoc);
      } else if (kind === 'font') {
        await addCustomFontFile(file);
      } else if (kind === 'image') {
        const baseName = file.name.replace(/\.[^.]+$/, '') || (lang === 'ko' ? '이미지 문서' : 'Image');
        const decoded = await decodeImageFile(file);
        const natW = decoded.naturalWidth || decoded.width || 1600;
        const natH = decoded.naturalHeight || decoded.height || 1200;
        const w = Math.max(64, Math.min(4096, Math.round(natW)));
        const h = Math.max(64, Math.min(4096, Math.round(natH)));
        newProject(baseName, w, h, 300, '#ffffff');
        const ok = await useStudioStore.getState().importImageFile(file, baseName, {
          mode: 'active-layer',
          fit: 'original',
        });
        if (!ok) {
          setImportError(lang === 'ko' ? '이미지를 불러올 수 없습니다.' : 'Could not decode image.');
        }
      } else {
        setImportError(
          lang === 'ko'
            ? '지원하지 않는 형식입니다 (.ccut, .psd, PNG, JPG, WebP, GIF, BMP, SVG, AVIF, 폰트)'
            : 'Unsupported format (.ccut, .psd, PNG, JPG, WebP, GIF, BMP, SVG, AVIF, fonts)'
        );
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : lang === 'ko' ? '파일 열기 실패' : 'Failed to open file');
    }
  };

  const commitRename = async (id: string) => {
    const trimmed = renameDraft.trim();
    setRenamingId(null);
    if (!trimmed) return;
    await renameProjectInDB(id, trimmed);
    if (hasOpenedProject && doc.id === id) {
      useStudioStore.getState().renameDocument(trimmed);
    }
    await refresh();
  };

  const handleDuplicate = async (id: string) => {
    const created = await duplicateProjectInDB(id, lang === 'ko' ? '복사' : 'Copy');
    if (created) {
      await refresh();
      showToast(lang === 'ko' ? '캔버스를 복제했습니다' : 'Canvas duplicated');
    }
  };

  const handleTogglePin = async (id: string) => {
    await togglePinProjectInDB(id);
    await refresh();
  };

  const handleExportProject = async (id: string) => {
    const payload = await loadProjectFromDB(id);
    if (!payload) return;
    downloadProjectFile(payload);
    showToast(lang === 'ko' ? '.ccut 파일로 내보냈습니다' : 'Exported .ccut file');
  };

  const handleDeleteOne = async (id: string) => {
    await deleteProjectFromDB(id);
    markCurrentProjectDeleted(id);
    setConfirmDeleteId(null);
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    await refresh();
    showToast(lang === 'ko' ? '캔버스를 삭제했습니다' : 'Canvas deleted');
  };

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    await deleteProjectsFromDB(selectedIds);
    for (const id of selectedIds) markCurrentProjectDeleted(id);
    setSelectedIds([]);
    setConfirmBatchDelete(false);
    setSelectMode(false);
    await refresh();
    showToast(lang === 'ko' ? '선택한 캔버스를 삭제했습니다' : 'Selected canvases deleted');
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setConfirmBatchDelete(false);
  };

  return (
    <div
      className={`home-shell ${isMobile ? 'is-mobile' : ''} ${dragOver ? 'drag-over' : ''}`}
      id="home-screen"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void handleFileImport(f);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".ccut,.json,.psd,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.avif,.ttf,.otf,.woff,.woff2,image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileImport(f);
          e.target.value = '';
        }}
      />

      <header className="home-header">
        <div className="home-brand">
          <img src="./logo.png" alt="CanvasCut" className="brand-icon" />
          <span>CanvasCut</span>
        </div>

        <div className="home-header-actions">
          {!isMobile && hasOpenedProject && (
            <button id="btn-return-studio" className="btn sm primary" onClick={enterStudio}>
              <span className="home-return-label">
                {lang === 'ko' ? `작업 중: ${doc.name}` : `Resume: ${doc.name}`}
              </span>
              <ArrowRight size={13} />
            </button>
          )}
          <button
            id="btn-home-quick-blank"
            className="btn sm"
            onClick={() => newProject(lang === 'ko' ? '무제 일러스트' : 'Untitled', 1600, 1200, 300, '#ffffff')}
            title={lang === 'ko' ? '빈 캔버스 (1600×1200)' : 'Blank Canvas (1600×1200)'}
            aria-label="Blank Canvas"
          >
            <Plus size={13} />
            <span className="home-btn-label">{lang === 'ko' ? '빈 캔버스' : 'Blank'}</span>
          </button>
          <button id="btn-home-import" className="btn sm" onClick={() => fileInputRef.current?.click()} title={lang === 'ko' ? '파일 열기' : 'Open'} aria-label="Open file">
            <FolderUp size={13} />
            <span className="home-btn-label">{lang === 'ko' ? '파일 열기' : 'Open'}</span>
          </button>
          <button id="btn-home-tutorial" className="btn sm" onClick={() => startTutorial()} title={lang === 'ko' ? '사용 가이드' : 'Guide'} aria-label="Guide">
            <HelpCircle size={13} />
            <span className="home-btn-label">{lang === 'ko' ? '가이드' : 'Guide'}</span>
          </button>
          <button
            id="btn-home-download"
            className="btn sm"
            onClick={() => setActiveModal('download')}
            title={lang === 'ko' ? '다운로드 · 앱 설치' : 'Download · Install App'}
            aria-label="Download"
          >
            <MonitorDown size={13} />
            <span className="home-btn-label">{lang === 'ko' ? '다운로드' : 'Download'}</span>
          </button>
          <a
            id="btn-home-github"
            className="btn sm home-link-btn"
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="GitHub Repository"
            aria-label="GitHub Repository"
          >
            <GitHubIcon size={13} />
            <span className="home-btn-label">GitHub</span>
          </a>
          <button className="icon-btn sm" onClick={toggleLang} title="KO / EN">
            <span style={{ fontSize: 10.5, fontWeight: 600 }}>{lang === 'ko' ? 'EN' : 'KO'}</span>
          </button>
          <button className="icon-btn sm" onClick={toggleTheme} title="Dark / Light">
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>
      </header>

      <main className="home-main">
        {isMobile && hasOpenedProject && (
          <button id="btn-return-studio" className="btn primary home-mobile-resume" onClick={enterStudio}>
            <span className="home-mobile-resume-label">
              {lang === 'ko' ? `작업 중: ${doc.name}` : `Resume: ${doc.name}`}
            </span>
            <ArrowRight size={14} />
          </button>
        )}
        {importError && <div className="home-error">{importError}</div>}

        {/* New Canvas Section */}
        <section className="home-section">
          <div className="home-section-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2>{lang === 'ko' ? '새로 만들기' : 'Start New'}</h2>
              <div className="segmented" role="tablist" aria-label="New Canvas Mode">
                <button
                  id="home-tab-templates"
                  className={`seg-btn ${newTab === 'templates' ? 'active' : ''}`}
                  onClick={() => setNewTab('templates')}
                >
                  {lang === 'ko' ? '템플릿' : 'Templates'}
                </button>
                <button
                  id="home-tab-blank"
                  className={`seg-btn ${newTab === 'blank' ? 'active' : ''}`}
                  onClick={() => setNewTab('blank')}
                >
                  {lang === 'ko' ? '빈 캔버스' : 'Blank Canvas'}
                </button>
              </div>
            </div>

            {newTab === 'templates' ? (
              <div className="home-filter-chips">
                {(
                  [
                    ['all', lang === 'ko' ? '전체' : 'All'],
                    ['animation', lang === 'ko' ? '애니메이션' : 'Animation'],
                    ['sns', 'SNS'],
                    ['comic', lang === 'ko' ? '만화·웹툰' : 'Comic'],
                    ['poster', lang === 'ko' ? '포스터·인쇄' : 'Poster'],
                    ['illustration', lang === 'ko' ? '일러스트' : 'Illustration'],
                    ['ui', 'UI'],
                  ] as [TemplateCategory, string][]
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    className={`chip ${templateCat === cat ? 'active' : ''}`}
                    onClick={() => setTemplateCat(cat)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="home-filter-chips">
                {(
                  [
                    ['all', lang === 'ko' ? '전체' : 'All'],
                    ['illustration', lang === 'ko' ? '일러스트' : 'Illustration'],
                    ['design', lang === 'ko' ? '디자인' : 'Design'],
                    ['comic', lang === 'ko' ? '만화' : 'Comic'],
                    ['animation', lang === 'ko' ? '애니메이션' : 'Animation'],
                  ] as [PresetFilter, string][]
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    className={`chip ${presetCat === cat ? 'active' : ''}`}
                    onClick={() => setPresetCat(cat)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {newTab === 'templates' ? (
            <div className="home-tpl-grid">
              {filteredTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  id={`home-template-${tpl.id}`}
                  className="home-tpl-card"
                  onClick={() => loadTemplate(tpl.id)}
                >
                  <TemplateMiniPreview tpl={tpl} />
                  <div className="home-tpl-meta">
                    <span className="home-tpl-name">{lang === 'ko' ? tpl.nameKo : tpl.nameEn}</span>
                    <span className="home-tpl-desc">{lang === 'ko' ? tpl.descKo : tpl.descEn}</span>
                    <span className="mono home-tpl-dim">
                      {tpl.width}×{tpl.height}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="home-preset-grid">
                {filteredPresets.map((p) => {
                  const maxSide = 32;
                  const ratio = p.width / Math.max(1, p.height);
                  const bw = ratio >= 1 ? maxSide : Math.max(12, Math.round(maxSide * ratio));
                  const bh = ratio >= 1 ? Math.max(12, Math.round(maxSide / ratio)) : maxSide;
                  return (
                    <button
                      key={p.id}
                      id={`home-preset-${p.id}`}
                      className="home-preset-card"
                      onClick={() =>
                        newProject(
                          lang === 'ko' ? p.nameKo : p.nameEn,
                          p.width,
                          p.height,
                          p.dpi,
                          p.backgroundColor,
                          p.category === 'animation' ? { animation: true } : undefined
                        )
                      }
                    >
                      <div className="home-preset-preview">
                        <div
                          className="home-preset-box"
                          style={{ width: bw, height: bh, background: p.backgroundColor }}
                        />
                      </div>
                      <div className="home-preset-meta">
                        <span className="home-preset-name">{lang === 'ko' ? p.nameKo : p.nameEn}</span>
                        <span className="mono home-preset-dim">
                          {p.width}×{p.height} · {p.dpi}dpi
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="home-custom-bar">
                <label className="home-custom-field home-custom-name">
                  <span>{lang === 'ko' ? '문서명' : 'Name'}</span>
                  <input
                    id="input-home-new-name"
                    type="text"
                    className="input"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        newProject(
                          newName.trim() || (lang === 'ko' ? '무제 문서' : 'Untitled'),
                          newW,
                          newH,
                          newDpi,
                          newBgTransparent ? 'transparent' : newBg
                        );
                      }
                    }}
                  />
                </label>
                <label className="home-custom-field">
                  <span>{lang === 'ko' ? '너비' : 'W'}</span>
                  <NumberField id="input-home-new-w" value={newW} min={64} max={8000} suffix="px" width={78} onChange={setNewW} />
                </label>
                <label className="home-custom-field">
                  <span>{lang === 'ko' ? '높이' : 'H'}</span>
                  <NumberField id="input-home-new-h" value={newH} min={64} max={8000} suffix="px" width={78} onChange={setNewH} />
                </label>
                <label className="home-custom-field">
                  <span>DPI</span>
                  <NumberField id="input-home-new-dpi" value={newDpi} min={72} max={600} width={58} onChange={setNewDpi} />
                </label>
                <div className="home-custom-field">
                  <span>{lang === 'ko' ? '배경' : 'BG'}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input
                      type="color"
                      className="home-color-input"
                      value={newBg}
                      disabled={newBgTransparent}
                      onChange={(e) => {
                        setNewBg(e.target.value);
                        setNewBgTransparent(false);
                      }}
                    />
                    <button
                      className={`chip ${newBgTransparent ? 'active' : ''}`}
                      onClick={() => setNewBgTransparent((v) => !v)}
                    >
                      {lang === 'ko' ? '투명' : 'Clear'}
                    </button>
                  </div>
                </div>
                <button
                  id="btn-home-create-canvas"
                  className="btn primary home-create-btn"
                  onClick={() =>
                    newProject(
                      newName.trim() || (lang === 'ko' ? '무제 문서' : 'Untitled'),
                      newW,
                      newH,
                      newDpi,
                      newBgTransparent ? 'transparent' : newBg
                    )
                  }
                >
                  <Plus size={14} />
                  {lang === 'ko' ? '새 캔버스' : 'Create'}
                </button>
              </div>
            </>
          )}
        </section>

        {/* My Canvases Section */}
        <section className="home-section">
          <div className="home-section-head">
            <h2>
              {lang === 'ko' ? '내 캔버스' : 'My Canvases'}{' '}
              <span className="home-count mono">{projects.length}</span>
            </h2>
            <div className="home-toolbar">
              <div className="home-search-wrap">
                <Search size={13} className="home-search-icon" />
                <input
                  id="home-search-input"
                  type="text"
                  className="input home-search-input"
                  placeholder={lang === 'ko' ? '캔버스 검색...' : 'Search canvases...'}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button className="icon-btn sm home-search-clear" onClick={() => setSearch('')}>
                    <X size={11} />
                  </button>
                )}
              </div>
              <div className="home-filter-chips">
                <button className={`chip ${!onlyPinned ? 'active' : ''}`} onClick={() => setOnlyPinned(false)}>
                  {lang === 'ko' ? '전체' : 'All'}
                </button>
                <button className={`chip ${onlyPinned ? 'active' : ''}`} onClick={() => setOnlyPinned(true)}>
                  {lang === 'ko' ? '즐겨찾기' : 'Pinned'}
                </button>
              </div>
              <select
                id="home-sort-select"
                className="select"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
              >
                <option value="updated">{lang === 'ko' ? '최근 수정순' : 'Recent'}</option>
                <option value="name">{lang === 'ko' ? '이름순' : 'Name'}</option>
                <option value="size">{lang === 'ko' ? '해상도순' : 'Size'}</option>
              </select>
              {projects.length > 0 && (
                <button
                  id="btn-home-select-mode"
                  className={`btn sm ${selectMode ? 'active' : ''}`}
                  onClick={() => {
                    setSelectMode((v) => !v);
                    setSelectedIds([]);
                    setConfirmBatchDelete(false);
                  }}
                >
                  {selectMode ? (lang === 'ko' ? '취소' : 'Cancel') : (lang === 'ko' ? '선택 관리' : 'Select')}
                </button>
              )}
            </div>
          </div>

          {selectMode && (
            <div className="home-batch-bar">
              <span className="mono" style={{ fontSize: 11.5 }}>
                {lang === 'ko' ? `${selectedIds.length}개 선택됨` : `${selectedIds.length} selected`}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn sm"
                  onClick={() =>
                    setSelectedIds(
                      selectedIds.length === filteredProjects.length ? [] : filteredProjects.map((p) => p.id)
                    )
                  }
                >
                  {selectedIds.length === filteredProjects.length
                    ? (lang === 'ko' ? '선택 해제' : 'Clear')
                    : (lang === 'ko' ? '전체 선택' : 'Select All')}
                </button>
                {!confirmBatchDelete ? (
                  <button
                    className="btn sm danger"
                    disabled={selectedIds.length === 0}
                    onClick={() => setConfirmBatchDelete(true)}
                  >
                    <Trash2 size={12} />
                    {lang === 'ko' ? '선택 삭제' : 'Delete Selected'}
                  </button>
                ) : (
                  <button className="btn sm primary" onClick={() => void handleBatchDelete()}>
                    <Check size={12} />
                    {lang === 'ko' ? `${selectedIds.length}개 삭제 확인` : `Confirm Delete (${selectedIds.length})`}
                  </button>
                )}
              </div>
            </div>
          )}

          {loading ? (
            <div className="home-empty">{lang === 'ko' ? '불러오는 중...' : 'Loading...'}</div>
          ) : filteredProjects.length === 0 ? (
            <div className="home-empty">
              <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                {projects.length === 0
                  ? (lang === 'ko' ? '저장된 캔버스가 없습니다. 새 캔버스를 시작하거나 파일을 끌어다 놓으세요.' : 'No saved canvases yet.')
                  : (lang === 'ko' ? '조건에 맞는 캔버스가 없습니다.' : 'No matching canvases.')}
              </div>
              {projects.length === 0 && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button
                    id="btn-home-quick-start"
                    className="btn primary"
                    onClick={() => newProject(lang === 'ko' ? '무제 일러스트' : 'Untitled', 1600, 1200, 300, '#ffffff')}
                  >
                    <Plus size={13} />
                    {lang === 'ko' ? '빈 캔버스 시작 (1600×1200)' : 'Blank Canvas (1600×1200)'}
                  </button>
                  <button id="btn-home-sample-empty" className="btn" onClick={loadShowcase}>
                    <FileImage size={13} />
                    {lang === 'ko' ? '예제 캔버스 열기' : 'Open Sample'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="home-canvas-grid" id="home-canvas-grid">
              {filteredProjects.map((p) => {
                const isSelected = selectedIds.includes(p.id);
                const isCurrent = hasOpenedProject && p.id === doc.id;
                const isRenaming = renamingId === p.id;
                const isConfirmDel = confirmDeleteId === p.id;
                return (
                  <article
                    key={p.id}
                    data-project-id={p.id}
                    className={`home-canvas-card ${isSelected ? 'selected' : ''} ${isCurrent ? 'current' : ''}`}
                  >
                    <div
                      className="home-card-thumb"
                      style={{
                        background:
                          p.backgroundColor && p.backgroundColor !== 'transparent'
                            ? p.backgroundColor
                            : undefined,
                      }}
                      onClick={() => {
                        if (selectMode) {
                          toggleSelectId(p.id);
                        } else if (isCurrent) {
                          enterStudio();
                        } else {
                          void loadProjectById(p.id);
                        }
                      }}
                    >
                      {p.thumbnail ? (
                        <img src={p.thumbnail} alt={p.name} />
                      ) : (
                        <span className="mono home-thumb-placeholder">
                          {p.width}×{p.height}
                        </span>
                      )}

                      {selectMode && (
                        <div className={`home-card-check ${isSelected ? 'on' : ''}`}>
                          {isSelected && <Check size={12} />}
                        </div>
                      )}

                      {!selectMode && (
                        <div
                          className="home-card-actions"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            className={`home-card-act-btn ${p.pinned ? 'active' : ''}`}
                            title={lang === 'ko' ? '즐겨찾기' : 'Pin'}
                            onClick={() => void handleTogglePin(p.id)}
                          >
                            <Star size={12} fill={p.pinned ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            className="home-card-act-btn"
                            title={lang === 'ko' ? '복제' : 'Duplicate'}
                            onClick={() => void handleDuplicate(p.id)}
                          >
                            <Copy size={12} />
                          </button>
                          <button
                            className="home-card-act-btn"
                            title={lang === 'ko' ? '.ccut 내보내기' : 'Export .ccut'}
                            onClick={() => void handleExportProject(p.id)}
                          >
                            <Download size={12} />
                          </button>
                          <button
                            className="home-card-act-btn"
                            title={lang === 'ko' ? '이름 변경' : 'Rename'}
                            onClick={() => {
                              setRenamingId(p.id);
                              setRenameDraft(p.name);
                              setConfirmDeleteId(null);
                            }}
                          >
                            <Pencil size={12} />
                          </button>
                          {!isConfirmDel ? (
                            <button
                              className="home-card-act-btn danger"
                              title={lang === 'ko' ? '삭제' : 'Delete'}
                              onClick={() => setConfirmDeleteId(p.id)}
                            >
                              <Trash2 size={12} />
                            </button>
                          ) : (
                            <button
                              className="home-card-confirm-del"
                              onClick={() => void handleDeleteOne(p.id)}
                            >
                              {lang === 'ko' ? '확인' : 'Confirm'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="home-card-body">
                      {isRenaming ? (
                        <input
                          autoFocus
                          className="input home-rename-input"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => void commitRename(p.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void commitRename(p.id);
                            } else if (e.key === 'Escape') {
                              setRenamingId(null);
                            }
                          }}
                        />
                      ) : (
                        <div
                          className="home-card-title-row"
                          onClick={() => {
                            if (selectMode) toggleSelectId(p.id);
                            else if (isCurrent) enterStudio();
                            else void loadProjectById(p.id);
                          }}
                        >
                          <span className="home-card-name" title={p.name}>
                            {p.pinned && <Star size={11} className="home-pin-inline" fill="currentColor" />}
                            {p.name}
                          </span>
                          {isCurrent && (
                            <span className="home-open-tag">{lang === 'ko' ? '열려 있음' : 'Open'}</span>
                          )}
                        </div>
                      )}
                      <div className="home-card-meta mono">
                        <span>
                          {p.width}×{p.height} · {p.layerCount}L
                        </span>
                        <span>{formatRelativeTime(p.updatedAt, lang)}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

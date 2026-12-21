import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Compass,
  Download,
  FileImage,
  Film,
  FolderOpen,
  Globe,
  Keyboard,
  Layers,
  Minimize2,
  Palette,
  Scissors,
  SlidersHorizontal,
  Sun,
  Undo2,
  Zap,
} from 'lucide-react';
import { BRUSH_PRESETS } from '../data/brushPresets';
import { formatShortcut } from '../data/shortcuts';
import { t } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';

interface CmdItem {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const show = useStudioStore((s) => s.showCommandPalette);
  const lang = useStudioStore((s) => s.lang);
  const shortcuts = useStudioStore((s) => s.shortcuts);
  const close = () => useStudioStore.getState().setShowCommandPalette(false);

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (show) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [show]);

  const commands = useMemo<CmdItem[]>(() => {
    const st = useStudioStore.getState();
    const list: CmdItem[] = [
      { id: 'shortcuts', label: lang === 'ko' ? '단축키 설정' : 'Keyboard Shortcuts', category: '설정', shortcut: formatShortcut(shortcuts['ui:shortcuts']), icon: <Keyboard size={14} />, run: () => st.setActiveModal('shortcuts') },
      { id: 'sample', label: '예제 파일 열기', category: '파일', icon: <FileImage size={14} />, run: st.loadShowcase },
      { id: 'gallery', label: '최근 문서 / 프로젝트', category: '파일', shortcut: formatShortcut(shortcuts['file:open']), icon: <FolderOpen size={14} />, run: () => st.setActiveModal('gallery') },
      { id: 'export', label: '내보내기', category: '파일', shortcut: formatShortcut(shortcuts['file:export']), icon: <Download size={14} />, run: () => st.setActiveModal('export') },
      { id: 'save', label: '저장', category: '파일', shortcut: formatShortcut(shortcuts['file:save']), icon: <Download size={14} />, run: () => void st.persistNow() },
      { id: 'filter', label: '색보정 · 필터 (톤 커브 / HSL / 레벨 / 선화 추출)', category: '필터', shortcut: formatShortcut(shortcuts['view:filter']), icon: <SlidersHorizontal size={14} />, run: () => st.setActiveModal('filter') },
      { id: 'undo', label: t(lang, 'undo'), category: '편집', shortcut: formatShortcut(shortcuts['edit:undo']), icon: <Undo2 size={14} />, run: st.undo },
      { id: 'mode-simple', label: '심플 모드로 전환', category: '보기', shortcut: formatShortcut(shortcuts['view:toggle-simple']), icon: <Minimize2 size={14} />, run: () => st.setUIMode('simple') },
      { id: 'mode-studio', label: '스튜디오 모드로 전환', category: '보기', icon: <Layers size={14} />, run: () => st.setUIMode('studio') },
      { id: 'preset-draw', label: '작업공간: 드로잉', category: '보기', icon: <Palette size={14} />, run: () => st.applyStudioPreset('illustration') },
      { id: 'preset-design', label: '작업공간: 디자인', category: '보기', icon: <Layers size={14} />, run: () => st.applyStudioPreset('design') },
      { id: 'preset-comic', label: '작업공간: 만화', category: '보기', icon: <Scissors size={14} />, run: () => st.applyStudioPreset('comic') },
      { id: 'preset-anim', label: '작업공간: 애니메이션', category: '보기', icon: <Film size={14} />, run: () => st.applyStudioPreset('animation') },
      { id: 'sym-v', label: '대칭 자: 수직 대칭', category: '눈금자', icon: <Compass size={14} />, run: () => st.updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, mode: 'vertical' } })) },
      { id: 'sym-k', label: '대칭 자: 만화경 6분할', category: '눈금자', icon: <Compass size={14} />, run: () => st.updateRulers((r) => ({ ...r, symmetry: { ...r.symmetry, mode: 'kaleidoscope', slices: 6 } })) },
      { id: 'persp-2', label: '원근 자: 2점 투시', category: '눈금자', icon: <Compass size={14} />, run: () => st.updateRulers((r) => ({ ...r, perspective: { ...r.perspective, mode: '2pt' } })) },
      { id: 'persp-3', label: '원근 자: 3점 투시', category: '눈금자', icon: <Compass size={14} />, run: () => st.updateRulers((r) => ({ ...r, perspective: { ...r.perspective, mode: '3pt' } })) },
      { id: 'layout-4koma', label: '만화 4컷 템플릿 생성', category: '만화', icon: <Scissors size={14} />, run: () => st.applyComicLayout('4koma') },
      { id: 'layout-action', label: '만화 액션 사선 템플릿', category: '만화', icon: <Scissors size={14} />, run: () => st.applyComicLayout('action') },
      { id: 'add-speedline', label: '집중선 레이어 추가', category: '만화', icon: <Zap size={14} />, run: () => st.addLayer('speedline') },
      { id: 'add-bubble', label: '말풍선 레이어 추가', category: '만화', icon: <Scissors size={14} />, run: () => st.addLayer('comic-bubble') },
      { id: 'theme', label: '테마 전환 (다크 / 라이트)', category: '보기', icon: <Sun size={14} />, run: st.toggleTheme },
      { id: 'lang', label: '언어 전환 (한국어 / English)', category: '보기', icon: <Globe size={14} />, run: st.toggleLang },
    ];
    for (const p of BRUSH_PRESETS) {
      list.push({
        id: `brush-${p.id}`,
        label: `브러시: ${lang === 'ko' ? p.nameKo : p.nameEn}`,
        category: '브러시',
        icon: <Brush size={14} />,
        run: () => st.selectBrushPreset(p.id),
      });
    }
    return list;
  }, [lang, show, shortcuts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => c.label.toLowerCase().includes(q) || c.category.toLowerCase().includes(q));
  }, [commands, query]);

  if (!show) return null;

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal-card cmd-card" id="command-palette-modal" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          id="command-palette-input"
          className="cmd-input"
          placeholder={t(lang, 'commandPlaceholder')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close();
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSelectedIdx((i) => Math.max(0, i - 1));
            }
            if (e.key === 'Enter' && filtered[selectedIdx]) {
              filtered[selectedIdx].run();
              close();
            }
          }}
        />
        <div className="cmd-list">
          {filtered.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
              {t(lang, 'noResults')}
            </div>
          ) : (
            filtered.map((item, i) => (
              <button
                key={item.id}
                className={`cmd-row ${i === selectedIdx ? 'selected' : ''}`}
                onMouseEnter={() => setSelectedIdx(i)}
                onClick={() => {
                  item.run();
                  close();
                }}
              >
                <span className="cmd-row-left">
                  <span style={{ color: 'var(--text-secondary)' }}>{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {item.shortcut && <span className="kbd">{item.shortcut}</span>}
                  <span className="cmd-cat">{item.category}</span>
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

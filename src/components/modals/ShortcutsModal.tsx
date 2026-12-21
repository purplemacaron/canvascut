import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import {
  eventToCombo,
  formatShortcut,
  getActionDef,
  SHORTCUT_ACTIONS,
  type ShortcutActionId,
  type ShortcutCategory,
  type ShortcutMap,
} from '../../data/shortcuts';
import { useStudioStore } from '../../store/useStudioStore';

export const ShortcutsModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const lang = useStudioStore((s) => s.lang);
  const shortcuts = useStudioStore((s) => s.shortcuts);
  const setShortcut = useStudioStore((s) => s.setShortcut);
  const resetShortcut = useStudioStore((s) => s.resetShortcut);
  const applyShortcutPreset = useStudioStore((s) => s.applyShortcutPreset);
  const importShortcuts = useStudioStore((s) => s.importShortcuts);
  const setIsRecordingShortcut = useStudioStore((s) => s.setIsRecordingShortcut);
  const close = () => {
    setRecordingId(null);
    setIsRecordingShortcut(false);
    useStudioStore.getState().setActiveModal(null);
  };

  const [category, setCategory] = useState<'all' | ShortcutCategory>('all');
  const [query, setQuery] = useState('');
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);
  const [notice, setNotice] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeModal !== 'shortcuts') {
      setRecordingId(null);
      setIsRecordingShortcut(false);
      setNotice('');
      setQuery('');
    }
  }, [activeModal, setIsRecordingShortcut]);

  // Exclusive capture-phase listener when recording a custom shortcut
  useEffect(() => {
    if (!recordingId) {
      setIsRecordingShortcut(false);
      return;
    }
    setIsRecordingShortcut(true);

    const onCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRecordingId(null);
        setIsRecordingShortcut(false);
        return;
      }

      const combo = eventToCombo(e);
      if (!combo) return;

      const res = setShortcut(recordingId, combo);
      if (res.replacedActionId) {
        const replaced = getActionDef(res.replacedActionId);
        const rName = replaced ? (lang === 'ko' ? replaced.labelKo : replaced.labelEn) : res.replacedActionId;
        setNotice(
          lang === 'ko'
            ? `"${rName}"의 단축키(${formatShortcut(combo)})가 해제되었습니다.`
            : `Unbound "${rName}" (${formatShortcut(combo)}).`
        );
      } else {
        setNotice('');
      }
      setRecordingId(null);
      setIsRecordingShortcut(false);
    };

    window.addEventListener('keydown', onCaptureKey, true);
    return () => {
      window.removeEventListener('keydown', onCaptureKey, true);
    };
  }, [recordingId, lang, setShortcut, setIsRecordingShortcut]);

  const categories: { id: 'all' | ShortcutCategory; ko: string; en: string }[] = [
    { id: 'all', ko: '전체', en: 'All' },
    { id: 'tool', ko: '도구', en: 'Tools' },
    { id: 'brush', ko: '브러시 · 색상', en: 'Brush & Color' },
    { id: 'edit', ko: '편집', en: 'Edit' },
    { id: 'file', ko: '파일 · 창', en: 'File & UI' },
    { id: 'view', ko: '보기', en: 'View' },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SHORTCUT_ACTIONS.filter((a) => {
      if (category !== 'all' && a.category !== category) return false;
      if (!q) return true;
      const key = formatShortcut(shortcuts[a.id]).toLowerCase();
      return (
        a.labelKo.toLowerCase().includes(q) ||
        a.labelEn.toLowerCase().includes(q) ||
        key.includes(q)
      );
    });
  }, [category, query, shortcuts]);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(shortcuts, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'canvascut-shortcuts.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setNotice(lang === 'ko' ? '단축키 JSON 저장 완료' : 'Exported shortcuts JSON');
  };

  const handleImport = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Partial<ShortcutMap>;
      importShortcuts(parsed);
      setNotice(lang === 'ko' ? '단축키 가져오기 완료' : 'Imported shortcuts');
    } catch {
      setNotice(lang === 'ko' ? '유효한 JSON 파일이 아닙니다.' : 'Invalid JSON file.');
    }
  };

  if (activeModal !== 'shortcuts') return null;

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal-card" id="shortcuts-modal" style={{ width: 720, maxHeight: '86vh' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{lang === 'ko' ? '단축키 설정' : 'Keyboard Shortcuts'}</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="segmented">
              <button
                id="btn-sc-preset-default"
                className="seg-btn"
                onClick={() => {
                  applyShortcutPreset('default');
                  setNotice(lang === 'ko' ? 'CanvasCut 기본 단축키 적용' : 'Applied CanvasCut preset');
                }}
              >
                CanvasCut
              </button>
              <button
                id="btn-sc-preset-csp"
                className="seg-btn"
                onClick={() => {
                  applyShortcutPreset('clipstudio');
                  setNotice(lang === 'ko' ? 'Clip Studio 프리셋 적용' : 'Applied Clip Studio preset');
                }}
              >
                Clip Studio
              </button>
              <button
                id="btn-sc-preset-ps"
                className="seg-btn"
                onClick={() => {
                  applyShortcutPreset('photoshop');
                  setNotice(lang === 'ko' ? 'Photoshop 프리셋 적용' : 'Applied Photoshop preset');
                }}
              >
                Photoshop
              </button>
            </div>
            <button className="icon-btn sm" onClick={close}><X size={15} /></button>
          </div>
        </div>

        <div className="modal-body">
          <div className="shortcut-layout">
            <nav className="filter-nav">
              {categories.map((c) => (
                <button
                  key={c.id}
                  className={`filter-nav-btn ${category === c.id ? 'active' : ''}`}
                  onClick={() => setCategory(c.id)}
                >
                  {lang === 'ko' ? c.ko : c.en}
                </button>
              ))}
            </nav>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <input
                id="shortcut-search-input"
                className="input"
                type="text"
                placeholder={lang === 'ko' ? '명령 또는 키 검색...' : 'Search action or key...'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{ height: 28 }}
              />

              {notice && (
                <div style={{ fontSize: 11, color: 'var(--accent)', padding: '2px 4px' }}>{notice}</div>
              )}

              <div className="shortcut-list">
                {filtered.map((action) => {
                  const combo = shortcuts[action.id];
                  const isRec = recordingId === action.id;
                  const isModified = combo !== action.defaultKey;
                  return (
                    <div key={action.id} className="shortcut-row" data-action-id={action.id}>
                      <span className="shortcut-label">{lang === 'ko' ? action.labelKo : action.labelEn}</span>
                      <div className="shortcut-actions">
                        {isModified && (
                          <button
                            className="icon-btn sm"
                            title={lang === 'ko' ? '기본값으로' : 'Reset'}
                            onClick={() => resetShortcut(action.id)}
                          >
                            <RotateCcw size={12} />
                          </button>
                        )}
                        {combo && !isRec && (
                          <button
                            className="icon-btn sm"
                            title={lang === 'ko' ? '해제' : 'Clear'}
                            onClick={() => setShortcut(action.id, '')}
                          >
                            <X size={12} />
                          </button>
                        )}
                        <button
                          id={`btn-sc-${action.id.replace(/[:+]/g, '-')}`}
                          className={`shortcut-key-btn ${isRec ? 'recording' : ''}`}
                          onClick={() => {
                            setNotice('');
                            setRecordingId(isRec ? null : action.id);
                          }}
                        >
                          {isRec
                            ? lang === 'ko'
                              ? '키 입력 대기...'
                              : 'Press keys...'
                            : combo
                              ? formatShortcut(combo)
                              : lang === 'ko'
                                ? '미지정'
                                : 'Unbound'}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {filtered.length === 0 && (
                  <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
                    {lang === 'ko' ? '검색 결과가 없습니다.' : 'No matching shortcuts.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn sm" onClick={() => fileRef.current?.click()}>
              <Upload size={12} />
              {lang === 'ko' ? 'JSON 가져오기' : 'Import JSON'}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImport(f);
                e.target.value = '';
              }}
            />
            <button className="btn sm" onClick={exportJson}>
              <Download size={12} />
              {lang === 'ko' ? 'JSON 내보내기' : 'Export JSON'}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              id="btn-sc-reset-all"
              className="btn sm"
              onClick={() => {
                applyShortcutPreset('default');
                setNotice(lang === 'ko' ? '모든 단축키가 기본값으로 복원되었습니다.' : 'All shortcuts reset to defaults.');
              }}
            >
              {lang === 'ko' ? '기본값 복원' : 'Reset All'}
            </button>
            <button id="btn-sc-done" className="btn sm primary" onClick={close}>
              {lang === 'ko' ? '완료' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

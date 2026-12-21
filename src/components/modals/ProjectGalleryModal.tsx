import React, { useEffect, useRef, useState } from 'react';
import { FileImage, FolderUp, Plus, Trash2, X } from 'lucide-react';
import { CANVAS_PRESETS } from '../../data/canvasPresets';
import { importPSD, loadImageFileToCanvas, parseProjectFile } from '../../storage/exporters';
import { deleteProjectFromDB, listProjectsFromDB } from '../../storage/projectDB';
import { engine, useStudioStore } from '../../store/useStudioStore';
import type { ProjectSummary } from '../../types/document';

export const ProjectGalleryModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const lang = useStudioStore((s) => s.lang);
  const close = () => useStudioStore.getState().setActiveModal(null);

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [newName, setNewName] = useState('무제 문서');
  const [newW, setNewW] = useState(1600);
  const [newH, setNewH] = useState(1200);
  const [newDpi, setNewDpi] = useState(300);
  const [newBg, setNewBg] = useState('#ffffff');
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    try {
      setProjects(await listProjectsFromDB());
    } catch {
      setProjects([]);
    }
  };

  useEffect(() => {
    if (activeModal === 'gallery') {
      setImportError('');
      void refresh();
    }
  }, [activeModal]);

  if (activeModal !== 'gallery') return null;

  const handleFileImport = async (file: File) => {
    setImportError('');
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.ccut') || lower.endsWith('.json')) {
        const parsed = await parseProjectFile(file);
        await useStudioStore.getState().loadSerializedProject(parsed);
      } else if (lower.endsWith('.psd')) {
        const psdDoc = await importPSD(file, engine.buffers);
        useStudioStore.getState().replaceDocument(psdDoc);
      } else if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.webp') || lower.endsWith('.svg')) {
        const canvas = await loadImageFileToCanvas(file);
        const layer = useStudioStore.getState().addLayer('raster', file.name);
        const target = engine.buffers.getOrCreate(layer.id, useStudioStore.getState().doc.width, useStudioStore.getState().doc.height);
        const ctx = target.getContext('2d');
        const scale = Math.min(target.width / canvas.width, target.height / canvas.height, 1);
        const dw = canvas.width * scale;
        const dh = canvas.height * scale;
        ctx?.drawImage(canvas, (target.width - dw) / 2, (target.height - dh) / 2, dw, dh);
        useStudioStore.getState().bumpRender();
        close();
      } else {
        setImportError('지원하지 않는 형식입니다 (.ccut, .psd, .png, .jpg, .webp, .svg)');
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '파일을 여는 중 오류가 발생했습니다.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal-card" id="gallery-modal" style={{ width: 800 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{lang === 'ko' ? '프로젝트' : 'Projects'}</h2>
          <div style={{ display: 'flex', gap: 6 }}>
            <button id="btn-open-sample" className="btn sm primary" onClick={() => useStudioStore.getState().loadShowcase()}>
              <FileImage size={12} />
              {lang === 'ko' ? '예제 파일 열기' : 'Open Sample'}
            </button>
            <button className="btn sm" onClick={() => fileInputRef.current?.click()}>
              <FolderUp size={12} />
              {lang === 'ko' ? '파일 가져오기' : 'Import File'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ccut,.json,.psd,.png,.jpg,.jpeg,.webp,.svg"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileImport(f);
                e.target.value = '';
              }}
            />
            <button className="icon-btn sm" onClick={close}><X size={15} /></button>
          </div>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {importError && <div style={{ color: 'var(--text-primary)', fontSize: 11.5 }}>{importError}</div>}

          <div className="panel-section">
            <div className="panel-title">{lang === 'ko' ? '새 문서' : 'New Document'}</div>
            <div className="preset-pill-grid">
              {CANVAS_PRESETS.map((p) => (
                <button
                  key={p.id}
                  className="preset-card"
                  onClick={() => useStudioStore.getState().newProject(lang === 'ko' ? p.nameKo : p.nameEn, p.width, p.height, p.dpi, p.backgroundColor)}
                >
                  <span style={{ fontWeight: 600, fontSize: 11.5 }}>{lang === 'ko' ? p.nameKo : p.nameEn}</span>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    {p.width} × {p.height} · {p.dpi} dpi
                  </span>
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 6 }}>
              <label className="prop-field" style={{ flex: 1, minWidth: 120 }}>
                <span>문서명</span>
                <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} />
              </label>
              <label className="prop-field" style={{ width: 82 }}>
                <span>너비 (px)</span>
                <input type="number" className="input mono" value={newW} onChange={(e) => setNewW(Math.max(64, Number(e.target.value)))} />
              </label>
              <label className="prop-field" style={{ width: 82 }}>
                <span>높이 (px)</span>
                <input type="number" className="input mono" value={newH} onChange={(e) => setNewH(Math.max(64, Number(e.target.value)))} />
              </label>
              <label className="prop-field" style={{ width: 70 }}>
                <span>DPI</span>
                <input type="number" className="input mono" value={newDpi} onChange={(e) => setNewDpi(Math.max(72, Number(e.target.value)))} />
              </label>
              <label className="prop-field" style={{ width: 46 }}>
                <span>배경</span>
                <input type="color" className="input" style={{ padding: 2 }} value={newBg} onChange={(e) => setNewBg(e.target.value)} />
              </label>
              <button className="btn primary" onClick={() => useStudioStore.getState().newProject(newName, newW, newH, newDpi, newBg)}>
                <Plus size={13} />생성
              </button>
            </div>
          </div>

          <div className="divider-h" />

          <div className="panel-section">
            <div className="panel-title">{lang === 'ko' ? `최근 문서 (${projects.length})` : `Recent (${projects.length})`}</div>
            {projects.length === 0 ? (
              <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)' }}>
                {lang === 'ko' ? '최근 문서가 없습니다.' : 'No recent documents.'}
              </div>
            ) : (
              <div className="project-grid">
                {projects.map((p) => (
                  <div key={p.id} className="project-card">
                    <div className="project-thumb" onClick={() => void useStudioStore.getState().loadProjectById(p.id)}>
                      {p.thumbnail ? <img src={p.thumbnail} alt={p.name} /> : <span className="mono">{p.width}×{p.height}</span>}
                    </div>
                    <div className="project-info">
                      <div style={{ minWidth: 0, cursor: 'pointer' }} onClick={() => void useStudioStore.getState().loadProjectById(p.id)}>
                        <div className="project-name">{p.name}</div>
                        <div className="project-meta mono">{p.width}×{p.height} · {p.layerCount}L</div>
                      </div>
                      <button
                        className="icon-btn sm"
                        onClick={async () => {
                          await deleteProjectFromDB(p.id);
                          void refresh();
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

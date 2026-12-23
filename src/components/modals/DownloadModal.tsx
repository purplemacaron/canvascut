import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, MonitorDown, Package, Terminal, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  REPO_RELEASES_URL,
  REPO_URL,
  REPO_ZIP_URL,
  usePwaInstall,
} from '../../utils/pwaInstall';
import { GitHubIcon } from '../GitHubIcon';

const LOCAL_RUN_CMD = `git clone ${REPO_URL}.git && cd canvascut && npm install && npm run dev`;

export const DownloadModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const lang = useStudioStore((s) => s.lang);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);
  const { canInstall, isStandalone, promptInstall } = usePwaInstall();
  const [copied, setCopied] = useState(false);

  if (activeModal !== 'download') return null;

  const handleInstall = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      showToast(lang === 'ko' ? 'CanvasCut 앱 설치를 시작했습니다' : 'Installing CanvasCut app');
      setActiveModal(null);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(LOCAL_RUN_CMD);
      setCopied(true);
      showToast(lang === 'ko' ? '실행 명령어를 복사했습니다' : 'Command copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(lang === 'ko' ? '복사에 실패했습니다' : 'Copy failed');
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setActiveModal(null)}>
      <div className="modal-card" id="download-modal" style={{ width: 'min(460px, calc(100vw - 24px))' }}>
        <div className="modal-header">
          <h2>{lang === 'ko' ? 'CanvasCut 다운로드' : 'Download CanvasCut'}</h2>
          <button className="icon-btn sm" onClick={() => setActiveModal(null)} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Section 1: PWA Install */}
          <div className="dl-section">
            <div className="dl-section-title">
              <MonitorDown size={13} />
              <span>{lang === 'ko' ? '앱으로 설치 (PWA · 오프라인 지원)' : 'Install as App (PWA · Offline)'}</span>
            </div>
            {isStandalone ? (
              <div className="dl-hint">
                {lang === 'ko' ? '이미 독립 앱으로 실행 중입니다.' : 'Already running as a standalone app.'}
              </div>
            ) : canInstall ? (
              <button id="btn-dl-pwa-install" className="btn primary" style={{ width: '100%', justifyContent: 'center' }} onClick={() => void handleInstall()}>
                <MonitorDown size={14} />
                {lang === 'ko' ? '이 기기에 앱으로 설치' : 'Install on this device'}
              </button>
            ) : (
              <div className="dl-hint">
                <div>{lang === 'ko' ? 'Chrome · Edge: 주소창 오른쪽 설치 아이콘 클릭' : 'Chrome · Edge: click install icon in the address bar'}</div>
                <div>{lang === 'ko' ? 'Safari (iOS · macOS): 공유 → 홈 화면에 추가' : 'Safari (iOS · macOS): Share → Add to Home Screen'}</div>
              </div>
            )}
          </div>

          {/* Section 2: Open Source Downloads */}
          <div className="dl-section">
            <div className="dl-section-title">
              <Package size={13} />
              <span>{lang === 'ko' ? '오픈소스 다운로드' : 'Open-Source Downloads'}</span>
            </div>
            <div className="dl-actions">
              <a
                id="btn-dl-source-zip"
                className="btn primary dl-link-btn"
                href={REPO_ZIP_URL}
                download="canvascut-main.zip"
              >
                <Download size={13} />
                {lang === 'ko' ? '소스 코드 ZIP 다운로드' : 'Download Source ZIP'}
              </a>
              <div className="prop-grid-2">
                <a
                  id="btn-dl-github-repo"
                  className="btn dl-link-btn"
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <GitHubIcon size={13} />
                  {lang === 'ko' ? 'GitHub 저장소' : 'GitHub Repo'}
                </a>
                <a
                  id="btn-dl-github-releases"
                  className="btn dl-link-btn"
                  href={REPO_RELEASES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={13} />
                  {lang === 'ko' ? '릴리스' : 'Releases'}
                </a>
              </div>
            </div>
          </div>

          {/* Section 3: Local Run */}
          <div className="dl-section">
            <div className="dl-section-title">
              <Terminal size={13} />
              <span>{lang === 'ko' ? '로컬에서 직접 실행' : 'Run Locally'}</span>
            </div>
            <div className="dl-code-box">
              <code className="dl-code-text mono">{LOCAL_RUN_CMD}</code>
              <button
                id="btn-dl-copy-cmd"
                className="btn sm"
                style={{ flexShrink: 0 }}
                onClick={() => void handleCopy()}
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? (lang === 'ko' ? '복사됨' : 'Copied') : (lang === 'ko' ? '복사' : 'Copy')}
              </button>
            </div>
          </div>

          <div className="dl-footer">
            {lang === 'ko'
              ? 'MIT License · 서버 없이 로컬 브라우저에서 동작'
              : 'MIT License · Runs locally in your browser with no server'}
          </div>
        </div>
      </div>
    </div>
  );
};

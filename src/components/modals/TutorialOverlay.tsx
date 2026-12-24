import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';

interface TutorialDef {
  selectors: string[];
  titleKo: string;
  titleEn: string;
  bodyKo: string;
  bodyEn: string;
}

const STEPS: TutorialDef[] = [
  {
    selectors: ['#btn-brush-uniform', '#m-btn-uniform-brush', '#tool-brush'],
    titleKo: '1. 일정한 굵기의 펜 & 브러시',
    titleEn: '1. Uniform Monoline Pen',
    bodyKo: '옵션바의 "일정 굵기" 버튼이나 브러시 패널의 "일정 펜 (모노라인)"을 선택하면 필압·속도 흔들림 없이 처음부터 끝까지 일정한 선을 그릴 수 있습니다.',
    bodyEn: 'Click "Uniform" or pick "Monoline Pen" to draw crisp strokes with constant thickness from start to end.',
  },
  {
    selectors: ['#tool-shape', '#m-btn-tools'],
    titleKo: '2. 테두리 도형 & 베지어 펜',
    titleEn: '2. Outline Shapes & Pen Tool',
    bodyKo: '도형 도구에서 "테두리만"으로 속이 빈 도형을 만들고, 펜 도구에서는 Shift로 15° 각도 스냅과 더블클릭 코너↔곡선 전환을 지원합니다.',
    bodyEn: 'Choose "Outline" for hollow shapes. With the Pen tool, hold Shift to snap angles and double-click anchors to toggle smooth curves.',
  },
  {
    selectors: ['#tool-text', '#m-btn-tools'],
    titleKo: '3. 실제 내장 글꼴 & 폰트 업로드',
    titleEn: '3. Real Bundled & Custom Fonts',
    bodyKo: 'Pretendard, 고운돋움, 고운바탕, 송명, 배민 주아·도현, Black Han Sans, 나눔손글씨, Playfair Display, JetBrains Mono가 기본 내장되어 있으며 .ttf/.otf/.woff2 파일도 추가할 수 있습니다.',
    bodyEn: '16 real fonts are built in and you can upload local .ttf/.otf/.woff2 font files anytime.',
  },
  {
    selectors: ['#btn-upload-new-layer', '#dock-layers-pane', '#m-btn-layers'],
    titleKo: '4. 자유 레이어 & 이미지 업로드',
    titleEn: '4. Universal Layers & File Upload',
    bodyKo: '레이어 종류 제한 없이 그림·도형·텍스트를 한 레이어에 자유롭게 섞을 수 있습니다. "새 레이어로 업로드" 또는 "현재 레이어에 업로드"로 PNG·JPG·WebP·SVG·PSD를 바로 불러오세요.',
    bodyEn: 'Mix strokes, shapes, and text freely on any layer. Upload images as a new layer or directly onto the active layer.',
  },
  {
    selectors: ['#btn-open-assets', '#btn-export'],
    titleKo: '5. 템플릿·소재 & 로컬 자동 저장',
    titleEn: '5. Templates, Assets & Local Save',
    bodyKo: '좌측 "소재" 버튼으로 도형 프레임·말풍선·배경을 1클릭으로 추가하고, 작업물은 서버 없이 브라우저에 자동 저장되며 PNG·PSD·SVG·GIF로 내보낼 수 있습니다.',
    bodyEn: 'Insert prebuilt frames, bubbles, and backgrounds in 1 click. Everything auto-saves locally with no server.',
  },
];

export const TutorialOverlay: React.FC = () => {
  const stepIdx = useStudioStore((s) => s.tutorialStep);
  const viewMode = useStudioStore((s) => s.viewMode);
  const lang = useStudioStore((s) => s.lang);
  const setTutorialStep = useStudioStore((s) => s.setTutorialStep);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (stepIdx === null || viewMode !== 'studio') return;
    const def = STEPS[stepIdx];
    if (!def) return;

    const measure = () => {
      for (const sel of def.selectors) {
        const el = document.querySelector(sel) as HTMLElement | null;
        if (el) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            setRect(r);
            return;
          }
        }
      }
      setRect(null);
    };

    measure();
    window.addEventListener('resize', measure);
    const timer = window.setTimeout(measure, 120);
    return () => {
      window.removeEventListener('resize', measure);
      window.clearTimeout(timer);
    };
  }, [stepIdx, viewMode]);

  if (stepIdx === null || viewMode !== 'studio') return null;
  const step = STEPS[stepIdx];
  const isLast = stepIdx === STEPS.length - 1;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const cardW = Math.min(340, vw - 24);

  let cardStyle: React.CSSProperties;
  if (rect && vw > 720) {
    const placeRight = rect.left < 220 && rect.right + cardW + 24 < vw;
    const placeLeft = rect.right > vw - 300 && rect.left - cardW - 24 > 0;
    if (placeRight) {
      cardStyle = {
        left: rect.right + 16,
        top: Math.max(54, Math.min(vh - 200, rect.top)),
        width: cardW,
      };
    } else if (placeLeft) {
      cardStyle = {
        left: rect.left - cardW - 16,
        top: Math.max(54, Math.min(vh - 200, rect.top)),
        width: cardW,
      };
    } else {
      const below = rect.bottom + 180 < vh;
      cardStyle = {
        left: Math.max(12, Math.min(vw - cardW - 12, rect.left + rect.width / 2 - cardW / 2)),
        top: below ? rect.bottom + 14 : Math.max(54, rect.top - 180),
        width: cardW,
      };
    }
  } else {
    cardStyle = {
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
      width: cardW,
    };
  }

  return (
    <div className="tutorial-layer" id="tutorial-overlay">
      {rect && (
        <div
          className="tutorial-spotlight"
          style={{
            left: Math.max(2, rect.left - 5),
            top: Math.max(2, rect.top - 5),
            width: rect.width + 10,
            height: rect.height + 10,
          }}
        />
      )}
      <div className="tutorial-card" style={cardStyle} role="dialog" aria-label="CanvasCut Tutorial">
        <div className="tutorial-head">
          <span className="tutorial-step-count mono">
            {stepIdx + 1} / {STEPS.length}
          </span>
          <button
            className="icon-btn sm"
            onClick={() => setTutorialStep(null)}
            aria-label="Close tutorial"
          >
            <X size={14} />
          </button>
        </div>
        <h3 className="tutorial-title">{lang === 'ko' ? step.titleKo : step.titleEn}</h3>
        <p className="tutorial-body">{lang === 'ko' ? step.bodyKo : step.bodyEn}</p>
        <div className="tutorial-actions">
          <button
            className="btn sm"
            disabled={stepIdx === 0}
            onClick={() => setTutorialStep(Math.max(0, stepIdx - 1))}
          >
            <ArrowLeft size={12} />
            {lang === 'ko' ? '이전' : 'Back'}
          </button>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn sm" onClick={() => setTutorialStep(null)}>
              {lang === 'ko' ? '건너뛰기' : 'Skip'}
            </button>
            <button
              id="btn-tutorial-next"
              className="btn sm primary"
              onClick={() => setTutorialStep(isLast ? null : stepIdx + 1)}
            >
              {isLast ? <Check size={12} /> : <ArrowRight size={12} />}
              {isLast ? (lang === 'ko' ? '완료' : 'Done') : (lang === 'ko' ? '다음' : 'Next')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

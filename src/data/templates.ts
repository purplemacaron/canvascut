import type { BufferManager } from '../engine/BufferManager';
import type { CanvasCutDocument, TextLayerData, VectorObject } from '../types/document';
import { createDefaultAnimation, createDefaultRulers, createLayer, uid } from '../types/document';
import { buildShowcaseDocument } from './showcaseTemplate';
import { CANVAS_FONTS, DEFAULT_TEXT_STYLE } from './typography';

export type TemplateCategory = 'all' | 'sns' | 'comic' | 'poster' | 'illustration' | 'ui' | 'animation';

export interface StudioTemplate {
  id: string;
  nameKo: string;
  nameEn: string;
  descKo: string;
  descEn: string;
  category: Exclude<TemplateCategory, 'all'>;
  width: number;
  height: number;
  dpi: number;
  accentPreview: string;
  previewKind:
    | 'youtube'
    | 'insta'
    | 'reels'
    | 'webtoon'
    | 'manga'
    | 'poster'
    | 'card'
    | 'slide'
    | 'charsheet'
    | 'sketch'
    | 'mobile-ui'
    | 'sunset'
    | 'anim-bounce';
  build: (buffers: BufferManager) => CanvasCutDocument;
}

const fStack = (id: string) => CANVAS_FONTS.find((f) => f.id === id)?.stack ?? CANVAS_FONTS[0].stack;

function makeText(overrides: Partial<TextLayerData> & { text: string; x: number; y: number }): TextLayerData {
  return {
    ...DEFAULT_TEXT_STYLE,
    color: '#111317',
    ...overrides,
  };
}

function makeVec(overrides: Partial<VectorObject> & Pick<VectorObject, 'name' | 'kind' | 'x' | 'y' | 'width' | 'height'>): VectorObject {
  return {
    id: uid('vec'),
    rotation: 0,
    opacity: 1,
    blendMode: 'source-over',
    fill: { type: 'none', color: '' },
    stroke: '#2f80ed',
    strokeWidth: 0,
    strokeDash: [],
    strokeCap: 'round',
    visible: true,
    cornerRadius: 0,
    ...overrides,
  };
}

function initDoc(
  buffers: BufferManager,
  name: string,
  width: number,
  height: number,
  dpi: number,
  backgroundColor: string,
  layers: CanvasCutDocument['layers'],
  rulersOverride?: Partial<CanvasCutDocument['rulers']>
): CanvasCutDocument {
  const baseRulers = createDefaultRulers(width, height);
  return {
    id: uid('doc'),
    name,
    width,
    height,
    dpi,
    backgroundColor,
    cmykProof: false,
    layers,
    rulers: { ...baseRulers, ...rulersOverride },
    animation: createDefaultAnimation(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function paintGradientBg(
  buffers: BufferManager,
  layerId: string,
  w: number,
  h: number,
  colors: string[],
  angleDeg = 135
) {
  const c = buffers.getOrCreate(layerId, w, h);
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const rad = (angleDeg * Math.PI) / 180;
  const r = Math.hypot(w, h) / 2;
  const cx = w / 2;
  const cy = h / 2;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * r,
    cy - Math.sin(rad) * r,
    cx + Math.cos(rad) * r,
    cy + Math.sin(rad) * r
  );
  colors.forEach((col, i) => grad.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), col));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: 'youtube-thumb',
    nameKo: '유튜브 썸네일',
    nameEn: 'YouTube Thumbnail',
    descKo: '1280×720 · 강조 타이틀 + 프레임',
    descEn: '1280×720 · Bold headline & badge',
    category: 'sns',
    width: 1280,
    height: 720,
    dpi: 144,
    accentPreview: '#131720',
    previewKind: 'youtube',
    build: (buffers) => {
      const w = 1280;
      const h = 720;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const bg = createLayer('raster', '배경 그라데이션');
      paintGradientBg(buffers, bg.id, w, h, ['#0f141d', '#1c2a3f', '#101620'], 135);
      const frameLayer = createLayer('raster', '프레임 & 배지', {
        vectorObjects: [
          makeVec({
            name: '외곽 프레임',
            kind: 'rect',
            x: 34,
            y: 34,
            width: w - 68,
            height: h - 68,
            stroke: '#2f80ed',
            strokeWidth: 8,
            cornerRadius: 12,
          }),
          makeVec({
            name: '포인트 배지',
            kind: 'rect',
            x: 76,
            y: 84,
            width: 224,
            height: 52,
            fill: { type: 'solid', color: '#2f80ed' },
            cornerRadius: 6,
          }),
        ],
      });
      const badgeText = createLayer('raster', '배지 텍스트', {
        textData: makeText({
          text: 'NEW TUTORIAL',
          x: 188,
          y: 94,
          fontSize: 28,
          fontFamily: fStack('pretendard'),
          fontWeight: 800,
          color: '#ffffff',
          align: 'center',
        }),
      });
      const titleLayer = createLayer('raster', '메인 타이틀', {
        textData: makeText({
          text: '10분 만에 끝내는\n디지털 드로잉',
          x: 78,
          y: 196,
          fontSize: 108,
          fontFamily: fStack('do-hyeon'),
          fontWeight: 400,
          color: '#ffffff',
          lineHeight: 1.15,
          outlineWidth: 8,
          outlineColor: '#0b0e14',
          shadowEnabled: true,
          shadowColor: 'rgba(0,0,0,0.55)',
          shadowBlur: 18,
          shadowOffsetX: 0,
          shadowOffsetY: 8,
        }),
      });
      const subLayer = createLayer('raster', '부제목', {
        textData: makeText({
          text: '클릭해서 텍스트·색상·레이어를 바로 수정하세요',
          x: 82,
          y: 536,
          fontSize: 32,
          fontFamily: fStack('gowun-dodum'),
          fontWeight: 400,
          color: '#cbd5e1',
        }),
      });
      const drawLayer = createLayer('raster', '레이어 1');
      buffers.getOrCreate(drawLayer.id, w, h);
      return initDoc(buffers, '유튜브 썸네일', w, h, 144, '#0f141d', [bg, frameLayer, badgeText, titleLayer, subLayer, drawLayer]);
    },
  },
  {
    id: 'insta-card',
    nameKo: '인스타 카드뉴스',
    nameEn: 'Instagram Carousel',
    descKo: '1080×1080 · 표지 레이아웃',
    descEn: '1080×1080 · Clean editorial card',
    category: 'sns',
    width: 1080,
    height: 1080,
    dpi: 144,
    accentPreview: '#f5f4ef',
    previewKind: 'insta',
    build: (buffers) => {
      const w = 1080;
      const h = 1080;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const base = createLayer('raster', '프레임 요소', {
        vectorObjects: [
          makeVec({
            name: '카드 테두리',
            kind: 'rect',
            x: 64,
            y: 64,
            width: w - 128,
            height: h - 128,
            stroke: '#1a1f29',
            strokeWidth: 4,
            cornerRadius: 8,
          }),
          makeVec({
            name: '포인트 라인',
            kind: 'rect',
            x: 112,
            y: 184,
            width: 84,
            height: 8,
            fill: { type: 'solid', color: '#2f80ed' },
          }),
        ],
      });
      const tag = createLayer('raster', '페이지 번호', {
        textData: makeText({
          text: '01 / 05',
          x: 112,
          y: 118,
          fontSize: 28,
          fontFamily: fStack('jetbrains-mono'),
          fontWeight: 700,
          color: '#2f80ed',
        }),
      });
      const head = createLayer('raster', '표지 제목', {
        textData: makeText({
          text: '심플하게\n시작하는\n디자인 노트',
          x: 112,
          y: 248,
          fontSize: 98,
          fontFamily: fStack('do-hyeon'),
          fontWeight: 400,
          color: '#16181d',
          lineHeight: 1.18,
        }),
      });
      const body = createLayer('raster', '설명 문구', {
        textData: makeText({
          text: '필요한 요소만 깔끔하게 담았습니다.\n글씨와 색을 바꿔 바로 발행해보세요.',
          x: 112,
          y: 760,
          fontSize: 32,
          fontFamily: fStack('gowun-dodum'),
          fontWeight: 400,
          color: '#4b5563',
          lineHeight: 1.55,
        }),
      });
      return initDoc(buffers, '인스타 카드뉴스', w, h, 144, '#f5f4ef', [base, tag, head, body]);
    },
  },
  {
    id: 'reels-cover',
    nameKo: '릴스 · 쇼츠 커버',
    nameEn: 'Reels / Shorts Cover',
    descKo: '1080×1920 · 세로 9:16 표지',
    descEn: '1080×1920 · Vertical 9:16 layout',
    category: 'sns',
    width: 1080,
    height: 1920,
    dpi: 144,
    accentPreview: '#171c26',
    previewKind: 'reels',
    build: (buffers) => {
      const w = 1080;
      const h = 1920;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const bg = createLayer('raster', '배경');
      paintGradientBg(buffers, bg.id, w, h, ['#10151f', '#1d2d44', '#11161f'], 165);
      const frame = createLayer('raster', '중앙 영역', {
        vectorObjects: [
          makeVec({
            name: '이미지 영역 프레임',
            kind: 'rect',
            x: 96,
            y: 420,
            width: w - 192,
            height: 860,
            stroke: '#4b5c77',
            strokeWidth: 4,
            strokeDash: [18, 12],
            cornerRadius: 16,
          }),
          makeVec({
            name: '하단 바',
            kind: 'rect',
            x: 190,
            y: 1420,
            width: w - 380,
            height: 76,
            fill: { type: 'solid', color: '#2f80ed' },
            cornerRadius: 8,
          }),
        ],
      });
      const title = createLayer('raster', '타이틀', {
        textData: makeText({
          text: '오늘의 작업 기록',
          x: 540,
          y: 230,
          fontSize: 96,
          fontFamily: fStack('black-han-sans'),
          fontWeight: 400,
          color: '#ffffff',
          align: 'center',
        }),
      });
      const cap = createLayer('raster', '하단 캡션', {
        textData: makeText({
          text: '밀어서 과정 보기 →',
          x: 540,
          y: 1438,
          fontSize: 34,
          fontFamily: fStack('pretendard'),
          fontWeight: 700,
          color: '#ffffff',
          align: 'center',
        }),
      });
      return initDoc(buffers, '릴스 · 쇼츠 커버', w, h, 144, '#10151f', [bg, frame, title, cap]);
    },
  },
  {
    id: 'webtoon-4cut',
    nameKo: '웹툰 4컷 에피소드',
    nameEn: 'Webtoon 4-Panel',
    descKo: '800×2400 · 컷 프레임 + 말풍선',
    descEn: '800×2400 · 4 panels & bubbles',
    category: 'comic',
    width: 800,
    height: 2400,
    dpi: 300,
    accentPreview: '#ffffff',
    previewKind: 'webtoon',
    build: (buffers) => {
      const w = 800;
      const h = 2400;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const panels = [
        { y: 210, bh: 440 },
        { y: 710, bh: 460 },
        { y: 1230, bh: 480 },
        { y: 1770, bh: 480 },
      ].map((p) => ({
        id: uid('pnl'),
        points: [
          { x: 56, y: p.y },
          { x: w - 56, y: p.y },
          { x: w - 56, y: p.y + p.bh },
          { x: 56, y: p.y + p.bh },
        ],
        borderWidth: 6,
        borderColor: '#111317',
        fillColor: 'transparent',
        gutterWidth: 28,
      }));
      const header = createLayer('raster', '화 제목', {
        textData: makeText({
          text: 'EP.01  평범한 하루',
          x: 400,
          y: 96,
          fontSize: 48,
          fontFamily: fStack('jua'),
          fontWeight: 400,
          color: '#111317',
          align: 'center',
        }),
      });
      const sketch = createLayer('raster', '그림 레이어');
      buffers.getOrCreate(sketch.id, w, h);
      const panelLayer = createLayer('raster', '만화 컷 & 말풍선', {
        comicPanels: panels,
        comicBubbles: [
          {
            id: uid('bbl'),
            style: 'oval',
            x: 240,
            y: 350,
            width: 240,
            height: 112,
            tailX: 290,
            tailY: 468,
            hasTail: true,
            fillColor: '#ffffff',
            strokeColor: '#111317',
            strokeWidth: 4,
            text: '오늘 뭐하지?',
            fontSize: 28,
            fontFamily: fStack('jua'),
            textColor: '#111317',
            vertical: false,
          },
          {
            id: uid('bbl'),
            style: 'round-rect',
            x: 520,
            y: 1390,
            width: 270,
            height: 118,
            tailX: 460,
            tailY: 1505,
            hasTail: true,
            fillColor: '#ffffff',
            strokeColor: '#111317',
            strokeWidth: 4,
            text: '좋은 아이디어가\n떠올랐어!',
            fontSize: 26,
            fontFamily: fStack('jua'),
            textColor: '#111317',
            vertical: false,
          },
        ],
      });
      return initDoc(buffers, '웹툰 4컷 에피소드', w, h, 300, '#ffffff', [header, sketch, panelLayer]);
    },
  },
  {
    id: 'manga-action',
    nameKo: '만화 액션 페이지',
    nameEn: 'Manga Action Page',
    descKo: '1400×2000 · 집중선 + 효과음',
    descEn: '1400×2000 · Speedlines & SFX',
    category: 'comic',
    width: 1400,
    height: 2000,
    dpi: 350,
    accentPreview: '#ffffff',
    previewKind: 'manga',
    build: (buffers) => {
      const w = 1400;
      const h = 2000;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const speedLayer = createLayer('speedline', '집중선', {
        opacity: 0.45,
        speedlineData: {
          kind: 'focus',
          centerX: 700,
          centerY: 660,
          innerRadius: 210,
          outerRadius: 960,
          angle: 0,
          density: 84,
          lineWidth: 3.4,
          taper: 0.92,
          jitter: 0.35,
          color: '#111317',
          seed: 77,
        },
      });
      const panels = [
        {
          id: uid('pnl'),
          points: [{ x: 80, y: 80 }, { x: 1320, y: 80 }, { x: 1320, y: 920 }, { x: 80, y: 1020 }],
          borderWidth: 8,
          borderColor: '#111317',
          fillColor: 'transparent',
          gutterWidth: 28,
        },
        {
          id: uid('pnl'),
          points: [{ x: 80, y: 1058 }, { x: 740, y: 990 }, { x: 680, y: 1920 }, { x: 80, y: 1920 }],
          borderWidth: 8,
          borderColor: '#111317',
          fillColor: 'transparent',
          gutterWidth: 28,
        },
        {
          id: uid('pnl'),
          points: [{ x: 780, y: 985 }, { x: 1320, y: 958 }, { x: 1320, y: 1920 }, { x: 720, y: 1920 }],
          borderWidth: 8,
          borderColor: '#111317',
          fillColor: 'transparent',
          gutterWidth: 28,
        },
      ];
      const comicLayer = createLayer('raster', '만화 컷 & 대사', {
        comicPanels: panels,
        comicBubbles: [
          {
            id: uid('bbl'),
            style: 'shout',
            x: 1070,
            y: 340,
            width: 310,
            height: 180,
            tailX: 930,
            tailY: 500,
            hasTail: true,
            fillColor: '#ffffff',
            strokeColor: '#111317',
            strokeWidth: 5,
            text: '지금이야!',
            fontSize: 42,
            fontFamily: fStack('black-han-sans'),
            textColor: '#111317',
            vertical: false,
          },
        ],
      });
      const sfxLayer = createLayer('raster', '효과음', {
        textData: makeText({
          text: '콰앙!',
          x: 240,
          y: 260,
          fontSize: 168,
          fontFamily: fStack('black-han-sans'),
          fontWeight: 400,
          italic: true,
          color: '#111317',
          outlineWidth: 14,
          outlineColor: '#ffffff',
          rotation: -10,
        }),
      });
      return initDoc(buffers, '만화 액션 페이지', w, h, 350, '#ffffff', [speedLayer, comicLayer, sfxLayer]);
    },
  },
  {
    id: 'event-poster',
    nameKo: '전시 · 이벤트 포스터',
    nameEn: 'Exhibition Poster',
    descKo: '1240×1754 · A4 인쇄 포스터',
    descEn: '1240×1754 · A4 print poster',
    category: 'poster',
    width: 1240,
    height: 1754,
    dpi: 300,
    accentPreview: '#14171e',
    previewKind: 'poster',
    build: (buffers) => {
      const w = 1240;
      const h = 1754;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const bg = createLayer('raster', '배경');
      paintGradientBg(buffers, bg.id, w, h, ['#101319', '#1c2230', '#0e1116'], 150);
      const art = createLayer('raster', '도형 그래픽', {
        vectorObjects: [
          makeVec({
            name: '원형 프레임',
            kind: 'ellipse',
            x: 240,
            y: 420,
            width: 760,
            height: 760,
            stroke: '#2f80ed',
            strokeWidth: 6,
          }),
          makeVec({
            name: '내부 원형',
            kind: 'ellipse',
            x: 340,
            y: 520,
            width: 560,
            height: 560,
            fill: { type: 'solid', color: 'rgba(47, 128, 237, 0.14)' },
          }),
          makeVec({
            name: '하단 구분선',
            kind: 'line',
            x: 120,
            y: 1460,
            width: 1000,
            height: 2,
            x2: 1120,
            y2: 1460,
            stroke: '#3a4252',
            strokeWidth: 2,
          }),
        ],
      });
      const title = createLayer('raster', '메인 타이틀', {
        textData: makeText({
          text: 'CANVAS\nEXHIBITION',
          x: 620,
          y: 660,
          fontSize: 112,
          fontFamily: fStack('playfair'),
          fontWeight: 700,
          color: '#ffffff',
          align: 'center',
          lineHeight: 1.12,
          letterSpacing: 3,
        }),
      });
      const sub = createLayer('raster', '전시 부제', {
        textData: makeText({
          text: '디지털 일러스트 & 디자인 기획전',
          x: 620,
          y: 1290,
          fontSize: 38,
          fontFamily: fStack('gowun-dodum'),
          fontWeight: 400,
          color: '#d1d5db',
          align: 'center',
        }),
      });
      const info = createLayer('raster', '일시 · 장소', {
        textData: makeText({
          text: '2026. 12. 01 — 12. 31   ·   SEOUL GALLERY',
          x: 620,
          y: 1510,
          fontSize: 28,
          fontFamily: fStack('jetbrains-mono'),
          fontWeight: 400,
          color: '#9ca3af',
          align: 'center',
        }),
      });
      return initDoc(buffers, '전시 · 이벤트 포스터', w, h, 300, '#101319', [bg, art, title, sub, info]);
    },
  },
  {
    id: 'business-card',
    nameKo: '미니멀 명함',
    nameEn: 'Minimal Business Card',
    descKo: '1050×600 · 인쇄용 명함 레이아웃',
    descEn: '1050×600 · Clean print card',
    category: 'poster',
    width: 1050,
    height: 600,
    dpi: 300,
    accentPreview: '#fafaf9',
    previewKind: 'card',
    build: (buffers) => {
      const w = 1050;
      const h = 600;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const deco = createLayer('raster', '그래픽', {
        vectorObjects: [
          makeVec({ name: '좌측 포인트 바', kind: 'rect', x: 0, y: 0, width: 18, height: h, fill: { type: 'solid', color: '#2f80ed' } }),
          makeVec({ name: '구분선', kind: 'line', x: 86, y: 318, width: 280, height: 2, x2: 366, y2: 318, stroke: '#1f2937', strokeWidth: 3 }),
          makeVec({ name: '심볼 프레임', kind: 'rect', x: 840, y: 80, width: 120, height: 120, stroke: '#d1d5db', strokeWidth: 4, cornerRadius: 10 }),
        ],
      });
      const nameL = createLayer('raster', '이름', {
        textData: makeText({ text: '김민서', x: 86, y: 158, fontSize: 64, fontFamily: fStack('pretendard'), fontWeight: 800, color: '#111317', letterSpacing: -1 }),
      });
      const roleL = createLayer('raster', '직함', {
        textData: makeText({ text: 'ILLUSTRATOR & VISUAL DESIGNER', x: 86, y: 248, fontSize: 22, fontFamily: fStack('jetbrains-mono'), fontWeight: 400, color: '#2f80ed', letterSpacing: 1 }),
      });
      const contactL = createLayer('raster', '연락처', {
        textData: makeText({ text: 'hello@canvascut.studio\n+82 10-0000-0000\nSeoul, Korea', x: 86, y: 362, fontSize: 26, fontFamily: fStack('gowun-dodum'), fontWeight: 400, color: '#4b5563', lineHeight: 1.55 }),
      });
      return initDoc(buffers, '미니멀 명함', w, h, 300, '#fafaf9', [deco, nameL, roleL, contactL]);
    },
  },
  {
    id: 'slide-cover',
    nameKo: '프레젠테이션 표지',
    nameEn: 'Presentation Cover',
    descKo: '1920×1080 · 16:9 발표 자료',
    descEn: '1920×1080 · 16:9 deck cover',
    category: 'ui',
    width: 1920,
    height: 1080,
    dpi: 144,
    accentPreview: '#181b21',
    previewKind: 'slide',
    build: (buffers) => {
      const w = 1920;
      const h = 1080;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const bg = createLayer('raster', '배경');
      paintGradientBg(buffers, bg.id, w, h, ['#14171c', '#1c212b'], 125);
      const shape = createLayer('raster', '레이아웃 카드', {
        vectorObjects: [
          makeVec({ name: '강조 바', kind: 'rect', x: 140, y: 300, width: 12, height: 420, fill: { type: 'solid', color: '#2f80ed' } }),
          makeVec({ name: '우측 비주얼 카드', kind: 'rect', x: 1220, y: 200, width: 560, height: 680, fill: { type: 'solid', color: '#232833' }, stroke: '#323846', strokeWidth: 2, cornerRadius: 16 }),
          makeVec({ name: '내부 강조 원', kind: 'ellipse', x: 1360, y: 400, width: 280, height: 280, stroke: '#2f80ed', strokeWidth: 6 }),
        ],
      });
      const title = createLayer('raster', '제목', {
        textData: makeText({ text: '2026 프로젝트\n기획 발표 자료', x: 192, y: 320, fontSize: 104, fontFamily: fStack('do-hyeon'), fontWeight: 400, color: '#ffffff', lineHeight: 1.2 }),
      });
      const desc = createLayer('raster', '부제', {
        textData: makeText({ text: '작성자 · 팀명 · 2026.12', x: 194, y: 650, fontSize: 34, fontFamily: fStack('pretendard'), fontWeight: 500, color: '#9ca3af' }),
      });
      return initDoc(buffers, '프레젠테이션 표지', w, h, 144, '#14171c', [bg, shape, title, desc]);
    },
  },
  {
    id: 'char-sheet',
    nameKo: '캐릭터 설정 시트',
    nameEn: 'Character Sheet',
    descKo: '1920×1080 · 정/측/후면 + 팔레트',
    descEn: '1920×1080 · Turnaround & palette',
    category: 'illustration',
    width: 1920,
    height: 1080,
    dpi: 300,
    accentPreview: '#f6f5f2',
    previewKind: 'charsheet',
    build: (buffers) => {
      const w = 1920;
      const h = 1080;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const frame = createLayer('raster', '가이드 프레임', {
        vectorObjects: [
          makeVec({ name: '정면 박스', kind: 'rect', x: 80, y: 180, width: 410, height: 780, stroke: '#9ca3af', strokeWidth: 3, strokeDash: [12, 8], cornerRadius: 8 }),
          makeVec({ name: '측면 박스', kind: 'rect', x: 520, y: 180, width: 410, height: 780, stroke: '#9ca3af', strokeWidth: 3, strokeDash: [12, 8], cornerRadius: 8 }),
          makeVec({ name: '후면 박스', kind: 'rect', x: 960, y: 180, width: 410, height: 780, stroke: '#9ca3af', strokeWidth: 3, strokeDash: [12, 8], cornerRadius: 8 }),
          makeVec({ name: '메모 영역', kind: 'rect', x: 1410, y: 180, width: 430, height: 480, stroke: '#cbd5e1', strokeWidth: 3, cornerRadius: 8 }),
          ...['#1f2937', '#2f80ed', '#e5e7eb', '#d97757', '#6b7280'].map((col, idx) =>
            makeVec({ name: `팔레트 ${idx + 1}`, kind: 'ellipse', x: 1415 + idx * 86, y: 740, width: 68, height: 68, fill: { type: 'solid', color: col } })
          ),
        ],
      });
      const title = createLayer('raster', '시트 제목', {
        textData: makeText({ text: 'CHARACTER SHEET  ·  정면 / 측면 / 후면', x: 80, y: 84, fontSize: 42, fontFamily: fStack('pretendard'), fontWeight: 800, color: '#111317' }),
      });
      const notes = createLayer('raster', '설정 메모', {
        textData: makeText({ text: '이름:\n키 / 체형:\n성격 / 특징:\n주요 소품:', x: 1446, y: 224, fontSize: 40, fontFamily: fStack('nanum-pen'), fontWeight: 400, color: '#374151', lineHeight: 1.7 }),
      });
      const sketch = createLayer('raster', '레이어 1');
      buffers.getOrCreate(sketch.id, w, h);
      return initDoc(buffers, '캐릭터 설정 시트', w, h, 300, '#f6f5f2', [frame, title, notes, sketch]);
    },
  },
  {
    id: 'sketch-guide',
    nameKo: '드로잉 · 구도 연습',
    nameEn: 'Sketch & Composition',
    descKo: '1600×1200 · 삼분할/십자 가이드',
    descEn: '1600×1200 · Rule of thirds paper',
    category: 'illustration',
    width: 1600,
    height: 1200,
    dpi: 300,
    accentPreview: '#f7f5f0',
    previewKind: 'sketch',
    build: (buffers) => {
      const w = 1600;
      const h = 1200;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const layer1 = createLayer('raster', '레이어 1');
      buffers.getOrCreate(layer1.id, w, h);
      return initDoc(buffers, '드로잉 연습', w, h, 300, '#f7f5f0', [layer1], {
        guides: { ruleOfThirds: true, centerCross: true, safeMargin: false },
      });
    },
  },
  {
    id: 'mobile-ui',
    nameKo: '모바일 앱 UI 목업',
    nameEn: 'Mobile UI Wireframe',
    descKo: '390×844 · 앱 화면 컴포넌트',
    descEn: '390×844 · Wireframe components',
    category: 'ui',
    width: 390,
    height: 844,
    dpi: 144,
    accentPreview: '#f4f5f7',
    previewKind: 'mobile-ui',
    build: (buffers) => {
      const w = 390;
      const h = 844;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const ui = createLayer('raster', 'UI 프레임', {
        vectorObjects: [
          makeVec({ name: '상단 헤더', kind: 'rect', x: 0, y: 0, width: w, height: 68, fill: { type: 'solid', color: '#ffffff' } }),
          makeVec({ name: '히어로 카드', kind: 'rect', x: 20, y: 92, width: w - 40, height: 180, fill: { type: 'solid', color: '#1b2029' }, cornerRadius: 14 }),
          makeVec({ name: '카드 1', kind: 'rect', x: 20, y: 294, width: 166, height: 140, fill: { type: 'solid', color: '#ffffff' }, cornerRadius: 12 }),
          makeVec({ name: '카드 2', kind: 'rect', x: 204, y: 294, width: 166, height: 140, fill: { type: 'solid', color: '#ffffff' }, cornerRadius: 12 }),
          makeVec({ name: '카드 3', kind: 'rect', x: 20, y: 452, width: 166, height: 140, fill: { type: 'solid', color: '#ffffff' }, cornerRadius: 12 }),
          makeVec({ name: '카드 4', kind: 'rect', x: 204, y: 452, width: 166, height: 140, fill: { type: 'solid', color: '#ffffff' }, cornerRadius: 12 }),
          makeVec({ name: '주요 버튼', kind: 'rect', x: 20, y: 632, width: w - 40, height: 52, fill: { type: 'solid', color: '#2f80ed' }, cornerRadius: 10 }),
          makeVec({ name: '하단 탭바', kind: 'rect', x: 0, y: h - 72, width: w, height: 72, fill: { type: 'solid', color: '#ffffff' } }),
        ],
      });
      const label = createLayer('raster', '헤더 텍스트', {
        textData: makeText({ text: 'App Name', x: 24, y: 20, fontSize: 24, fontFamily: fStack('pretendard'), fontWeight: 700, color: '#111317' }),
      });
      const cta = createLayer('raster', '버튼 텍스트', {
        textData: makeText({ text: '시작하기', x: w / 2, y: 646, fontSize: 20, fontFamily: fStack('pretendard'), fontWeight: 700, color: '#ffffff', align: 'center' }),
      });
      return initDoc(buffers, '모바일 앱 UI 목업', w, h, 144, '#f4f5f7', [ui, label, cta]);
    },
  },
  {
    id: 'sunset-showcase',
    nameKo: '석양 도시 일러스트',
    nameEn: 'Sunset City Sample',
    descKo: '1440×960 · 멀티레이어 예제',
    descEn: '1440×960 · Multi-layer showcase',
    category: 'illustration',
    width: 1440,
    height: 960,
    dpi: 300,
    accentPreview: '#1f4e79',
    previewKind: 'sunset',
    build: (buffers) => buildShowcaseDocument(buffers),
  },
  {
    id: 'anim-bounce',
    nameKo: '2D 애니메이션 · 바운스',
    nameEn: '2D Animation Bounce',
    descKo: '1280×720 · 6프레임 12fps 바로 재생',
    descEn: '1280×720 · 6-frame 12fps cel loop',
    category: 'animation',
    width: 1280,
    height: 720,
    dpi: 72,
    accentPreview: '#2f80ed',
    previewKind: 'anim-bounce',
    build: (buffers) => {
      const w = 1280;
      const h = 720;
      buffers.setDimensions(w, h);
      buffers.clearAll();
      const bgLayer = createLayer('raster', '배경', { isAnimated: false });
      const bgBuf = buffers.getOrCreate(bgLayer.id, w, h);
      const bctx = bgBuf.getContext('2d');
      if (bctx) {
        bctx.fillStyle = '#f5f7fa';
        bctx.fillRect(0, 0, w, h);
        // Subtle floor line & reference marks
        bctx.strokeStyle = '#cbd5e1';
        bctx.lineWidth = 4;
        bctx.beginPath();
        bctx.moveTo(120, 580);
        bctx.lineTo(w - 120, 580);
        bctx.stroke();
        bctx.strokeStyle = 'rgba(47,128,237,0.12)';
        bctx.lineWidth = 2;
        bctx.setLineDash([8, 8]);
        bctx.beginPath();
        bctx.moveTo(w / 2, 100);
        bctx.lineTo(w / 2, 580);
        bctx.stroke();
        bctx.setLineDash([]);
      }

      const celLayer = createLayer('raster', '애니메이션 셀', { isAnimated: true });
      const frames = [
        { cx: 640, cy: 200, rx: 58, ry: 58, shadowRx: 42 },
        { cx: 640, cy: 310, rx: 52, ry: 68, shadowRx: 52 },
        { cx: 640, cy: 522, rx: 78, ry: 44, shadowRx: 88 }, // squash impact
        { cx: 640, cy: 350, rx: 50, ry: 72, shadowRx: 58 }, // rebound stretch
        { cx: 640, cy: 225, rx: 58, ry: 58, shadowRx: 46 },
        { cx: 640, cy: 175, rx: 62, ry: 56, shadowRx: 38 }, // apex hang
      ];
      frames.forEach((f, idx) => {
        const buf = buffers.getOrCreate(`${celLayer.id}:${idx}`, w, h);
        const ctx = buf.getContext('2d');
        if (!ctx) return;
        // Ground contact shadow
        ctx.fillStyle = 'rgba(17,19,23,0.16)';
        ctx.beginPath();
        ctx.ellipse(f.cx, 580, f.shadowRx, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        // Ball body
        ctx.fillStyle = '#2f80ed';
        ctx.beginPath();
        ctx.ellipse(f.cx, f.cy, f.rx, f.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        // Crisp outline
        ctx.strokeStyle = '#111317';
        ctx.lineWidth = 5;
        ctx.stroke();
        // Highlight arc
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.ellipse(f.cx - f.rx * 0.3, f.cy - f.ry * 0.3, f.rx * 0.24, f.ry * 0.16, -0.5, 0, Math.PI * 2);
        ctx.fill();
      });

      const doc = initDoc(buffers, '2D 애니메이션 바운스', w, h, 72, '#f5f7fa', [bgLayer, celLayer]);
      doc.animation = {
        ...createDefaultAnimation(),
        enabled: true,
        fps: 12,
        frameCount: frames.length,
        currentFrame: 0,
        loop: true,
        onionSkin: {
          enabled: true,
          prevFrames: 2,
          nextFrames: 1,
          prevOpacity: 0.3,
          nextOpacity: 0.22,
          prevColor: '#ef4444',
          nextColor: '#3b82f6',
        },
      };
      return doc;
    },
  },
];

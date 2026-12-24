import type { SpeedlineData, SpeechBubble, TextLayerData, VectorObject } from '../types/document';
import { uid } from '../types/document';
import { CANVAS_FONTS, DEFAULT_TEXT_STYLE } from './typography';

export type AssetCategory = 'shapes' | 'comic' | 'text' | 'backgrounds';

export interface PrebuiltShapeAsset {
  id: string;
  category: 'shapes';
  nameKo: string;
  nameEn: string;
  build: (cx: number, cy: number) => VectorObject;
}

export interface PrebuiltComicAsset {
  id: string;
  category: 'comic';
  nameKo: string;
  nameEn: string;
  kind: 'bubble' | 'speedline' | 'sfx';
  buildBubble?: (cx: number, cy: number) => SpeechBubble;
  buildSpeedline?: (w: number, h: number) => SpeedlineData;
  buildText?: (cx: number, cy: number) => TextLayerData;
}

export interface PrebuiltTextAsset {
  id: string;
  category: 'text';
  nameKo: string;
  nameEn: string;
  sample: string;
  build: (cx: number, cy: number) => TextLayerData;
}

export interface PrebuiltBgAsset {
  id: string;
  category: 'backgrounds';
  nameKo: string;
  nameEn: string;
  previewCss: string;
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

const fStack = (id: string) => CANVAS_FONTS.find((f) => f.id === id)?.stack ?? CANVAS_FONTS[0].stack;

const vecBase = (overrides: Partial<VectorObject> & Pick<VectorObject, 'name' | 'kind' | 'x' | 'y' | 'width' | 'height'>): VectorObject => ({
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
});

export const PREBUILT_SHAPES: PrebuiltShapeAsset[] = [
  {
    id: 'outline-rect-frame',
    category: 'shapes',
    nameKo: '테두리 사각 프레임',
    nameEn: 'Outline Frame',
    build: (cx, cy) => vecBase({ name: '사각 프레임', kind: 'rect', x: cx - 180, y: cy - 120, width: 360, height: 240, stroke: '#1f2937', strokeWidth: 6, cornerRadius: 10 }),
  },
  {
    id: 'outline-circle-frame',
    category: 'shapes',
    nameKo: '테두리 원형 프레임',
    nameEn: 'Circle Frame',
    build: (cx, cy) => vecBase({ name: '원형 프레임', kind: 'ellipse', x: cx - 130, y: cy - 130, width: 260, height: 260, stroke: '#2f80ed', strokeWidth: 6 }),
  },
  {
    id: 'dashed-box',
    category: 'shapes',
    nameKo: '점선 가이드 박스',
    nameEn: 'Dashed Box',
    build: (cx, cy) => vecBase({ name: '점선 박스', kind: 'rect', x: cx - 160, y: cy - 100, width: 320, height: 200, stroke: '#6b7280', strokeWidth: 4, strokeDash: [14, 10], cornerRadius: 12 }),
  },
  {
    id: 'accent-badge',
    category: 'shapes',
    nameKo: '포인트 배지',
    nameEn: 'Accent Badge',
    build: (cx, cy) => vecBase({ name: '배지', kind: 'rect', x: cx - 110, y: cy - 34, width: 220, height: 68, fill: { type: 'solid', color: '#2f80ed' }, cornerRadius: 8 }),
  },
  {
    id: 'ui-card',
    category: 'shapes',
    nameKo: 'UI 화이트 카드',
    nameEn: 'UI Card',
    build: (cx, cy) => vecBase({ name: 'UI 카드', kind: 'rect', x: cx - 170, y: cy - 110, width: 340, height: 220, fill: { type: 'solid', color: '#ffffff' }, stroke: '#d1d5db', strokeWidth: 2, cornerRadius: 14 }),
  },
  {
    id: 'star-sticker',
    category: 'shapes',
    nameKo: '별 스티커',
    nameEn: 'Star Sticker',
    build: (cx, cy) => vecBase({ name: '별', kind: 'star', x: cx - 90, y: cy - 90, width: 180, height: 180, fill: { type: 'solid', color: '#2f80ed' }, points: 5, innerRatio: 0.45 }),
  },
  {
    id: 'hexagon-outline',
    category: 'shapes',
    nameKo: '육각형 테두리',
    nameEn: 'Hexagon Outline',
    build: (cx, cy) => vecBase({ name: '육각형', kind: 'polygon', x: cx - 100, y: cy - 100, width: 200, height: 200, stroke: '#111317', strokeWidth: 6, sides: 6 }),
  },
  {
    id: 'arrow-pointer',
    category: 'shapes',
    nameKo: '화살표 포인터',
    nameEn: 'Arrow Pointer',
    build: (cx, cy) => vecBase({ name: '화살표', kind: 'arrow', x: cx - 120, y: cy, width: 240, height: 4, x2: cx + 120, y2: cy, stroke: '#2f80ed', strokeWidth: 8 }),
  },
];

export const PREBUILT_COMIC: PrebuiltComicAsset[] = [
  {
    id: 'bbl-oval',
    category: 'comic',
    nameKo: '타원 말풍선',
    nameEn: 'Oval Bubble',
    kind: 'bubble',
    buildBubble: (cx, cy) => ({ id: uid('bbl'), style: 'oval', x: cx, y: cy, width: 260, height: 130, tailX: cx - 60, tailY: cy + 115, hasTail: true, fillColor: '#ffffff', strokeColor: '#111317', strokeWidth: 4, text: '대사 입력', fontSize: 28, fontFamily: fStack('jua'), textColor: '#111317', vertical: false }),
  },
  {
    id: 'bbl-shout',
    category: 'comic',
    nameKo: '외침 말풍선',
    nameEn: 'Shout Bubble',
    kind: 'bubble',
    buildBubble: (cx, cy) => ({ id: uid('bbl'), style: 'shout', x: cx, y: cy, width: 290, height: 165, tailX: cx - 80, tailY: cy + 130, hasTail: true, fillColor: '#ffffff', strokeColor: '#111317', strokeWidth: 5, text: '잠깐만!', fontSize: 34, fontFamily: fStack('black-han-sans'), textColor: '#111317', vertical: false }),
  },
  {
    id: 'bbl-cloud',
    category: 'comic',
    nameKo: '생각 구름',
    nameEn: 'Thought Bubble',
    kind: 'bubble',
    buildBubble: (cx, cy) => ({ id: uid('bbl'), style: 'cloud', x: cx, y: cy, width: 270, height: 145, tailX: cx - 60, tailY: cy + 115, hasTail: true, fillColor: '#ffffff', strokeColor: '#111317', strokeWidth: 4, text: '음... 그럴까?', fontSize: 26, fontFamily: fStack('nanum-pen'), textColor: '#111317', vertical: false }),
  },
  {
    id: 'bbl-narration',
    category: 'comic',
    nameKo: '나레이션 박스',
    nameEn: 'Narration Box',
    kind: 'bubble',
    buildBubble: (cx, cy) => ({ id: uid('bbl'), style: 'narration', x: cx, y: cy, width: 320, height: 110, tailX: cx, tailY: cy, hasTail: false, fillColor: '#ffffff', strokeColor: '#111317', strokeWidth: 4, text: '그날 밤, 조용한 거리에서…', fontSize: 24, fontFamily: fStack('gowun-batang'), textColor: '#111317', vertical: false }),
  },
  {
    id: 'spd-focus',
    category: 'comic',
    nameKo: '집중선 효과',
    nameEn: 'Focus Speedlines',
    kind: 'speedline',
    buildSpeedline: (w, h) => ({ kind: 'focus', centerX: w / 2, centerY: h / 2, innerRadius: Math.min(w, h) * 0.18, outerRadius: Math.hypot(w, h) * 0.6, angle: 0, density: 84, lineWidth: 3, taper: 0.9, jitter: 0.35, color: '#111317', seed: Math.floor(Math.random() * 9999) }),
  },
  {
    id: 'spd-stream',
    category: 'comic',
    nameKo: '스피드선 (수평)',
    nameEn: 'Motion Stream',
    kind: 'speedline',
    buildSpeedline: (w, h) => ({ kind: 'parallel', centerX: w / 2, centerY: h / 2, innerRadius: 0, outerRadius: w, angle: 0, density: 70, lineWidth: 2.5, taper: 0.85, jitter: 0.4, color: '#111317', seed: Math.floor(Math.random() * 9999) }),
  },
  {
    id: 'sfx-boom',
    category: 'comic',
    nameKo: '효과음 "콰앙!"',
    nameEn: 'SFX "BOOM!"',
    kind: 'sfx',
    buildText: (cx, cy) => ({ ...DEFAULT_TEXT_STYLE, text: '콰앙!', x: cx, y: cy, fontSize: 120, fontFamily: fStack('black-han-sans'), fontWeight: 400, italic: true, color: '#111317', outlineWidth: 10, outlineColor: '#ffffff', align: 'center', rotation: -8 }),
  },
  {
    id: 'sfx-heart',
    category: 'comic',
    nameKo: '효과음 "두근!"',
    nameEn: 'SFX "THUMP!"',
    kind: 'sfx',
    buildText: (cx, cy) => ({ ...DEFAULT_TEXT_STYLE, text: '두근…', x: cx, y: cy, fontSize: 78, fontFamily: fStack('nanum-brush'), fontWeight: 400, color: '#111317', outlineWidth: 6, outlineColor: '#ffffff', align: 'center', rotation: -4 }),
  },
];

export const PREBUILT_TEXT: PrebuiltTextAsset[] = [
  {
    id: 'txt-headline',
    category: 'text',
    nameKo: '도현 헤드라인',
    nameEn: 'Do Hyeon Title',
    sample: '시선을 끄는 제목',
    build: (cx, cy) => ({ ...DEFAULT_TEXT_STYLE, text: '시선을 끄는 제목', x: cx, y: cy, fontSize: 76, fontFamily: fStack('do-hyeon'), fontWeight: 400, color: '#111317', align: 'center' }),
  },
  {
    id: 'txt-thumb',
    category: 'text',
    nameKo: '썸네일 강조 외곽선',
    nameEn: 'Thumbnail Outline',
    sample: '핵심 포인트!',
    build: (cx, cy) => ({ ...DEFAULT_TEXT_STYLE, text: '핵심 포인트!', x: cx, y: cy, fontSize: 82, fontFamily: fStack('black-han-sans'), fontWeight: 400, color: '#ffffff', outlineWidth: 8, outlineColor: '#111317', align: 'center', shadowEnabled: true, shadowColor: 'rgba(0,0,0,0.45)', shadowBlur: 12, shadowOffsetX: 0, shadowOffsetY: 5 }),
  },
  {
    id: 'txt-playfair',
    category: 'text',
    nameKo: 'Playfair 매거진',
    nameEn: 'Playfair Editorial',
    sample: 'Studio Edition',
    build: (cx, cy) => ({ ...DEFAULT_TEXT_STYLE, text: 'Studio Edition', x: cx, y: cy, fontSize: 72, fontFamily: fStack('playfair'), fontWeight: 700, italic: true, color: '#111317', align: 'center' }),
  },
  {
    id: 'txt-pen',
    category: 'text',
    nameKo: '나눔손글씨 메모',
    nameEn: 'Nanum Pen Note',
    sample: '여기에 짧은 메모',
    build: (cx, cy) => ({ ...DEFAULT_TEXT_STYLE, text: '여기에 짧은 메모', x: cx, y: cy, fontSize: 56, fontFamily: fStack('nanum-pen'), fontWeight: 400, color: '#1f2937', align: 'center' }),
  },
  {
    id: 'txt-badge',
    category: 'text',
    nameKo: '배지 라벨',
    nameEn: 'Label Badge',
    sample: 'CHAPTER 01',
    build: (cx, cy) => ({ ...DEFAULT_TEXT_STYLE, text: 'CHAPTER 01', x: cx, y: cy, fontSize: 32, fontFamily: fStack('pretendard'), fontWeight: 800, color: '#ffffff', bgColor: '#1a1f29', bgPadding: 14, bgRadius: 6, align: 'center' }),
  },
  {
    id: 'txt-code',
    category: 'text',
    nameKo: 'JetBrains 코드',
    nameEn: 'JetBrains Code',
    sample: 'render(layer);',
    build: (cx, cy) => ({ ...DEFAULT_TEXT_STYLE, text: 'render(layer);', x: cx, y: cy, fontSize: 32, fontFamily: fStack('jetbrains-mono'), fontWeight: 400, color: '#e5e9f0', bgColor: '#14171c', bgPadding: 14, bgRadius: 6, align: 'center' }),
  },
];

export const PREBUILT_BGS: PrebuiltBgAsset[] = [
  {
    id: 'bg-dark-studio',
    category: 'backgrounds',
    nameKo: '다크 스튜디오',
    nameEn: 'Dark Studio',
    previewCss: 'linear-gradient(135deg, #101318, #222938)',
    paint: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#101318');
      g.addColorStop(1, '#222938');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'bg-sunset',
    category: 'backgrounds',
    nameKo: '석양 그라데이션',
    nameEn: 'Sunset Gradient',
    previewCss: 'linear-gradient(180deg, #1e3a5f, #d97736, #f5c26b)',
    paint: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1e3a5f');
      g.addColorStop(0.58, '#d97736');
      g.addColorStop(1, '#f5c26b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'bg-cream-paper',
    category: 'backgrounds',
    nameKo: '크림 스케치 종이',
    nameEn: 'Cream Paper',
    previewCss: '#f7f4ec',
    paint: (ctx, w, h) => {
      ctx.fillStyle = '#f7f4ec';
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'bg-sky-soft',
    category: 'backgrounds',
    nameKo: '파스텔 스카이',
    nameEn: 'Soft Sky',
    previewCss: 'linear-gradient(180deg, #9ec5f8, #eef4fc)',
    paint: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#9ec5f8');
      g.addColorStop(1, '#eef4fc');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'bg-deep-blue',
    category: 'backgrounds',
    nameKo: '딥 블루',
    nameEn: 'Deep Blue',
    previewCss: 'linear-gradient(135deg, #0d1b2a, #1d4e89)',
    paint: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0d1b2a');
      g.addColorStop(1, '#1d4e89');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'bg-grid-note',
    category: 'backgrounds',
    nameKo: '모눈 노트 배경',
    nameEn: 'Graph Paper',
    previewCss: 'linear-gradient(90deg, rgba(0,0,0,0.08) 1px, transparent 1px) 0 0/16px 16px, linear-gradient(rgba(0,0,0,0.08) 1px, transparent 1px) 0 0/16px 16px, #fbfbfa',
    paint: (ctx, w, h) => {
      ctx.fillStyle = '#fbfbfa';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.1)';
      ctx.lineWidth = 1;
      const step = 48;
      ctx.beginPath();
      for (let x = 0; x <= w; x += step) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
      }
      for (let y = 0; y <= h; y += step) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
      }
      ctx.stroke();
    },
  },
];

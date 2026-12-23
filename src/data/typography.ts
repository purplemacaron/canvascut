import type { TextLayerData } from '../types/document';

export interface CanvasFontOption {
  id: string;
  labelKo: string;
  labelEn: string;
  stack: string;
}

export const CANVAS_FONTS: CanvasFontOption[] = [
  {
    id: 'pretendard',
    labelKo: 'Pretendard (기본)',
    labelEn: 'Pretendard',
    stack: "'Pretendard Variable', 'Pretendard', sans-serif",
  },
  {
    id: 'headline-sans',
    labelKo: '굵은 고딕 (Headline)',
    labelEn: 'Headline Sans',
    stack: "'Pretendard Variable', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif",
  },
  {
    id: 'clean-sans',
    labelKo: '깔끔 산세리프 (Clean)',
    labelEn: 'Clean Sans',
    stack: "'Apple SD Gothic Neo', 'Malgun Gothic', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'rounded-sans',
    labelKo: '둥근 고딕 (Rounded)',
    labelEn: 'Rounded Sans',
    stack: "'Arial Rounded MT Bold', 'SF Pro Rounded', 'Apple SD Gothic Neo', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'myungjo-serif',
    labelKo: '명조 / 바탕 (Serif)',
    labelEn: 'Myungjo Serif',
    stack: "'AppleMyungjo', 'Batang', Georgia, 'Times New Roman', serif",
  },
  {
    id: 'georgia-serif',
    labelKo: '에디토리얼 세리프 (Georgia)',
    labelEn: 'Georgia Serif',
    stack: "Georgia, 'Times New Roman', 'Batang', serif",
  },
  {
    id: 'palatino-serif',
    labelKo: '클래식 세리프 (Palatino)',
    labelEn: 'Palatino Serif',
    stack: "'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif",
  },
  {
    id: 'gungsuh',
    labelKo: '궁서 / 붓글씨',
    labelEn: 'Brush / Gungsuh',
    stack: "'Gungsuh', 'GungSeo', 'Brush Script MT', cursive, serif",
  },
  {
    id: 'impact-display',
    labelKo: '임팩트 / 포스터 (Display)',
    labelEn: 'Impact Display',
    stack: "Impact, 'Arial Black', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'geometric-sans',
    labelKo: '모던 기하학 (Trebuchet)',
    labelEn: 'Modern Geometric',
    stack: "'Trebuchet MS', 'Avenir Next', 'Century Gothic', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'mono-code',
    labelKo: '고정폭 / 코드 (Mono)',
    labelEn: 'Monospace',
    stack: "'SFMono-Regular', Menlo, Consolas, 'D2Coding', ui-monospace, monospace",
  },
  {
    id: 'hand-casual',
    labelKo: '손글씨 / 캐주얼',
    labelEn: 'Handwriting',
    stack: "'Comic Sans MS', 'Bradley Hand', 'Segoe Print', cursive",
  },
];

export interface TextStylePreset {
  id: string;
  nameKo: string;
  nameEn: string;
  sampleKo: string;
  sampleEn: string;
  style: Partial<Omit<TextLayerData, 'text' | 'x' | 'y'>>;
}

export const DEFAULT_TEXT_STYLE: Omit<TextLayerData, 'text' | 'x' | 'y'> = {
  fontSize: 52,
  fontFamily: CANVAS_FONTS[0].stack,
  fontWeight: 700,
  italic: false,
  color: '',
  align: 'left',
  letterSpacing: 0,
  lineHeight: 1.25,
  outlineWidth: 0,
  outlineColor: '#ffffff',
  vertical: false,
  rotation: 0,
  underline: false,
  strikethrough: false,
  bgColor: '',
  bgPadding: 12,
  bgRadius: 6,
  shadowEnabled: false,
  shadowColor: 'rgba(0,0,0,0.45)',
  shadowBlur: 10,
  shadowOffsetX: 0,
  shadowOffsetY: 4,
  opacity: 1,
};

export const TEXT_STYLE_PRESETS: TextStylePreset[] = [
  {
    id: 'title',
    nameKo: '제목',
    nameEn: 'Title',
    sampleKo: '큰 제목 텍스트',
    sampleEn: 'Headline',
    style: {
      fontSize: 72,
      fontFamily: CANVAS_FONTS[0].stack,
      fontWeight: 800,
      letterSpacing: -1,
      lineHeight: 1.15,
    },
  },
  {
    id: 'subtitle',
    nameKo: '소제목',
    nameEn: 'Subtitle',
    sampleKo: '서브 타이틀',
    sampleEn: 'Subheading',
    style: {
      fontSize: 40,
      fontFamily: CANVAS_FONTS[0].stack,
      fontWeight: 600,
      letterSpacing: 0,
      lineHeight: 1.3,
    },
  },
  {
    id: 'body',
    nameKo: '본문',
    nameEn: 'Body',
    sampleKo: '깔끔한 본문 문장입니다.',
    sampleEn: 'Clean body text.',
    style: {
      fontSize: 26,
      fontFamily: CANVAS_FONTS[2].stack,
      fontWeight: 400,
      letterSpacing: 0,
      lineHeight: 1.6,
    },
  },
  {
    id: 'webtoon',
    nameKo: '웹툰 대사',
    nameEn: 'Webtoon',
    sampleKo: '잠깐만!\n기다려!',
    sampleEn: 'Wait up!',
    style: {
      fontSize: 30,
      fontFamily: CANVAS_FONTS[0].stack,
      fontWeight: 700,
      align: 'center',
      lineHeight: 1.35,
      outlineWidth: 3,
      outlineColor: '#ffffff',
    },
  },
  {
    id: 'sfx',
    nameKo: '만화 효과음',
    nameEn: 'Manga SFX',
    sampleKo: '콰앙!',
    sampleEn: 'BOOM!',
    style: {
      fontSize: 84,
      fontFamily: CANVAS_FONTS[8].stack,
      fontWeight: 900,
      italic: true,
      letterSpacing: 4,
      outlineWidth: 6,
      outlineColor: '#ffffff',
      shadowEnabled: true,
      shadowColor: 'rgba(0,0,0,0.45)',
      shadowBlur: 8,
      shadowOffsetX: 2,
      shadowOffsetY: 4,
      rotation: -8,
    },
  },
  {
    id: 'caption',
    nameKo: '자막 외곽선',
    nameEn: 'Caption',
    sampleKo: '자막 스타일 텍스트',
    sampleEn: 'Subtitle Caption',
    style: {
      fontSize: 44,
      fontFamily: CANVAS_FONTS[0].stack,
      fontWeight: 800,
      color: '#ffffff',
      align: 'center',
      outlineWidth: 5,
      outlineColor: '#111317',
      shadowEnabled: true,
      shadowColor: 'rgba(0,0,0,0.55)',
      shadowBlur: 6,
      shadowOffsetX: 0,
      shadowOffsetY: 2,
    },
  },
  {
    id: 'vertical',
    nameKo: '세로 쓰기',
    nameEn: 'Vertical',
    sampleKo: '세로로 쓰는 대사',
    sampleEn: 'VERTICAL',
    style: {
      fontSize: 34,
      fontFamily: CANVAS_FONTS[4].stack,
      fontWeight: 700,
      vertical: true,
      lineHeight: 1.3,
    },
  },
  {
    id: 'badge',
    nameKo: '배지 / 라벨',
    nameEn: 'Badge',
    sampleKo: 'NEW LABEL',
    sampleEn: 'NEW LABEL',
    style: {
      fontSize: 28,
      fontFamily: CANVAS_FONTS[0].stack,
      fontWeight: 700,
      color: '#ffffff',
      bgColor: '#1a1f29',
      bgPadding: 14,
      bgRadius: 6,
      align: 'center',
    },
  },
  {
    id: 'editorial',
    nameKo: '매거진 명조',
    nameEn: 'Editorial',
    sampleKo: 'Editorial Issue',
    sampleEn: 'Editorial Issue',
    style: {
      fontSize: 64,
      fontFamily: CANVAS_FONTS[5].stack,
      fontWeight: 700,
      italic: true,
      letterSpacing: 2,
      lineHeight: 1.2,
    },
  },
  {
    id: 'poster',
    nameKo: '포스터 타이틀',
    nameEn: 'Poster',
    sampleKo: 'POSTER 2026',
    sampleEn: 'POSTER 2026',
    style: {
      fontSize: 78,
      fontFamily: CANVAS_FONTS[0].stack,
      fontWeight: 900,
      letterSpacing: -2,
      lineHeight: 1.05,
      shadowEnabled: true,
      shadowColor: 'rgba(0,0,0,0.35)',
      shadowBlur: 14,
      shadowOffsetX: 0,
      shadowOffsetY: 6,
    },
  },
];

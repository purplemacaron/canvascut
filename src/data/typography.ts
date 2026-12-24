import { uid, type TextLayerData } from '../types/document';

export interface CanvasFontOption {
  id: string;
  labelKo: string;
  labelEn: string;
  stack: string;
}

export const CANVAS_FONTS: CanvasFontOption[] = [
  {
    id: 'pretendard',
    labelKo: 'Pretendard',
    labelEn: 'Pretendard',
    stack: "'Pretendard Variable', 'Pretendard', sans-serif",
  },
  {
    id: 'gowun-dodum',
    labelKo: '고운돋움 (Gowun Dodum)',
    labelEn: 'Gowun Dodum',
    stack: "'Gowun Dodum', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'gowun-batang',
    labelKo: '고운바탕 (Gowun Batang)',
    labelEn: 'Gowun Batang',
    stack: "'Gowun Batang', Georgia, serif",
  },
  {
    id: 'song-myung',
    labelKo: '송명 (Song Myung)',
    labelEn: 'Song Myung',
    stack: "'Song Myung', 'Gowun Batang', serif",
  },
  {
    id: 'jua',
    labelKo: '배민 주아 (Jua)',
    labelEn: 'Jua',
    stack: "'Jua', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'do-hyeon',
    labelKo: '배민 도현 (Do Hyeon)',
    labelEn: 'Do Hyeon',
    stack: "'Do Hyeon', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'black-han-sans',
    labelKo: 'Black Han Sans',
    labelEn: 'Black Han Sans',
    stack: "'Black Han Sans', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'nanum-pen',
    labelKo: '나눔손글씨 펜 (Nanum Pen)',
    labelEn: 'Nanum Pen Script',
    stack: "'Nanum Pen Script', cursive",
  },
  {
    id: 'nanum-brush',
    labelKo: '나눔손글씨 붓 (Nanum Brush)',
    labelEn: 'Nanum Brush Script',
    stack: "'Nanum Brush Script', cursive",
  },
  {
    id: 'poor-story',
    labelKo: 'Poor Story',
    labelEn: 'Poor Story',
    stack: "'Poor Story', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'playfair',
    labelKo: 'Playfair Display',
    labelEn: 'Playfair Display',
    stack: "'Playfair Display', Georgia, serif",
  },
  {
    id: 'jetbrains-mono',
    labelKo: 'JetBrains Mono',
    labelEn: 'JetBrains Mono',
    stack: "'JetBrains Mono', ui-monospace, monospace",
  },
  {
    id: 'apple-sd',
    labelKo: 'Apple SD Gothic Neo',
    labelEn: 'Apple SD Gothic Neo',
    stack: "'Apple SD Gothic Neo', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'malgun',
    labelKo: '맑은 고딕 (Malgun Gothic)',
    labelEn: 'Malgun Gothic',
    stack: "'Malgun Gothic', 'Pretendard Variable', sans-serif",
  },
  {
    id: 'georgia',
    labelKo: 'Georgia',
    labelEn: 'Georgia',
    stack: "Georgia, 'Times New Roman', serif",
  },
  {
    id: 'impact',
    labelKo: 'Impact',
    labelEn: 'Impact',
    stack: "Impact, 'Arial Black', sans-serif",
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

const fontStack = (id: string) => CANVAS_FONTS.find((f) => f.id === id)?.stack ?? CANVAS_FONTS[0].stack;

export const TEXT_STYLE_PRESETS: TextStylePreset[] = [
  {
    id: 'title',
    nameKo: '제목 (도현)',
    nameEn: 'Title (Do Hyeon)',
    sampleKo: '큰 제목 텍스트',
    sampleEn: 'Headline',
    style: {
      fontSize: 72,
      fontFamily: fontStack('do-hyeon'),
      fontWeight: 400,
      letterSpacing: -1,
      lineHeight: 1.15,
    },
  },
  {
    id: 'subtitle',
    nameKo: '소제목 (Pretendard)',
    nameEn: 'Subtitle',
    sampleKo: '서브 타이틀',
    sampleEn: 'Subheading',
    style: {
      fontSize: 40,
      fontFamily: fontStack('pretendard'),
      fontWeight: 600,
      letterSpacing: 0,
      lineHeight: 1.3,
    },
  },
  {
    id: 'body',
    nameKo: '본문 (고운돋움)',
    nameEn: 'Body (Gowun)',
    sampleKo: '깔끔한 본문 문장입니다.',
    sampleEn: 'Clean body text.',
    style: {
      fontSize: 26,
      fontFamily: fontStack('gowun-dodum'),
      fontWeight: 400,
      letterSpacing: 0,
      lineHeight: 1.6,
    },
  },
  {
    id: 'webtoon',
    nameKo: '웹툰 대사 (주아)',
    nameEn: 'Webtoon (Jua)',
    sampleKo: '잠깐만!\n기다려!',
    sampleEn: 'Wait up!',
    style: {
      fontSize: 32,
      fontFamily: fontStack('jua'),
      fontWeight: 400,
      align: 'center',
      lineHeight: 1.35,
      outlineWidth: 3,
      outlineColor: '#ffffff',
    },
  },
  {
    id: 'sfx',
    nameKo: '효과음 (Black Han)',
    nameEn: 'SFX (Black Han)',
    sampleKo: '콰앙!',
    sampleEn: 'BOOM!',
    style: {
      fontSize: 84,
      fontFamily: fontStack('black-han-sans'),
      fontWeight: 400,
      italic: true,
      letterSpacing: 3,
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
      fontFamily: fontStack('do-hyeon'),
      fontWeight: 400,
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
    nameKo: '세로 쓰기 (송명)',
    nameEn: 'Vertical (Song Myung)',
    sampleKo: '세로로 쓰는 대사',
    sampleEn: 'VERTICAL',
    style: {
      fontSize: 34,
      fontFamily: fontStack('song-myung'),
      fontWeight: 400,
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
      fontFamily: fontStack('pretendard'),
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
    nameKo: '매거진 (Playfair)',
    nameEn: 'Editorial (Playfair)',
    sampleKo: 'Editorial Issue',
    sampleEn: 'Editorial Issue',
    style: {
      fontSize: 64,
      fontFamily: fontStack('playfair'),
      fontWeight: 700,
      italic: true,
      letterSpacing: 1,
      lineHeight: 1.2,
    },
  },
  {
    id: 'poster',
    nameKo: '포스터 (Black Han)',
    nameEn: 'Poster',
    sampleKo: 'POSTER 2026',
    sampleEn: 'POSTER 2026',
    style: {
      fontSize: 78,
      fontFamily: fontStack('black-han-sans'),
      fontWeight: 400,
      letterSpacing: -1,
      lineHeight: 1.05,
      shadowEnabled: true,
      shadowColor: 'rgba(0,0,0,0.35)',
      shadowBlur: 14,
      shadowOffsetX: 0,
      shadowOffsetY: 6,
    },
  },
  {
    id: 'handwriting',
    nameKo: '손글씨 (나눔펜)',
    nameEn: 'Handwriting (Nanum Pen)',
    sampleKo: '오늘의 작은 기록',
    sampleEn: 'Handwritten note',
    style: {
      fontSize: 48,
      fontFamily: fontStack('nanum-pen'),
      fontWeight: 400,
      lineHeight: 1.25,
    },
  },
  {
    id: 'code',
    nameKo: '코드 (JetBrains)',
    nameEn: 'Code (JetBrains)',
    sampleKo: 'const cut = true;',
    sampleEn: 'const cut = true;',
    style: {
      fontSize: 28,
      fontFamily: fontStack('jetbrains-mono'),
      fontWeight: 400,
      color: '#e5e9f0',
      bgColor: '#14171c',
      bgPadding: 14,
      bgRadius: 6,
      lineHeight: 1.4,
    },
  },
];

export async function loadLocalFontFile(file: File): Promise<CanvasFontOption> {
  const buf = await file.arrayBuffer();
  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Custom Font';
  const safeFamily = baseName.replace(/['"]/g, '');
  const face = new FontFace(safeFamily, buf);
  await face.load();
  document.fonts.add(face);
  return {
    id: uid('font'),
    labelKo: safeFamily,
    labelEn: safeFamily,
    stack: `'${safeFamily}', 'Pretendard Variable', sans-serif`,
  };
}

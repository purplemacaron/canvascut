export interface CanvasPreset {
  id: string;
  nameKo: string;
  nameEn: string;
  width: number;
  height: number;
  dpi: number;
  category: 'illustration' | 'comic' | 'design' | 'animation';
  backgroundColor: string;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  {
    id: 'illustration-hd',
    nameKo: '일러스트 FHD',
    nameEn: 'Illustration 4:3',
    width: 1600,
    height: 1200,
    dpi: 300,
    category: 'illustration',
    backgroundColor: '#ffffff',
  },
  {
    id: 'square-social',
    nameKo: '정사각형 SNS',
    nameEn: 'Square 1:1',
    width: 1440,
    height: 1440,
    dpi: 300,
    category: 'illustration',
    backgroundColor: '#ffffff',
  },
  {
    id: 'webtoon-strip',
    nameKo: '웹툰 세로컷',
    nameEn: 'Webtoon Strip',
    width: 800,
    height: 2400,
    dpi: 300,
    category: 'comic',
    backgroundColor: '#ffffff',
  },
  {
    id: 'manga-b4',
    nameKo: '만화 원고 (B4)',
    nameEn: 'Manga Page B4',
    width: 1400,
    height: 2000,
    dpi: 350,
    category: 'comic',
    backgroundColor: '#ffffff',
  },
  {
    id: 'ui-desktop',
    nameKo: 'UI 데스크톱',
    nameEn: 'UI Desktop',
    width: 1440,
    height: 900,
    dpi: 144,
    category: 'design',
    backgroundColor: '#f5f7fa',
  },
  {
    id: 'ui-mobile',
    nameKo: 'UI 모바일',
    nameEn: 'UI Mobile',
    width: 390,
    height: 844,
    dpi: 144,
    category: 'design',
    backgroundColor: '#ffffff',
  },
  {
    id: 'animation-hd',
    nameKo: '2D 애니메이션',
    nameEn: 'Animation HD',
    width: 1280,
    height: 720,
    dpi: 144,
    category: 'animation',
    backgroundColor: '#f7f7f5',
  },
];

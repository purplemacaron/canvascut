import type { GradientStop } from '../types/document';

export interface PaletteCollection {
  id: string;
  nameKo: string;
  nameEn: string;
  colors: string[];
}

export const DEFAULT_PALETTES: PaletteCollection[] = [
  {
    id: 'studio',
    nameKo: '스튜디오 기본',
    nameEn: 'Studio Core',
    colors: [
      '#111317', '#2c313a', '#646d7a', '#a8b0bc', '#f4f6f9', '#ffffff',
      '#e53935', '#f57c00', '#fbc02d', '#2e7d32', '#0288d1', '#2f80ed',
      '#0097a7', '#d81b60', '#8d6e63', '#3949ab',
    ],
  },
  {
    id: 'skin-tones',
    nameKo: '인물 피부톤',
    nameEn: 'Skin Tones',
    colors: [
      '#fff1e6', '#fce0cb', '#f7cbb0', '#eab08e', '#d6916d', '#bc7452',
      '#9c593c', '#7a422b', '#5a2f1e', '#3e2015', '#f4a29e', '#d9767a',
    ],
  },
  {
    id: 'sunset-cinema',
    nameKo: '노을 시네마',
    nameEn: 'Sunset Cinema',
    colors: [
      '#151c2c', '#24344d', '#3e5c76', '#748cab', '#f0ebd8', '#f9c74f',
      '#f8961e', '#f3722c', '#e63946', '#9b2226', '#2a9d8f', '#264653',
    ],
  },
  {
    id: 'manga-ink',
    nameKo: '만화 먹·톤',
    nameEn: 'Manga Ink',
    colors: [
      '#000000', '#18181b', '#323236', '#52525b', '#71717a', '#a1a1aa',
      '#d4d4d8', '#f4f4f5', '#ffffff', '#e63946', '#0077b6', '#ffbe0b',
    ],
  },
];

export const GRADIENT_MAP_PRESETS: { id: string; nameKo: string; nameEn: string; stops: GradientStop[] }[] = [
  {
    id: 'cyber-sun',
    nameKo: '시네마 노을',
    nameEn: 'Cinema Sunset',
    stops: [
      { offset: 0, color: '#0f172a' },
      { offset: 0.45, color: '#1d4ed8' },
      { offset: 0.78, color: '#f97316' },
      { offset: 1, color: '#fef08a' },
    ],
  },
  {
    id: 'sepia-noir',
    nameKo: '세피아 느와르',
    nameEn: 'Sepia Noir',
    stops: [
      { offset: 0, color: '#1c120c' },
      { offset: 0.5, color: '#8f5d38' },
      { offset: 1, color: '#f5e6d3' },
    ],
  },
  {
    id: 'mint-ink',
    nameKo: '에메랄드 잉크',
    nameEn: 'Emerald Ink',
    stops: [
      { offset: 0, color: '#041f1e' },
      { offset: 0.55, color: '#0d9488' },
      { offset: 1, color: '#e6fffa' },
    ],
  },
  {
    id: 'mono-paper',
    nameKo: '흑백 판화',
    nameEn: 'Mono Print',
    stops: [
      { offset: 0, color: '#0b0d10' },
      { offset: 0.5, color: '#6b7280' },
      { offset: 1, color: '#f9fafb' },
    ],
  },
];

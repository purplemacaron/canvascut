export type ToolId =
  | 'brush'
  | 'eraser'
  | 'smudge'
  | 'fill'
  | 'gradient'
  | 'eyedropper'
  | 'liquify'
  | 'select-rect'
  | 'select-ellipse'
  | 'lasso'
  | 'magic-wand'
  | 'transform'
  | 'vector-select'
  | 'node-edit'
  | 'pen'
  | 'shape'
  | 'frame'
  | 'text'
  | 'panel-knife'
  | 'bubble'
  | 'hand'
  | 'zoom'
  | 'rotate';

export type BrushCategory = 'all' | 'ink' | 'pencil' | 'paint' | 'airbrush' | 'special' | 'eraser';

export type BrushTextureKind = 'none' | 'paper' | 'charcoal' | 'chalk' | 'speckle' | 'pixel';

export type AntiAliasLevel = 'none' | 'weak' | 'medium' | 'strong';
export type GradientKind = 'linear' | 'radial';
export type GradientColorMode = 'fg-bg' | 'fg-transparent';
export type CanvasSmoothingMode = 'auto' | 'smooth' | 'crisp';
export type MobileSheetId = null | 'tools' | 'color' | 'brush' | 'layers' | 'properties' | 'navigator' | 'menu';
export type FillSampleMode = 'all' | 'reference' | 'current';

export interface BrushSettings {
  size: number; // px (1..400)
  opacity: number; // 0..1
  flow: number; // 0..1
  hardness: number; // 0..1
  spacing: number; // 0.03..1.5
  pressureSize: boolean;
  pressureOpacity: boolean;
  stabilization: number; // 0..10
  taper: number; // 0..1
  scatter: number; // 0..1
  angle: number; // degrees
  aspectRatio: number; // 0.1..1 (1 = circle, <1 = flat/calligraphy)
  wetness: number; // 0..1 color pickup/smear
  mix: number; // 0..1
  texture: BrushTextureKind;
  pixelMode: boolean;
  antiAliasing: AntiAliasLevel;
  blendOp: 'normal' | 'erase' | 'smudge';
}

export interface BrushPreset {
  id: string;
  nameKo: string;
  nameEn: string;
  category: Exclude<BrushCategory, 'all'>;
  settings: BrushSettings;
}

export type LiquifyMode = 'push' | 'bloat' | 'pinch' | 'twirl-cw' | 'twirl-ccw' | 'reconstruct';

export type ShapeCreationKind = 'rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'arrow';

export interface ViewportState {
  panX: number;
  panY: number;
  zoom: number;
  rotation: number; // degrees
  flipH: boolean;
  flipV: boolean;
}

export type UIMode = 'simple' | 'studio';
export type StudioPreset = 'illustration' | 'design' | 'comic' | 'animation';
export type ThemeMode = 'dark' | 'light';
export type Lang = 'ko' | 'en';
export type RightPanelTab = 'color' | 'brush' | 'layers' | 'properties' | 'navigator';
export type ActiveModal = null | 'filter' | 'export' | 'gallery' | 'shortcuts' | 'resize' | 'download' | 'assets';

export type ViewMode = 'home' | 'studio';
export type ShapeFillMode = 'fill' | 'stroke' | 'both';
export type StrokeDashKind = 'solid' | 'dashed' | 'dotted';
export type StrokeCapKind = 'round' | 'butt' | 'square';

export interface SmartGuide {
  axis: 'x' | 'y';
  position: number;
  start: number;
  end: number;
}

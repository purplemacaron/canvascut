export type Point = {
  x: number;
  y: number;
};

export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'
  | 'lighter'
  | 'linear-burn'
  | 'linear-light'
  | 'pin-light'
  | 'subtract'
  | 'divide';

export const NATIVE_BLEND_MODES = new Set<BlendMode>([
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
  'lighter',
]);

export const BLEND_MODES: { id: BlendMode; group: string }[] = [
  { id: 'source-over', group: 'normal' },
  { id: 'darken', group: 'darken' },
  { id: 'multiply', group: 'darken' },
  { id: 'color-burn', group: 'darken' },
  { id: 'linear-burn', group: 'darken' },
  { id: 'lighten', group: 'lighten' },
  { id: 'screen', group: 'lighten' },
  { id: 'color-dodge', group: 'lighten' },
  { id: 'lighter', group: 'lighten' },
  { id: 'overlay', group: 'contrast' },
  { id: 'soft-light', group: 'contrast' },
  { id: 'hard-light', group: 'contrast' },
  { id: 'linear-light', group: 'contrast' },
  { id: 'pin-light', group: 'contrast' },
  { id: 'difference', group: 'invert' },
  { id: 'exclusion', group: 'invert' },
  { id: 'subtract', group: 'invert' },
  { id: 'divide', group: 'invert' },
  { id: 'hue', group: 'component' },
  { id: 'saturation', group: 'component' },
  { id: 'color', group: 'component' },
  { id: 'luminosity', group: 'component' },
];

export type LayerType =
  | 'raster'
  | 'vector'
  | 'text'
  | 'comic-panel'
  | 'comic-bubble'
  | 'speedline'
  | 'adjustment'
  | 'folder';

export type ScreentonePattern = 'dot' | 'line' | 'cross' | 'noise';

export interface ScreentoneEffect {
  enabled: boolean;
  pattern: ScreentonePattern;
  frequency: number; // lines per inch-ish density (10..80)
  angle: number; // degrees
  contrast: number; // 0..2
  color: string;
}

export interface BorderEffect {
  enabled: boolean;
  width: number;
  color: string;
}

export interface DropShadowEffect {
  enabled: boolean;
  offsetX: number;
  offsetY: number;
  blur: number;
  color: string;
  opacity: number;
}

export interface OuterGlowEffect {
  enabled: boolean;
  blur: number;
  color: string;
  opacity: number;
}

export interface LayerEffects {
  border: BorderEffect;
  dropShadow: DropShadowEffect;
  outerGlow: OuterGlowEffect;
  screentone: ScreentoneEffect;
}

export const defaultLayerEffects = (): LayerEffects => ({
  border: { enabled: false, width: 3, color: '#ffffff' },
  dropShadow: { enabled: false, offsetX: 6, offsetY: 8, blur: 14, color: '#000000', opacity: 0.45 },
  outerGlow: { enabled: false, blur: 16, color: '#2f80ed', opacity: 0.7 },
  screentone: { enabled: false, pattern: 'dot', frequency: 28, angle: 45, contrast: 1.0, color: '#111317' },
});

export interface GradientStop {
  offset: number;
  color: string;
}

export interface FillStyle {
  type: 'none' | 'solid' | 'linear-gradient' | 'radial-gradient';
  color: string;
  stops?: GradientStop[];
  angle?: number; // degrees for linear gradient
}

export interface BezierNode {
  x: number;
  y: number;
  cp1x?: number; // incoming handle
  cp1y?: number;
  cp2x?: number; // outgoing handle
  cp2y?: number;
  type?: 'corner' | 'smooth';
}

export type VectorShapeKind =
  | 'path'
  | 'rect'
  | 'ellipse'
  | 'polygon'
  | 'star'
  | 'line'
  | 'arrow'
  | 'frame';

export interface VectorObject {
  id: string;
  name: string;
  kind: VectorShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  blendMode: BlendMode;
  fill: FillStyle;
  stroke: string;
  strokeWidth: number;
  strokeDash: number[];
  strokeCap?: 'butt' | 'round' | 'square';
  visible: boolean;
  locked?: boolean;
  // Shape specifics
  cornerRadius?: number;
  sides?: number;
  points?: number; // star points
  innerRatio?: number; // star inner ratio 0..1
  nodes?: BezierNode[];
  closed?: boolean;
  // Frame specifics
  clipContent?: boolean;
  showGrid?: boolean;
  gridColumns?: number;
  gridGap?: number;
  // Line / arrow points relative to x,y
  x2?: number;
  y2?: number;
}

export interface TextLayerData {
  text: string;
  x: number;
  y: number;
  width?: number;
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  italic: boolean;
  color: string;
  align: 'left' | 'center' | 'right';
  letterSpacing: number;
  lineHeight: number;
  outlineWidth: number;
  outlineColor: string;
  vertical: boolean;
  rotation: number;
  underline?: boolean;
  strikethrough?: boolean;
  bgColor?: string;
  bgPadding?: number;
  bgRadius?: number;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  opacity?: number;
}

export interface ComicPanel {
  id: string;
  points: Point[];
  borderWidth: number;
  borderColor: string;
  fillColor: string;
  gutterWidth: number;
}

export type BubbleStyle = 'oval' | 'round-rect' | 'shout' | 'cloud' | 'flash' | 'narration';

export interface SpeechBubble {
  id: string;
  style: BubbleStyle;
  x: number; // center x
  y: number; // center y
  width: number;
  height: number;
  tailX: number;
  tailY: number;
  hasTail: boolean;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  text: string;
  fontSize: number;
  fontFamily: string;
  textColor: string;
  vertical: boolean;
}

export interface SpeedlineData {
  kind: 'focus' | 'parallel';
  centerX: number;
  centerY: number;
  innerRadius: number;
  outerRadius: number;
  angle: number; // degrees for parallel
  density: number; // 20..220
  lineWidth: number;
  taper: number; // 0..1
  jitter: number; // 0..1
  color: string;
  seed: number;
}

export type AdjustmentKind =
  | 'curves'
  | 'hsl'
  | 'levels'
  | 'brightness-contrast'
  | 'color-balance'
  | 'gradient-map'
  | 'posterize'
  | 'invert';

export interface CurvePoints {
  master: Point[];
  r: Point[];
  g: Point[];
  b: Point[];
}

export interface AdjustmentData {
  kind: AdjustmentKind;
  curves?: CurvePoints;
  hsl?: { hue: number; saturation: number; lightness: number };
  levels?: { black: number; gamma: number; white: number; outBlack: number; outWhite: number };
  brightnessContrast?: { brightness: number; contrast: number };
  colorBalance?: {
    shadows: [number, number, number];
    midtones: [number, number, number];
    highlights: [number, number, number];
  };
  gradientMap?: { stops: GradientStop[] };
  posterize?: { levels: number };
}

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: BlendMode;
  clippingMask: boolean;
  alphaLock: boolean;
  maskEnabled: boolean;
  parentId: string | null;
  expanded?: boolean;
  effects: LayerEffects;
  isAnimated?: boolean;
  isReference?: boolean;
  // Type-specific payloads
  vectorObjects?: VectorObject[];
  textData?: TextLayerData;
  comicPanels?: ComicPanel[];
  comicBubbles?: SpeechBubble[];
  speedlineData?: SpeedlineData;
  adjustmentData?: AdjustmentData;
}

export function isDrawableLayer(layer?: Layer | null): layer is Layer {
  return Boolean(layer && layer.type !== 'folder' && layer.type !== 'adjustment');
}

export type SymmetryMode = 'none' | 'vertical' | 'horizontal' | 'quadrant' | 'radial' | 'kaleidoscope';

export interface SymmetryRuler {
  mode: SymmetryMode;
  slices: number; // 2..16 for radial/kaleidoscope
  centerX: number;
  centerY: number;
  angle: number; // degrees
  showGuides: boolean;
}

export type PerspectiveMode = 'none' | '1pt' | '2pt' | '3pt';

export interface PerspectiveRuler {
  mode: PerspectiveMode;
  horizonY: number;
  vp1: Point;
  vp2: Point;
  vp3: Point;
  snapEnabled: boolean;
  showGrid: boolean;
  density: number;
}

export interface GridConfig {
  enabled: boolean;
  size: number;
  snapToGrid: boolean;
  opacity: number;
}

export interface CompositionGuides {
  ruleOfThirds: boolean;
  centerCross: boolean;
  safeMargin: boolean;
}

export interface RulerConfig {
  symmetry: SymmetryRuler;
  perspective: PerspectiveRuler;
  grid: GridConfig;
  smartGuides: boolean;
  guides?: CompositionGuides;
}

export interface OnionSkinConfig {
  enabled: boolean;
  prevFrames: number;
  nextFrames: number;
  prevOpacity: number;
  nextOpacity: number;
  prevColor: string;
  nextColor: string;
}

export interface AnimationConfig {
  enabled: boolean;
  fps: number;
  frameCount: number;
  currentFrame: number;
  loop: boolean;
  onionSkin: OnionSkinConfig;
}

export interface CanvasCutDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  dpi: number;
  backgroundColor: string; // hex or 'transparent'
  cmykProof: boolean;
  layers: Layer[];
  rulers: RulerConfig;
  animation: AnimationConfig;
  createdAt: number;
  updatedAt: number;
}

export interface SerializedCanvasCutFile {
  format: 'canvascut';
  version: 1;
  doc: CanvasCutDocument;
  rasterData: Record<string, string>; // key -> PNG dataURL (layerId, layerId:frame, mask:layerId)
  thumbnail?: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  layerCount: number;
  updatedAt: number;
  thumbnail?: string;
  pinned?: boolean;
  backgroundColor?: string;
}

export function createDefaultRulers(width: number, height: number): RulerConfig {
  return {
    symmetry: {
      mode: 'none',
      slices: 6,
      centerX: width / 2,
      centerY: height / 2,
      angle: 0,
      showGuides: true,
    },
    perspective: {
      mode: 'none',
      horizonY: height * 0.45,
      vp1: { x: width * 0.15, y: height * 0.45 },
      vp2: { x: width * 0.85, y: height * 0.45 },
      vp3: { x: width * 0.5, y: height * 1.15 },
      snapEnabled: true,
      showGrid: true,
      density: 12,
    },
    grid: {
      enabled: false,
      size: 64,
      snapToGrid: false,
      opacity: 0.18,
    },
    smartGuides: true,
    guides: {
      ruleOfThirds: false,
      centerCross: false,
      safeMargin: false,
    },
  };
}

export function createDefaultAnimation(): AnimationConfig {
  return {
    enabled: false,
    fps: 12,
    frameCount: 6,
    currentFrame: 0,
    loop: true,
    onionSkin: {
      enabled: true,
      prevFrames: 2,
      nextFrames: 1,
      prevOpacity: 0.32,
      nextOpacity: 0.24,
      prevColor: '#ef4444',
      nextColor: '#3b82f6',
    },
  };
}

export function createLayer(
  type: LayerType,
  name: string,
  overrides: Partial<Layer> = {}
): Layer {
  return {
    id: `lyr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    type,
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'source-over',
    clippingMask: false,
    alphaLock: false,
    maskEnabled: false,
    parentId: null,
    expanded: true,
    effects: defaultLayerEffects(),
    ...overrides,
  };
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

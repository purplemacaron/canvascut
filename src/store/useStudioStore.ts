import { create } from 'zustand';
import { BRUSH_PRESETS, getBrushPreset } from '../data/brushPresets';
import { DEFAULT_PALETTES, type PaletteCollection } from '../data/colorPalettes';
import { buildShowcaseDocument } from '../data/showcaseTemplate';
import {
  CLIP_STUDIO_SHORTCUTS,
  DEFAULT_SHORTCUTS,
  PHOTOSHOP_SHORTCUTS,
  SHORTCUT_ACTIONS,
  type ShortcutActionId,
  type ShortcutMap,
} from '../data/shortcuts';
import { BrushEngine } from '../engine/BrushEngine';
import { BufferManager } from '../engine/BufferManager';
import { createComicLayoutPreset, splitComicPanel } from '../engine/ComicEngine';
import { Compositor } from '../engine/Compositor';
import { cloneBufferMap, HistoryManager, TimelapseRecorder } from '../engine/HistoryManager';
import { LiquifyEngine } from '../engine/LiquifyEngine';
import { hexToRgb } from '../engine/math';
import { SelectionEngine } from '../engine/SelectionEngine';
import {
  getAnchorOffset,
  getComicPanelBounds,
  getRasterContentBounds,
  moveComicPanel,
  resizeImageCanvas,
  type Anchor9,
} from '../engine/TransformEngine';
import { DEFAULT_TEXT_STYLE, loadLocalFontFile, TEXT_STYLE_PRESETS, type CanvasFontOption } from '../data/typography';
import { PREBUILT_BGS } from '../data/prebuiltAssets';
import { STUDIO_TEMPLATES } from '../data/templates';
import {
  alignObjects,
  autoLayoutObjects,
  computePathBounds,
  convertShapeToPathNodes,
  distributeObjects,
  moveVectorObject,
  performBooleanOp,
} from '../engine/VectorEngine';
import { importPSD, parseProjectFile, serializeDocument } from '../storage/exporters';
import { classifyUploadedFile, decodeImageFile } from '../utils/fileDecode';
import { loadProjectFromDB, loadSetting, saveProjectToDB, saveSetting } from '../storage/projectDB';
import {
  createDefaultAnimation,
  createDefaultRulers,
  createLayer,
  isDrawableLayer,
  uid,
  type AdjustmentData,
  type BlendMode,
  type BubbleStyle,
  type CanvasCutDocument,
  type ComicPanel,
  type Layer,
  type LayerType,
  type SerializedCanvasCutFile,
  type SpeechBubble,
  type TextLayerData,
  type VectorObject,
} from '../types/document';
import type {
  ActiveModal,
  BrushSettings,
  CanvasSmoothingMode,
  FillSampleMode,
  GradientColorMode,
  GradientKind,
  Lang,
  LiquifyMode,
  MobileSheetId,
  RightPanelTab,
  ShapeCreationKind,
  ShapeFillMode,
  SmartGuide,
  StrokeCapKind,
  StrokeDashKind,
  StudioPreset,
  ThemeMode,
  ToolId,
  UIMode,
  ViewMode,
  ViewportState,
} from '../types/tools';

// Singleton headless engine instances so canvas rendering never blocks React state
export interface StudioClipboard {
  kind: 'raster' | 'vector';
  canvas?: HTMLCanvasElement;
  x?: number;
  y?: number;
  vectorObj?: VectorObject;
}

export const engine = {
  buffers: new BufferManager(),
  compositor: null as unknown as Compositor,
  brush: new BrushEngine(),
  liquify: new LiquifyEngine(),
  selection: new SelectionEngine(1600, 1200),
  history: new HistoryManager(),
  timelapse: new TimelapseRecorder(),
  clipboard: null as StudioClipboard | null,
  clipboardPreferExternal: false,
};
engine.compositor = new Compositor(engine.buffers);

function nextLayerName(layers: Layer[], lang: Lang = 'ko'): string {
  const used = new Set<number>();
  for (const l of layers) {
    const m = /^(?:레이어|Layer)\s+(\d+)$/.exec(l.name.trim());
    if (m) used.add(Number(m[1]));
  }
  let n = 1;
  while (used.has(n)) n++;
  return lang === 'ko' ? `레이어 ${n}` : `Layer ${n}`;
}

function createBlankDocument(
  name = '무제 작품',
  width = 1600,
  height = 1200,
  dpi = 300,
  backgroundColor = '#ffffff'
): CanvasCutDocument {
  engine.buffers.setDimensions(width, height);
  engine.buffers.clearAll();
  engine.selection.resize(width, height);
  engine.history.clear();
  engine.timelapse.clear();

  const layer1 = createLayer('raster', '레이어 1');
  engine.buffers.getOrCreate(layer1.id, width, height);

  return {
    id: uid('doc'),
    name,
    width,
    height,
    dpi,
    backgroundColor,
    cmykProof: false,
    layers: [layer1],
    rulers: createDefaultRulers(width, height),
    animation: createDefaultAnimation(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export interface StudioState {
  doc: CanvasCutDocument;
  activeLayerId: string;
  editingMaskLayerId: string | null;
  renderVersion: number;
  historyVersion: number;

  // Tool & Brush
  activeTool: ToolId;
  brushPresetId: string;
  brushSettings: BrushSettings;
  liquifyMode: LiquifyMode;
  liquifyStrength: number;
  shapeKind: ShapeCreationKind;
  shapeFillMode: ShapeFillMode;
  shapeStrokeWidth: number;
  shapeStrokeDash: StrokeDashKind;
  shapeCornerRadius: number;
  penFillMode: ShapeFillMode;
  penStrokeWidth: number;
  penStrokeDash: StrokeDashKind;
  penStrokeCap: StrokeCapKind;
  textDefaults: Omit<TextLayerData, 'text' | 'x' | 'y'>;
  customFonts: CanvasFontOption[];
  tutorialStep: number | null;
  bubbleStyle: BubbleStyle;
  fillTolerance: number;
  fillExpand: number;
  fillSampleAll: boolean;
  fillSampleMode: FillSampleMode;
  fillAntiAlias: boolean;
  fillCloseGap: number;
  selectionAntiAlias: boolean;
  selectionFeather: number;
  gradientKind: GradientKind;
  gradientColorMode: GradientColorMode;
  straightLineBrush: boolean;
  stylusOnly: boolean;
  canvasSmoothing: CanvasSmoothingMode;
  comicGutter: number;

  // Color
  primaryColor: string;
  secondaryColor: string;
  transparentColor: boolean;
  palettes: PaletteCollection[];
  activePaletteId: string;
  recentColors: string[];

  // Vector / Bubble / Comic Panel Selection
  selectedObjectIds: string[];
  selectedNodeIndex: number | null;
  selectedBubbleId: string | null;
  selectedPanelRef: { layerId: string; panelId: string } | null;
  linkComicGutters: boolean;
  resizingCanvasFrame: boolean;
  rasterTransformTrigger: number;
  smartGuides: SmartGuide[];

  // Viewport
  viewport: ViewportState;
  fitTrigger: number;

  // UI Chrome
  viewMode: ViewMode;
  hasOpenedProject: boolean;
  uiMode: UIMode;
  studioPreset: StudioPreset;
  theme: ThemeMode;
  lang: Lang;
  activeRightTab: RightPanelTab;
  showTimeline: boolean;
  showRadialMenu: boolean;
  radialPos: { x: number; y: number };
  showCommandPalette: boolean;
  showReferenceWindow: boolean;
  referenceImageUrl: string | null;
  mobileSheet: MobileSheetId;
  showMobileSliders: boolean;
  toastMessage: { id: number; text: string } | null;
  activeModal: ActiveModal;
  exportTab: 'image' | 'vector' | 'anim' | 'timelapse';
  simplePopover: null | 'color' | 'brush' | 'layers';
  saveStatus: 'saved' | 'saving' | 'dirty';
  isPlayingAnimation: boolean;
  hasDrawn: boolean;
  dismissedQuickStart: boolean;

  // Inline text editing
  editingTextLayerId: string | null;
  editingBubbleRef: { layerId: string; bubbleId: string } | null;

  // Custom Shortcuts
  shortcuts: ShortcutMap;
  isRecordingShortcut: boolean;
  hydrateShortcuts: () => Promise<void>;
  setShortcut: (actionId: ShortcutActionId, combo: string) => { replacedActionId: ShortcutActionId | null };
  resetShortcut: (actionId: ShortcutActionId) => void;
  applyShortcutPreset: (preset: 'default' | 'clipstudio' | 'photoshop') => void;
  importShortcuts: (map: Partial<ShortcutMap>) => void;
  setIsRecordingShortcut: (v: boolean) => void;

  // Core Actions
  bumpRender: () => void;
  setActiveTool: (tool: ToolId) => void;
  selectBrushPreset: (presetId: string) => void;
  updateBrushSettings: (patch: Partial<BrushSettings>) => void;
  toggleUniformBrush: () => void;
  addCustomFontFile: (file: File) => Promise<void>;
  startTutorial: () => void;
  setTutorialStep: (step: number | null) => void;
  setLiquifyMode: (mode: LiquifyMode) => void;
  setLiquifyStrength: (s: number) => void;
  setShapeKind: (kind: ShapeCreationKind) => void;
  setShapeOptions: (patch: Partial<{ shapeFillMode: ShapeFillMode; shapeStrokeWidth: number; shapeStrokeDash: StrokeDashKind; shapeCornerRadius: number }>) => void;
  setPenOptions: (patch: Partial<{ penFillMode: ShapeFillMode; penStrokeWidth: number; penStrokeDash: StrokeDashKind; penStrokeCap: StrokeCapKind }>) => void;
  setTextDefaults: (patch: Partial<Omit<TextLayerData, 'text' | 'x' | 'y'>>) => void;
  applyTextStylePreset: (presetId: string, spawnIfMissing?: boolean) => void;
  setBubbleStyle: (style: BubbleStyle) => void;
  setFillOptions: (patch: Partial<{ fillTolerance: number; fillExpand: number; fillSampleAll: boolean; fillSampleMode: FillSampleMode; fillAntiAlias: boolean; fillCloseGap: number }>) => void;
  setSelectionOptions: (patch: Partial<{ selectionAntiAlias: boolean; selectionFeather: number }>) => void;
  setGradientOptions: (patch: Partial<{ gradientKind: GradientKind; gradientColorMode: GradientColorMode }>) => void;
  setStraightLineBrush: (v: boolean) => void;
  setStylusOnly: (v: boolean) => void;
  setCanvasSmoothing: (m: CanvasSmoothingMode) => void;
  setComicGutter: (gutter: number) => void;
  setLinkComicGutters: (link: boolean) => void;
  setResizingCanvasFrame: (active: boolean) => void;
  triggerRasterTransform: () => void;

  setPrimaryColor: (hex: string) => void;
  setSecondaryColor: (hex: string) => void;
  swapColors: () => void;
  toggleTransparentColor: () => void;
  addSwatchToPalette: (hex: string) => void;
  recordRecentColor: (hex: string) => void;
  setActivePaletteId: (id: string) => void;
  expandSelection: (deltaPx: number) => void;

  setViewport: (patch: Partial<ViewportState>) => void;
  requestFitView: () => void;
  setUIMode: (mode: UIMode) => void;
  applyStudioPreset: (preset: StudioPreset) => void;
  toggleTheme: () => void;
  toggleLang: () => void;
  setActiveRightTab: (tab: RightPanelTab) => void;
  setShowTimeline: (show: boolean) => void;
  openRadialMenu: (x: number, y: number) => void;
  closeRadialMenu: () => void;
  setShowCommandPalette: (show: boolean) => void;
  setShowReferenceWindow: (show: boolean) => void;
  setReferenceImageUrl: (url: string | null) => void;
  setMobileSheet: (sheet: MobileSheetId) => void;
  setShowMobileSliders: (show: boolean) => void;
  showToast: (text: string) => void;
  setActiveModal: (modal: ActiveModal) => void;
  setExportTab: (tab: 'image' | 'vector' | 'anim' | 'timelapse') => void;
  openAnimationExport: () => void;
  setSimplePopover: (pop: null | 'color' | 'brush' | 'layers') => void;
  setHasDrawn: (v: boolean) => void;
  dismissQuickStart: () => void;
  setEditingTextLayer: (id: string | null) => void;
  setEditingBubbleRef: (ref: { layerId: string; bubbleId: string } | null) => void;
  setSmartGuides: (guides: SmartGuide[]) => void;

  // Document & Layer Actions
  renameDocument: (name: string) => void;
  setBackgroundColor: (color: string) => void;
  resizeCanvas: (newWidth: number, newHeight: number, mode: 'scale' | 'crop', anchor?: Anchor9) => void;
  importImageFile: (
    file: File | Blob,
    customName?: string,
    options?: { mode?: 'new-layer' | 'active-layer'; targetLayerId?: string; fit?: 'contain' | 'original' }
  ) => Promise<boolean>;
  importFiles: (
    files: FileList | File[],
    options?: { mode?: 'new-layer' | 'active-layer'; targetLayerId?: string }
  ) => Promise<void>;
  rasterizeLayer: (layerId: string) => void;
  selectLayerAlpha: (layerId: string) => void;
  flipLayer: (layerId: string, axis: 'h' | 'v') => void;
  rotateLayer90: (layerId: string, cw?: boolean) => void;
  strokeActiveSelection: (widthPx?: number) => void;
  applyBackgroundPreset: (presetId: string) => void;
  toggleCMYKProof: () => void;
  updateRulers: (patch: (r: CanvasCutDocument['rulers']) => CanvasCutDocument['rulers']) => void;
  updateDoc: (updater: (doc: CanvasCutDocument) => CanvasCutDocument, pushHistoryLabel?: string) => void;
  pushRasterHistory: (label: string, bufferKey: string, rect: { x: number; y: number; w: number; h: number }, before: ImageData, after: ImageData) => void;
  pushDocHistory: (label: string, layersBefore: Layer[]) => void;
  jumpToHistoryIndex: (targetIdx: number) => void;
  undo: () => void;
  redo: () => void;
  captureTimelapse: (force?: boolean) => void;

  selectLayer: (id: string) => void;
  toggleEditingMask: (id: string) => void;
  addLayer: (type?: LayerType, name?: string, extra?: Partial<Layer>) => Layer;
  deleteLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  mergeLayerDown: (id: string) => void;
  mergeVisibleLayers: () => void;
  moveLayerStep: (id: string, dir: 'up' | 'down') => void;
  copySelection: () => void;
  cutSelection: () => void;
  pasteClipboard: () => void;
  clearActiveLayer: () => void;
  fillActiveSelection: () => void;
  reorderLayer: (fromId: string, toId: string) => void;
  updateLayer: (id: string, patch: Partial<Layer>, historyLabel?: string) => void;
  addAdjustmentLayer: (adj: AdjustmentData, name: string) => void;

  // Vector helpers
  setSelectedObjectIds: (ids: string[]) => void;
  setSelectedNodeIndex: (idx: number | null) => void;
  convertSelectedToPath: () => void;
  addVectorObject: (obj: VectorObject) => void;
  updateVectorObject: (id: string, patch: Partial<VectorObject>, recordHistory?: boolean) => void;
  duplicateVectorObject: (id: string) => VectorObject | null;
  deleteSelectedObjects: () => void;
  alignSelectedObjects: (mode: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom') => void;
  distributeSelectedObjects: (axis: 'x' | 'y') => void;
  autoLayoutSelectedObjects: (dir: 'row' | 'column', gap?: number) => void;
  booleanSelectedObjects: (op: 'union' | 'subtract' | 'intersect' | 'exclude') => void;

  // Comic helpers
  applyComicLayout: (preset: '4koma' | 'manga5' | 'action' | 'webtoon') => void;
  setSelectedBubbleId: (id: string | null) => void;
  updateSpeechBubble: (layerId: string, bubbleId: string, patch: Partial<SpeechBubble>) => void;
  duplicateSpeechBubble: (layerId: string, bubbleId: string) => SpeechBubble | null;
  deleteSpeechBubble: (layerId: string, bubbleId: string) => void;

  setSelectedPanelRef: (ref: { layerId: string; panelId: string } | null) => void;
  addComicPanel: (layerId?: string) => void;
  updateComicPanel: (layerId: string, panelId: string, patch: Partial<ComicPanel>, historyLabel?: string) => void;
  updateComicPanelsBatch: (layerId: string, panels: ComicPanel[], historyLabel?: string) => void;
  duplicateComicPanel: (layerId: string, panelId: string) => ComicPanel | null;
  deleteComicPanel: (layerId: string, panelId: string) => void;
  splitComicPanelById: (layerId: string, panelId: string, dir: 'horizontal' | 'vertical') => void;
  rectifyComicPanel: (layerId: string, panelId: string) => void;
  applyStyleToAllPanels: (layerId: string, patch: Pick<Partial<ComicPanel>, 'borderWidth' | 'borderColor' | 'fillColor'>) => void;

  // Animation helpers
  setCurrentFrame: (frame: number) => void;
  setAnimationFps: (fps: number) => void;
  toggleAnimationPlay: () => void;
  toggleLoop: () => void;
  toggleOnionSkin: () => void;
  updateOnionSkin: (patch: Partial<CanvasCutDocument['animation']['onionSkin']>) => void;
  addAnimationFrame: () => void;
  duplicateAnimationFrame: () => void;
  clearAnimationFrame: () => void;
  moveAnimationFrame: (dir: -1 | 1) => void;
  deleteAnimationFrame: () => void;
  toggleLayerAnimated: (id: string) => void;

  // Project lifecycle
  goHome: () => Promise<void>;
  enterStudio: () => void;
  markCurrentProjectDeleted: (id: string) => void;
  newProject: (
    name: string,
    width: number,
    height: number,
    dpi: number,
    bg: string,
    options?: { animation?: boolean; fps?: number; frameCount?: number }
  ) => void;
  loadShowcase: () => void;
  loadTemplate: (templateId: string) => void;
  loadSerializedProject: (payload: SerializedCanvasCutFile) => Promise<void>;
  loadProjectById: (id: string) => Promise<void>;
  replaceDocument: (doc: CanvasCutDocument) => void;
  persistNow: (notify?: boolean) => Promise<void>;
}

const initialDoc = createBlankDocument('무제 일러스트', 1600, 1200, 300, '#ffffff');
const initialActiveId = initialDoc.layers[initialDoc.layers.length - 1].id;

let toastTimer: number | null = null;
let autosaveTimer: number | null = null;
function scheduleAutosave(getState: () => StudioState): void {
  if (autosaveTimer !== null) window.clearTimeout(autosaveTimer);
  autosaveTimer = window.setTimeout(() => {
    void getState().persistNow();
  }, 1500);
}

export const useStudioStore = create<StudioState>((set, get) => ({
  doc: initialDoc,
  activeLayerId: initialActiveId,
  editingMaskLayerId: null,
  renderVersion: 0,
  historyVersion: 0,

  activeTool: 'brush',
  brushPresetId: 'g-pen',
  brushSettings: { ...getBrushPreset('g-pen').settings },
  liquifyMode: 'push',
  liquifyStrength: 0.45,
  shapeKind: 'rect',
  shapeFillMode: 'fill',
  shapeStrokeWidth: 4,
  shapeStrokeDash: 'solid',
  shapeCornerRadius: 12,
  penFillMode: 'stroke',
  penStrokeWidth: 4,
  penStrokeDash: 'solid',
  penStrokeCap: 'round',
  textDefaults: { ...DEFAULT_TEXT_STYLE },
  customFonts: [],
  tutorialStep: null,
  bubbleStyle: 'oval',
  fillTolerance: 28,
  fillExpand: 1,
  fillSampleAll: true,
  fillSampleMode: 'all',
  fillAntiAlias: true,
  fillCloseGap: 0,
  selectionAntiAlias: true,
  selectionFeather: 0,
  gradientKind: 'linear',
  gradientColorMode: 'fg-bg',
  straightLineBrush: false,
  stylusOnly: false,
  canvasSmoothing: 'auto',
  comicGutter: 20,

  primaryColor: '#1a1f29',
  secondaryColor: '#2f80ed',
  transparentColor: false,
  palettes: DEFAULT_PALETTES,
  activePaletteId: DEFAULT_PALETTES[0].id,
  recentColors: ['#1a1f29', '#ffffff', '#2f80ed', '#d94848', '#e5a93b', '#3a9b6e', '#6c5ce7', '#8b5e3c'],

  selectedObjectIds: [],
  selectedNodeIndex: null,
  selectedBubbleId: null,
  selectedPanelRef: null,
  linkComicGutters: true,
  resizingCanvasFrame: false,
  rasterTransformTrigger: 0,
  smartGuides: [],

  viewport: { panX: 0, panY: 0, zoom: 0.65, rotation: 0, flipH: false, flipV: false },
  fitTrigger: 1,

  viewMode: 'home',
  hasOpenedProject: false,
  uiMode: 'studio',
  studioPreset: 'illustration',
  theme: 'dark',
  lang: 'ko',
  activeRightTab: 'color',
  showTimeline: false,
  showRadialMenu: false,
  radialPos: { x: 400, y: 300 },
  showCommandPalette: false,
  showReferenceWindow: false,
  referenceImageUrl: null,
  mobileSheet: null,
  showMobileSliders: true,
  toastMessage: null,
  activeModal: null,
  exportTab: 'image',
  simplePopover: null,
  saveStatus: 'saved',
  isPlayingAnimation: false,
  hasDrawn: false,
  dismissedQuickStart: false,

  editingTextLayerId: null,
  editingBubbleRef: null,

  shortcuts: { ...DEFAULT_SHORTCUTS },
  isRecordingShortcut: false,

  hydrateShortcuts: async () => {
    try {
      const saved = await loadSetting<Partial<ShortcutMap>>('shortcuts');
      if (saved && typeof saved === 'object') {
        const merged: ShortcutMap = { ...DEFAULT_SHORTCUTS };
        for (const a of SHORTCUT_ACTIONS) {
          if (typeof saved[a.id] === 'string') merged[a.id] = saved[a.id]!;
        }
        set({ shortcuts: merged });
      }
    } catch {
      // ignore read errors on fresh IndexedDB
    }
  },

  setShortcut: (actionId, combo) => {
    const cur = get().shortcuts;
    let replacedActionId: ShortcutActionId | null = null;
    const next: ShortcutMap = { ...cur };
    if (combo) {
      for (const a of SHORTCUT_ACTIONS) {
        if (a.id !== actionId && next[a.id] === combo) {
          next[a.id] = '';
          replacedActionId = a.id;
          break;
        }
      }
    }
    next[actionId] = combo;
    set({ shortcuts: next });
    void saveSetting('shortcuts', next).catch(() => {});
    return { replacedActionId };
  },

  resetShortcut: (actionId) => {
    const def = DEFAULT_SHORTCUTS[actionId];
    get().setShortcut(actionId, def);
  },

  applyShortcutPreset: (preset) => {
    const next =
      preset === 'clipstudio'
        ? { ...CLIP_STUDIO_SHORTCUTS }
        : preset === 'photoshop'
          ? { ...PHOTOSHOP_SHORTCUTS }
          : { ...DEFAULT_SHORTCUTS };
    set({ shortcuts: next });
    void saveSetting('shortcuts', next).catch(() => {});
  },

  importShortcuts: (map) => {
    const next: ShortcutMap = { ...DEFAULT_SHORTCUTS };
    for (const a of SHORTCUT_ACTIONS) {
      if (typeof map[a.id] === 'string') next[a.id] = map[a.id]!;
    }
    set({ shortcuts: next });
    void saveSetting('shortcuts', next).catch(() => {});
  },

  setIsRecordingShortcut: (isRecordingShortcut) => set({ isRecordingShortcut }),

  bumpRender: () => {
    set((s) => ({ renderVersion: s.renderVersion + 1, saveStatus: 'dirty' }));
    scheduleAutosave(get);
  },

  setActiveTool: (tool) => {
    const patch: Partial<StudioState> = {
      activeTool: tool,
      editingTextLayerId: null,
      editingBubbleRef: null,
    };
    if (tool !== 'vector-select') {
      patch.resizingCanvasFrame = false;
    }
    if (tool === 'transform') {
      patch.rasterTransformTrigger = get().rasterTransformTrigger + 1;
    }
    if (tool === 'eraser') {
      const p = getBrushPreset('hard-eraser');
      patch.brushPresetId = p.id;
      patch.brushSettings = { ...p.settings };
    } else if (tool === 'smudge') {
      const p = getBrushPreset('smudge-blend');
      patch.brushPresetId = p.id;
      patch.brushSettings = { ...p.settings };
    } else if (tool === 'brush' && get().brushSettings.blendOp !== 'normal') {
      const p = getBrushPreset('g-pen');
      patch.brushPresetId = p.id;
      patch.brushSettings = { ...p.settings };
    }
    set(patch);
  },

  selectBrushPreset: (presetId) => {
    const p = getBrushPreset(presetId);
    set({
      brushPresetId: p.id,
      brushSettings: { ...p.settings },
      activeTool: p.settings.blendOp === 'erase' ? 'eraser' : p.settings.blendOp === 'smudge' ? 'smudge' : 'brush',
    });
  },

  updateBrushSettings: (patch) =>
    set((s) => ({ brushSettings: { ...s.brushSettings, ...patch } })),

  toggleUniformBrush: () => {
    const { brushSettings, brushPresetId, lang, showToast } = get();
    const isUniform =
      !brushSettings.pressureSize &&
      !brushSettings.pressureOpacity &&
      brushSettings.taper === 0 &&
      brushSettings.scatter === 0 &&
      Math.abs(brushSettings.aspectRatio - 1) < 0.01;
    if (isUniform) {
      const p = getBrushPreset(brushPresetId).settings;
      const presetIsUniform = !p.pressureSize && !p.pressureOpacity && p.taper === 0;
      set({
        brushSettings: {
          ...brushSettings,
          pressureSize: presetIsUniform ? true : p.pressureSize,
          pressureOpacity: presetIsUniform ? false : p.pressureOpacity,
          taper: presetIsUniform ? 0.4 : p.taper,
          scatter: p.scatter,
          aspectRatio: p.aspectRatio,
          angle: p.angle,
        },
      });
      showToast(lang === 'ko' ? '필압 · 테이퍼 켜짐' : 'Pressure & taper ON');
    } else {
      set({
        brushSettings: {
          ...brushSettings,
          pressureSize: false,
          pressureOpacity: false,
          taper: 0,
          scatter: 0,
          aspectRatio: 1,
          angle: 0,
        },
      });
      showToast(lang === 'ko' ? '일정한 굵기(모노라인) 켜짐' : 'Uniform stroke ON');
    }
  },

  addCustomFontFile: async (file) => {
    const { lang, showToast, activeLayerId, doc } = get();
    try {
      const font = await loadLocalFontFile(file);
      const active = doc.layers.find((l) => l.id === activeLayerId);
      set((s) => ({
        customFonts: [...s.customFonts.filter((f) => f.stack !== font.stack), font],
        textDefaults: { ...s.textDefaults, fontFamily: font.stack },
      }));
      if (active?.textData) {
        get().updateLayer(active.id, { textData: { ...active.textData, fontFamily: font.stack } }, '글꼴 변경');
      }
      showToast(lang === 'ko' ? `글꼴 "${font.labelKo}" 추가됨` : `Added font "${font.labelEn}"`);
    } catch {
      showToast(lang === 'ko' ? '글꼴 파일 로드 실패 (.ttf/.otf/.woff2)' : 'Failed to load font file');
    }
  },

  startTutorial: () =>
    set({
      viewMode: 'studio',
      hasOpenedProject: true,
      activeModal: null,
      mobileSheet: null,
      tutorialStep: 0,
    }),

  setTutorialStep: (step) => set({ tutorialStep: step }),

  setLiquifyMode: (liquifyMode) => set({ liquifyMode }),
  setLiquifyStrength: (liquifyStrength) => set({ liquifyStrength }),
  setShapeKind: (shapeKind) => set({ shapeKind }),
  setShapeOptions: (patch) => set(patch),
  setPenOptions: (patch) => set(patch),
  setTextDefaults: (patch) => set((s) => ({ textDefaults: { ...s.textDefaults, ...patch } })),
  applyTextStylePreset: (presetId, spawnIfMissing = false) => {
    const preset = TEXT_STYLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const mergedStyle: Omit<TextLayerData, 'text' | 'x' | 'y'> = {
      ...DEFAULT_TEXT_STYLE,
      ...preset.style,
    };
    const { doc, activeLayerId, lang, primaryColor } = get();
    set({ textDefaults: mergedStyle });
    const active = doc.layers.find((l) => l.id === activeLayerId);
    if (active?.textData) {
      get().updateLayer(
        active.id,
        {
          textData: {
            ...mergedStyle,
            text: active.textData.text,
            x: active.textData.x,
            y: active.textData.y,
            color: preset.style.color || active.textData.color || primaryColor,
          },
        },
        '텍스트 스타일 적용'
      );
      return;
    }
    if (!spawnIfMissing) return;
    const textData: TextLayerData = {
      ...mergedStyle,
      text: lang === 'ko' ? preset.sampleKo : preset.sampleEn,
      x: Math.round(doc.width / 2),
      y: Math.round(doc.height / 2 - mergedStyle.fontSize / 2),
      color: preset.style.color || primaryColor,
    };
    if (isDrawableLayer(active) && !active.locked && !active.textData) {
      get().updateLayer(active.id, { textData }, '텍스트 추가');
      set({ activeTool: 'vector-select', hasDrawn: true, selectedObjectIds: [], selectedBubbleId: null, selectedPanelRef: null });
    } else {
      get().addLayer('raster', undefined, { textData });
      set({ activeTool: 'vector-select', hasDrawn: true, selectedObjectIds: [], selectedBubbleId: null, selectedPanelRef: null });
    }
  },
  setBubbleStyle: (bubbleStyle) => set({ bubbleStyle }),
  setFillOptions: (patch) =>
    set((s) => {
      const nextMode =
        patch.fillSampleMode ??
        (patch.fillSampleAll !== undefined ? (patch.fillSampleAll ? 'all' : 'current') : s.fillSampleMode);
      return {
        ...patch,
        fillSampleMode: nextMode,
        fillSampleAll: nextMode === 'all',
      };
    }),
  setSelectionOptions: (patch) => set(patch),
  setGradientOptions: (patch) => set(patch),
  setStraightLineBrush: (straightLineBrush) => set({ straightLineBrush }),
  setStylusOnly: (stylusOnly) => set({ stylusOnly }),
  setCanvasSmoothing: (canvasSmoothing) => set({ canvasSmoothing }),
  setComicGutter: (comicGutter) => set({ comicGutter }),
  setLinkComicGutters: (linkComicGutters) => set({ linkComicGutters }),
  setResizingCanvasFrame: (resizingCanvasFrame) => set({ resizingCanvasFrame }),
  triggerRasterTransform: () => set((s) => ({ rasterTransformTrigger: s.rasterTransformTrigger + 1 })),

  setPrimaryColor: (hex) => set({ primaryColor: hex, transparentColor: false }),
  setSecondaryColor: (hex) => set({ secondaryColor: hex }),
  swapColors: () =>
    set((s) => ({ primaryColor: s.secondaryColor, secondaryColor: s.primaryColor, transparentColor: false })),
  toggleTransparentColor: () => set((s) => ({ transparentColor: !s.transparentColor })),
  addSwatchToPalette: (hex) =>
    set((s) => ({
      palettes: s.palettes.map((p) =>
        p.id === s.activePaletteId && !p.colors.includes(hex)
          ? { ...p, colors: [...p.colors, hex] }
          : p
      ),
    })),
  recordRecentColor: (hex) => {
    const norm = hex.trim().toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(norm)) return;
    set((s) => {
      const next = [norm, ...s.recentColors.filter((c) => c.toLowerCase() !== norm)].slice(0, 16);
      return { recentColors: next };
    });
  },
  setActivePaletteId: (activePaletteId) => set({ activePaletteId }),
  expandSelection: (deltaPx) => {
    const { lang, showToast } = get();
    if (!engine.selection.active) {
      showToast(lang === 'ko' ? '선택 영역이 없습니다' : 'No active selection');
      return;
    }
    const ok = engine.selection.expandOrShrink(deltaPx);
    if (ok) {
      get().bumpRender();
      showToast(
        deltaPx > 0
          ? lang === 'ko'
            ? `선택 영역 +${deltaPx}px 확장`
            : `Expanded selection +${deltaPx}px`
          : lang === 'ko'
            ? `선택 영역 ${deltaPx}px 축소`
            : `Shrunk selection ${deltaPx}px`
      );
    }
  },

  setViewport: (patch) => set((s) => ({ viewport: { ...s.viewport, ...patch } })),
  requestFitView: () => set((s) => ({ fitTrigger: s.fitTrigger + 1 })),
  setUIMode: (uiMode) => set({ uiMode, simplePopover: null }),

  applyStudioPreset: (preset) => {
    set((s) => {
      if (preset === 'illustration') {
        return { studioPreset: preset, uiMode: 'studio', activeRightTab: 'color', showTimeline: false, activeTool: 'brush' };
      }
      if (preset === 'design') {
        return { studioPreset: preset, uiMode: 'studio', activeRightTab: 'properties', showTimeline: false, activeTool: 'vector-select' };
      }
      if (preset === 'comic') {
        return { studioPreset: preset, uiMode: 'studio', activeRightTab: 'properties', showTimeline: false, activeTool: 'panel-knife' };
      }
      const curFrame = s.doc.animation.currentFrame;
      let layers = s.doc.layers;
      if (!layers.some((l) => l.isAnimated && isDrawableLayer(l))) {
        const target =
          layers.find((l) => l.id === s.activeLayerId && isDrawableLayer(l)) ??
          [...layers].reverse().find((l) => isDrawableLayer(l));
        if (target) {
          engine.buffers.duplicateKey(target.id, `${target.id}:${curFrame}`);
          layers = layers.map((l) => (l.id === target.id ? { ...l, isAnimated: true } : l));
        }
      }
      return {
        studioPreset: preset,
        uiMode: 'studio',
        activeRightTab: 'color',
        showTimeline: true,
        doc: { ...s.doc, layers, animation: { ...s.doc.animation, enabled: true } },
        renderVersion: s.renderVersion + 1,
      };
    });
    if (preset === 'animation') {
      requestAnimationFrame(() => get().requestFitView());
    }
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    document.body.dataset.theme = next;
    set({ theme: next });
  },

  toggleLang: () => set((s) => ({ lang: s.lang === 'ko' ? 'en' : 'ko' })),
  setActiveRightTab: (activeRightTab) => set({ activeRightTab }),
  setShowTimeline: (showTimeline) => {
    set((s) => {
      if (!showTimeline) return { showTimeline: false };
      let layers = s.doc.layers;
      if (!layers.some((l) => l.isAnimated && isDrawableLayer(l))) {
        const target =
          layers.find((l) => l.id === s.activeLayerId && isDrawableLayer(l)) ??
          [...layers].reverse().find((l) => isDrawableLayer(l));
        if (target) {
          engine.buffers.duplicateKey(target.id, `${target.id}:${s.doc.animation.currentFrame}`);
          layers = layers.map((l) => (l.id === target.id ? { ...l, isAnimated: true } : l));
        }
      }
      return {
        showTimeline: true,
        doc: { ...s.doc, layers, animation: { ...s.doc.animation, enabled: true } },
        renderVersion: s.renderVersion + 1,
      };
    });
    requestAnimationFrame(() => get().requestFitView());
  },
  openRadialMenu: (x, y) => set({ showRadialMenu: true, radialPos: { x, y } }),
  closeRadialMenu: () => set({ showRadialMenu: false }),
  setShowCommandPalette: (showCommandPalette) => set({ showCommandPalette }),
  setShowReferenceWindow: (showReferenceWindow) => set({ showReferenceWindow }),
  setReferenceImageUrl: (referenceImageUrl) => set({ referenceImageUrl }),
  setMobileSheet: (mobileSheet) => set({ mobileSheet }),
  setShowMobileSliders: (showMobileSliders) => set({ showMobileSliders }),
  showToast: (text) => {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    set({ toastMessage: { id: Date.now(), text } });
    toastTimer = window.setTimeout(() => {
      set({ toastMessage: null });
      toastTimer = null;
    }, 1600);
  },
  setActiveModal: (activeModal) => set({ activeModal }),
  setExportTab: (exportTab) => set({ exportTab }),
  openAnimationExport: () => set({ exportTab: 'anim', activeModal: 'export' }),
  setSimplePopover: (simplePopover) => set({ simplePopover }),
  setHasDrawn: (hasDrawn) => set({ hasDrawn }),
  dismissQuickStart: () => set({ dismissedQuickStart: true }),
  setEditingTextLayer: (editingTextLayerId) => set({ editingTextLayerId }),
  setEditingBubbleRef: (editingBubbleRef) => set({ editingBubbleRef }),
  setSmartGuides: (smartGuides) => set({ smartGuides }),

  renameDocument: (name) => {
    set((s) => ({ doc: { ...s.doc, name, updatedAt: Date.now() }, saveStatus: 'dirty' }));
    scheduleAutosave(get);
  },

  setBackgroundColor: (color) => {
    const prev = get().doc.backgroundColor;
    if (prev === color) return;
    engine.history.push({
      label: '배경 색상 변경',
      kind: 'doc',
      layersBefore: structuredClone(get().doc.layers),
      layersAfter: structuredClone(get().doc.layers),
      bgBefore: prev,
      bgAfter: color,
    });
    set((s) => ({
      doc: { ...s.doc, backgroundColor: color, updatedAt: Date.now() },
      renderVersion: s.renderVersion + 1,
      historyVersion: s.historyVersion + 1,
      saveStatus: 'dirty',
    }));
    scheduleAutosave(get);
  },

  resizeCanvas: (rawW, rawH, mode, anchor = 'mc') => {
    const newWidth = Math.max(64, Math.min(6000, Math.round(rawW)));
    const newHeight = Math.max(64, Math.min(6000, Math.round(rawH)));
    const { doc } = get();
    const oldW = doc.width;
    const oldH = doc.height;
    if (newWidth === oldW && newHeight === oldH) {
      set({ activeModal: null, resizingCanvasFrame: false });
      return;
    }

    const sx = newWidth / Math.max(1, oldW);
    const sy = newHeight / Math.max(1, oldH);
    const sf = Math.min(sx, sy);
    const off = mode === 'crop' ? getAnchorOffset(oldW, oldH, newWidth, newHeight, anchor) : { x: 0, y: 0 };
    const mapX = (x: number) => (mode === 'scale' ? x * sx : x + off.x);
    const mapY = (y: number) => (mode === 'scale' ? y * sy : y + off.y);

    // Snapshot pre-resize state so resizeCanvas is fully undoable
    const layersBefore = structuredClone(doc.layers);
    const rulersBefore = structuredClone(doc.rulers);
    const buffersBefore = cloneBufferMap(engine.buffers);

    // Resize every raster buffer and mask buffer in BufferManager
    for (const key of engine.buffers.keys()) {
      const buf = engine.buffers.get(key);
      if (!buf) continue;
      const resized = resizeImageCanvas(buf, newWidth, newHeight, mode, anchor, key.startsWith('mask:') ? '#ffffff' : undefined);
      engine.buffers.set(key, resized);
    }
    engine.buffers.setDimensions(newWidth, newHeight);
    engine.selection.resize(newWidth, newHeight);
    const buffersAfter = cloneBufferMap(engine.buffers);

    const nextLayers = doc.layers.map((l) => {
      let next = { ...l };
      if (l.vectorObjects) {
        next.vectorObjects = l.vectorObjects.map((o) => {
          if (o.kind === 'path' && o.nodes) {
            return {
              ...o,
              x: mapX(o.x),
              y: mapY(o.y),
              width: mode === 'scale' ? o.width * sx : o.width,
              height: mode === 'scale' ? o.height * sy : o.height,
              strokeWidth: mode === 'scale' ? Math.max(0, o.strokeWidth * sf) : o.strokeWidth,
              nodes: o.nodes.map((n) => ({
                ...n,
                x: mapX(n.x),
                y: mapY(n.y),
                cp1x: n.cp1x !== undefined ? mapX(n.cp1x) : undefined,
                cp1y: n.cp1y !== undefined ? mapY(n.cp1y) : undefined,
                cp2x: n.cp2x !== undefined ? mapX(n.cp2x) : undefined,
                cp2y: n.cp2y !== undefined ? mapY(n.cp2y) : undefined,
              })),
            };
          }
          if (o.kind === 'line' || o.kind === 'arrow') {
            const x1 = mapX(o.x);
            const y1 = mapY(o.y);
            const x2 = mapX(o.x2 ?? o.x + o.width);
            const y2 = mapY(o.y2 ?? o.y + o.height);
            return {
              ...o,
              x: x1,
              y: y1,
              x2,
              y2,
              width: Math.max(1, Math.abs(x2 - x1)),
              height: Math.max(1, Math.abs(y2 - y1)),
              strokeWidth: mode === 'scale' ? Math.max(0, o.strokeWidth * sf) : o.strokeWidth,
            };
          }
          return {
            ...o,
            x: mapX(o.x),
            y: mapY(o.y),
            width: mode === 'scale' ? Math.max(4, o.width * sx) : o.width,
            height: mode === 'scale' ? Math.max(4, o.height * sy) : o.height,
            strokeWidth: mode === 'scale' ? Math.max(0, o.strokeWidth * sf) : o.strokeWidth,
            cornerRadius: mode === 'scale' && o.cornerRadius !== undefined ? o.cornerRadius * sf : o.cornerRadius,
          };
        });
      }
      if (l.textData) {
        const td = l.textData;
        next.textData = {
          ...td,
          x: mapX(td.x),
          y: mapY(td.y),
          fontSize: mode === 'scale' ? Math.max(8, Math.round(td.fontSize * sf)) : td.fontSize,
          outlineWidth: mode === 'scale' ? td.outlineWidth * sf : td.outlineWidth,
          letterSpacing: mode === 'scale' ? td.letterSpacing * sf : td.letterSpacing,
        };
      }
      if (l.comicPanels) {
        next.comicPanels = l.comicPanels.map((p) => ({
          ...p,
          points: p.points.map((pt) => ({ x: mapX(pt.x), y: mapY(pt.y) })),
          borderWidth: mode === 'scale' ? Math.max(1, p.borderWidth * sf) : p.borderWidth,
          gutterWidth: mode === 'scale' ? Math.max(0, p.gutterWidth * sf) : p.gutterWidth,
        }));
      }
      if (l.comicBubbles) {
        next.comicBubbles = l.comicBubbles.map((b) => ({
          ...b,
          x: mapX(b.x),
          y: mapY(b.y),
          width: mode === 'scale' ? Math.max(40, b.width * sx) : b.width,
          height: mode === 'scale' ? Math.max(30, b.height * sy) : b.height,
          tailX: mapX(b.tailX),
          tailY: mapY(b.tailY),
          fontSize: mode === 'scale' ? Math.max(10, Math.round(b.fontSize * sf)) : b.fontSize,
          strokeWidth: mode === 'scale' ? Math.max(1, b.strokeWidth * sf) : b.strokeWidth,
        }));
      }
      if (l.speedlineData) {
        const sd = l.speedlineData;
        next.speedlineData = {
          ...sd,
          centerX: mapX(sd.centerX),
          centerY: mapY(sd.centerY),
          innerRadius: mode === 'scale' ? sd.innerRadius * sf : sd.innerRadius,
          outerRadius: mode === 'scale' ? sd.outerRadius * sf : sd.outerRadius,
        };
      }
      return next;
    });

    const nextRulers = {
      ...doc.rulers,
      symmetry: {
        ...doc.rulers.symmetry,
        centerX: mapX(doc.rulers.symmetry.centerX),
        centerY: mapY(doc.rulers.symmetry.centerY),
      },
      perspective: {
        ...doc.rulers.perspective,
        horizonY: mapY(doc.rulers.perspective.horizonY),
        vp1: { x: mapX(doc.rulers.perspective.vp1.x), y: mapY(doc.rulers.perspective.vp1.y) },
        vp2: { x: mapX(doc.rulers.perspective.vp2.x), y: mapY(doc.rulers.perspective.vp2.y) },
        vp3: { x: mapX(doc.rulers.perspective.vp3.x), y: mapY(doc.rulers.perspective.vp3.y) },
      },
    };

    engine.history.push({
      label: '캔버스 크기 조정',
      kind: 'resize',
      widthBefore: oldW,
      heightBefore: oldH,
      widthAfter: newWidth,
      heightAfter: newHeight,
      layersBefore,
      layersAfter: structuredClone(nextLayers),
      rulersBefore,
      rulersAfter: structuredClone(nextRulers),
      buffersBefore,
      buffersAfter,
    });

    set((s) => ({
      doc: {
        ...s.doc,
        width: newWidth,
        height: newHeight,
        layers: nextLayers,
        rulers: nextRulers,
        updatedAt: Date.now(),
      },
      activeModal: null,
      resizingCanvasFrame: false,
      renderVersion: s.renderVersion + 1,
      historyVersion: s.historyVersion + 1,
      fitTrigger: s.fitTrigger + 1,
      saveStatus: 'dirty',
    }));
    scheduleAutosave(get);
  },

  importImageFile: async (file, customName, options) => {
    const mode = options?.mode ?? 'new-layer';
    const fit = options?.fit ?? 'contain';
    const { lang, showToast } = get();
    try {
      const img = await decodeImageFile(file);
      const { doc, activeLayerId } = get();
      const rawName = customName || (file instanceof File ? file.name.replace(/\.[^.]+$/, '') : '이미지');
      const iw = Math.max(1, img.naturalWidth || img.width || 800);
      const ih = Math.max(1, img.naturalHeight || img.height || 600);
      const scale =
        fit === 'original'
          ? 1
          : Math.min(1, (doc.width * 0.88) / iw, (doc.height * 0.88) / ih);
      const dw = Math.max(1, Math.round(iw * scale));
      const dh = Math.max(1, Math.round(ih * scale));
      const dx = Math.round((doc.width - dw) / 2);
      const dy = Math.round((doc.height - dh) / 2);

      if (mode === 'active-layer') {
        const targetId = options?.targetLayerId ?? activeLayerId;
        const targetLayer = doc.layers.find((l) => l.id === targetId);
        if (!targetLayer || !isDrawableLayer(targetLayer)) {
          showToast(lang === 'ko' ? '이미지를 넣을 수 없는 레이어입니다' : 'Cannot upload onto this layer');
          return false;
        }
        if (targetLayer.locked) {
          showToast(lang === 'ko' ? '잠긴 레이어입니다' : 'Layer is locked');
          return false;
        }
        const key = engine.buffers.getBufferKey(targetLayer.id, targetLayer.isAnimated, doc.animation.currentFrame, false);
        const buf = engine.buffers.getOrCreate(key, doc.width, doc.height);
        const ctx = buf.getContext('2d');
        if (!ctx) return false;
        const before = ctx.getImageData(0, 0, buf.width, buf.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, dx, dy, dw, dh);
        const after = ctx.getImageData(0, 0, buf.width, buf.height);
        get().pushRasterHistory('현재 레이어에 이미지 업로드', key, { x: 0, y: 0, w: buf.width, h: buf.height }, before, after);
        set((s) => ({
          activeLayerId: targetLayer.id,
          renderVersion: s.renderVersion + 1,
          hasDrawn: true,
          saveStatus: 'dirty',
        }));
        scheduleAutosave(get);
        showToast(
          lang === 'ko'
            ? `"${rawName}" → "${targetLayer.name}"에 업로드됨`
            : `Uploaded "${rawName}" onto "${targetLayer.name}"`
        );
        return true;
      }

      const layer = get().addLayer('raster', rawName || '이미지');
      const buf = engine.buffers.getOrCreate(layer.id, doc.width, doc.height);
      const ctx = buf.getContext('2d');
      if (ctx) {
        const before = ctx.getImageData(0, 0, buf.width, buf.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, dx, dy, dw, dh);
        const after = ctx.getImageData(0, 0, buf.width, buf.height);
        get().pushRasterHistory('새 레이어로 이미지 업로드', layer.id, { x: 0, y: 0, w: buf.width, h: buf.height }, before, after);
      }
      set((s) => ({
        activeTool: 'vector-select',
        activeLayerId: layer.id,
        rasterTransformTrigger: s.rasterTransformTrigger + 1,
        renderVersion: s.renderVersion + 1,
        hasDrawn: true,
        saveStatus: 'dirty',
      }));
      scheduleAutosave(get);
      showToast(
        lang === 'ko'
          ? `"${rawName}" 새 레이어로 업로드됨`
          : `Uploaded "${rawName}" as new layer`
      );
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : lang === 'ko' ? '이미지 업로드 실패' : 'Image upload failed';
      showToast(msg);
      return false;
    }
  },

  importFiles: async (files, options) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    const { lang, showToast } = get();
    for (const file of list) {
      const kind = classifyUploadedFile(file);
      try {
        if (kind === 'image') {
          await get().importImageFile(file, undefined, options);
        } else if (kind === 'psd') {
          const psdDoc = await importPSD(file, engine.buffers);
          get().replaceDocument(psdDoc);
          showToast(lang === 'ko' ? `PSD "${file.name}" 열림` : `Opened PSD "${file.name}"`);
        } else if (kind === 'ccut') {
          const parsed = await parseProjectFile(file);
          await get().loadSerializedProject(parsed);
          showToast(lang === 'ko' ? `프로젝트 "${file.name}" 열림` : `Opened "${file.name}"`);
        } else if (kind === 'font') {
          await get().addCustomFontFile(file);
        } else {
          showToast(
            lang === 'ko'
              ? `지원하지 않는 파일 형식: ${file.name}`
              : `Unsupported file: ${file.name}`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : lang === 'ko' ? '파일 열기 실패' : 'Failed to open file';
        showToast(msg);
      }
    }
  },

  rasterizeLayer: (layerId) => {
    const { doc, lang, showToast } = get();
    const layer = doc.layers.find((l) => l.id === layerId);
    if (!layer || !isDrawableLayer(layer)) return;
    if (layer.locked) {
      showToast(lang === 'ko' ? '잠긴 레이어입니다' : 'Layer is locked');
      return;
    }
    const layersBefore = structuredClone(doc.layers);
    const singleDoc: CanvasCutDocument = {
      ...doc,
      backgroundColor: 'transparent',
      layers: [layer],
    };
    const rendered = engine.compositor.render(singleDoc, { transparentBg: true, includeChecker: false });
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
    const buf = engine.buffers.getOrCreate(key, doc.width, doc.height);
    const ctx = buf.getContext('2d');
    if (ctx) {
      const before = ctx.getImageData(0, 0, buf.width, buf.height);
      ctx.clearRect(0, 0, buf.width, buf.height);
      ctx.drawImage(rendered, 0, 0);
      const after = ctx.getImageData(0, 0, buf.width, buf.height);
      get().pushRasterHistory('레이어 래스터화', key, { x: 0, y: 0, w: buf.width, h: buf.height }, before, after);
    }
    set((s) => ({
      doc: {
        ...s.doc,
        layers: s.doc.layers.map((l) =>
          l.id === layerId
            ? {
                ...l,
                type: 'raster',
                vectorObjects: undefined,
                textData: undefined,
                comicPanels: undefined,
                comicBubbles: undefined,
                speedlineData: undefined,
              }
            : l
        ),
        updatedAt: Date.now(),
      },
      selectedObjectIds: [],
      selectedBubbleId: null,
      selectedPanelRef: null,
      renderVersion: s.renderVersion + 1,
      saveStatus: 'dirty',
    }));
    get().pushDocHistory('레이어 래스터화', layersBefore);
    scheduleAutosave(get);
    showToast(lang === 'ko' ? `"${layer.name}" 래스터화 완료` : `Rasterized "${layer.name}"`);
  },

  selectLayerAlpha: (layerId) => {
    const { doc, lang, showToast } = get();
    const layer = doc.layers.find((l) => l.id === layerId);
    if (!layer || !isDrawableLayer(layer)) return;
    const singleDoc: CanvasCutDocument = { ...doc, backgroundColor: 'transparent', layers: [layer] };
    const rendered = engine.compositor.render(singleDoc, { transparentBg: true, includeChecker: false });
    const ok = engine.selection.selectFromCanvasAlpha(rendered, 16);
    get().bumpRender();
    showToast(
      ok
        ? (lang === 'ko' ? '레이어 투명도 영역 선택됨' : 'Selected layer alpha')
        : (lang === 'ko' ? '선택할 픽셀이 없습니다' : 'No opaque pixels to select')
    );
  },

  flipLayer: (layerId, axis) => {
    const { doc, lang, showToast } = get();
    const layer = doc.layers.find((l) => l.id === layerId);
    if (!layer || !isDrawableLayer(layer) || layer.locked) return;
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
    const buf = engine.buffers.get(key);
    if (!buf) {
      showToast(lang === 'ko' ? '반전할 래스터 내용이 없습니다' : 'No raster content to flip');
      return;
    }
    const ctx = buf.getContext('2d');
    if (!ctx) return;
    const before = ctx.getImageData(0, 0, buf.width, buf.height);
    const tmp = document.createElement('canvas');
    tmp.width = buf.width;
    tmp.height = buf.height;
    tmp.getContext('2d')?.drawImage(buf, 0, 0);
    ctx.clearRect(0, 0, buf.width, buf.height);
    ctx.save();
    if (axis === 'h') {
      ctx.translate(buf.width, 0);
      ctx.scale(-1, 1);
    } else {
      ctx.translate(0, buf.height);
      ctx.scale(1, -1);
    }
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
    const after = ctx.getImageData(0, 0, buf.width, buf.height);
    get().pushRasterHistory(axis === 'h' ? '레이어 좌우 반전' : '레이어 상하 반전', key, { x: 0, y: 0, w: buf.width, h: buf.height }, before, after);
    set((s) => ({ renderVersion: s.renderVersion + 1, saveStatus: 'dirty' }));
    scheduleAutosave(get);
    showToast(axis === 'h' ? (lang === 'ko' ? '좌우 반전 완료' : 'Flipped horizontally') : (lang === 'ko' ? '상하 반전 완료' : 'Flipped vertically'));
  },

  rotateLayer90: (layerId, cw = true) => {
    const { doc, lang, showToast } = get();
    const layer = doc.layers.find((l) => l.id === layerId);
    if (!layer || !isDrawableLayer(layer) || layer.locked) return;
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
    const buf = engine.buffers.get(key);
    if (!buf) {
      showToast(lang === 'ko' ? '회전할 래스터 내용이 없습니다' : 'No raster content to rotate');
      return;
    }
    const ctx = buf.getContext('2d');
    if (!ctx) return;
    const bounds = getRasterContentBounds(buf);
    const cx = bounds ? bounds.x + bounds.width / 2 : buf.width / 2;
    const cy = bounds ? bounds.y + bounds.height / 2 : buf.height / 2;
    const before = ctx.getImageData(0, 0, buf.width, buf.height);
    const tmp = document.createElement('canvas');
    tmp.width = buf.width;
    tmp.height = buf.height;
    tmp.getContext('2d')?.drawImage(buf, 0, 0);
    ctx.clearRect(0, 0, buf.width, buf.height);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(cw ? Math.PI / 2 : -Math.PI / 2);
    ctx.translate(-cx, -cy);
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
    const after = ctx.getImageData(0, 0, buf.width, buf.height);
    get().pushRasterHistory('레이어 90° 회전', key, { x: 0, y: 0, w: buf.width, h: buf.height }, before, after);
    set((s) => ({ renderVersion: s.renderVersion + 1, saveStatus: 'dirty' }));
    scheduleAutosave(get);
    showToast(lang === 'ko' ? '90° 회전 완료' : 'Rotated 90°');
  },

  strokeActiveSelection: (widthPx = 3) => {
    const { doc, activeLayerId, primaryColor, lang, showToast } = get();
    if (!engine.selection.active) {
      showToast(lang === 'ko' ? '활성화된 선택 영역이 없습니다' : 'No active selection');
      return;
    }
    const layer = doc.layers.find((l) => l.id === activeLayerId);
    if (!layer || !isDrawableLayer(layer) || layer.locked) return;
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
    const buf = engine.buffers.getOrCreate(key, doc.width, doc.height);
    const ctx = buf.getContext('2d');
    if (!ctx) return;
    const before = ctx.getImageData(0, 0, buf.width, buf.height);
    const ok = engine.selection.strokeSelection(buf, primaryColor, widthPx);
    if (ok) {
      const after = ctx.getImageData(0, 0, buf.width, buf.height);
      get().pushRasterHistory('선택 영역 테두리', key, { x: 0, y: 0, w: buf.width, h: buf.height }, before, after);
      set((s) => ({ renderVersion: s.renderVersion + 1, hasDrawn: true, saveStatus: 'dirty' }));
      scheduleAutosave(get);
      showToast(lang === 'ko' ? '선택 테두리를 그렸습니다' : 'Stroked selection');
    }
  },

  applyBackgroundPreset: (presetId) => {
    const preset = PREBUILT_BGS.find((b) => b.id === presetId);
    if (!preset) return;
    const { doc, lang, showToast } = get();
    const layersBefore = structuredClone(doc.layers);
    const layer = createLayer('raster', lang === 'ko' ? preset.nameKo : preset.nameEn);
    const buf = engine.buffers.getOrCreate(layer.id, doc.width, doc.height);
    const ctx = buf.getContext('2d');
    if (ctx) preset.paint(ctx, doc.width, doc.height);
    set((s) => ({
      doc: { ...s.doc, layers: [layer, ...s.doc.layers], updatedAt: Date.now() },
      activeLayerId: layer.id,
      renderVersion: s.renderVersion + 1,
      hasDrawn: true,
      saveStatus: 'dirty',
    }));
    get().pushDocHistory('배경 프리셋 추가', layersBefore);
    scheduleAutosave(get);
    showToast(lang === 'ko' ? `"${preset.nameKo}" 배경 적용됨` : `Applied "${preset.nameEn}"`);
  },

  toggleCMYKProof: () =>
    set((s) => ({
      doc: { ...s.doc, cmykProof: !s.doc.cmykProof },
      renderVersion: s.renderVersion + 1,
    })),

  updateRulers: (updater) => {
    set((s) => ({
      doc: { ...s.doc, rulers: updater(structuredClone(s.doc.rulers)), updatedAt: Date.now() },
      saveStatus: 'dirty',
    }));
    scheduleAutosave(get);
  },

  updateDoc: (updater, pushHistoryLabel) => {
    const before = structuredClone(get().doc.layers);
    const bgBefore = get().doc.backgroundColor;
    const next = updater(get().doc);
    if (pushHistoryLabel) {
      engine.history.push({
        label: pushHistoryLabel,
        kind: 'doc',
        layersBefore: before,
        layersAfter: structuredClone(next.layers),
        bgBefore,
        bgAfter: next.backgroundColor,
      });
    }
    set((s) => ({
      doc: { ...next, updatedAt: Date.now() },
      renderVersion: s.renderVersion + 1,
      historyVersion: pushHistoryLabel ? s.historyVersion + 1 : s.historyVersion,
      saveStatus: 'dirty',
    }));
    scheduleAutosave(get);
  },

  pushRasterHistory: (label, bufferKey, rect, before, after) => {
    engine.history.push({ label, kind: 'raster', bufferKey, rect, before, after });
    set((s) => ({ historyVersion: s.historyVersion + 1, saveStatus: 'dirty' }));
    get().captureTimelapse(false);
    scheduleAutosave(get);
  },

  pushDocHistory: (label, layersBefore) => {
    const { doc } = get();
    engine.history.push({
      label,
      kind: 'doc',
      layersBefore,
      layersAfter: structuredClone(doc.layers),
      bgBefore: doc.backgroundColor,
      bgAfter: doc.backgroundColor,
    });
    set((s) => ({ historyVersion: s.historyVersion + 1, saveStatus: 'dirty' }));
    scheduleAutosave(get);
  },

  jumpToHistoryIndex: (targetIdx) => {
    const clamped = Math.max(-1, Math.min(engine.history.entries.length - 1, targetIdx));
    let guard = 0;
    while (engine.history.index > clamped && guard < 100) {
      get().undo();
      guard++;
    }
    while (engine.history.index < clamped && guard < 100) {
      get().redo();
      guard++;
    }
  },

  undo: () => {
    const prevDoc = get().doc;
    const next = engine.history.undo(prevDoc, engine.buffers);
    if (!next) return;
    const dimChanged = prevDoc.width !== next.width || prevDoc.height !== next.height;
    if (dimChanged) engine.selection.resize(next.width, next.height);
    set((s) => ({
      doc: next,
      renderVersion: s.renderVersion + 1,
      historyVersion: s.historyVersion + 1,
      fitTrigger: dimChanged ? s.fitTrigger + 1 : s.fitTrigger,
      saveStatus: 'dirty',
    }));
    scheduleAutosave(get);
  },

  redo: () => {
    const prevDoc = get().doc;
    const next = engine.history.redo(prevDoc, engine.buffers);
    if (!next) return;
    const dimChanged = prevDoc.width !== next.width || prevDoc.height !== next.height;
    if (dimChanged) engine.selection.resize(next.width, next.height);
    set((s) => ({
      doc: next,
      renderVersion: s.renderVersion + 1,
      historyVersion: s.historyVersion + 1,
      fitTrigger: dimChanged ? s.fitTrigger + 1 : s.fitTrigger,
      saveStatus: 'dirty',
    }));
    scheduleAutosave(get);
  },

  captureTimelapse: (force = false) => {
    const { doc } = get();
    const rendered = engine.compositor.render(doc, { includeChecker: false, showOnionSkin: false });
    engine.timelapse.capture(rendered, force);
  },

  selectLayer: (id) => set({ activeLayerId: id, editingMaskLayerId: null, selectedObjectIds: [], selectedNodeIndex: null, selectedBubbleId: null, selectedPanelRef: null }),
  toggleEditingMask: (id) =>
    set((s) => ({
      activeLayerId: id,
      editingMaskLayerId: s.editingMaskLayerId === id ? null : id,
    })),

  addLayer: (type = 'raster', name, extra = {}) => {
    const { doc, lang } = get();
    const defaultName =
      type === 'folder'
        ? (lang === 'ko' ? '폴더' : 'Folder')
        : type === 'adjustment'
          ? (lang === 'ko' ? '보정 레이어' : 'Adjustment')
          : nextLayerName(doc.layers, lang);
    const overrides: Partial<Layer> = { ...extra };
    if (type === 'vector' && !overrides.vectorObjects) overrides.vectorObjects = [];
    if (type === 'comic-panel' && !overrides.comicPanels) {
      overrides.comicPanels = createComicLayoutPreset('manga5', doc.width, doc.height, get().comicGutter);
    }
    if (type === 'comic-bubble' && !overrides.comicBubbles) {
      overrides.comicBubbles = [
        {
          id: uid('bbl'),
          style: get().bubbleStyle,
          x: doc.width / 2,
          y: doc.height / 2,
          width: 280,
          height: 130,
          tailX: doc.width / 2 - 80,
          tailY: doc.height / 2 + 120,
          hasTail: true,
          fillColor: '#ffffff',
          strokeColor: '#111317',
          strokeWidth: 4,
          text: '대사 입력',
          fontSize: 28,
          fontFamily: "'Pretendard Variable', 'Pretendard', sans-serif",
          textColor: '#111317',
          vertical: false,
        },
      ];
    }
    if (type === 'speedline' && !overrides.speedlineData) {
      overrides.speedlineData = {
        kind: 'focus',
        centerX: doc.width / 2,
        centerY: doc.height / 2,
        innerRadius: Math.min(doc.width, doc.height) * 0.24,
        outerRadius: Math.max(doc.width, doc.height),
        angle: 0,
        density: 90,
        lineWidth: 3.2,
        taper: 0.9,
        jitter: 0.35,
        color: '#111317',
        seed: Math.floor(Math.random() * 9999),
      };
    }
    if (type === 'text' && !overrides.textData) {
      overrides.textData = {
        text: 'CanvasCut',
        x: doc.width / 2,
        y: doc.height / 2 - 30,
        fontSize: 56,
        fontFamily: "'Pretendard Variable', 'Pretendard', sans-serif",
        fontWeight: 800,
        italic: false,
        color: get().primaryColor,
        align: 'center',
        letterSpacing: 0,
        lineHeight: 1.25,
        outlineWidth: 0,
        outlineColor: '#ffffff',
        vertical: false,
        rotation: 0,
      };
    }

    const layer = createLayer(type, name || defaultName, overrides);
    if (
      isDrawableLayer(layer) &&
      (doc.animation.enabled || get().showTimeline) &&
      extra.isAnimated === undefined
    ) {
      layer.isAnimated = true;
    }
    if (isDrawableLayer(layer)) {
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
      engine.buffers.getOrCreate(key, doc.width, doc.height);
    }

    get().updateDoc((d) => ({ ...d, layers: [...d.layers, layer] }), `레이어 추가: ${layer.name}`);
    set({
      activeLayerId: layer.id,
      editingMaskLayerId: null,
      hasDrawn: true,
      selectedBubbleId: layer.comicBubbles?.[0]?.id ?? null,
    });
    return layer;
  },

  deleteLayer: (id) => {
    const { doc } = get();
    if (doc.layers.length <= 1) return;
    const idx = doc.layers.findIndex((l) => l.id === id);
    if (idx === -1) return;
    const remaining = doc.layers.filter((l) => l.id !== id);
    const nextActive = remaining[Math.max(0, idx - 1)].id;
    get().updateDoc((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== id) }), '레이어 삭제');
    set({ activeLayerId: nextActive, editingMaskLayerId: null });
  },

  duplicateLayer: (id) => {
    const { doc } = get();
    const idx = doc.layers.findIndex((l) => l.id === id);
    if (idx === -1) return;
    const src = doc.layers[idx];
    const copy: Layer = structuredClone({ ...src, id: uid('lyr'), name: `${src.name} 복사` });
    if (isDrawableLayer(src)) {
      if (src.isAnimated) {
        for (let f = 0; f < doc.animation.frameCount; f++) {
          if (engine.buffers.has(`${src.id}:${f}`)) {
            engine.buffers.duplicateKey(`${src.id}:${f}`, `${copy.id}:${f}`);
          }
        }
      } else if (engine.buffers.has(src.id)) {
        engine.buffers.duplicateKey(src.id, copy.id);
      }
    }
    if (src.maskEnabled && engine.buffers.has(`mask:${src.id}`)) {
      engine.buffers.duplicateKey(`mask:${src.id}`, `mask:${copy.id}`);
    }
    const layers = [...doc.layers];
    layers.splice(idx + 1, 0, copy);
    get().updateDoc((d) => ({ ...d, layers }), '레이어 복제');
    set({ activeLayerId: copy.id });
  },

  mergeLayerDown: (id) => {
    const { doc } = get();
    const idx = doc.layers.findIndex((l) => l.id === id);
    if (idx <= 0) return;
    const upper = doc.layers[idx];
    const lower = doc.layers[idx - 1];
    if (upper.type === 'folder' || lower.type === 'folder') return;

    const isAnimMerge = Boolean(upper.isAnimated || lower.isAnimated);
    const merged = createLayer('raster', lower.name, {
      visible: true,
      opacity: 1,
      blendMode: 'source-over',
      isAnimated: isAnimMerge,
    });
    const singleDoc: CanvasCutDocument = {
      ...doc,
      backgroundColor: 'transparent',
      layers: [lower, upper],
    };
    if (isAnimMerge) {
      for (let f = 0; f < doc.animation.frameCount; f++) {
        const rendered = engine.compositor.render(singleDoc, {
          frameOverride: f,
          transparentBg: true,
          includeChecker: false,
          showOnionSkin: false,
        });
        const buf = engine.buffers.getOrCreate(`${merged.id}:${f}`, doc.width, doc.height);
        buf.getContext('2d')?.drawImage(rendered, 0, 0);
      }
    } else {
      const rendered = engine.compositor.render(singleDoc, { transparentBg: true, includeChecker: false, showOnionSkin: false });
      const buf = engine.buffers.getOrCreate(merged.id, doc.width, doc.height);
      buf.getContext('2d')?.drawImage(rendered, 0, 0);
    }

    const layers = [...doc.layers];
    layers.splice(idx - 1, 2, merged);
    get().updateDoc((d) => ({ ...d, layers }), '레이어 병합');
    set({ activeLayerId: merged.id });
  },

  mergeVisibleLayers: () => {
    const { doc, lang, showToast } = get();
    const visible = doc.layers.filter((l) => l.visible && l.type !== 'folder');
    if (visible.length === 0) return;
    const isAnimMerge = visible.some((l) => l.isAnimated);
    const merged = createLayer('raster', lang === 'ko' ? '표시 병합 레이어' : 'Merged Visible', {
      visible: true,
      opacity: 1,
      blendMode: 'source-over',
      isAnimated: isAnimMerge,
    });
    if (isAnimMerge) {
      for (let f = 0; f < doc.animation.frameCount; f++) {
        const rendered = engine.compositor.render(
          { ...doc, backgroundColor: 'transparent' },
          { frameOverride: f, transparentBg: true, includeChecker: false, showOnionSkin: false }
        );
        const buf = engine.buffers.getOrCreate(`${merged.id}:${f}`, doc.width, doc.height);
        buf.getContext('2d')?.drawImage(rendered, 0, 0);
      }
    } else {
      const rendered = engine.compositor.render(
        { ...doc, backgroundColor: 'transparent' },
        { transparentBg: true, includeChecker: false, showOnionSkin: false }
      );
      const buf = engine.buffers.getOrCreate(merged.id, doc.width, doc.height);
      buf.getContext('2d')?.drawImage(rendered, 0, 0);
    }
    get().updateDoc((d) => ({ ...d, layers: [...d.layers, merged] }), '표시 레이어 병합');
    set({ activeLayerId: merged.id, editingMaskLayerId: null });
    showToast(lang === 'ko' ? '표시 레이어를 병합했습니다' : 'Merged visible layers');
  },

  moveLayerStep: (id, dir) => {
    const { doc } = get();
    const idx = doc.layers.findIndex((l) => l.id === id);
    if (idx === -1) return;
    const target = dir === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= doc.layers.length) return;
    const layers = [...doc.layers];
    const [item] = layers.splice(idx, 1);
    layers.splice(target, 0, item);
    get().updateDoc((d) => ({ ...d, layers }), dir === 'up' ? '레이어 위로 이동' : '레이어 아래로 이동');
  },

  copySelection: () => {
    const { doc, activeLayerId, selectedObjectIds, editingMaskLayerId, lang, showToast } = get();
    const layer = doc.layers.find((l) => l.id === activeLayerId);
    if (!layer) return;

    if (selectedObjectIds.length > 0 && layer.vectorObjects?.length) {
      const obj = layer.vectorObjects.find((o) => o.id === selectedObjectIds[0]);
      if (obj) {
        engine.clipboard = { kind: 'vector', vectorObj: structuredClone(obj) };
        engine.clipboardPreferExternal = false;
        showToast(lang === 'ko' ? '오브젝트를 복사했습니다' : 'Copied object');
      }
      return;
    }

    if (!isDrawableLayer(layer)) {
      showToast(lang === 'ko' ? '그리기 가능한 레이어를 선택하세요' : 'Select a drawable layer');
      return;
    }

    const isMask = editingMaskLayerId === layer.id;
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, isMask);
    const buf = engine.buffers.get(key);
    if (!buf) return;

    const tmp = document.createElement('canvas');
    tmp.width = buf.width;
    tmp.height = buf.height;
    const tctx = tmp.getContext('2d');
    if (!tctx) return;
    tctx.drawImage(buf, 0, 0);
    if (engine.selection.active) {
      tctx.globalCompositeOperation = 'destination-in';
      tctx.drawImage(engine.selection.maskCanvas, 0, 0);
      tctx.globalCompositeOperation = 'source-over';
    }
    const b = getRasterContentBounds(tmp);
    if (!b) {
      showToast(lang === 'ko' ? '복사할 내용이 없습니다' : 'Nothing to copy');
      return;
    }
    const crop = document.createElement('canvas');
    crop.width = b.width;
    crop.height = b.height;
    crop.getContext('2d')?.drawImage(tmp, b.x, b.y, b.width, b.height, 0, 0, b.width, b.height);
    engine.clipboard = { kind: 'raster', canvas: crop, x: b.x, y: b.y };
    engine.clipboardPreferExternal = false;
    showToast(lang === 'ko' ? '복사했습니다' : 'Copied selection');
  },

  cutSelection: () => {
    const { doc, activeLayerId, selectedObjectIds, lang, showToast } = get();
    const layer = doc.layers.find((l) => l.id === activeLayerId);
    if (!layer || layer.locked) {
      showToast(lang === 'ko' ? '잠긴 레이어입니다' : 'Layer is locked');
      return;
    }
    get().copySelection();
    if (!engine.clipboard) return;
    if (selectedObjectIds.length > 0 && layer.vectorObjects?.length) {
      get().deleteSelectedObjects();
      showToast(lang === 'ko' ? '잘라냈습니다' : 'Cut object');
    } else if (isDrawableLayer(layer)) {
      get().clearActiveLayer();
      showToast(lang === 'ko' ? '잘라냈습니다' : 'Cut selection');
    }
  },

  pasteClipboard: () => {
    const clip = engine.clipboard;
    const { doc, lang, showToast } = get();
    if (!clip) {
      showToast(lang === 'ko' ? '클립보드가 비어 있습니다' : 'Clipboard is empty');
      return;
    }
    if (clip.kind === 'vector' && clip.vectorObj) {
      const moved = moveVectorObject(structuredClone(clip.vectorObj), 24, 24);
      moved.id = uid('vec');
      moved.name = `${moved.name} 복사`;
      get().addVectorObject(moved);
      get().setActiveTool('vector-select');
      showToast(lang === 'ko' ? '붙여넣었습니다' : 'Pasted');
      return;
    }
    if (clip.kind === 'raster' && clip.canvas) {
      const layer = get().addLayer('raster');
      const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
      const buf = engine.buffers.getOrCreate(key, doc.width, doc.height);
      const px = Math.min(doc.width - 20, Math.max(0, (clip.x ?? 0) + 20));
      const py = Math.min(doc.height - 20, Math.max(0, (clip.y ?? 0) + 20));
      buf.getContext('2d')?.drawImage(clip.canvas, px, py);
      engine.selection.clear();
      set({ activeLayerId: layer.id, activeTool: 'vector-select' });
      get().bumpRender();
      requestAnimationFrame(() => get().triggerRasterTransform());
      showToast(lang === 'ko' ? '붙여넣었습니다' : 'Pasted');
    }
  },

  clearActiveLayer: () => {
    const { doc, activeLayerId, editingMaskLayerId } = get();
    const layer = doc.layers.find((l) => l.id === activeLayerId);
    if (!layer || layer.locked || !isDrawableLayer(layer)) return;
    const isMask = editingMaskLayerId === layer.id;
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, isMask);
    const canvas = engine.buffers.getOrCreate(key, doc.width, doc.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const before = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (engine.selection.active && !isMask) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(engine.selection.maskCanvas, 0, 0);
      ctx.restore();
    } else {
      engine.buffers.clearKey(key, isMask);
    }
    const after = ctx.getImageData(0, 0, canvas.width, canvas.height);
    get().pushRasterHistory(engine.selection.active ? '선택 영역 지우기' : '레이어 비우기', key, { x: 0, y: 0, w: canvas.width, h: canvas.height }, before, after);
    get().bumpRender();
  },

  fillActiveSelection: () => {
    const { doc, activeLayerId, editingMaskLayerId, primaryColor } = get();
    let layer = doc.layers.find((l) => l.id === activeLayerId);
    if (!isDrawableLayer(layer)) {
      layer = get().addLayer('raster');
    }
    if (!layer || layer.locked) return;
    const isMask = editingMaskLayerId === layer.id;
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, isMask);
    const canvas = engine.buffers.getOrCreate(key, doc.width, doc.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const before = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const [r, g, b] = hexToRgb(primaryColor);
    const fillHex = `rgb(${r},${g},${b})`;

    if (engine.selection.active && !isMask) {
      const tmp = document.createElement('canvas');
      tmp.width = canvas.width;
      tmp.height = canvas.height;
      const tctx = tmp.getContext('2d');
      if (tctx) {
        tctx.drawImage(engine.selection.maskCanvas, 0, 0);
        tctx.globalCompositeOperation = 'source-in';
        tctx.fillStyle = fillHex;
        tctx.fillRect(0, 0, tmp.width, tmp.height);
        ctx.drawImage(tmp, 0, 0);
      }
    } else {
      ctx.fillStyle = fillHex;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const after = ctx.getImageData(0, 0, canvas.width, canvas.height);
    get().pushRasterHistory('선택 영역 채우기', key, { x: 0, y: 0, w: canvas.width, h: canvas.height }, before, after);
    get().bumpRender();
  },

  reorderLayer: (fromId, toId) => {
    if (fromId === toId) return;
    get().updateDoc((d) => {
      const list = [...d.layers];
      const fi = list.findIndex((l) => l.id === fromId);
      const ti = list.findIndex((l) => l.id === toId);
      if (fi < 0 || ti < 0) return d;
      const [moved] = list.splice(fi, 1);
      list.splice(ti, 0, moved);
      return { ...d, layers: list };
    }, '레이어 순서 변경');
  },

  updateLayer: (id, patch, historyLabel) => {
    if (patch.maskEnabled) {
      engine.buffers.getOrCreate(`mask:${id}`, get().doc.width, get().doc.height);
    }
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      }),
      historyLabel
    );
  },

  addAdjustmentLayer: (adj, name) => {
    get().addLayer('adjustment', name, { adjustmentData: adj });
  },

  setSelectedObjectIds: (selectedObjectIds) =>
    set((s) => ({
      selectedObjectIds,
      selectedNodeIndex: s.selectedObjectIds[0] === selectedObjectIds[0] ? s.selectedNodeIndex : null,
    })),

  setSelectedNodeIndex: (selectedNodeIndex) => set({ selectedNodeIndex }),

  convertSelectedToPath: () => {
    const { doc, activeLayerId, selectedObjectIds } = get();
    const objId = selectedObjectIds[0];
    if (!objId) return;
    const layer = doc.layers.find((l) => l.id === activeLayerId && l.vectorObjects?.some((o) => o.id === objId));
    const target = layer?.vectorObjects?.find((o) => o.id === objId);
    if (!layer || !target) return;
    if (target.kind === 'path') {
      set({ activeTool: 'node-edit', selectedNodeIndex: 0 });
      return;
    }
    const nodes = convertShapeToPathNodes(target);
    const bounds = computePathBounds(nodes);
    const isClosed = target.kind !== 'line' && target.kind !== 'arrow';
    get().updateVectorObject(
      target.id,
      {
        kind: 'path',
        nodes,
        closed: isClosed,
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      },
      true
    );
    set({ activeTool: 'node-edit', selectedNodeIndex: 0 });
  },

  addVectorObject: (obj) => {
    const { doc, activeLayerId } = get();
    const active = doc.layers.find((l) => l.id === activeLayerId);
    if (!isDrawableLayer(active) || active.locked) {
      get().addLayer('raster', undefined, { vectorObjects: [obj] });
      set({ selectedObjectIds: [obj.id], hasDrawn: true });
      return;
    }
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) =>
          l.id === active.id ? { ...l, vectorObjects: [...(l.vectorObjects ?? []), obj] } : l
        ),
      }),
      `도형 추가: ${obj.name}`
    );
    set({ selectedObjectIds: [obj.id], hasDrawn: true });
  },

  updateVectorObject: (id, patch, recordHistory = false) => {
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) =>
          l.vectorObjects?.some((o) => o.id === id)
            ? { ...l, vectorObjects: l.vectorObjects.map((o) => (o.id === id ? { ...o, ...patch } : o)) }
            : l
        ),
      }),
      recordHistory ? '벡터 속성 변경' : undefined
    );
  },

  duplicateVectorObject: (id) => {
    const { doc } = get();
    const layer = doc.layers.find((l) => l.vectorObjects?.some((o) => o.id === id));
    const src = layer?.vectorObjects?.find((o) => o.id === id);
    if (!layer || !src) return null;
    const copy = moveVectorObject(structuredClone({ ...src, id: uid('vec'), name: `${src.name} 복사` }), 24, 24);
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) =>
          l.id === layer.id ? { ...l, vectorObjects: [...(l.vectorObjects ?? []), copy] } : l
        ),
      }),
      '벡터 오브젝트 복제'
    );
    set({ activeLayerId: layer.id, selectedObjectIds: [copy.id] });
    return copy;
  },

  deleteSelectedObjects: () => {
    const { selectedObjectIds, activeLayerId } = get();
    if (selectedObjectIds.length === 0) return;
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) =>
          l.id === activeLayerId && l.vectorObjects
            ? { ...l, vectorObjects: l.vectorObjects.filter((o) => !selectedObjectIds.includes(o.id)) }
            : l
        ),
      }),
      '벡터 오브젝트 삭제'
    );
    set({ selectedObjectIds: [] });
  },

  alignSelectedObjects: (mode) => {
    const { activeLayerId, selectedObjectIds } = get();
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) =>
          l.id === activeLayerId && l.vectorObjects
            ? { ...l, vectorObjects: alignObjects(l.vectorObjects, selectedObjectIds, mode) }
            : l
        ),
      }),
      '오브젝트 정렬'
    );
  },

  distributeSelectedObjects: (axis) => {
    const { activeLayerId, selectedObjectIds } = get();
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) =>
          l.id === activeLayerId && l.vectorObjects
            ? { ...l, vectorObjects: distributeObjects(l.vectorObjects, selectedObjectIds, axis) }
            : l
        ),
      }),
      '오브젝트 균등 분배'
    );
  },

  autoLayoutSelectedObjects: (dir, gap = 20) => {
    const { activeLayerId, selectedObjectIds } = get();
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) =>
          l.id === activeLayerId && l.vectorObjects
            ? { ...l, vectorObjects: autoLayoutObjects(l.vectorObjects, selectedObjectIds, dir, gap) }
            : l
        ),
      }),
      '오토 레이아웃'
    );
  },

  booleanSelectedObjects: (op) => {
    const { doc, activeLayerId, selectedObjectIds } = get();
    const layer = doc.layers.find((l) => l.id === activeLayerId && Boolean(l.vectorObjects?.length));
    if (!layer?.vectorObjects || selectedObjectIds.length < 2) return;
    const objA = layer.vectorObjects.find((o) => o.id === selectedObjectIds[0]);
    const objB = layer.vectorObjects.find((o) => o.id === selectedObjectIds[1]);
    if (!objA || !objB) return;
    const result = performBooleanOp(objA, objB, op);
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) =>
          l.id === layer.id && l.vectorObjects
            ? {
                ...l,
                vectorObjects: [
                  ...l.vectorObjects.filter((o) => o.id !== objA.id && o.id !== objB.id),
                  result,
                ],
              }
            : l
        ),
      }),
      `불리언 ${op}`
    );
    set({ selectedObjectIds: [result.id] });
  },

  applyComicLayout: (preset) => {
    const { doc, activeLayerId, comicGutter } = get();
    const panels = createComicLayoutPreset(preset, doc.width, doc.height, comicGutter);
    const active = doc.layers.find((l) => l.id === activeLayerId);
    const target =
      (isDrawableLayer(active) && !active.locked ? active : undefined) ??
      doc.layers.find((l) => Boolean(l.comicPanels?.length));
    if (target) {
      get().updateLayer(target.id, { comicPanels: panels }, '만화 컷 템플릿 적용');
      set({ activeLayerId: target.id, hasDrawn: true });
    } else {
      get().addLayer('raster', undefined, { comicPanels: panels });
    }
  },

  setSelectedBubbleId: (selectedBubbleId) => set({ selectedBubbleId }),

  updateSpeechBubble: (layerId, bubbleId, patch) => {
    get().updateDoc((d) => ({
      ...d,
      layers: d.layers.map((l) =>
        l.id === layerId && l.comicBubbles
          ? { ...l, comicBubbles: l.comicBubbles.map((b) => (b.id === bubbleId ? { ...b, ...patch } : b)) }
          : l
      ),
    }));
  },

  duplicateSpeechBubble: (layerId, bubbleId) => {
    const layer = get().doc.layers.find((l) => l.id === layerId && l.comicBubbles);
    const src = layer?.comicBubbles?.find((b) => b.id === bubbleId);
    if (!layer || !src) return null;
    const copy: SpeechBubble = {
      ...structuredClone(src),
      id: uid('bbl'),
      x: src.x + 28,
      y: src.y + 28,
      tailX: src.tailX + 28,
      tailY: src.tailY + 28,
    };
    get().updateLayer(layerId, { comicBubbles: [...(layer.comicBubbles ?? []), copy] }, '말풍선 복제');
    set({ activeLayerId: layerId, selectedBubbleId: copy.id });
    return copy;
  },

  deleteSpeechBubble: (layerId, bubbleId) => {
    const layer = get().doc.layers.find((l) => l.id === layerId && l.comicBubbles);
    if (!layer?.comicBubbles) return;
    get().updateLayer(
      layerId,
      { comicBubbles: layer.comicBubbles.filter((b) => b.id !== bubbleId) },
      '말풍선 삭제'
    );
    set({ selectedBubbleId: null });
  },

  setSelectedPanelRef: (selectedPanelRef) => set({ selectedPanelRef }),

  addComicPanel: (layerId) => {
    const { doc, activeLayerId, comicGutter } = get();
    const w = Math.round(doc.width * 0.36);
    const h = Math.round(doc.height * 0.28);
    const x = Math.round((doc.width - w) / 2);
    const y = Math.round((doc.height - h) / 2);
    const newPanel: ComicPanel = {
      id: uid('pnl'),
      points: [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
      borderWidth: 6,
      borderColor: '#111317',
      fillColor: 'transparent',
      gutterWidth: comicGutter,
    };
    const explicit = layerId ? doc.layers.find((l) => l.id === layerId && isDrawableLayer(l) && !l.locked) : undefined;
    const active = doc.layers.find((l) => l.id === activeLayerId && isDrawableLayer(l) && !l.locked);
    const target = explicit ?? active ?? doc.layers.find((l) => Boolean(l.comicPanels?.length));
    if (target) {
      get().updateLayer(
        target.id,
        { comicPanels: [...(target.comicPanels ?? []), newPanel] },
        '만화 컷 추가'
      );
      set({
        activeLayerId: target.id,
        selectedPanelRef: { layerId: target.id, panelId: newPanel.id },
        selectedObjectIds: [],
        selectedBubbleId: null,
        activeTool: 'vector-select',
      });
    } else {
      const created = get().addLayer('raster', undefined, { comicPanels: [newPanel] });
      set({
        selectedPanelRef: { layerId: created.id, panelId: newPanel.id },
        activeTool: 'vector-select',
      });
    }
  },

  updateComicPanel: (layerId, panelId, patch, historyLabel) => {
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) =>
          l.id === layerId && l.comicPanels
            ? { ...l, comicPanels: l.comicPanels.map((p) => (p.id === panelId ? { ...p, ...patch } : p)) }
            : l
        ),
      }),
      historyLabel
    );
  },

  updateComicPanelsBatch: (layerId, panels, historyLabel) => {
    get().updateDoc(
      (d) => ({
        ...d,
        layers: d.layers.map((l) => (l.id === layerId ? { ...l, comicPanels: panels } : l)),
      }),
      historyLabel
    );
  },

  duplicateComicPanel: (layerId, panelId) => {
    const layer = get().doc.layers.find((l) => l.id === layerId && l.comicPanels);
    const src = layer?.comicPanels?.find((p) => p.id === panelId);
    if (!layer || !src) return null;
    const copy = moveComicPanel(structuredClone({ ...src, id: uid('pnl') }), 32, 32);
    get().updateLayer(layerId, { comicPanels: [...(layer.comicPanels ?? []), copy] }, '만화 컷 복제');
    set({ activeLayerId: layerId, selectedPanelRef: { layerId, panelId: copy.id } });
    return copy;
  },

  deleteComicPanel: (layerId, panelId) => {
    const layer = get().doc.layers.find((l) => l.id === layerId && l.comicPanels);
    if (!layer?.comicPanels) return;
    get().updateLayer(
      layerId,
      { comicPanels: layer.comicPanels.filter((p) => p.id !== panelId) },
      '만화 컷 삭제'
    );
    set({ selectedPanelRef: null });
  },

  splitComicPanelById: (layerId, panelId, dir) => {
    const layer = get().doc.layers.find((l) => l.id === layerId && l.comicPanels);
    const target = layer?.comicPanels?.find((p) => p.id === panelId);
    if (!layer?.comicPanels || !target) return;
    const b = getComicPanelBounds(target);
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    const p0 = dir === 'horizontal' ? { x: b.x - 100, y: cy } : { x: cx, y: b.y - 100 };
    const p1 = dir === 'horizontal' ? { x: b.x + b.width + 100, y: cy } : { x: cx, y: b.y + b.height + 100 };
    const pieces = splitComicPanel(target, p0, p1, get().comicGutter);
    if (pieces.length < 2) return;
    const nextPanels = layer.comicPanels.flatMap((p) => (p.id === panelId ? pieces : [p]));
    get().updateLayer(layerId, { comicPanels: nextPanels }, dir === 'horizontal' ? '만화 컷 가로 분할' : '만화 컷 세로 분할');
    set({ selectedPanelRef: { layerId, panelId: pieces[0].id } });
  },

  rectifyComicPanel: (layerId, panelId) => {
    const layer = get().doc.layers.find((l) => l.id === layerId && l.comicPanels);
    const target = layer?.comicPanels?.find((p) => p.id === panelId);
    if (!target) return;
    const b = getComicPanelBounds(target);
    get().updateComicPanel(
      layerId,
      panelId,
      {
        points: [
          { x: b.x, y: b.y },
          { x: b.x + b.width, y: b.y },
          { x: b.x + b.width, y: b.y + b.height },
          { x: b.x, y: b.y + b.height },
        ],
      },
      '만화 컷 직사각형화'
    );
  },

  applyStyleToAllPanels: (layerId, patch) => {
    const layer = get().doc.layers.find((l) => l.id === layerId && l.comicPanels);
    if (!layer?.comicPanels) return;
    const next = layer.comicPanels.map((p) => ({ ...p, ...patch }));
    get().updateLayer(layerId, { comicPanels: next }, '전체 컷 스타일 적용');
  },

  setCurrentFrame: (frame) => {
    const count = get().doc.animation.frameCount;
    const f = ((frame % count) + count) % count;
    set((s) => ({
      doc: { ...s.doc, animation: { ...s.doc.animation, currentFrame: f } },
      renderVersion: s.renderVersion + 1,
    }));
  },

  setAnimationFps: (fps) =>
    set((s) => ({
      doc: { ...s.doc, animation: { ...s.doc.animation, fps: Math.max(1, Math.min(30, fps)) } },
    })),

  toggleAnimationPlay: () => {
    const { doc, isPlayingAnimation } = get();
    if (!isPlayingAnimation && doc.animation.frameCount <= 1) return;
    set((s) => ({
      isPlayingAnimation: !s.isPlayingAnimation,
      renderVersion: s.renderVersion + 1,
    }));
  },
  toggleLoop: () =>
    set((s) => ({ doc: { ...s.doc, animation: { ...s.doc.animation, loop: !s.doc.animation.loop } } })),
  toggleOnionSkin: () =>
    set((s) => ({
      doc: {
        ...s.doc,
        animation: {
          ...s.doc.animation,
          onionSkin: { ...s.doc.animation.onionSkin, enabled: !s.doc.animation.onionSkin.enabled },
        },
      },
      renderVersion: s.renderVersion + 1,
    })),
  updateOnionSkin: (patch) =>
    set((s) => ({
      doc: {
        ...s.doc,
        animation: {
          ...s.doc.animation,
          onionSkin: { ...s.doc.animation.onionSkin, ...patch },
        },
      },
      renderVersion: s.renderVersion + 1,
    })),

  addAnimationFrame: () => {
    const s = get();
    const cur = s.doc.animation.currentFrame;
    const count = s.doc.animation.frameCount;
    const insertIdx = Math.min(count, cur + 1);
    let layers = s.doc.layers;

    if (!layers.some((l) => l.isAnimated && isDrawableLayer(l))) {
      const target =
        layers.find((l) => l.id === s.activeLayerId && isDrawableLayer(l)) ??
        [...layers].reverse().find((l) => isDrawableLayer(l));
      if (target) {
        if (engine.buffers.has(target.id)) {
          engine.buffers.duplicateKey(target.id, `${target.id}:${cur}`);
        }
        layers = layers.map((l) => (l.id === target.id ? { ...l, isAnimated: true } : l));
      }
    }

    for (const l of layers) {
      if (!l.isAnimated || !isDrawableLayer(l)) continue;
      for (let f = count - 1; f >= insertIdx; f--) {
        if (engine.buffers.has(`${l.id}:${f}`)) {
          engine.buffers.duplicateKey(`${l.id}:${f}`, `${l.id}:${f + 1}`);
        } else {
          engine.buffers.delete(`${l.id}:${f + 1}`);
        }
      }
      engine.buffers.delete(`${l.id}:${insertIdx}`);
    }

    set((prev) => ({
      isPlayingAnimation: false,
      doc: {
        ...prev.doc,
        layers,
        animation: {
          ...prev.doc.animation,
          enabled: true,
          frameCount: count + 1,
          currentFrame: insertIdx,
        },
      },
      renderVersion: prev.renderVersion + 1,
      saveStatus: 'dirty',
    }));
  },

  duplicateAnimationFrame: () => {
    const s = get();
    const cur = s.doc.animation.currentFrame;
    const count = s.doc.animation.frameCount;
    const insertIdx = Math.min(count, cur + 1);
    let layers = s.doc.layers;

    if (!layers.some((l) => l.isAnimated && isDrawableLayer(l))) {
      const target =
        layers.find((l) => l.id === s.activeLayerId && isDrawableLayer(l)) ??
        [...layers].reverse().find((l) => isDrawableLayer(l));
      if (target) {
        if (engine.buffers.has(target.id)) {
          engine.buffers.duplicateKey(target.id, `${target.id}:${cur}`);
        }
        layers = layers.map((l) => (l.id === target.id ? { ...l, isAnimated: true } : l));
      }
    }

    for (const l of layers) {
      if (!l.isAnimated || !isDrawableLayer(l)) continue;
      for (let f = count - 1; f >= insertIdx; f--) {
        if (engine.buffers.has(`${l.id}:${f}`)) {
          engine.buffers.duplicateKey(`${l.id}:${f}`, `${l.id}:${f + 1}`);
        } else {
          engine.buffers.delete(`${l.id}:${f + 1}`);
        }
      }
      if (engine.buffers.has(`${l.id}:${cur}`)) {
        engine.buffers.duplicateKey(`${l.id}:${cur}`, `${l.id}:${insertIdx}`);
      } else {
        engine.buffers.delete(`${l.id}:${insertIdx}`);
      }
    }

    set((prev) => ({
      isPlayingAnimation: false,
      doc: {
        ...prev.doc,
        layers,
        animation: {
          ...prev.doc.animation,
          enabled: true,
          frameCount: count + 1,
          currentFrame: insertIdx,
        },
      },
      renderVersion: prev.renderVersion + 1,
      saveStatus: 'dirty',
    }));
  },

  clearAnimationFrame: () => {
    const { doc, activeLayerId, lang, showToast } = get();
    const layer = doc.layers.find((l) => l.id === activeLayerId);
    if (!isDrawableLayer(layer)) {
      showToast(lang === 'ko' ? '그리기 가능한 레이어를 선택하세요' : 'Select a drawable layer');
      return;
    }
    if (layer.locked) {
      showToast(lang === 'ko' ? '잠긴 레이어입니다' : 'Layer is locked');
      return;
    }
    const key = engine.buffers.getBufferKey(layer.id, layer.isAnimated, doc.animation.currentFrame, false);
    const buf = engine.buffers.getOrCreate(key, doc.width, doc.height);
    const ctx = buf.getContext('2d');
    if (!ctx) return;
    const before = ctx.getImageData(0, 0, buf.width, buf.height);
    ctx.clearRect(0, 0, buf.width, buf.height);
    const after = ctx.getImageData(0, 0, buf.width, buf.height);
    get().pushRasterHistory(
      lang === 'ko' ? `프레임 ${doc.animation.currentFrame + 1} 비우기` : `Clear Frame ${doc.animation.currentFrame + 1}`,
      key,
      { x: 0, y: 0, w: buf.width, h: buf.height },
      before,
      after
    );
    get().bumpRender();
  },

  moveAnimationFrame: (dir) => {
    const { doc, lang, showToast } = get();
    const cur = doc.animation.currentFrame;
    const target = cur + dir;
    if (target < 0 || target >= doc.animation.frameCount) return;
    for (const l of doc.layers) {
      if (!l.isAnimated || !isDrawableLayer(l)) continue;
      const keyA = `${l.id}:${cur}`;
      const keyB = `${l.id}:${target}`;
      const bufA = engine.buffers.get(keyA);
      const bufB = engine.buffers.get(keyB);
      if (bufA) engine.buffers.set(keyB, bufA);
      else engine.buffers.delete(keyB);
      if (bufB) engine.buffers.set(keyA, bufB);
      else engine.buffers.delete(keyA);
    }
    set((s) => ({
      doc: { ...s.doc, animation: { ...s.doc.animation, currentFrame: target } },
      renderVersion: s.renderVersion + 1,
      saveStatus: 'dirty',
    }));
    showToast(lang === 'ko' ? `프레임 ${cur + 1} ↔ ${target + 1} 이동` : `Swapped frame ${cur + 1} ↔ ${target + 1}`);
  },

  deleteAnimationFrame: () => {
    const { doc } = get();
    if (doc.animation.frameCount <= 1) return;
    const cur = doc.animation.currentFrame;
    const nextCount = doc.animation.frameCount - 1;
    for (const l of doc.layers) {
      if (!l.isAnimated) continue;
      for (let f = cur; f < nextCount; f++) {
        if (engine.buffers.has(`${l.id}:${f + 1}`)) {
          engine.buffers.duplicateKey(`${l.id}:${f + 1}`, `${l.id}:${f}`);
        } else {
          engine.buffers.delete(`${l.id}:${f}`);
        }
      }
      engine.buffers.delete(`${l.id}:${nextCount}`);
    }
    set((s) => ({
      isPlayingAnimation: false,
      doc: { ...s.doc, animation: { ...s.doc.animation, frameCount: nextCount, currentFrame: Math.min(cur, nextCount - 1) } },
      renderVersion: s.renderVersion + 1,
      saveStatus: 'dirty',
    }));
  },

  toggleLayerAnimated: (id) => {
    const { doc } = get();
    const layer = doc.layers.find((l) => l.id === id);
    if (!isDrawableLayer(layer)) return;
    const enabling = !layer.isAnimated;
    if (enabling) {
      const cur = doc.animation.currentFrame;
      engine.buffers.duplicateKey(layer.id, `${layer.id}:${cur}`);
    } else {
      engine.buffers.duplicateKey(`${layer.id}:${doc.animation.currentFrame}`, layer.id);
    }
    get().updateDoc((d) => ({
      ...d,
      animation: { ...d.animation, enabled: enabling ? true : d.animation.enabled },
      layers: d.layers.map((l) => (l.id === id ? { ...l, isAnimated: enabling } : l)),
    }));
    set({ showTimeline: enabling ? true : get().showTimeline });
  },

  goHome: async () => {
    const st = get();
    if (st.hasOpenedProject) {
      if (autosaveTimer !== null) {
        window.clearTimeout(autosaveTimer);
        autosaveTimer = null;
      }
      await get().persistNow(false);
    }
    set({
      viewMode: 'home',
      activeModal: null,
      mobileSheet: null,
      editingTextLayerId: null,
      editingBubbleRef: null,
      showCommandPalette: false,
      showRadialMenu: false,
      isPlayingAnimation: false,
    });
  },

  enterStudio: () => {
    set((s) => ({
      viewMode: 'studio',
      hasOpenedProject: true,
      fitTrigger: s.fitTrigger + 1,
    }));
  },

  markCurrentProjectDeleted: (id) => {
    if (get().doc.id === id) {
      set({ hasOpenedProject: false });
    }
  },

  newProject: (name, width, height, dpi, bg, options) => {
    const doc = createBlankDocument(name, width, height, dpi, bg);
    const isAnim = Boolean(options?.animation);
    if (isAnim) {
      doc.animation.enabled = true;
      doc.animation.fps = options?.fps ?? 12;
      doc.animation.frameCount = options?.frameCount ?? 6;
      doc.animation.currentFrame = 0;
      const firstLayer = doc.layers[doc.layers.length - 1];
      if (firstLayer && isDrawableLayer(firstLayer)) {
        firstLayer.isAnimated = true;
        engine.buffers.getOrCreate(`${firstLayer.id}:0`, width, height);
      }
    }
    set((s) => ({
      doc,
      activeLayerId: doc.layers[doc.layers.length - 1].id,
      editingMaskLayerId: null,
      selectedObjectIds: [],
      selectedNodeIndex: null,
      selectedBubbleId: null,
      selectedPanelRef: null,
      hasDrawn: false,
      dismissedQuickStart: false,
      isPlayingAnimation: false,
      showTimeline: isAnim,
      studioPreset: isAnim ? 'animation' : 'illustration',
      viewMode: 'studio',
      hasOpenedProject: true,
      activeModal: null,
      renderVersion: s.renderVersion + 1,
      historyVersion: s.historyVersion + 1,
      fitTrigger: s.fitTrigger + 1,
      saveStatus: 'dirty',
    }));
    void get().persistNow(false);
  },

  loadShowcase: () => {
    const doc = buildShowcaseDocument(engine.buffers);
    engine.selection.resize(doc.width, doc.height);
    engine.history.clear();
    engine.timelapse.clear();
    const rendered = engine.compositor.render(doc, { includeChecker: false });
    engine.timelapse.capture(rendered, true);
    set((s) => ({
      doc,
      activeLayerId: doc.layers[4].id,
      editingMaskLayerId: null,
      selectedObjectIds: [],
      selectedNodeIndex: null,
      selectedBubbleId: null,
      selectedPanelRef: null,
      hasDrawn: true,
      dismissedQuickStart: true,
      isPlayingAnimation: false,
      showTimeline: true,
      viewMode: 'studio',
      hasOpenedProject: true,
      activeModal: null,
      studioPreset: 'illustration',
      renderVersion: s.renderVersion + 1,
      historyVersion: s.historyVersion + 1,
      fitTrigger: s.fitTrigger + 1,
    }));
    void get().persistNow(false);
  },

  loadTemplate: (templateId) => {
    const tpl = STUDIO_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const nextDoc = tpl.build(engine.buffers);
    engine.selection.resize(nextDoc.width, nextDoc.height);
    engine.history.clear();
    engine.timelapse.clear();
    const isAnim = Boolean(nextDoc.animation.enabled);
    set((s) => ({
      doc: nextDoc,
      activeLayerId: nextDoc.layers[nextDoc.layers.length - 1]?.id ?? '',
      editingMaskLayerId: null,
      selectedObjectIds: [],
      selectedNodeIndex: null,
      selectedBubbleId: null,
      selectedPanelRef: null,
      hasDrawn: true,
      dismissedQuickStart: true,
      isPlayingAnimation: false,
      showTimeline: isAnim,
      studioPreset: isAnim ? 'animation' : 'illustration',
      viewMode: 'studio',
      hasOpenedProject: true,
      activeModal: null,
      renderVersion: s.renderVersion + 1,
      historyVersion: s.historyVersion + 1,
      fitTrigger: s.fitTrigger + 1,
      saveStatus: 'dirty',
    }));
    void get().persistNow(false);
    get().showToast(get().lang === 'ko' ? `"${tpl.nameKo}" 템플릿 열림` : `Opened "${tpl.nameEn}"`);
  },

  loadSerializedProject: async (payload) => {
    engine.buffers.setDimensions(payload.doc.width, payload.doc.height);
    await engine.buffers.hydrateAll(payload.rasterData || {});
    engine.selection.resize(payload.doc.width, payload.doc.height);
    engine.history.clear();
    engine.timelapse.clear();
    set((s) => ({
      doc: payload.doc,
      activeLayerId: payload.doc.layers[payload.doc.layers.length - 1]?.id ?? '',
      editingMaskLayerId: null,
      selectedObjectIds: [],
      selectedNodeIndex: null,
      selectedBubbleId: null,
      selectedPanelRef: null,
      hasDrawn: true,
      dismissedQuickStart: true,
      viewMode: 'studio',
      hasOpenedProject: true,
      activeModal: null,
      showTimeline: payload.doc.animation.enabled,
      renderVersion: s.renderVersion + 1,
      historyVersion: s.historyVersion + 1,
      fitTrigger: s.fitTrigger + 1,
      saveStatus: 'saved',
    }));
  },

  loadProjectById: async (id) => {
    const payload = await loadProjectFromDB(id);
    if (payload) await get().loadSerializedProject(payload);
  },

  replaceDocument: (doc) => {
    engine.selection.resize(doc.width, doc.height);
    engine.history.clear();
    set((s) => ({
      doc,
      activeLayerId: doc.layers[doc.layers.length - 1]?.id ?? '',
      selectedObjectIds: [],
      selectedNodeIndex: null,
      selectedBubbleId: null,
      selectedPanelRef: null,
      hasDrawn: true,
      dismissedQuickStart: true,
      viewMode: 'studio',
      hasOpenedProject: true,
      activeModal: null,
      renderVersion: s.renderVersion + 1,
      historyVersion: s.historyVersion + 1,
      fitTrigger: s.fitTrigger + 1,
    }));
    void get().persistNow(false);
  },

  persistNow: async (notify = false) => {
    const { doc, lang, showToast } = get();
    set({ saveStatus: 'saving' });
    try {
      const payload = serializeDocument(doc, engine.buffers, engine.compositor);
      await saveProjectToDB(payload);
      set({ saveStatus: 'saved' });
      if (notify) showToast(lang === 'ko' ? '로컬에 저장되었습니다' : 'Saved locally');
    } catch {
      set({ saveStatus: 'dirty' });
      if (notify) showToast(lang === 'ko' ? '저장에 실패했습니다' : 'Save failed');
    }
  },
}));

export const getBlendModeList = (): BlendMode[] => [
  'source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
  'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference',
  'exclusion', 'hue', 'saturation', 'color', 'luminosity', 'lighter',
  'linear-burn', 'linear-light', 'pin-light', 'subtract', 'divide',
];

export { BRUSH_PRESETS };

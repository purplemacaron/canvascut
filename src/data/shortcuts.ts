export type ShortcutCategory = 'tool' | 'brush' | 'edit' | 'file' | 'view';

export type ShortcutActionId =
  | 'tool:brush'
  | 'tool:eraser'
  | 'tool:smudge'
  | 'tool:fill'
  | 'tool:gradient'
  | 'tool:liquify'
  | 'tool:eyedropper'
  | 'tool:vector-select'
  | 'tool:node-edit'
  | 'tool:pen'
  | 'tool:shape'
  | 'tool:frame'
  | 'tool:text'
  | 'tool:panel-knife'
  | 'tool:bubble'
  | 'tool:select-rect'
  | 'tool:select-ellipse'
  | 'tool:lasso'
  | 'tool:magic-wand'
  | 'tool:transform'
  | 'tool:hand'
  | 'tool:zoom'
  | 'tool:rotate'
  | 'brush:size-down'
  | 'brush:size-up'
  | 'color:swap'
  | 'color:transparent'
  | 'edit:undo'
  | 'edit:redo'
  | 'edit:redo-alt'
  | 'edit:copy'
  | 'edit:cut'
  | 'edit:paste'
  | 'edit:select-all'
  | 'edit:deselect'
  | 'edit:invert-selection'
  | 'edit:clear'
  | 'file:open'
  | 'file:save'
  | 'file:export'
  | 'ui:command-palette'
  | 'ui:shortcuts'
  | 'view:radial-menu'
  | 'view:toggle-simple'
  | 'view:fit'
  | 'view:flip-h'
  | 'view:flip-v'
  | 'view:timeline'
  | 'view:filter'
  | 'view:reference'
  | 'canvas:resize';

export type ShortcutMap = Record<ShortcutActionId, string>;

export interface ShortcutActionDef {
  id: ShortcutActionId;
  category: ShortcutCategory;
  labelKo: string;
  labelEn: string;
  defaultKey: string;
  allowInInput?: boolean;
}

export const SHORTCUT_ACTIONS: ShortcutActionDef[] = [
  // Tools (23)
  { id: 'tool:brush', category: 'tool', labelKo: '브러시', labelEn: 'Brush', defaultKey: 'b' },
  { id: 'tool:eraser', category: 'tool', labelKo: '지우개', labelEn: 'Eraser', defaultKey: 'e' },
  { id: 'tool:smudge', category: 'tool', labelKo: '스머지', labelEn: 'Smudge', defaultKey: 's' },
  { id: 'tool:fill', category: 'tool', labelKo: '채우기', labelEn: 'Paint Bucket', defaultKey: 'g' },
  { id: 'tool:gradient', category: 'tool', labelKo: '그라데이션', labelEn: 'Gradient', defaultKey: 'shift+g' },
  { id: 'tool:liquify', category: 'tool', labelKo: '리퀴파이', labelEn: 'Liquify', defaultKey: 'y' },
  { id: 'tool:eyedropper', category: 'tool', labelKo: '스포이드', labelEn: 'Eyedropper', defaultKey: 'i' },
  { id: 'tool:vector-select', category: 'tool', labelKo: '선택 · 크기 조절', labelEn: 'Select & Resize', defaultKey: 'v' },
  { id: 'tool:node-edit', category: 'tool', labelKo: '노드 편집', labelEn: 'Node Edit', defaultKey: 'a' },
  { id: 'tool:pen', category: 'tool', labelKo: '펜 (베지어)', labelEn: 'Pen', defaultKey: 'p' },
  { id: 'tool:shape', category: 'tool', labelKo: '도형', labelEn: 'Shape', defaultKey: 'u' },
  { id: 'tool:frame', category: 'tool', labelKo: '프레임', labelEn: 'Frame', defaultKey: 'f' },
  { id: 'tool:text', category: 'tool', labelKo: '텍스트', labelEn: 'Text', defaultKey: 't' },
  { id: 'tool:panel-knife', category: 'tool', labelKo: '컷 분할', labelEn: 'Panel Knife', defaultKey: 'k' },
  { id: 'tool:bubble', category: 'tool', labelKo: '말풍선', labelEn: 'Speech Bubble', defaultKey: 'o' },
  { id: 'tool:select-rect', category: 'tool', labelKo: '사각 선택', labelEn: 'Rect Select', defaultKey: 'm' },
  { id: 'tool:select-ellipse', category: 'tool', labelKo: '원형 선택', labelEn: 'Ellipse Select', defaultKey: 'j' },
  { id: 'tool:lasso', category: 'tool', labelKo: '올가미', labelEn: 'Lasso', defaultKey: 'l' },
  { id: 'tool:magic-wand', category: 'tool', labelKo: '자동 선택', labelEn: 'Magic Wand', defaultKey: 'w' },
  { id: 'tool:transform', category: 'tool', labelKo: '자유 변형', labelEn: 'Transform', defaultKey: 'mod+t' },
  { id: 'tool:hand', category: 'tool', labelKo: '손바닥 이동', labelEn: 'Hand Pan', defaultKey: 'h' },
  { id: 'tool:zoom', category: 'tool', labelKo: '확대/축소', labelEn: 'Zoom', defaultKey: 'z' },
  { id: 'tool:rotate', category: 'tool', labelKo: '캔버스 회전', labelEn: 'Rotate Canvas', defaultKey: 'r' },

  // Brush & Color (4)
  { id: 'brush:size-down', category: 'brush', labelKo: '브러시 크기 축소', labelEn: 'Decrease Brush Size', defaultKey: '[' },
  { id: 'brush:size-up', category: 'brush', labelKo: '브러시 크기 확대', labelEn: 'Increase Brush Size', defaultKey: ']' },
  { id: 'color:swap', category: 'brush', labelKo: '전경/배경색 전환', labelEn: 'Swap Colors', defaultKey: 'x' },
  { id: 'color:transparent', category: 'brush', labelKo: '투명색 페인팅', labelEn: 'Transparent Paint', defaultKey: 'c' },

  // Edit & Selection (11)
  { id: 'edit:undo', category: 'edit', labelKo: '실행 취소', labelEn: 'Undo', defaultKey: 'mod+z' },
  { id: 'edit:redo', category: 'edit', labelKo: '다시 실행', labelEn: 'Redo', defaultKey: 'mod+y' },
  { id: 'edit:redo-alt', category: 'edit', labelKo: '다시 실행 (보조)', labelEn: 'Redo (Alt)', defaultKey: 'mod+shift+z' },
  { id: 'edit:copy', category: 'edit', labelKo: '복사', labelEn: 'Copy', defaultKey: 'mod+c' },
  { id: 'edit:cut', category: 'edit', labelKo: '잘라내기', labelEn: 'Cut', defaultKey: 'mod+x' },
  { id: 'edit:paste', category: 'edit', labelKo: '붙여넣기', labelEn: 'Paste', defaultKey: 'mod+v' },
  { id: 'edit:select-all', category: 'edit', labelKo: '전체 선택', labelEn: 'Select All', defaultKey: 'mod+a' },
  { id: 'edit:deselect', category: 'edit', labelKo: '선택 해제', labelEn: 'Deselect', defaultKey: 'mod+d' },
  { id: 'edit:invert-selection', category: 'edit', labelKo: '선택 반전', labelEn: 'Invert Selection', defaultKey: 'mod+shift+i' },
  { id: 'edit:clear', category: 'edit', labelKo: '삭제 / 레이어 비우기', labelEn: 'Delete / Clear', defaultKey: 'delete' },
  { id: 'canvas:resize', category: 'edit', labelKo: '캔버스 크기 조정', labelEn: 'Resize Canvas', defaultKey: 'mod+alt+c', allowInInput: true },

  // File & Windows (5)
  { id: 'file:open', category: 'file', labelKo: '프로젝트 열기', labelEn: 'Open Project', defaultKey: 'mod+o', allowInInput: true },
  { id: 'file:save', category: 'file', labelKo: '저장', labelEn: 'Save', defaultKey: 'mod+s', allowInInput: true },
  { id: 'file:export', category: 'file', labelKo: '내보내기', labelEn: 'Export', defaultKey: 'mod+shift+e', allowInInput: true },
  { id: 'ui:command-palette', category: 'file', labelKo: '빠른 명령 검색', labelEn: 'Command Palette', defaultKey: 'mod+k', allowInInput: true },
  { id: 'ui:shortcuts', category: 'file', labelKo: '단축키 설정', labelEn: 'Keyboard Shortcuts', defaultKey: 'mod+,', allowInInput: true },

  // View & Workspace (8)
  { id: 'view:radial-menu', category: 'view', labelKo: '퀵 방사형 메뉴', labelEn: 'Radial Menu', defaultKey: 'q' },
  { id: 'view:toggle-simple', category: 'view', labelKo: '심플 / 스튜디오 전환', labelEn: 'Toggle Simple Mode', defaultKey: 'tab' },
  { id: 'view:fit', category: 'view', labelKo: '화면 맞춤', labelEn: 'Fit to Screen', defaultKey: 'mod+0' },
  { id: 'view:flip-h', category: 'view', labelKo: '좌우 반전', labelEn: 'Flip Horizontal', defaultKey: 'shift+h' },
  { id: 'view:flip-v', category: 'view', labelKo: '상하 반전', labelEn: 'Flip Vertical', defaultKey: 'shift+v' },
  { id: 'view:timeline', category: 'view', labelKo: '타임라인 토글', labelEn: 'Toggle Timeline', defaultKey: 'alt+t' },
  { id: 'view:filter', category: 'view', labelKo: '색보정 · 필터', labelEn: 'Adjustments & Filters', defaultKey: 'mod+shift+f' },
  { id: 'view:reference', category: 'view', labelKo: '참고 자료 창', labelEn: 'Reference Window', defaultKey: 'alt+r' },
];

export const DEFAULT_SHORTCUTS: ShortcutMap = SHORTCUT_ACTIONS.reduce((acc, a) => {
  acc[a.id] = a.defaultKey;
  return acc;
}, {} as ShortcutMap);

export const CLIP_STUDIO_SHORTCUTS: ShortcutMap = {
  ...DEFAULT_SHORTCUTS,
  'tool:brush': 'p',
  'tool:pen': 'u',
  'tool:shape': 'shift+u',
  'tool:smudge': 'j',
  'tool:liquify': 'y',
  'tool:gradient': 'shift+g',
  'tool:panel-knife': 'k',
  'tool:vector-select': 'o',
  'tool:bubble': 'shift+t',
  'tool:select-ellipse': 'shift+m',
  'tool:magic-wand': 'w',
  'view:fit': 'mod+0',
};

export const PHOTOSHOP_SHORTCUTS: ShortcutMap = {
  ...DEFAULT_SHORTCUTS,
  'tool:brush': 'b',
  'tool:eraser': 'e',
  'tool:smudge': 'r',
  'tool:rotate': 'shift+r',
  'tool:fill': 'g',
  'tool:gradient': 'shift+g',
  'tool:eyedropper': 'i',
  'tool:vector-select': 'v',
  'tool:node-edit': 'a',
  'tool:pen': 'p',
  'tool:shape': 'u',
  'tool:text': 't',
  'tool:select-rect': 'm',
  'tool:select-ellipse': 'shift+m',
  'tool:lasso': 'l',
  'tool:magic-wand': 'w',
  'tool:hand': 'h',
  'tool:zoom': 'z',
  'tool:liquify': 'shift+mod+x',
  'edit:deselect': 'mod+d',
  'edit:invert-selection': 'mod+shift+i',
};

const CODE_KEY_MAP: Record<string, string> = {
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Minus: '-',
  Equal: '=',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Tab: 'tab',
  Space: 'space',
  Enter: 'enter',
  Delete: 'delete',
  Backspace: 'backspace',
  ArrowUp: 'arrowup',
  ArrowDown: 'arrowdown',
  ArrowLeft: 'arrowleft',
  ArrowRight: 'arrowright',
};

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight']);

/**
 * Korean-IME-proof physical key combo normalizer.
 * Prefers e.code (KeyA..KeyZ, Digit0..Digit9, brackets, etc.) so shortcuts work while Hangul IME is active.
 */
export function eventToCombo(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key) || MODIFIER_KEYS.has(e.code)) return null;

  let key = '';
  if (e.code && e.code.startsWith('Key') && e.code.length === 4) {
    key = e.code.slice(3).toLowerCase();
  } else if (e.code && e.code.startsWith('Digit') && e.code.length === 6) {
    key = e.code.slice(5);
  } else if (e.code && /^F([1-9]|1[0-2])$/.test(e.code)) {
    key = e.code.toLowerCase();
  } else if (e.code && CODE_KEY_MAP[e.code]) {
    key = CODE_KEY_MAP[e.code];
  } else if (e.key && e.key.length === 1) {
    key = e.key.toLowerCase();
  } else if (e.key) {
    key = e.key.toLowerCase();
  }

  if (!key || key === 'process' || key === 'unidentified') return null;

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('mod');
  if (e.altKey) parts.push('alt');
  if (e.shiftKey) parts.push('shift');
  parts.push(key);
  return parts.join('+');
}

const DISPLAY_KEY_MAP: Record<string, string> = {
  mod: 'Ctrl',
  ctrl: 'Ctrl',
  alt: 'Alt',
  shift: 'Shift',
  tab: 'Tab',
  space: 'Space',
  enter: 'Enter',
  delete: 'Del',
  backspace: 'Backspace',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
};

export function formatShortcut(combo?: string): string {
  if (!combo) return '';
  return combo
    .split('+')
    .map((p) => DISPLAY_KEY_MAP[p] ?? (p.length === 1 ? p.toUpperCase() : p))
    .join('+');
}

export function getActionDef(id: ShortcutActionId): ShortcutActionDef | undefined {
  return SHORTCUT_ACTIONS.find((a) => a.id === id);
}

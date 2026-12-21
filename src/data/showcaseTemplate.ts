import type { CanvasCutDocument } from '../types/document';
import { createDefaultAnimation, createDefaultRulers, createLayer, uid } from '../types/document';
import type { BufferManager } from '../engine/BufferManager';

/**
 * Generates an authentic multi-layer illustration & manga study sample.
 */
export function buildShowcaseDocument(buffers: BufferManager): CanvasCutDocument {
  const w = 1440;
  const h = 960;
  buffers.setDimensions(w, h);
  buffers.clearAll();

  const skyLayer = createLayer('raster', '하늘 그라데이션');
  const skyBuf = buffers.getOrCreate(skyLayer.id, w, h);
  const sctx = skyBuf.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0c1b33');
  grad.addColorStop(0.36, '#1f4e79');
  grad.addColorStop(0.68, '#d97736');
  grad.addColorStop(0.88, '#f5c26b');
  grad.addColorStop(1, '#261c24');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, w, h);

  const sunGrad = sctx.createRadialGradient(w * 0.56, h * 0.44, 15, w * 0.56, h * 0.44, 290);
  sunGrad.addColorStop(0, 'rgba(255, 248, 214, 0.96)');
  sunGrad.addColorStop(0.28, 'rgba(255, 198, 102, 0.7)');
  sunGrad.addColorStop(1, 'rgba(255, 140, 66, 0)');
  sctx.fillStyle = sunGrad;
  sctx.beginPath();
  sctx.arc(w * 0.56, h * 0.44, 290, 0, Math.PI * 2);
  sctx.fill();

  sctx.fillStyle = '#fff3cf';
  sctx.beginPath();
  sctx.arc(w * 0.56, h * 0.44, 102, 0, Math.PI * 2);
  sctx.fill();

  const cityLayer = createLayer('raster', '도시 실루엣');
  const cityBuf = buffers.getOrCreate(cityLayer.id, w, h);
  const cctx = cityBuf.getContext('2d')!;
  cctx.fillStyle = '#142033';
  cctx.beginPath();
  cctx.moveTo(0, h * 0.72);
  cctx.lineTo(w * 0.14, h * 0.56);
  cctx.lineTo(w * 0.28, h * 0.65);
  cctx.lineTo(w * 0.45, h * 0.52);
  cctx.lineTo(w * 0.68, h * 0.62);
  cctx.lineTo(w * 0.86, h * 0.5);
  cctx.lineTo(w, h * 0.66);
  cctx.lineTo(w, h);
  cctx.lineTo(0, h);
  cctx.closePath();
  cctx.fill();

  const buildings = [
    [40, 610, 90, 350],
    [140, 540, 110, 420],
    [270, 640, 80, 320],
    [360, 580, 100, 380],
    [980, 550, 110, 410],
    [1105, 490, 95, 470],
    [1220, 600, 100, 360],
    [1330, 530, 85, 430],
  ];
  for (const [bx, by, bw, bh] of buildings) {
    cctx.fillStyle = '#0c111a';
    cctx.fillRect(bx, by, bw, bh);
    cctx.fillStyle = '#f5c26b';
    for (let wy = by + 22; wy < h - 40; wy += 28) {
      for (let wx = bx + 14; wx < bx + bw - 16; wx += 22) {
        if ((wx * 7 + wy * 3) % 5 < 2) {
          cctx.globalAlpha = 0.72;
          cctx.fillRect(wx, wy, 10, 14);
        }
      }
    }
    cctx.globalAlpha = 1;
  }

  const toneLayer = createLayer('raster', '스크린톤 음영', {
    opacity: 0.42,
    effects: {
      border: { enabled: false, width: 3, color: '#ffffff' },
      dropShadow: { enabled: false, offsetX: 6, offsetY: 8, blur: 14, color: '#000000', opacity: 0.45 },
      outerGlow: { enabled: false, blur: 16, color: '#2f80ed', opacity: 0.7 },
      screentone: { enabled: true, pattern: 'dot', frequency: 24, angle: 45, contrast: 1.15, color: '#0b101b' },
    },
  });
  const toneBuf = buffers.getOrCreate(toneLayer.id, w, h);
  const tctx = toneBuf.getContext('2d')!;
  const tGrad = tctx.createLinearGradient(0, h * 0.6, 0, h);
  tGrad.addColorStop(0, 'rgba(0,0,0,0)');
  tGrad.addColorStop(1, 'rgba(0,0,0,0.85)');
  tctx.fillStyle = tGrad;
  tctx.fillRect(0, 0, w, h);

  const speedLayer = createLayer('speedline', '집중선', {
    opacity: 0.22,
    speedlineData: {
      kind: 'focus',
      centerX: w * 0.56,
      centerY: h * 0.44,
      innerRadius: 220,
      outerRadius: 980,
      angle: 0,
      density: 72,
      lineWidth: 2.8,
      taper: 0.9,
      jitter: 0.35,
      color: '#fff6dc',
      seed: 2026,
    },
  });

  const vectorLayer = createLayer('vector', '벡터 프레임', {
    vectorObjects: [
      {
        id: uid('vec'),
        name: 'Title Card',
        kind: 'rect',
        x: 78,
        y: 86,
        width: 348,
        height: 158,
        rotation: 0,
        opacity: 0.92,
        blendMode: 'source-over',
        fill: {
          type: 'linear-gradient',
          color: '#1b2638',
          angle: 135,
          stops: [
            { offset: 0, color: '#141c2b' },
            { offset: 1, color: '#24344d' },
          ],
        },
        stroke: '',
        strokeWidth: 0,
        strokeDash: [],
        visible: true,
        cornerRadius: 8,
      },
      {
        id: uid('vec'),
        name: 'Issue Tag',
        kind: 'rect',
        x: 108,
        y: 112,
        width: 96,
        height: 24,
        rotation: 0,
        opacity: 1,
        blendMode: 'source-over',
        fill: { type: 'solid', color: '#2f80ed' },
        stroke: '',
        strokeWidth: 0,
        strokeDash: [],
        visible: true,
        cornerRadius: 3,
      },
    ],
  });

  const textLayer = createLayer('text', '타이틀 텍스트', {
    textData: {
      text: '07:00 PM\nSEVENTH AVE',
      x: 108,
      y: 152,
      fontSize: 34,
      fontFamily: "'Pretendard Variable', 'Pretendard', sans-serif",
      fontWeight: 800,
      italic: false,
      color: '#ffffff',
      align: 'left',
      letterSpacing: -0.5,
      lineHeight: 1.18,
      outlineWidth: 0,
      outlineColor: '#000000',
      vertical: false,
      rotation: 0,
    },
  });

  const badgeText = createLayer('text', '이슈 라벨', {
    textData: {
      text: 'ISSUE 07',
      x: 156,
      y: 117,
      fontSize: 12,
      fontFamily: "'Pretendard Variable', 'Pretendard', sans-serif",
      fontWeight: 700,
      italic: false,
      color: '#ffffff',
      align: 'center',
      letterSpacing: 1,
      lineHeight: 1.1,
      outlineWidth: 0,
      outlineColor: '#000000',
      vertical: false,
      rotation: 0,
    },
  });

  const panelLayer = createLayer('comic-panel', '만화 컷 테두리', {
    comicPanels: [
      {
        id: uid('pnl'),
        points: [
          { x: 34, y: 34 },
          { x: w - 34, y: 34 },
          { x: w - 34, y: h - 34 },
          { x: 34, y: h - 34 },
        ],
        borderWidth: 8,
        borderColor: '#0b0e14',
        fillColor: 'transparent',
        gutterWidth: 20,
      },
    ],
  });

  const bubbleLayer = createLayer('comic-bubble', '말풍선', {
    comicBubbles: [
      {
        id: uid('bbl'),
        style: 'oval',
        x: 1110,
        y: 340,
        width: 280,
        height: 140,
        tailX: 950,
        tailY: 410,
        hasTail: true,
        fillColor: '#ffffff',
        strokeColor: '#0b0e14',
        strokeWidth: 4,
        text: '노을이 꽤\n붉게 졌네...',
        fontSize: 26,
        fontFamily: "'Pretendard Variable', 'Pretendard', sans-serif",
        textColor: '#0b0e14',
        vertical: false,
      },
    ],
  });

  const animLayer = createLayer('raster', '빛 반짝임', {
    isAnimated: true,
  });
  for (let f = 0; f < 6; f++) {
    const fCanvas = buffers.getOrCreate(`${animLayer.id}:${f}`, w, h);
    const fctx = fCanvas.getContext('2d')!;
    const cx = w * 0.56 + Math.cos((f / 6) * Math.PI * 2) * 160;
    const cy = h * 0.44 + Math.sin((f / 6) * Math.PI * 2) * 78;
    const r = 18 + Math.sin((f / 6) * Math.PI * 2) * 8;
    const g = fctx.createRadialGradient(cx, cy, 2, cx, cy, r * 2.2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(251,191,36,0.85)');
    g.addColorStop(1, 'rgba(251,191,36,0)');
    fctx.fillStyle = g;
    fctx.beginPath();
    fctx.arc(cx, cy, r * 2.2, 0, Math.PI * 2);
    fctx.fill();
  }

  return {
    id: uid('doc'),
    name: '저녁 일곱 시',
    width: w,
    height: h,
    dpi: 300,
    backgroundColor: '#ffffff',
    cmykProof: false,
    layers: [
      skyLayer,
      cityLayer,
      toneLayer,
      speedLayer,
      vectorLayer,
      textLayer,
      badgeText,
      panelLayer,
      bubbleLayer,
      animLayer,
    ],
    rulers: createDefaultRulers(w, h),
    animation: {
      ...createDefaultAnimation(),
      enabled: true,
      fps: 8,
      frameCount: 6,
      currentFrame: 0,
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

import type { FontFamilyKey, PenBrushType, Point, TextAnnotation } from '../types/pdf';

export interface FontOption {
  key: FontFamilyKey;
  label: string;
  category: string;
  cssFamily: string;
}

export const FONT_OPTIONS: FontOption[] = [
  {
    key: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    category: 'Sans-Serif Modern',
    cssFamily: '"Plus Jakarta Sans", Helvetica, Arial, sans-serif',
  },
  {
    key: 'dm-sans',
    label: 'DM Sans',
    category: 'Sans-Serif Geometris',
    cssFamily: '"DM Sans", Helvetica, Arial, sans-serif',
  },
  {
    key: 'montserrat',
    label: 'Montserrat',
    category: 'Sans-Serif Tegas',
    cssFamily: '"Montserrat", Helvetica, Arial, sans-serif',
  },
  {
    key: 'poppins',
    label: 'Poppins',
    category: 'Sans-Serif Bulat',
    cssFamily: '"Poppins", Helvetica, Arial, sans-serif',
  },
  {
    key: 'lora',
    label: 'Lora',
    category: 'Serif Editorial',
    cssFamily: '"Lora", Georgia, serif',
  },
  {
    key: 'playfair',
    label: 'Playfair Display',
    category: 'Serif Klasik',
    cssFamily: '"Playfair Display", Georgia, serif',
  },
  {
    key: 'merriweather',
    label: 'Merriweather',
    category: 'Serif Buku',
    cssFamily: '"Merriweather", Georgia, serif',
  },
  {
    key: 'oswald',
    label: 'Oswald',
    category: 'Display Ramping',
    cssFamily: '"Oswald", Impact, sans-serif',
  },
  {
    key: 'caveat',
    label: 'Caveat',
    category: 'Tulisan Tangan',
    cssFamily: '"Caveat", cursive',
  },
  {
    key: 'pacifico',
    label: 'Pacifico',
    category: 'Skrip Kuas',
    cssFamily: '"Pacifico", cursive',
  },
  {
    key: 'jetbrains-mono',
    label: 'JetBrains Mono',
    category: 'Monospace Kode',
    cssFamily: '"JetBrains Mono", "Courier New", monospace',
  },
  {
    key: 'courier-prime',
    label: 'Courier Prime',
    category: 'Mesin Tik',
    cssFamily: '"Courier Prime", "Courier New", monospace',
  },
];

export function getFontCssFamily(key: FontFamilyKey | string): string {
  const found = FONT_OPTIONS.find((f) => f.key === key);
  if (found) return found.cssFamily;
  if (key === 'serif') return FONT_OPTIONS[4].cssFamily;
  if (key === 'mono') return FONT_OPTIONS[10].cssFamily;
  return FONT_OPTIONS[0].cssFamily;
}

/**
 * Builds a CSS font-family stack that prioritizes the original PDF font (when preserved)
 * and falls back seamlessly per-character to the matched web font.
 */
export function getAnnotationFontCss(ann: {
  fontFamily: FontFamilyKey | string;
  nativeFontName?: string;
  nativeFontCssFallback?: string;
}): string {
  const base = getFontCssFamily(ann.fontFamily);
  const parts: string[] = [];
  if (ann.nativeFontName) {
    parts.push(`"${ann.nativeFontName.replace(/"/g, '')}"`);
  }
  if (ann.nativeFontCssFallback) {
    const cleanFallback = ann.nativeFontCssFallback.replace(/"/g, '').trim();
    if (cleanFallback && !base.toLowerCase().includes(cleanFallback.toLowerCase())) {
      parts.push(`"${cleanFallback}"`);
    }
  }
  parts.push(base);
  return parts.join(', ');
}

export interface PenBrushOption {
  id: PenBrushType;
  label: string;
  hint: string;
}

export const PEN_BRUSH_OPTIONS: PenBrushOption[] = [
  { id: 'ballpoint', label: 'Ballpoint', hint: 'Garis halus merata' },
  { id: 'pencil', label: 'Pensil', hint: 'Tekstur grafit lembut' },
  { id: 'fountain', label: 'Pena Tinta', hint: 'Tebal-tipis dinamis' },
  { id: 'calligraphy', label: 'Pena Kaligrafi', hint: 'Ujung pipih miring 38°' },
  { id: 'watercolor', label: 'Kuas Cat Air', hint: 'Sapuan transparan basah' },
  { id: 'oil', label: 'Kuas Cat Minyak', hint: 'Sapuan tebal bertekstur' },
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(15, 23, 42, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function adjustColorLuminance(hex: string, delta: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return hex;
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (num & 255) + delta));
  return `rgb(${r}, ${g}, ${b})`;
}

// Deterministic hash so pencil grain / oil bristles never flicker across frames
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Extra padding (in PDF pt) needed around a stroke bounding box so thick/blurred brushes never clip.
 */
export function getBrushPaddingPt(brush: PenBrushType, strokeWidth: number): number {
  switch (brush) {
    case 'watercolor':
      return strokeWidth * 2.8 + 10;
    case 'oil':
      return strokeWidth * 2.2 + 8;
    case 'calligraphy':
      return strokeWidth * 2.4 + 6;
    case 'fountain':
      return strokeWidth * 1.6 + 5;
    case 'pencil':
      return strokeWidth * 1.5 + 5;
    case 'ballpoint':
    default:
      return strokeWidth + 4;
  }
}

/**
 * Shared high-fidelity 6-brush stroke renderer used BOTH on live PDF page canvases
 * and when baking freehand strokes into exported/printed PDFs.
 */
export function renderBrushStrokeToCanvas(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  brush: PenBrushType,
  color: string,
  strokeWidth: number,
  opacity: number,
  scale: number,
  originXPt = 0,
  originYPt = 0
): void {
  if (points.length === 0) return;

  const pts = points.map((p) => ({
    x: (p.x - originXPt) * scale,
    y: (p.y - originYPt) * scale,
  }));
  const sw = Math.max(0.75, strokeWidth * scale);

  ctx.save();

  if (pts.length === 1) {
    ctx.fillStyle = color;
    ctx.globalAlpha = brush === 'watercolor' ? opacity * 0.4 : opacity;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, sw * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const traceSmoothPath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  };

  if (brush === 'ballpoint') {
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = sw * 0.85;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    traceSmoothPath();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (brush === 'pencil') {
    // Soft graphite core + deterministic grain stipples
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity * 0.42;
    ctx.lineWidth = sw * 1.05;
    traceSmoothPath();
    ctx.stroke();

    // Parallel micro-graphite lines + stipple dots
    ctx.fillStyle = color;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const steps = Math.max(1, Math.ceil(dist / Math.max(1.2, sw * 0.35)));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const bx = p0.x + (p1.x - p0.x) * t;
        const by = p0.y + (p1.y - p0.y) * t;
        const grains = Math.max(3, Math.min(8, Math.round(sw * 1.1)));
        for (let g = 0; g < grains; g++) {
          const seed = i * 97 + s * 31 + g * 13;
          const ang = seededNoise(seed) * Math.PI * 2;
          const rad = seededNoise(seed + 7) * sw * 0.62;
          const gx = bx + Math.cos(ang) * rad;
          const gy = by + Math.sin(ang) * rad;
          const dotR = Math.max(0.55, sw * (0.14 + seededNoise(seed + 19) * 0.14));
          ctx.globalAlpha = opacity * (0.28 + seededNoise(seed + 29) * 0.42);
          ctx.beginPath();
          ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
    return;
  }

  if (brush === 'fountain') {
    // Velocity-responsive classic fountain pen nib (thicker on slow/downward strokes, finer on fast sweeps)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity;

    let prevWidth = sw;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const dist = Math.hypot(dx, dy);
      const speedFactor = Math.max(0.45, Math.min(1.45, 1.35 - dist / (sw * 6.5)));
      const verticalBias = Math.abs(dy) > Math.abs(dx) ? 1.12 : 0.88;
      const targetW = Math.max(0.9, sw * speedFactor * verticalBias);
      const smoothW = prevWidth * 0.6 + targetW * 0.4;
      prevWidth = smoothW;

      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineWidth = smoothW;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (brush === 'calligraphy') {
    // Chisel nib locked at 38° angle producing crisp calligraphic broad & hairline contrast
    const nibHalf = sw * 1.15;
    const nibAngle = (-38 * Math.PI) / 180;
    const nx = Math.cos(nibAngle) * nibHalf;
    const ny = Math.sin(nibAngle) * nibHalf;

    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity;
    ctx.lineWidth = Math.max(0.8, sw * 0.16);
    ctx.lineCap = 'butt';

    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      ctx.beginPath();
      ctx.moveTo(p0.x - nx, p0.y - ny);
      ctx.lineTo(p0.x + nx, p0.y + ny);
      ctx.lineTo(p1.x + nx, p1.y + ny);
      ctx.lineTo(p1.x - nx, p1.y - ny);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (brush === 'watercolor') {
    // Translucent soft wet-wash pigment with feathered edges and color pooling
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer soft wash bloom
    ctx.save();
    ctx.strokeStyle = hexToRgba(color, opacity * 0.16);
    ctx.lineWidth = sw * 2.55;
    ctx.shadowColor = hexToRgba(color, opacity * 0.32);
    ctx.shadowBlur = sw * 1.3;
    traceSmoothPath();
    ctx.stroke();
    ctx.restore();

    // Mid wet pigment layer
    ctx.save();
    ctx.strokeStyle = hexToRgba(color, opacity * 0.24);
    ctx.lineWidth = sw * 1.75;
    ctx.shadowColor = hexToRgba(color, opacity * 0.25);
    ctx.shadowBlur = sw * 0.6;
    traceSmoothPath();
    ctx.stroke();
    ctx.restore();

    // Subtle edge pigment concentration
    ctx.save();
    ctx.strokeStyle = hexToRgba(color, opacity * 0.22);
    ctx.lineWidth = sw * 1.1;
    traceSmoothPath();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    return;
  }

  if (brush === 'oil') {
    // Impasto thick oil paint with multi-bristle parallel texture tracks and tonal depth
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const baseWidth = sw * 1.85;
    const darker = adjustColorLuminance(color, -28);
    const lighter = adjustColorLuminance(color, 30);

    // Thick under-paint body
    ctx.globalAlpha = opacity * 0.92;
    ctx.strokeStyle = color;
    ctx.lineWidth = baseWidth;
    traceSmoothPath();
    ctx.stroke();

    // Parallel bristle ridges along perpendicular normal
    const bristleOffsets = [-0.38, -0.22, -0.06, 0.1, 0.26, 0.4];
    bristleOffsets.forEach((frac, bIdx) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const curr = pts[i];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const prev = pts[Math.max(0, i - 1)];
        const tx = next.x - prev.x;
        const ty = next.y - prev.y;
        const len = Math.hypot(tx, ty) || 1;
        const perpX = -ty / len;
        const perpY = tx / len;
        const jitter = (seededNoise(i * 17 + bIdx * 41) - 0.5) * sw * 0.12;
        const ox = curr.x + perpX * (frac * baseWidth + jitter);
        const oy = curr.y + perpY * (frac * baseWidth + jitter);
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
      }
      ctx.strokeStyle = bIdx % 2 === 0 ? lighter : darker;
      ctx.globalAlpha = opacity * (bIdx % 2 === 0 ? 0.32 : 0.28);
      ctx.lineWidth = Math.max(0.8, baseWidth * 0.16);
      ctx.stroke();
    });

    ctx.restore();
    return;
  }

  ctx.restore();
}

/**
 * Renders a FreehandAnnotation into a crisp transparent PNG dataUrl at high DPI
 * so all 6 pen brushes (Ballpoint, Pensil, Pena Tinta, Pena Kaligrafi, Cat Air, Cat Minyak)
 * export identically into saved/printed PDFs.
 */
export function renderFreehandAnnotationToPng(
  points: Point[],
  brush: PenBrushType,
  color: string,
  strokeWidth: number,
  opacity: number,
  renderScale = 3
): { dataUrl: string; x: number; y: number; width: number; height: number } | null {
  if (points.length === 0) return null;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = getBrushPaddingPt(brush, strokeWidth);
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const maxX = Math.max(...xs) + pad;
  const maxY = Math.max(...ys) + pad;

  const widthPt = Math.max(8, maxX - minX);
  const heightPt = Math.max(8, maxY - minY);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(widthPt * renderScale));
  canvas.height = Math.max(2, Math.round(heightPt * renderScale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  renderBrushStrokeToCanvas(ctx, points, brush, color, strokeWidth, opacity, renderScale, minX, minY);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    x: minX,
    y: minY,
    width: widthPt,
    height: heightPt,
  };
}

/**
 * Renders a richly styled TextAnnotation (any of the 12 Google Fonts, Bold, Italic, Underline,
 * Superscript/Subscript, Drop Shadow, optional white cover background) onto a crisp 4x HiDPI
 * transparent PNG so exported & printed PDFs match the canvas 100% WYSIWYG.
 */
export function renderStyledTextToPng(
  ann: TextAnnotation,
  renderScale = 4
): { dataUrl: string; x: number; y: number; width: number; height: number } | null {
  const padPt = ann.shadow ? 6 : 2;
  const widthPt = Math.max(16, ann.width + padPt * 2);
  const heightPt = Math.max(16, ann.height + padPt * 2);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(4, Math.round(widthPt * renderScale));
  canvas.height = Math.max(4, Math.round(heightPt * renderScale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const hasBg = ann.backgroundColor && ann.backgroundColor !== 'transparent';
  if (hasBg) {
    ctx.fillStyle = ann.backgroundColor!;
    ctx.fillRect(
      padPt * renderScale,
      padPt * renderScale,
      ann.width * renderScale,
      ann.height * renderScale
    );
  }

  const isNative = Boolean(ann.isNativeReplacement);
  const scriptMode = ann.script || 'normal';
  const effectiveFontSizePt =
    scriptMode === 'normal' ? ann.fontSize : Math.max(6, ann.fontSize * 0.68);
  const fontPx = effectiveFontSizePt * renderScale;
  const lineHeightRatio = ann.lineHeight ?? (isNative ? 1.12 : 1.25);
  const lineHeightPx = ann.fontSize * lineHeightRatio * renderScale;

  const usingEmbeddedNativeFace = Boolean(ann.nativeFontName);
  const fontWeight =
    usingEmbeddedNativeFace && ann.nativeFontBold ? '400' : ann.bold ? '700' : '400';
  const fontStyle =
    usingEmbeddedNativeFace && ann.nativeFontItalic ? 'normal' : ann.italic ? 'italic' : 'normal';
  const fontFamily = getAnnotationFontCss(ann);

  ctx.save();
  ctx.globalAlpha = ann.opacity;
  ctx.font = `${fontStyle} ${fontWeight} ${fontPx}px ${fontFamily}`;
  ctx.fillStyle = ann.color;
  ctx.textBaseline = 'top';

  if (ann.shadow) {
    ctx.shadowColor = 'rgba(15, 23, 42, 0.42)';
    ctx.shadowBlur = 3.2 * renderScale;
    ctx.shadowOffsetX = 1.6 * renderScale;
    ctx.shadowOffsetY = 1.6 * renderScale;
  }

  const maxLineW = Math.max(20, (ann.width - (isNative ? 0 : 4)) * renderScale);
  const paragraphs = (ann.text || '').split('\n');
  const wrappedLines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      wrappedLines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > maxLineW && current) {
        wrappedLines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) wrappedLines.push(current);
  }

  const scriptOffsetY =
    scriptMode === 'super'
      ? -ann.fontSize * 0.1 * renderScale
      : scriptMode === 'sub'
        ? ann.fontSize * 0.36 * renderScale
        : 0;

  const startX = (padPt + (isNative ? 0 : 2)) * renderScale;
  const startY = (padPt + (isNative ? 0 : 1)) * renderScale + scriptOffsetY;

  wrappedLines.forEach((line, idx) => {
    if (!line) return;
    const ly = startY + idx * lineHeightPx;
    ctx.fillText(line, startX, ly);

    if (ann.underline) {
      const metrics = ctx.measureText(line);
      const underlineY = ly + fontPx * 1.06;
      ctx.save();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = Math.max(1, fontPx * 0.075);
      ctx.beginPath();
      ctx.moveTo(startX, underlineY);
      ctx.lineTo(startX + metrics.width, underlineY);
      ctx.stroke();
      ctx.restore();
    }
  });

  ctx.restore();

  return {
    dataUrl: canvas.toDataURL('image/png'),
    x: ann.x - padPt,
    y: ann.y - padPt,
    width: widthPt,
    height: heightPt,
  };
}

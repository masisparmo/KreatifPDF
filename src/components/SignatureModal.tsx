import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Eraser, Check, Upload, Trash2 } from 'lucide-react';
import type { SavedSignature } from '../types/pdf';
import { createId } from '../utils/pdfEngine';

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (dataUrl: string, aspectRatio: number) => void;
  savedSignatures: SavedSignature[];
  onSaveSignature: (sig: SavedSignature) => void;
  onDeleteSignature: (id: string) => void;
}

type SigMode = 'draw' | 'type' | 'upload';

interface SignatureStroke {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

const CANVAS_W = 900;
const CANVAS_H = 320;
const STROKE_WIDTH = 5.2;

const INK_COLORS = [
  { label: 'Hitam Pekat', value: '#0F172A' },
  { label: 'Biru Tinta', value: '#1D4ED8' },
  { label: 'Merah', value: '#B91C1C' },
];

function buildSigPenCursor(color: string): string {
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#0F172A';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M17.5 3.5a2.12 2.12 0 0 1 3 3L8.2 18.8l-5.2 1.7 1.7-5.2L17.5 3.5Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M17.5 3.5a2.12 2.12 0 0 1 3 3L8.2 18.8l-5.2 1.7 1.7-5.2L17.5 3.5Z" fill="#F8FAFC" stroke="#0F172A" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M15 6l3 3" stroke="#0F172A" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M4.7 15.3l3.5 3.5-5.2 1.7 1.7-5.2Z" fill="${safeColor}"/>
  </svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 2 22, crosshair`;
}

function drawStrokesOnContext(
  ctx: CanvasRenderingContext2D,
  strokes: SignatureStroke[],
  offsetX = 0,
  offsetY = 0
) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.width;

    if (stroke.points.length === 1) {
      const p = stroke.points[0];
      ctx.beginPath();
      ctx.arc(p.x - offsetX, p.y - offsetY, stroke.width / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x - offsetX, stroke.points[0].y - offsetY);
    for (let i = 1; i < stroke.points.length - 1; i++) {
      const curr = stroke.points[i];
      const next = stroke.points[i + 1];
      const midX = (curr.x + next.x) / 2 - offsetX;
      const midY = (curr.y + next.y) / 2 - offsetY;
      ctx.quadraticCurveTo(curr.x - offsetX, curr.y - offsetY, midX, midY);
    }
    const last = stroke.points[stroke.points.length - 1];
    ctx.lineTo(last.x - offsetX, last.y - offsetY);
    ctx.stroke();
  }
}

export const SignatureModal: React.FC<SignatureModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  savedSignatures,
  onSaveSignature,
  onDeleteSignature,
}) => {
  const [mode, setMode] = useState<SigMode>('draw');
  const [inkColor, setInkColor] = useState('#0F172A');
  const [typedName, setTypedName] = useState('');
  const [strokeCount, setStrokeCount] = useState(0);
  const [saveForReuse, setSaveForReuse] = useState(true);
  const [uploadedPreview, setUploadedPreview] = useState<{
    dataUrl: string;
    aspectRatio: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<SignatureStroke[]>([]);
  const activeStrokeRef = useRef<SignatureStroke | null>(null);
  const isDrawingRef = useRef(false);

  const penCursor = useMemo(() => buildSigPenCursor(inkColor), [inkColor]);
  const hasDrawing = strokeCount > 0;

  const redrawDisplayCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawStrokesOnContext(ctx, strokesRef.current, 0, 0);
  }, []);

  // Reset transient drawing state cleanly each time the modal opens
  useEffect(() => {
    if (!isOpen) return;
    strokesRef.current = [];
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
    setStrokeCount(0);
    setUploadedPreview(null);
    requestAnimationFrame(() => {
      redrawDisplayCanvas();
    });
  }, [isOpen, redrawDisplayCanvas]);

  // Redraw recorded strokes whenever switching back to the draw tab
  useEffect(() => {
    if (!isOpen || mode !== 'draw') return;
    requestAnimationFrame(() => {
      redrawDisplayCanvas();
    });
  }, [isOpen, mode, redrawDisplayCanvas]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const clearCanvas = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
    setStrokeCount(0);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: Math.max(0, Math.min(canvas.width, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(canvas.height, (e.clientY - rect.top) * scaleY)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    const pt = getCanvasPoint(e);
    const nextStroke: SignatureStroke = {
      color: inkColor,
      width: STROKE_WIDTH,
      points: [pt],
    };
    strokesRef.current = [...strokesRef.current, nextStroke];
    activeStrokeRef.current = nextStroke;
    isDrawingRef.current = true;
    setStrokeCount(strokesRef.current.length);

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, STROKE_WIDTH / 2, 0, Math.PI * 2);
      ctx.fillStyle = inkColor;
      ctx.fill();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.5) return;

    pts.push(pt);
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && prev) {
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.strokeStyle = activeStrokeRef.current.color;
      ctx.lineWidth = activeStrokeRef.current.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    activeStrokeRef.current = null;
    redrawDisplayCanvas();
  };

  /**
   * Builds a crisp, tightly-cropped transparent PNG directly from vector strokes.
   * Never depends on getImageData() pixel readback, guaranteeing non-blank output across all browsers.
   */
  const buildDrawnSignature = (): { dataUrl: string; aspectRatio: number } | null => {
    const strokes = strokesRef.current.filter((s) => s.points.length > 0);
    if (strokes.length === 0) return null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const s of strokes) {
      const r = s.width / 2;
      for (const p of s.points) {
        if (p.x - r < minX) minX = p.x - r;
        if (p.x + r > maxX) maxX = p.x + r;
        if (p.y - r < minY) minY = p.y - r;
        if (p.y + r > maxY) maxY = p.y + r;
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

    const pad = 18;
    const cropX = minX - pad;
    const cropY = minY - pad;
    const cropW = Math.max(40, Math.ceil(maxX - minX + pad * 2));
    const cropH = Math.max(32, Math.ceil(maxY - minY + pad * 2));

    const out = document.createElement('canvas');
    out.width = cropW;
    out.height = cropH;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, cropW, cropH);
    drawStrokesOnContext(ctx, strokes, cropX, cropY);

    return {
      dataUrl: out.toDataURL('image/png'),
      aspectRatio: Math.max(0.4, Math.min(6, cropW / Math.max(1, cropH))),
    };
  };

  const buildTypedSignature = (): { dataUrl: string; aspectRatio: number } | null => {
    const text = typedName.trim();
    if (!text) return null;

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) return null;

    const fontSpec = '700 112px "Caveat", "Brush Script MT", "Segoe Script", cursive';
    mCtx.font = fontSpec;
    const metrics = mCtx.measureText(text);
    const padX = 28;
    const padY = 24;
    const textW = Math.max(80, Math.ceil(metrics.width));
    const ascent = Math.ceil(metrics.actualBoundingBoxAscent || 84);
    const descent = Math.ceil(metrics.actualBoundingBoxDescent || 32);
    const outW = textW + padX * 2;
    const outH = Math.max(64, ascent + descent + padY * 2);

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, outW, outH);
    ctx.font = fontSpec;
    ctx.fillStyle = inkColor;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, padX, padY + ascent);

    return {
      dataUrl: out.toDataURL('image/png'),
      aspectRatio: Math.max(0.5, Math.min(8, outW / Math.max(1, outH))),
    };
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        setUploadedPreview({
          dataUrl,
          aspectRatio: img.width / Math.max(1, img.height),
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleApply = () => {
    let result: { dataUrl: string; aspectRatio: number } | null = null;
    let label = 'Tanda Tangan';

    if (mode === 'draw') {
      if (!hasDrawing) return;
      result = buildDrawnSignature();
      label = 'Goresan Tangan';
    } else if (mode === 'type') {
      if (!typedName.trim()) return;
      result = buildTypedSignature();
      label = typedName.trim();
    } else if (mode === 'upload') {
      if (!uploadedPreview) return;
      result = uploadedPreview;
      label = 'Gambar Unggahan';
    }

    if (!result || !result.dataUrl.startsWith('data:image/')) return;
    if (saveForReuse) {
      onSaveSignature({
        id: createId('sig'),
        label,
        dataUrl: result.dataUrl,
        aspectRatio: result.aspectRatio,
      });
    }
    onConfirm(result.dataUrl, result.aspectRatio);
    onClose();
  };

  if (!isOpen) return null;

  const canApply =
    (mode === 'draw' && hasDrawing) ||
    (mode === 'type' && typedName.trim().length > 0) ||
    (mode === 'upload' && uploadedPreview !== null);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sig-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="sig-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
            Buat atau Pilih Tanda Tangan
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog tanda tangan"
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                ['draw', 'Gambar Sendiri'],
                ['type', 'Ketik Nama'],
                ['upload', 'Unggah Gambar'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                className={`flex-1 py-1.5 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode !== 'upload' && (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Warna Tinta:
                </span>
                {INK_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setInkColor(c.value)}
                    title={c.label}
                    aria-label={c.label}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      inkColor === c.value
                        ? 'border-blue-600 scale-110'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
              {mode === 'draw' && (
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-2.5 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Bersihkan
                </button>
              )}
            </div>
          )}

          {mode === 'draw' && (
            <div className="relative rounded-lg border border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
              <canvas
                ref={canvasRef}
                width={CANVAS_W}
                height={CANVAS_H}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{ cursor: penCursor }}
                className="w-full h-44 touch-none block"
              />
              {!hasDrawing && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
                  Tulis tanda tangan Anda di area ini
                </div>
              )}
              <div className="pointer-events-none absolute left-8 right-8 bottom-7 border-b border-dashed border-slate-300" />
            </div>
          )}

          {mode === 'type' && (
            <div className="space-y-3">
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="Ketik nama lengkap Anda..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-blue-600"
              />
              <div className="h-32 rounded-lg border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center px-6 overflow-hidden">
                {typedName.trim() ? (
                  <span
                    className="text-5xl select-none truncate"
                    style={{ fontFamily: 'var(--font-signature)', color: inkColor }}
                  >
                    {typedName}
                  </span>
                ) : (
                  <span className="text-sm text-slate-400">Pratinjau tanda tangan otomatis</span>
                )}
              </div>
            </div>
          )}

          {mode === 'upload' && (
            <div className="space-y-3">
              <label className="flex flex-col items-center justify-center h-40 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-blue-500 cursor-pointer transition-colors p-4">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadImage}
                  className="hidden"
                />
                {uploadedPreview ? (
                  <img
                    src={uploadedPreview.dataUrl}
                    alt="Pratinjau tanda tangan unggahan"
                    className="max-h-28 object-contain"
                  />
                ) : (
                  <>
                    <Upload className="w-6 h-6 text-slate-400 mb-2" />
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Pilih gambar PNG atau JPG tanda tangan
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      PNG dengan latar transparan memberikan hasil terbaik
                    </span>
                  </>
                )}
              </label>
            </div>
          )}

          {savedSignatures.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
                Tanda Tangan Tersimpan di Perangkat
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-36 overflow-y-auto studio-scroll">
                {savedSignatures.map((sig) => (
                  <div
                    key={sig.id}
                    className="group relative rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 bg-white p-2 flex items-center justify-center h-16 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onConfirm(sig.dataUrl, sig.aspectRatio);
                        onClose();
                      }}
                      className="w-full h-full flex items-center justify-center"
                      title={`Gunakan tanda tangan: ${sig.label}`}
                    >
                      <img
                        src={sig.dataUrl}
                        alt={sig.label}
                        className="max-h-11 max-w-full object-contain"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSignature(sig.id);
                      }}
                      aria-label="Hapus tanda tangan tersimpan"
                      title="Hapus tanda tangan tersimpan"
                      className="absolute top-1 right-1 p-1 rounded bg-white/90 text-slate-400 hover:text-red-600 opacity-75 hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 bg-slate-50 dark:bg-slate-900/70 border-t border-slate-200 dark:border-slate-800">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={saveForReuse}
              onChange={(e) => setSaveForReuse(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
            />
            Simpan di browser
          </label>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!canApply}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-45"
            >
              <Check className="w-3.5 h-3.5" />
              Tempelkan ke PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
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

const INK_COLORS = [
  { label: 'Hitam Pekat', value: '#0F172A' },
  { label: 'Biru Tinta', value: '#1D4ED8' },
  { label: 'Merah', value: '#B91C1C' },
];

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
  const [hasDrawing, setHasDrawing] = useState(false);
  const [saveForReuse, setSaveForReuse] = useState(true);
  const [uploadedPreview, setUploadedPreview] = useState<{
    dataUrl: string;
    aspectRatio: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawing(false);
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = inkColor;
      ctx.fill();
      setHasDrawing(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const pt = getCanvasPoint(e);
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      setHasDrawing(true);
    }
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const trimCanvasToDataUrl = (source: HTMLCanvasElement): { dataUrl: string; aspectRatio: number } => {
    const ctx = source.getContext('2d');
    if (!ctx) return { dataUrl: source.toDataURL('image/png'), aspectRatio: 2.5 };
    const { width, height } = source;
    const pixels = ctx.getImageData(0, 0, width, height).data;

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let found = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (pixels[(y * width + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          found = true;
        }
      }
    }

    if (!found) {
      return { dataUrl: source.toDataURL('image/png'), aspectRatio: 2.5 };
    }

    const pad = 16;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(width - sx, maxX - minX + pad * 2);
    const sh = Math.min(height - sy, maxY - minY + pad * 2);

    const trimmed = document.createElement('canvas');
    trimmed.width = Math.max(1, sw);
    trimmed.height = Math.max(1, sh);
    const tCtx = trimmed.getContext('2d')!;
    tCtx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);

    return {
      dataUrl: trimmed.toDataURL('image/png'),
      aspectRatio: Math.max(0.5, sw / Math.max(1, sh)),
    };
  };

  const buildTypedSignature = (): { dataUrl: string; aspectRatio: number } => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 280;
    const ctx = c.getContext('2d')!;
    ctx.font = '700 120px "Caveat", cursive';
    ctx.fillStyle = inkColor;
    ctx.textBaseline = 'middle';
    ctx.fillText(typedName.trim(), 32, 145);
    return trimCanvasToDataUrl(c);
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
      if (!hasDrawing || !canvasRef.current) return;
      result = trimCanvasToDataUrl(canvasRef.current);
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

    if (!result) return;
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
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sig-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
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

        <div className="p-6 space-y-5">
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
                width={900}
                height={320}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-44 touch-none cursor-crosshair block"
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
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-32 overflow-y-auto studio-scroll">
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
                      onClick={() => onDeleteSignature(sig.id)}
                      aria-label="Hapus tanda tangan tersimpan"
                      className="absolute top-1 right-1 p-1 rounded bg-white/90 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-900/70 border-t border-slate-200 dark:border-slate-800">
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

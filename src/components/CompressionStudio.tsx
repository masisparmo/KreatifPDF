import React, { useState } from 'react';
import {
  Minimize2,
  Download,
  FolderDown,
  CheckCircle2,
  SlidersHorizontal,
  RefreshCw,
} from 'lucide-react';
import type {
  Annotation,
  CompressionPreset,
  CompressionResult,
  CompressionSettings,
  PageState,
} from '../types/pdf';
import {
  compressPdfBytes,
  exportAnnotatedPdf,
  formatBytes,
  savePdfToDevice,
  supportsNativeFilePicker,
} from '../utils/pdfEngine';

interface CompressionStudioProps {
  originalBytes: Uint8Array;
  fileName: string;
  pages: PageState[];
  annotations: Annotation[];
  onNotify: (msg: string) => void;
}

const PRESET_CARDS: Array<{
  id: Exclude<CompressionPreset, 'custom'>;
  title: string;
  subtitle: string;
  spec: string;
  settings: Omit<CompressionSettings, 'preset' | 'stripMetadata'>;
}> = [
  {
    id: 'balanced',
    title: 'Seimbang (Direkomendasikan)',
    subtitle: 'Optimal untuk pengiriman email dan unggah portal dengan teks tetap nyaman dibaca.',
    spec: '120 DPI · Kualitas JPEG 70%',
    settings: { mode: 'raster', dpi: 120, jpegQuality: 0.7, grayscale: false },
  },
  {
    id: 'high',
    title: 'Kompresi Ringan (Kualitas Tinggi)',
    subtitle: 'Menjaga detail gambar dan grafik tetap tajam untuk kebutuhan cetak atau arsip.',
    spec: '150 DPI · Kualitas JPEG 85%',
    settings: { mode: 'raster', dpi: 150, jpegQuality: 0.85, grayscale: false },
  },
  {
    id: 'maximum',
    title: 'Kompresi Maksimal (Ukuran Kecil)',
    subtitle: 'Memperkecil ukuran file secara agresif untuk formulir dengan batas ukuran ketat.',
    spec: '85 DPI · Kualitas JPEG 48%',
    settings: { mode: 'raster', dpi: 85, jpegQuality: 0.48, grayscale: false },
  },
  {
    id: 'lossless',
    title: 'Optimasi Struktur (Tanpa Raster)',
    subtitle: 'Membersihkan struktur internal & metadata agar teks tetap bisa disalin/diseleksi.',
    spec: 'Vektor Asli · Object Streams',
    settings: { mode: 'lossless', dpi: 150, jpegQuality: 0.85, grayscale: false },
  },
];

export const CompressionStudio: React.FC<CompressionStudioProps> = ({
  originalBytes,
  fileName,
  pages,
  annotations,
  onNotify,
}) => {
  const [settings, setSettings] = useState<CompressionSettings>({
    preset: 'balanced',
    mode: 'raster',
    dpi: 120,
    jpegQuality: 0.7,
    grayscale: false,
    stripMetadata: true,
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });
  const [result, setResult] = useState<CompressionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasPicker = supportsNativeFilePicker();

  const applyPreset = (presetId: Exclude<CompressionPreset, 'custom'>) => {
    const found = PRESET_CARDS.find((p) => p.id === presetId);
    if (!found) return;
    setSettings((prev) => ({
      ...prev,
      preset: presetId,
      ...found.settings,
    }));
    setResult(null);
  };

  const handleRunCompression = async () => {
    setIsProcessing(true);
    setError(null);
    setProgress({ current: 0, total: pages.length });
    try {
      const hasPageChanges = pages.some(
        (p, idx) => p.sourcePageIndex !== idx || p.extraRotation !== 0
      );
      const sourceForCompression =
        annotations.length > 0 || hasPageChanges
          ? await exportAnnotatedPdf(originalBytes, pages, annotations, {
              stripMetadata: settings.stripMetadata,
            })
          : originalBytes;
      const compressed = await compressPdfBytes(
        sourceForCompression,
        settings,
        (cur, tot) => {
          setProgress({ current: cur, total: tot });
        },
        originalBytes.byteLength
      );
      setResult(compressed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengompres dokumen PDF. Coba gunakan tingkat kompresi lain.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveResult = async (usePicker: boolean) => {
    if (!result) return;
    const baseName = fileName.replace(/\.pdf$/i, '');
    const suggested = `${baseName}-kompres.pdf`;
    const outcome = await savePdfToDevice(result.bytes, suggested, usePicker);
    if (outcome === 'picker') {
      onNotify(`PDF terkompresi disimpan ke folder pilihan Anda (${formatBytes(result.compressedSize)}).`);
    } else if (outcome === 'download') {
      onNotify(`Unduhan dimulai: ${suggested} (${formatBytes(result.compressedSize)}).`);
    }
  };

  const progressPct =
    progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div className="flex-1 bg-slate-50 dark:bg-slate-950 overflow-y-auto studio-scroll">
      <div className="max-w-5xl mx-auto px-5 sm:px-6 py-8 lg:py-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Kompresi Dokumen PDF
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Seluruh anotasi, suntingan teks, dan susunan halaman Anda otomatis disertakan saat
              kompresi dijalankan.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {pages.length} halaman · {annotations.length} anotasi · Asli{' '}
            {formatBytes(originalBytes.byteLength)}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                1. Pilih Profil Kompresi
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PRESET_CARDS.map((card) => {
                  const selected = settings.preset === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => applyPreset(card.id)}
                      className={`text-left p-4 rounded-xl border transition-colors ${
                        selected
                          ? 'bg-blue-50/60 dark:bg-blue-950/50 border-blue-600 ring-1 ring-blue-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {card.title}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {card.subtitle}
                      </p>
                      <div className="mt-2.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {card.spec}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <SlidersHorizontal className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                2. Penyesuaian Lanjutan
              </div>

              {settings.mode === 'raster' ? (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Resolusi Halaman (DPI)
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {settings.dpi} DPI
                      </span>
                    </div>
                    <input
                      type="range"
                      min={72}
                      max={220}
                      step={4}
                      value={settings.dpi}
                      onChange={(e) => {
                        setSettings((prev) => ({
                          ...prev,
                          preset: 'custom',
                          dpi: Number(e.target.value),
                        }));
                        setResult(null);
                      }}
                      className="w-full accent-blue-700"
                    />
                    <div className="flex justify-between text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                      <span>72 DPI (Layar / Kecil)</span>
                      <span>144 DPI (Standar)</span>
                      <span>220 DPI (Tajam)</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Kualitas Gambar JPEG
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {Math.round(settings.jpegQuality * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={95}
                      step={5}
                      value={Math.round(settings.jpegQuality * 100)}
                      onChange={(e) => {
                        setSettings((prev) => ({
                          ...prev,
                          preset: 'custom',
                          jpegQuality: Number(e.target.value) / 100,
                        }));
                        setResult(null);
                      }}
                      className="w-full accent-blue-700"
                    />
                    <div className="flex justify-between text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                      <span>30% (Hemat Maksimal)</span>
                      <span>70% (Seimbang)</span>
                      <span>95% (Jernih)</span>
                    </div>
                  </div>

                  <label className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                    <div>
                      <span className="font-medium text-slate-900 dark:text-slate-100 block text-xs">
                        Konversi ke Hitam-Putih (Grayscale)
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Mengurangi ukuran dokumen teks/scan hingga 35% lebih kecil
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.grayscale}
                      onChange={(e) => {
                        setSettings((prev) => ({ ...prev, grayscale: e.target.checked }));
                        setResult(null);
                      }}
                      className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 h-4 w-4"
                    />
                  </label>
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Mode Tanpa Raster mempertahankan seluruh font vektor dan teks agar tetap dapat
                  diseleksi. Efektivitas penghematan bergantung pada struktur internal file sumber.
                </p>
              )}

              <label className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100 block text-xs">
                    Hapus Metadata Penulis &amp; Riwayat Pembuat
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Menjaga privasi properti file dan memangkas byte tambahan
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.stripMetadata}
                  onChange={(e) => {
                    setSettings((prev) => ({ ...prev, stripMetadata: e.target.checked }));
                    setResult(null);
                  }}
                  className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 h-4 w-4"
                />
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ringkasan &amp; Eksekusi
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Jalankan kompresi untuk melihat perbandingan ukuran file secara langsung sebelum
                menyimpan ke perangkat Anda.
              </p>
            </div>

            <button
              type="button"
              disabled={isProcessing}
              onClick={handleRunCompression}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Memproses Halaman {progress.current} dari {progress.total}...
                </>
              ) : (
                <>
                  <Minimize2 className="w-4 h-4" />
                  {result ? 'Kompres Ulang dengan Pengaturan Baru' : 'Mulai Kompresi PDF'}
                </>
              )}
            </button>

            {isProcessing && (
              <div className="space-y-1.5">
                <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-700 transition-all duration-150"
                    style={{ width: `${Math.max(8, progressPct)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  <span>Mengoptimalkan konten PDF lokal...</span>
                  <span>{progressPct}%</span>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {result && !isProcessing && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Kompresi Selesai
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Diproses lokal dalam {(result.durationMs / 1000).toFixed(2).replace('.', ',')}{' '}
                      detik
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 py-3 border-y border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      Sebelum Kompresi
                    </span>
                    <span className="mt-1 block text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatBytes(result.originalSize)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      Sesudah Kompresi
                    </span>
                    <span className="mt-1 block text-lg font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
                      {formatBytes(result.compressedSize)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-400 shrink-0">
                    Selisih Ukuran
                  </span>
                  <span
                    className={`font-mono tabular-nums font-semibold text-right ${
                      result.savingsPercent > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {result.savingsPercent > 0
                      ? `Hemat ${result.savingsPercent.toFixed(1).replace('.', ',')}%`
                      : `File sumber sudah sangat ringkas (${Math.abs(result.savingsPercent)
                          .toFixed(1)
                          .replace('.', ',')}% lebih besar)`}
                  </span>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleSaveResult(false)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Unduh PDF Terkompresi
                  </button>

                  {hasPicker && (
                    <button
                      type="button"
                      onClick={() => handleSaveResult(true)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors"
                    >
                      <FolderDown className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      Simpan ke Folder Pilihan di Perangkat...
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

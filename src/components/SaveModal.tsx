import React, { useEffect, useState } from 'react';
import { X, Download, FolderDown, Minimize2, Loader2 } from 'lucide-react';
import { formatBytes, supportsNativeFilePicker } from '../utils/pdfEngine';

interface SaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultFileName: string;
  pageCount: number;
  annotationCount: number;
  originalSize: number;
  isSaving: boolean;
  onSave: (fileName: string, useNativePicker: boolean, stripMetadata: boolean) => void;
  onGoToCompression: () => void;
}

export const SaveModal: React.FC<SaveModalProps> = ({
  isOpen,
  onClose,
  defaultFileName,
  pageCount,
  annotationCount,
  originalSize,
  isSaving,
  onSave,
  onGoToCompression,
}) => {
  const [fileName, setFileName] = useState(defaultFileName);
  const [stripMetadata, setStripMetadata] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const clean = defaultFileName.replace(/\.pdf$/i, '');
      setFileName(`${clean}-edited.pdf`);
    }
  }, [isOpen, defaultFileName]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const hasPicker = supportsNativeFilePicker();

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="save-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
            Simpan PDF ke Perangkat
          </h2>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Tutup dialog simpan"
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {pageCount} halaman · {annotationCount} anotasi · Ukuran awal{' '}
            {formatBytes(originalSize)}
          </div>

          <div>
            <label
              htmlFor="output-pdf-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Nama File Hasil
            </label>
            <input
              id="output-pdf-name"
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <span>Hapus metadata dokumen (penulis &amp; aplikasi pembuat)</span>
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 h-4 w-4"
            />
          </label>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={isSaving || !fileName.trim()}
              onClick={() => onSave(fileName.trim(), false, stripMetadata)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menyusun Dokumen PDF...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  Unduh Langsung ke Perangkat
                </>
              )}
            </button>

            {hasPicker && (
              <button
                type="button"
                disabled={isSaving || !fileName.trim()}
                onClick={() => onSave(fileName.trim(), true, stripMetadata)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-60"
              >
                <FolderDown className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                Pilih Folder Penyimpanan di Perangkat...
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Ingin ukuran file lebih kecil?
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToCompression();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Buka Kompresi PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

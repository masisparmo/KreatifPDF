import React, { useEffect, useRef } from 'react';
import {
  RotateCw,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  Copy,
  Trash2,
  FilePlus2,
  Edit3,
} from 'lucide-react';
import type { PageState } from '../types/pdf';
import { renderPageToCanvas, type PdfJsDocument } from '../utils/pdfEngine';

interface PageOrganizerProps {
  pdfDoc: PdfJsDocument | null;
  pages: PageState[];
  annotationCounts: Record<string, number>;
  onRotatePage: (pageId: string, delta: 90 | -90) => void;
  onMovePage: (pageId: string, direction: -1 | 1) => void;
  onDuplicatePage: (pageId: string) => void;
  onDeletePage: (pageId: string) => void;
  onAddBlankPage: () => void;
  onOpenPageInEditor: (pageId: string) => void;
}

const PageCardPreview: React.FC<{
  pdfDoc: PdfJsDocument | null;
  pageState: PageState;
}> = ({ pdfDoc, pageState }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scale = 210 / Math.max(pageState.width, pageState.height);
    renderPageToCanvas(pdfDoc, pageState, canvas, scale).catch(() => {
      if (!cancelled) {
        // Ignore superseded render task
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageState.sourcePageIndex, pageState.extraRotation, pageState.width, pageState.height]);

  return (
    <canvas
      ref={canvasRef}
      className="max-w-full max-h-56 object-contain shadow-xs border border-slate-200 dark:border-slate-700 bg-white"
    />
  );
};

export const PageOrganizer: React.FC<PageOrganizerProps> = ({
  pdfDoc,
  pages,
  annotationCounts,
  onRotatePage,
  onMovePage,
  onDuplicatePage,
  onDeletePage,
  onAddBlankPage,
  onOpenPageInEditor,
}) => {
  return (
    <div className="flex-1 bg-slate-50 dark:bg-slate-950 overflow-y-auto studio-scroll">
      <div className="max-w-6xl mx-auto px-5 sm:px-6 py-8 lg:py-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Atur Halaman Dokumen
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Putar, urutkan ulang, gandakan, tambah halaman kosong A4, atau hapus halaman sebelum
              menyimpan PDF.
            </p>
          </div>

          <button
            type="button"
            onClick={onAddBlankPage}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            Tambah Halaman Kosong A4
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {pages.map((page, index) => {
            const annCount = annotationCounts[page.id] || 0;
            return (
              <div
                key={page.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between text-xs mb-3">
                  <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-100">
                    Halaman {index + 1}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {annCount > 0 ? `${annCount} anotasi` : page.sourcePageIndex === null ? 'Kosong' : 'Asli'}
                  </span>
                </div>

                <div className="h-60 bg-slate-100/70 dark:bg-slate-800/70 rounded-lg flex items-center justify-center p-3 overflow-hidden">
                  <PageCardPreview pdfDoc={pdfDoc} pageState={page} />
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onMovePage(page.id, -1)}
                        disabled={index === 0}
                        title="Pindah ke kiri"
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMovePage(page.id, 1)}
                        disabled={index === pages.length - 1}
                        title="Pindah ke kanan"
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onRotatePage(page.id, -90)}
                        title="Putar 90° berlawanan jarum jam"
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRotatePage(page.id, 90)}
                        title="Putar 90° searah jarum jam"
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicatePage(page.id)}
                        title="Gandakan halaman"
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={pages.length <= 1}
                        onClick={() => onDeletePage(page.id)}
                        title="Hapus halaman"
                        className="p-1.5 rounded-md border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 disabled:opacity-35"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenPageInEditor(page.id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-md transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Buka di Editor
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

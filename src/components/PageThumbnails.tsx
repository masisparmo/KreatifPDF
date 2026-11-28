import React, { useEffect, useRef } from 'react';
import { RotateCw, Plus, Trash2 } from 'lucide-react';
import type { PageState } from '../types/pdf';
import { renderPageToCanvas, type PdfJsDocument } from '../utils/pdfEngine';

interface PageThumbnailsProps {
  pdfDoc: PdfJsDocument | null;
  pages: PageState[];
  activePageId: string;
  annotationCounts: Record<string, number>;
  onSelectPage: (pageId: string) => void;
  onRotatePage: (pageId: string) => void;
  onDeletePage: (pageId: string) => void;
  onAddBlankPage: () => void;
}

const ThumbnailCanvas: React.FC<{
  pdfDoc: PdfJsDocument | null;
  pageState: PageState;
}> = ({ pdfDoc, pageState }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const targetWidth = 140;
    const scale = targetWidth / Math.max(1, pageState.width);

    renderPageToCanvas(pdfDoc, pageState, canvas, scale).catch(() => {
      if (!cancelled) {
        // Ignore cancelled render task
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageState.sourcePageIndex, pageState.extraRotation, pageState.width, pageState.height]);

  return (
    <canvas
      ref={canvasRef}
      className="block mx-auto bg-white shadow-xs border border-slate-200 dark:border-slate-700 rounded-xs max-w-full h-auto"
    />
  );
};

export const PageThumbnails: React.FC<PageThumbnailsProps> = ({
  pdfDoc,
  pages,
  activePageId,
  annotationCounts,
  onSelectPage,
  onRotatePage,
  onDeletePage,
  onAddBlankPage,
}) => {
  return (
    <aside className="hidden lg:flex w-52 shrink-0 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          Halaman ({pages.length})
        </span>
        <button
          type="button"
          onClick={onAddBlankPage}
          title="Tambah halaman kosong A4"
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 px-2 py-1 rounded hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Baru
        </button>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-3 space-y-3">
        {pages.map((page, index) => {
          const isActive = page.id === activePageId;
          const count = annotationCounts[page.id] || 0;
          return (
            <div
              key={page.id}
              onClick={() => onSelectPage(page.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPage(page.id);
                }
              }}
              className={`group rounded-lg p-2.5 border transition-colors ${
                isActive
                  ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/40'
                  : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-200 dark:hover:border-slate-700'
              }`}
            >
              <div className="relative">
                <ThumbnailCanvas pdfDoc={pdfDoc} pageState={page} />
                <div className="absolute top-1 right-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRotatePage(page.id);
                    }}
                    title="Putar 90° searah jarum jam"
                    className="p-1 rounded bg-white/95 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 shadow-xs"
                  >
                    <RotateCw className="w-3 h-3" />
                  </button>
                  {pages.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePage(page.id);
                      }}
                      title="Hapus halaman"
                      className="p-1 rounded bg-white/95 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-400 shadow-xs"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between text-xs">
                <span
                  className={`font-mono tabular-nums ${
                    isActive
                      ? 'font-semibold text-blue-700 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Hal. {index + 1}
                </span>
                {count > 0 && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {count} anotasi
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};

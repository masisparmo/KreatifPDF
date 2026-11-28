import React, { useRef } from 'react';
import {
  MousePointer2,
  FileEdit,
  Image as ImageIcon,
  Type,
  Highlighter,
  Pen,
  Square,
  Circle,
  Minus,
  ArrowUpRight,
  Eraser,
  StickyNote,
  Stamp,
  PenTool,
  ImagePlus,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from 'lucide-react';
import type { ToolType } from '../types/pdf';

interface ToolbarProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  onOpenSignatureModal: () => void;
  onInsertImageFile: (file: File) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onFitWidth: () => void;
}

interface ToolButtonDef {
  id: ToolType;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_TOOLS: ToolButtonDef[] = [
  { id: 'select', label: 'Pilih', shortcut: 'V', icon: MousePointer2 },
  { id: 'editText', label: 'Edit Teks', shortcut: 'E', icon: FileEdit },
  { id: 'editImage', label: 'Edit Gambar', shortcut: 'G', icon: ImageIcon },
  { id: 'text', label: 'Teks', shortcut: 'T', icon: Type },
  { id: 'highlight', label: 'Stabilo', shortcut: 'H', icon: Highlighter },
  { id: 'freehand', label: 'Pena', shortcut: 'P', icon: Pen },
];

const SHAPE_TOOLS: ToolButtonDef[] = [
  { id: 'rect', label: 'Persegi', shortcut: 'R', icon: Square },
  { id: 'ellipse', label: 'Lingkaran', shortcut: 'O', icon: Circle },
  { id: 'line', label: 'Garis', shortcut: 'L', icon: Minus },
  { id: 'arrow', label: 'Panah', shortcut: 'A', icon: ArrowUpRight },
  { id: 'whiteout', label: 'Tutup', shortcut: 'W', icon: Eraser },
];

const INSERT_TOOLS: ToolButtonDef[] = [
  { id: 'note', label: 'Catatan', shortcut: 'N', icon: StickyNote },
  { id: 'stamp', label: 'Stempel', shortcut: 'M', icon: Stamp },
];

export const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTool,
  onSelectTool,
  onOpenSignatureModal,
  onInsertImageFile,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoomChange,
  onFitWidth,
}) => {
  const imageInputRef = useRef<HTMLInputElement>(null);

  const renderToolBtn = (tool: ToolButtonDef) => {
    const Icon = tool.icon;
    const isActive = activeTool === tool.id;
    return (
      <button
        key={tool.id}
        type="button"
        onClick={() => onSelectTool(tool.id)}
        title={`${tool.label} (${tool.shortcut})`}
        aria-label={tool.label}
        className={`inline-flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
          isActive
            ? 'bg-blue-700 text-white shadow-xs'
            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        <span className="hidden xl:inline">{tool.label}</span>
      </button>
    );
  };

  const stepZoom = (delta: number) => {
    const next = Math.max(0.25, Math.min(3, Math.round((zoom + delta * 0.25) * 100) / 100));
    onZoomChange(next);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-1.5 flex items-center justify-between gap-3 overflow-x-auto studio-scroll">
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-0.5">{PRIMARY_TOOLS.map(renderToolBtn)}</div>

        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <div className="flex items-center gap-0.5">{SHAPE_TOOLS.map(renderToolBtn)}</div>

        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <div className="flex items-center gap-0.5">
          {INSERT_TOOLS.map(renderToolBtn)}

          <button
            type="button"
            onClick={onOpenSignatureModal}
            title="Tanda Tangan Digital (S)"
            aria-label="Tanda Tangan Digital"
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTool === 'signature'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <PenTool className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden xl:inline">Tanda Tangan</span>
          </button>

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            title="Sisipkan Gambar Baru (PNG/JPG)"
            aria-label="Sisipkan Gambar Baru"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ImagePlus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden xl:inline">Tambah Gambar</span>
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onInsertImageFile(file);
                e.target.value = '';
              }
            }}
            className="hidden"
          />
        </div>
      </div>

      {/* Undo/Redo + Zoom */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Urungkan (Ctrl+Z)"
            aria-label="Urungkan"
            className="p-2 sm:p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Ulangi (Ctrl+Y)"
            aria-label="Ulangi"
            className="p-2 sm:p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <div className="hidden sm:flex items-center gap-1">
          <button
            type="button"
            onClick={() => stepZoom(-1)}
            disabled={zoom <= 0.25}
            aria-label="Perkecil tampilan"
            title="Zoom Out"
            className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <select
            aria-label="Tingkat pembesaran"
            value={ZOOM_STEPS.includes(zoom) ? zoom : 'custom'}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (!Number.isNaN(val)) onZoomChange(val);
            }}
            className="text-xs font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 focus:outline-none focus:border-blue-600"
          >
            {!ZOOM_STEPS.includes(zoom) && (
              <option value="custom">{Math.round(zoom * 100)}%</option>
            )}
            {ZOOM_STEPS.map((z) => (
              <option key={z} value={z}>
                {Math.round(z * 100)}%
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => stepZoom(1)}
            disabled={zoom >= 3}
            aria-label="Perbesar tampilan"
            title="Zoom In"
            className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onFitWidth}
            title="Sesuaikan lebar layar"
            aria-label="Sesuaikan lebar layar"
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

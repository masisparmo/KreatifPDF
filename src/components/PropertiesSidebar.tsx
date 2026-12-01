import React from 'react';
import {
  Bold,
  Italic,
  Underline,
  Superscript,
  Subscript,
  Trash2,
  Copy,
  ArrowUpToLine,
  ArrowDownToLine,
  Layers,
  RefreshCw,
  X,
  Sparkles,
} from 'lucide-react';
import type {
  Annotation,
  FontFamilyKey,
  PenBrushType,
  StampPreset,
  TextEditGranularity,
  TextScriptMode,
  ToolStyleDefaults,
  ToolType,
} from '../types/pdf';
import { FONT_OPTIONS, PEN_BRUSH_OPTIONS } from '../utils/brushEngine';

interface PropertiesSidebarProps {
  activeTool: ToolType;
  styleDefaults: ToolStyleDefaults;
  onStyleDefaultsChange: (patch: Partial<ToolStyleDefaults>) => void;
  selectedAnnotation: Annotation | null;
  onUpdateAnnotation: (id: string, patch: Partial<Annotation>, recordHistory?: boolean) => void;
  onDeleteAnnotation: (id: string) => void;
  onDuplicateAnnotation: (id: string) => void;
  onReorderAnnotation: (id: string, direction: 'front' | 'back') => void;
  onRequestReplaceImage: (id: string) => void;
  pageAnnotations: Annotation[];
  onSelectAnnotation: (id: string) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const STROKE_COLORS = [
  '#0F172A',
  '#1D4ED8',
  '#DC2626',
  '#15803D',
  '#D97706',
  '#7C3AED',
  '#FFFFFF',
];

const HIGHLIGHT_COLORS = [
  { label: 'Kuning', value: '#FDE047' },
  { label: 'Hijau', value: '#86EFAC' },
  { label: 'Merah Muda', value: '#F9A8D4' },
  { label: 'Biru Muda', value: '#93C5FD' },
];

const STAMP_PRESETS: StampPreset[] = [
  'DISETUJUI',
  'RAHASIA',
  'DRAF',
  'LUNAS',
  'SALINAN',
  'REVISI',
];

const TEXT_EDIT_GRANULARITY_OPTIONS: Array<{
  id: TextEditGranularity;
  label: string;
  hint: string;
}> = [
  { id: 'word', label: 'Per Kata', hint: 'Pilih satu kata' },
  { id: 'line', label: 'Per Baris', hint: 'Satu baris teks' },
  { id: 'sentence', label: 'Per Kalimat', hint: 'Satu kalimat utuh' },
  { id: 'paragraph', label: 'Per Paragraf', hint: 'Satu blok paragraf' },
];

function brushLabel(brush?: PenBrushType): string {
  return PEN_BRUSH_OPTIONS.find((b) => b.id === brush)?.label || 'Ballpoint';
}

function annotationLabel(ann: Annotation): string {
  switch (ann.type) {
    case 'text':
      return ann.isNativeReplacement
        ? `Sunting: ${ann.text.slice(0, 18) || 'Teks'}`
        : `Teks: ${ann.text.slice(0, 18) || 'Kosong'}`;
    case 'highlight':
      return 'Sorotan Stabilo';
    case 'freehand':
      return `Pena (${brushLabel(ann.brush)})`;
    case 'rect':
      return 'Bentuk Persegi';
    case 'ellipse':
      return 'Bentuk Lingkaran';
    case 'line':
      return 'Garis Lurus';
    case 'arrow':
      return 'Panah Penunjuk';
    case 'whiteout':
      return 'Tutup / Whiteout';
    case 'note':
      return `Catatan: ${ann.text.slice(0, 16) || 'Baru'}`;
    case 'stamp':
      return `Stempel ${ann.label}`;
    case 'signature':
      return 'Tanda Tangan';
    case 'image':
      return 'Gambar Sisipan';
  }
}

export const PropertiesSidebar: React.FC<PropertiesSidebarProps> = ({
  activeTool,
  styleDefaults,
  onStyleDefaultsChange,
  selectedAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onDuplicateAnnotation,
  onReorderAnnotation,
  onRequestReplaceImage,
  pageAnnotations,
  onSelectAnnotation,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const isTextTarget =
    selectedAnnotation?.type === 'text' ||
    (!selectedAnnotation && (activeTool === 'text' || activeTool === 'editText'));

  const isFreehandTarget =
    selectedAnnotation?.type === 'freehand' ||
    (!selectedAnnotation && activeTool === 'freehand');

  const isHighlightTarget =
    selectedAnnotation?.type === 'highlight' ||
    (!selectedAnnotation && activeTool === 'highlight');

  const isShapeTarget =
    selectedAnnotation?.type === 'rect' ||
    selectedAnnotation?.type === 'ellipse' ||
    (!selectedAnnotation && (activeTool === 'rect' || activeTool === 'ellipse'));

  const isArrowTarget =
    selectedAnnotation?.type === 'arrow' || (!selectedAnnotation && activeTool === 'arrow');

  const isLineOrArrowTarget =
    isArrowTarget ||
    selectedAnnotation?.type === 'line' ||
    (!selectedAnnotation && activeTool === 'line');

  const isStrokeTarget =
    isFreehandTarget || isLineOrArrowTarget || isShapeTarget;

  const isStampTarget =
    selectedAnnotation?.type === 'stamp' || (!selectedAnnotation && activeTool === 'stamp');

  const currentColor = selectedAnnotation
    ? selectedAnnotation.color
    : isHighlightTarget
      ? styleDefaults.highlightColor
      : styleDefaults.color;

  const currentOpacity = selectedAnnotation ? selectedAnnotation.opacity : styleDefaults.opacity;
  const currentStrokeWidth = selectedAnnotation
    ? selectedAnnotation.strokeWidth
    : styleDefaults.strokeWidth;
  const currentArrowHeadSize =
    selectedAnnotation?.type === 'arrow'
      ? (selectedAnnotation.arrowHeadSize ?? Math.max(10, Math.round(selectedAnnotation.strokeWidth * 4)))
      : styleDefaults.arrowHeadSize;

  const currentBrush: PenBrushType =
    selectedAnnotation?.type === 'freehand'
      ? selectedAnnotation.brush || 'ballpoint'
      : styleDefaults.penBrush;

  const currentScript: TextScriptMode =
    selectedAnnotation?.type === 'text'
      ? selectedAnnotation.script || 'normal'
      : styleDefaults.script;

  const currentUnderline =
    selectedAnnotation?.type === 'text'
      ? Boolean(selectedAnnotation.underline)
      : styleDefaults.underline;

  const currentShadow =
    selectedAnnotation?.type === 'text'
      ? Boolean(selectedAnnotation.shadow)
      : styleDefaults.shadow;

  const applyColor = (hex: string) => {
    if (selectedAnnotation) {
      onUpdateAnnotation(selectedAnnotation.id, { color: hex }, true);
    } else if (isHighlightTarget) {
      onStyleDefaultsChange({ highlightColor: hex });
    } else {
      onStyleDefaultsChange({ color: hex });
    }
  };

  const toggleScript = (targetMode: 'super' | 'sub') => {
    const next: TextScriptMode = currentScript === targetMode ? 'normal' : targetMode;
    if (selectedAnnotation?.type === 'text') {
      onUpdateAnnotation(selectedAnnotation.id, { script: next }, true);
    } else {
      onStyleDefaultsChange({ script: next });
    }
  };

  const panelBody = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 select-none overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {selectedAnnotation ? 'Properti Objek Terpilih' : 'Pengaturan Alat Aktif'}
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {selectedAnnotation
              ? annotationLabel(selectedAnnotation)
              : activeTool === 'editText'
                ? 'Klik teks asli di PDF untuk menyunting'
                : activeTool === 'editImage'
                  ? 'Klik gambar di PDF untuk mengedit'
                  : activeTool === 'freehand'
                    ? `Pena aktif: ${brushLabel(styleDefaults.penBrush)}`
                    : activeTool === 'select'
                      ? 'Pilih gambar atau anotasi di halaman'
                      : 'Atur tampilan sebelum menggambar'}
          </p>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup panel properti"
            className="md:hidden p-1 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5">
        {/* Native PDF Text Selection Granularity (Word / Line / Sentence / Paragraph) */}
        {activeTool === 'editText' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Mode Pilih Teks Asli
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {TEXT_EDIT_GRANULARITY_OPTIONS.map((opt) => {
                const active = styleDefaults.editTextGranularity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onStyleDefaultsChange({ editTextGranularity: opt.id })}
                    className={`text-left px-2.5 py-2 rounded-lg border transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="block text-xs font-semibold leading-tight">{opt.label}</span>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 6 Realistic Pen Brushes Picker */}
        {isFreehandTarget && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Jenis Pena &amp; Kuas
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {PEN_BRUSH_OPTIONS.map((opt) => {
                const active = currentBrush === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (selectedAnnotation?.type === 'freehand') {
                        onUpdateAnnotation(selectedAnnotation.id, { brush: opt.id }, true);
                      } else {
                        onStyleDefaultsChange({ penBrush: opt.id });
                      }
                    }}
                    className={`text-left px-2.5 py-2 rounded-lg border transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="block text-xs font-semibold leading-tight">{opt.label}</span>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Highlight Color Picker */}
        {isHighlightTarget && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Warna Stabilo
            </label>
            <div className="flex items-center gap-2">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => applyColor(c.value)}
                  className={`w-7 h-7 rounded-md border transition-transform ${
                    currentColor.toLowerCase() === c.value.toLowerCase()
                      ? 'border-blue-600 ring-2 ring-blue-300 dark:ring-blue-700 scale-105'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </div>
        )}

        {/* General Color Picker */}
        {!isHighlightTarget &&
          selectedAnnotation?.type !== 'image' &&
          selectedAnnotation?.type !== 'signature' &&
          selectedAnnotation?.type !== 'whiteout' &&
          activeTool !== 'whiteout' && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isTextTarget
                    ? 'Warna Teks'
                    : isLineOrArrowTarget
                      ? 'Warna Garis / Panah'
                      : 'Warna Tinta / Garis'}
                </label>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase">
                  {currentColor}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {STROKE_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => applyColor(hex)}
                    aria-label={`Pilih warna ${hex}`}
                    className={`w-6 h-6 rounded-md border transition-transform ${
                      currentColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-blue-600 ring-2 ring-blue-300 dark:ring-blue-700 scale-105'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <label
                  title="Pilih warna kustom"
                  className="w-6 h-6 rounded-md border border-dashed border-slate-400 dark:border-slate-500 flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer hover:border-blue-600"
                >
                  +
                  <input
                    type="color"
                    value={currentColor}
                    onChange={(e) => applyColor(e.target.value)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          )}

        {/* Shape Fill Color */}
        {isShapeTarget && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Isian Bentuk (Fill)
            </label>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() =>
                  selectedAnnotation
                    ? onUpdateAnnotation(selectedAnnotation.id, { fillColor: 'transparent' }, true)
                    : onStyleDefaultsChange({ fillColor: 'transparent' })
                }
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                  (selectedAnnotation?.fillColor ?? styleDefaults.fillColor) === 'transparent'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                Tanpa Isi
              </button>
              {['#DBEAFE', '#FEF3C7', '#FEE2E2', '#DCFCE7', '#FFFFFF'].map((hex) => {
                const activeFill = selectedAnnotation?.fillColor ?? styleDefaults.fillColor;
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() =>
                      selectedAnnotation
                        ? onUpdateAnnotation(selectedAnnotation.id, { fillColor: hex }, true)
                        : onStyleDefaultsChange({ fillColor: hex })
                    }
                    className={`w-6 h-6 rounded-md border ${
                      activeFill === hex
                        ? 'border-blue-600 ring-2 ring-blue-300 dark:ring-blue-700'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Rich Typography Controls: 12 Fonts + Bold, Italic, Underline, Superscript, Subscript, Shadow */}
        {isTextTarget && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Jenis Huruf ({FONT_OPTIONS.length} Pilihan)
              </label>
              <select
                value={
                  selectedAnnotation?.type === 'text'
                    ? selectedAnnotation.nativeFontName || selectedAnnotation.nativeFontCssFallback
                      ? '__native__'
                      : selectedAnnotation.fontFamily
                    : styleDefaults.fontFamily
                }
                onChange={(e) => {
                  if (e.target.value === '__native__') return;
                  const fontFamily = e.target.value as FontFamilyKey;
                  if (selectedAnnotation?.type === 'text') {
                    onUpdateAnnotation(
                      selectedAnnotation.id,
                      {
                        fontFamily,
                        nativeFontName: undefined,
                        nativeFontCssFallback: undefined,
                        nativeFontLabel: undefined,
                        nativeFontBold: undefined,
                        nativeFontItalic: undefined,
                      },
                      true
                    );
                  } else {
                    onStyleDefaultsChange({ fontFamily });
                  }
                }}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              >
                {selectedAnnotation?.type === 'text' &&
                  (selectedAnnotation.nativeFontName ||
                    selectedAnnotation.nativeFontCssFallback) && (
                    <option value="__native__">
                      Font Asli PDF
                      {selectedAnnotation.nativeFontLabel
                        ? ` (${selectedAnnotation.nativeFontLabel})`
                        : ''}
                    </option>
                  )}
                {FONT_OPTIONS.map((f) => (
                  <option key={f.key} value={f.key} style={{ fontFamily: f.cssFamily }}>
                    {f.label} — {f.category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Ukuran Huruf (pt)
              </label>
              <input
                type="number"
                min={7}
                max={96}
                step={1}
                value={
                  selectedAnnotation?.type === 'text'
                    ? Math.round(selectedAnnotation.fontSize)
                    : styleDefaults.fontSize
                }
                onChange={(e) => {
                  const fontSize = Math.max(7, Math.min(96, Number(e.target.value) || 12));
                  if (selectedAnnotation?.type === 'text') {
                    onUpdateAnnotation(selectedAnnotation.id, { fontSize }, true);
                  } else {
                    onStyleDefaultsChange({ fontSize });
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Format Cetak Teks
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <StyleToggleButton
                  active={Boolean(
                    selectedAnnotation?.type === 'text'
                      ? selectedAnnotation.bold
                      : styleDefaults.bold
                  )}
                  onClick={() => {
                    if (selectedAnnotation?.type === 'text') {
                      const nextBold = !selectedAnnotation.bold;
                      const clearEmbedded =
                        Boolean(selectedAnnotation.nativeFontName) &&
                        nextBold !== Boolean(selectedAnnotation.nativeFontBold);
                      onUpdateAnnotation(
                        selectedAnnotation.id,
                        clearEmbedded
                          ? {
                              bold: nextBold,
                              nativeFontName: undefined,
                              nativeFontBold: undefined,
                              nativeFontItalic: undefined,
                            }
                          : { bold: nextBold },
                        true
                      );
                    } else {
                      onStyleDefaultsChange({ bold: !styleDefaults.bold });
                    }
                  }}
                  title="Tebal (Bold)"
                  label="Tebal"
                  icon={Bold}
                />
                <StyleToggleButton
                  active={Boolean(
                    selectedAnnotation?.type === 'text'
                      ? selectedAnnotation.italic
                      : styleDefaults.italic
                  )}
                  onClick={() => {
                    if (selectedAnnotation?.type === 'text') {
                      const nextItalic = !selectedAnnotation.italic;
                      const clearEmbedded =
                        Boolean(selectedAnnotation.nativeFontName) &&
                        nextItalic !== Boolean(selectedAnnotation.nativeFontItalic);
                      onUpdateAnnotation(
                        selectedAnnotation.id,
                        clearEmbedded
                          ? {
                              italic: nextItalic,
                              nativeFontName: undefined,
                              nativeFontBold: undefined,
                              nativeFontItalic: undefined,
                            }
                          : { italic: nextItalic },
                        true
                      );
                    } else {
                      onStyleDefaultsChange({ italic: !styleDefaults.italic });
                    }
                  }}
                  title="Miring (Italic)"
                  label="Miring"
                  icon={Italic}
                />
                <StyleToggleButton
                  active={currentUnderline}
                  onClick={() => {
                    if (selectedAnnotation?.type === 'text') {
                      onUpdateAnnotation(
                        selectedAnnotation.id,
                        { underline: !selectedAnnotation.underline },
                        true
                      );
                    } else {
                      onStyleDefaultsChange({ underline: !styleDefaults.underline });
                    }
                  }}
                  title="Garis Bawah (Underline)"
                  label="Garis Bawah"
                  icon={Underline}
                />
                <StyleToggleButton
                  active={currentScript === 'super'}
                  onClick={() => toggleScript('super')}
                  title="Superscript (Pangkat Atas)"
                  label="Superscript"
                  icon={Superscript}
                />
                <StyleToggleButton
                  active={currentScript === 'sub'}
                  onClick={() => toggleScript('sub')}
                  title="Subscript (Indeks Bawah)"
                  label="Subscript"
                  icon={Subscript}
                />
                <StyleToggleButton
                  active={currentShadow}
                  onClick={() => {
                    if (selectedAnnotation?.type === 'text') {
                      onUpdateAnnotation(
                        selectedAnnotation.id,
                        { shadow: !selectedAnnotation.shadow },
                        true
                      );
                    } else {
                      onStyleDefaultsChange({ shadow: !styleDefaults.shadow });
                    }
                  }}
                  title="Bayangan Teks (Shadow)"
                  label="Bayangan"
                  icon={Sparkles}
                />
              </div>
            </div>

            <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
              <span>Latar penutup (menutup teks lama)</span>
              <input
                type="checkbox"
                checked={
                  selectedAnnotation?.type === 'text'
                    ? Boolean(
                        selectedAnnotation.backgroundColor &&
                          selectedAnnotation.backgroundColor !== 'transparent'
                      )
                    : styleDefaults.textBackground
                }
                onChange={(e) => {
                  const bg = e.target.checked ? '#FFFFFF' : 'transparent';
                  if (selectedAnnotation?.type === 'text') {
                    onUpdateAnnotation(selectedAnnotation.id, { backgroundColor: bg }, true);
                  } else {
                    onStyleDefaultsChange({ textBackground: e.target.checked });
                  }
                }}
                className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
              />
            </label>
          </div>
        )}

        {/* Stamp Picker */}
        {isStampTarget && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Label Stempel
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {STAMP_PRESETS.map((label) => {
                const isSelectedStamp =
                  (selectedAnnotation?.type === 'stamp'
                    ? selectedAnnotation.label
                    : styleDefaults.stampLabel) === label;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      if (selectedAnnotation?.type === 'stamp') {
                        onUpdateAnnotation(selectedAnnotation.id, { label }, true);
                      } else {
                        onStyleDefaultsChange({ stampLabel: label });
                      }
                    }}
                    className={`py-1.5 px-2 text-[11px] font-bold tracking-wider rounded-md border transition-colors ${
                      isSelectedStamp
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Stroke Width */}
        {isStrokeTarget && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {isLineOrArrowTarget ? 'Ukuran Garis' : 'Ukuran Ujung / Ketebalan'}
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {currentStrokeWidth} pt
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={24}
              step={0.5}
              value={currentStrokeWidth}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                if (selectedAnnotation) {
                  onUpdateAnnotation(selectedAnnotation.id, { strokeWidth: val }, true);
                } else {
                  onStyleDefaultsChange({ strokeWidth: val });
                }
              }}
              className="w-full accent-blue-700"
            />
          </div>
        )}

        {/* Arrow Head Size */}
        {isArrowTarget && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Ukuran Kepala Panah
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {Math.round(currentArrowHeadSize)} pt
              </span>
            </div>
            <input
              type="range"
              min={6}
              max={40}
              step={1}
              value={currentArrowHeadSize}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                if (selectedAnnotation?.type === 'arrow') {
                  onUpdateAnnotation(selectedAnnotation.id, { arrowHeadSize: val }, true);
                } else {
                  onStyleDefaultsChange({ arrowHeadSize: val });
                }
              }}
              className="w-full accent-blue-700"
            />
          </div>
        )}

        {/* Image & Signature Controls */}
        {(selectedAnnotation?.type === 'image' || selectedAnnotation?.type === 'signature') && (
          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={() => onRequestReplaceImage(selectedAnnotation.id)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Ganti Gambar dari Perangkat
            </button>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Lebar (pt)
                </label>
                <input
                  type="number"
                  min={20}
                  max={1200}
                  value={Math.round(selectedAnnotation.width)}
                  onChange={(e) => {
                    const nextW = Math.max(20, Math.min(1200, Number(e.target.value) || 40));
                    onUpdateAnnotation(selectedAnnotation.id, { width: nextW }, true);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tinggi (pt)
                </label>
                <input
                  type="number"
                  min={20}
                  max={1200}
                  value={Math.round(selectedAnnotation.height)}
                  onChange={(e) => {
                    const nextH = Math.max(20, Math.min(1200, Number(e.target.value) || 40));
                    onUpdateAnnotation(selectedAnnotation.id, { height: nextH }, true);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        )}

        {/* Opacity */}
        {selectedAnnotation?.type !== 'whiteout' && activeTool !== 'whiteout' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Opasitas
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {Math.round(currentOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={currentOpacity}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                if (selectedAnnotation) {
                  onUpdateAnnotation(selectedAnnotation.id, { opacity: val }, true);
                } else {
                  onStyleDefaultsChange({ opacity: val });
                }
              }}
              className="w-full accent-blue-700"
            />
          </div>
        )}

        {/* Selected Annotation Quick Actions */}
        {selectedAnnotation && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Aksi Objek
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onReorderAnnotation(selectedAnnotation.id, 'front')}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <ArrowUpToLine className="w-3.5 h-3.5" />
                Ke Depan
              </button>
              <button
                type="button"
                onClick={() => onReorderAnnotation(selectedAnnotation.id, 'back')}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                Ke Belakang
              </button>
              <button
                type="button"
                onClick={() => onDuplicateAnnotation(selectedAnnotation.id)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                Gandakan
              </button>
              <button
                type="button"
                onClick={() => onDeleteAnnotation(selectedAnnotation.id)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-950/40 rounded-md hover:bg-red-100 dark:hover:bg-red-950/70 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            </div>
          </div>
        )}

        {/* Current Page Annotation List */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Layers className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              Daftar Anotasi Halaman Ini
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {pageAnnotations.length}
            </span>
          </div>

          {pageAnnotations.length === 0 ? (
            <p className="text-xs text-slate-400 dark:text-slate-500 py-2">
              Belum ada anotasi di halaman aktif. Pilih alat di bilah atas untuk mulai menandai.
            </p>
          ) : (
            <ul className="space-y-1">
              {[...pageAnnotations].reverse().map((ann) => {
                const active = selectedAnnotation?.id === ann.id;
                return (
                  <li
                    key={ann.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectAnnotation(ann.id)}
                      className="flex-1 text-left truncate"
                    >
                      {annotationLabel(ann)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAnnotation(ann.id)}
                      aria-label="Hapus anotasi"
                      className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-0.5 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Inspector */}
      <aside className="hidden md:flex w-72 shrink-0 flex-col border-l border-slate-200 dark:border-slate-800">
        {panelBody}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex justify-end"
          onClick={onCloseMobile}
        >
          <div
            className="w-[86vw] max-w-xs h-full shadow-2xl border-l border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {panelBody}
          </div>
        </div>
      )}
    </>
  );
};

const StyleToggleButton: React.FC<{
  active: boolean;
  onClick: () => void;
  title: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = ({ active, onClick, title, label, icon: Icon }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-pressed={active}
    className={`px-1.5 py-2 rounded-md border flex flex-col items-center justify-center gap-1 transition-colors ${
      active
        ? 'bg-blue-700 text-white border-blue-700'
        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
    }`}
  >
    <Icon className="w-3.5 h-3.5" />
    <span className="text-[10px] font-medium leading-none truncate max-w-full">{label}</span>
  </button>
);

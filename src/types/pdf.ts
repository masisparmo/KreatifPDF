export type ToolType =
  | 'select'
  | 'editText'
  | 'editImage'
  | 'text'
  | 'highlight'
  | 'freehand'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'whiteout'
  | 'note'
  | 'stamp'
  | 'signature'
  | 'image';

export type WorkspaceTab = 'editor' | 'compress' | 'organize';

export type FontFamilyKey =
  | 'plus-jakarta'
  | 'dm-sans'
  | 'montserrat'
  | 'poppins'
  | 'lora'
  | 'playfair'
  | 'merriweather'
  | 'oswald'
  | 'caveat'
  | 'pacifico'
  | 'jetbrains-mono'
  | 'courier-prime';

export type TextScriptMode = 'normal' | 'super' | 'sub';

export type TextEditGranularity = 'word' | 'line' | 'sentence' | 'paragraph';

export type PenBrushType =
  | 'ballpoint'
  | 'pencil'
  | 'fountain'
  | 'calligraphy'
  | 'watercolor'
  | 'oil';

export type StampPreset = 'DISETUJUI' | 'RAHASIA' | 'DRAF' | 'LUNAS' | 'SALINAN' | 'REVISI';

export interface Point {
  x: number;
  y: number;
}

export interface AnnotationBase {
  id: string;
  pageId: string;
  type: Exclude<ToolType, 'select' | 'editText' | 'editImage'>;
  x: number; // Top-left in PDF points (72 DPI)
  y: number;
  width: number;
  height: number;
  color: string;
  fillColor?: string;
  opacity: number; // 0.1 - 1
  strokeWidth: number;
}

export interface TextAnnotation extends AnnotationBase {
  type: 'text';
  text: string;
  fontSize: number;
  fontFamily: FontFamilyKey;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  script?: TextScriptMode;
  shadow?: boolean;
  backgroundColor?: string; // e.g. '#FFFFFF' or sampled page bg for text replacement cover, or 'transparent'
  isNativeReplacement?: boolean;
  nativeFontName?: string; // Verified pdf.js loaded @font-face name when Unicode-safe
  nativeFontCssFallback?: string; // Cleaned original PDF font family name (e.g. "Nunito", "Arial")
  nativeFontLabel?: string; // Display label of original PDF font (e.g. "Poppins Bold")
  nativeFontBold?: boolean; // Whether embedded native face already has bold strokes
  nativeFontItalic?: boolean; // Whether embedded native face already has italic slant
  lineHeight?: number; // Measured line-height multiplier for multi-line native replacements
}

export interface HighlightAnnotation extends AnnotationBase {
  type: 'highlight';
}

export interface FreehandAnnotation extends AnnotationBase {
  type: 'freehand';
  points: Point[]; // Relative to page top-left in PDF points
  brush: PenBrushType;
}

export interface ShapeAnnotation extends AnnotationBase {
  type: 'rect' | 'ellipse' | 'whiteout';
  nativeImageMaskFor?: string; // Masks an original embedded PDF image that was deleted/moved/replaced
}

export interface LineAnnotation extends AnnotationBase {
  type: 'line' | 'arrow';
  start: Point;
  end: Point;
  arrowHeadSize?: number; // Arrow head wing length in PDF points
}

export interface NoteAnnotation extends AnnotationBase {
  type: 'note';
  text: string;
  author?: string;
}

export interface StampAnnotation extends AnnotationBase {
  type: 'stamp';
  label: StampPreset | string;
}

export interface ImageAnnotation extends AnnotationBase {
  type: 'image' | 'signature';
  dataUrl: string;
  aspectRatio: number;
  replacedNativeImageId?: string;
}

export type Annotation =
  | TextAnnotation
  | HighlightAnnotation
  | FreehandAnnotation
  | ShapeAnnotation
  | LineAnnotation
  | NoteAnnotation
  | StampAnnotation
  | ImageAnnotation;

export interface TextSpanItem {
  id: string;
  str: string;
  x: number; // Top-left PDF points
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: FontFamilyKey;
  bold: boolean;
  italic: boolean;
  weightKnown: boolean;
  nativeFontName?: string;
  nativeFontCssFallback?: string;
  nativeFontLabel?: string;
  lineHeight?: number;
}

export interface NativeImageItem {
  id: string;
  sourcePageIndex: number;
  imgName?: string;
  x: number; // Top-left PDF points
  y: number;
  width: number;
  height: number;
  isFullPageBg: boolean;
}

export interface PageState {
  id: string;
  sourcePageIndex: number | null; // 0-based index in original PDF, or null if blank page
  width: number; // Current visual width in PDF pt (after extraRotation)
  height: number; // Current visual height in PDF pt (after extraRotation)
  baseWidth: number; // Visual width at extraRotation=0
  baseHeight: number; // Visual height at extraRotation=0
  extraRotation: 0 | 90 | 180 | 270;
}

export interface ToolStyleDefaults {
  color: string;
  fillColor: string;
  highlightColor: string;
  strokeWidth: number;
  arrowHeadSize: number;
  opacity: number;
  fontSize: number;
  fontFamily: FontFamilyKey;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  script: TextScriptMode;
  shadow: boolean;
  textBackground: boolean;
  penBrush: PenBrushType;
  stampLabel: StampPreset;
  editTextGranularity: TextEditGranularity;
}

export type CompressionPreset = 'high' | 'balanced' | 'maximum' | 'lossless' | 'custom';

export interface CompressionSettings {
  preset: CompressionPreset;
  mode: 'raster' | 'lossless';
  dpi: number; // 72 - 220
  jpegQuality: number; // 0.3 - 0.95
  grayscale: boolean;
  stripMetadata: boolean;
}

export interface CompressionResult {
  bytes: Uint8Array;
  originalSize: number;
  compressedSize: number;
  savingsPercent: number;
  durationMs: number;
}

export interface SavedSignature {
  id: string;
  label: string;
  dataUrl: string;
  aspectRatio: number;
}

export interface SearchMatch {
  id: string;
  pageId: string;
  pageNumber: number;
  x: number; // Top-left PDF points
  y: number;
  width: number;
  height: number;
  snippet: string;
}

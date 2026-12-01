import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Trash2, RefreshCw, Pencil } from 'lucide-react';
import type {
  Annotation,
  FreehandAnnotation,
  ImageAnnotation,
  LineAnnotation,
  NativeImageItem,
  PageState,
  Point,
  SearchMatch,
  TextAnnotation,
  TextSpanItem,
  ToolStyleDefaults,
  ToolType,
} from '../types/pdf';
import {
  createId,
  cropCanvasRegionSync,
  extractNativeImageDataUrl,
  extractPageImages,
  extractPageTextSpans,
  isLoadedDocumentFont,
  renderPageToCanvas,
  sampleNativeTextAppearance,
  type PdfJsDocument,
} from '../utils/pdfEngine';
import {
  getAnnotationFontCss,
  getBrushPaddingPt,
  renderBrushStrokeToCanvas,
} from '../utils/brushEngine';

interface PdfPageCanvasProps {
  pdfDoc: PdfJsDocument | null;
  pageState: PageState;
  pageNumber: number;
  zoom: number;
  activeTool: ToolType;
  styleDefaults: ToolStyleDefaults;
  annotations: Annotation[];
  selectedAnnotationId: string | null;
  onSelectAnnotation: (id: string | null) => void;
  onAddAnnotation: (ann: Annotation) => void;
  onAddMultipleAnnotations: (anns: Annotation[], selectId?: string | null) => void;
  onUpdateAnnotation: (id: string, patch: Partial<Annotation>, recordHistory?: boolean) => void;
  onDeleteAnnotation: (id: string) => void;
  onRequestReplaceImage: (annotationId: string) => void;
  onRequestReplaceNativeImage: (pageId: string, nativeImg: NativeImageItem) => void;
  onDeleteNativeImage: (pageId: string, nativeImg: NativeImageItem) => void;
  onSelectedNativeImageChange?: (
    target: { pageId: string; nativeImg: NativeImageItem } | null
  ) => void;
  onSwitchToSelect: () => void;
  onPageVisible?: (pageId: string) => void;
  searchMatches?: SearchMatch[];
  activeSearchMatchId?: string | null;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const DRAWING_TOOLS = new Set<ToolType>([
  'freehand',
  'highlight',
  'rect',
  'ellipse',
  'line',
  'arrow',
  'whiteout',
]);

type DragMode =
  | { kind: 'none' }
  | { kind: 'draw'; draft: Annotation; origin: Point }
  | {
      kind: 'captureImage';
      origin: Point;
      rect: { x: number; y: number; width: number; height: number };
    }
  | {
      kind: 'pendingNativeMove';
      nativeImg: NativeImageItem;
      startPointer: Point;
      pointerId: number;
    }
  | {
      kind: 'move';
      id: string;
      startPointer: Point;
      initialAnn: Annotation;
      moved: boolean;
      pointerId: number;
      wasAlreadySelected: boolean;
    }
  | {
      kind: 'resize';
      id: string;
      handle: ResizeHandle;
      startPointer: Point;
      initialAnn: Annotation;
      moved: boolean;
    }
  | {
      kind: 'lineEndpoint';
      id: string;
      endpoint: 'start' | 'end';
      initialAnn: LineAnnotation;
      moved: boolean;
    };

function buildPenCursorUrl(color: string): string {
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#1D4ED8';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M17.5 3.5a2.12 2.12 0 0 1 3 3L8.2 18.8l-5.2 1.7 1.7-5.2L17.5 3.5Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M17.5 3.5a2.12 2.12 0 0 1 3 3L8.2 18.8l-5.2 1.7 1.7-5.2L17.5 3.5Z" fill="#F8FAFC" stroke="#0F172A" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M15 6l3 3" stroke="#0F172A" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M4.7 15.3l3.5 3.5-5.2 1.7 1.7-5.2Z" fill="${safeColor}"/>
  </svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 2 22, crosshair`;
}

function buildHighlighterCursorUrl(color: string): string {
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#FDE047';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M15.8 3.2a1.8 1.8 0 0 1 2.55 0l2.45 2.45a1.8 1.8 0 0 1 0 2.55L10.4 18.6 5.4 13.6 15.8 3.2Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round"/>
    <path d="M5.4 13.6l5 5-4.3 2.4-3.1-.5 2.4-6.9Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round"/>
    <path d="M15.8 3.2a1.8 1.8 0 0 1 2.55 0l2.45 2.45a1.8 1.8 0 0 1 0 2.55L10.4 18.6 5.4 13.6 15.8 3.2Z" fill="#1E293B" stroke="#0F172A" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M12.6 6.4l5 5" stroke="${safeColor}" stroke-width="2.2"/>
    <path d="M5.4 13.6l5 5-4.3 2.4-3.1-.5 2.4-6.9Z" fill="${safeColor}" stroke="#0F172A" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M2.5 21.5h7" stroke="${safeColor}" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 3 21, crosshair`;
}

/**
 * Renders a single FreehandAnnotation using our 6-brush engine onto a localized HiDPI canvas.
 */
const FreehandBrushLayer: React.FC<{
  ann: FreehandAnnotation;
  zoom: number;
  interactive: boolean;
  isSelected: boolean;
  onStartMove: (ann: FreehandAnnotation, e: React.PointerEvent) => void;
}> = ({ ann, zoom, interactive, isSelected, onStartMove }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const brush = ann.brush || 'ballpoint';
  const padPt = getBrushPaddingPt(brush, ann.strokeWidth);

  const bounds = useMemo(() => {
    if (ann.points.length === 0) {
      return { minX: ann.x, minY: ann.y, wPt: 10, hPt: 10 };
    }
    const xs = ann.points.map((p) => p.x);
    const ys = ann.points.map((p) => p.y);
    const minX = Math.min(...xs) - padPt;
    const minY = Math.min(...ys) - padPt;
    const maxX = Math.max(...xs) + padPt;
    const maxY = Math.max(...ys) + padPt;
    return {
      minX,
      minY,
      wPt: Math.max(8, maxX - minX),
      hPt: Math.max(8, maxY - minY),
    };
  }, [ann.points, ann.x, ann.y, padPt]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(2, Math.round(bounds.wPt * zoom));
    const cssH = Math.max(2, Math.round(bounds.hPt * zoom));
    canvas.width = Math.max(2, Math.round(cssW * dpr));
    canvas.height = Math.max(2, Math.round(cssH * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    renderBrushStrokeToCanvas(
      ctx,
      ann.points,
      brush,
      ann.color,
      ann.strokeWidth,
      ann.opacity,
      zoom * dpr,
      bounds.minX,
      bounds.minY
    );
  }, [ann.points, brush, ann.color, ann.strokeWidth, ann.opacity, zoom, bounds]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => onStartMove(ann, e)}
      style={{
        left: bounds.minX * zoom,
        top: bounds.minY * zoom,
        width: Math.max(2, Math.round(bounds.wPt * zoom)),
        height: Math.max(2, Math.round(bounds.hPt * zoom)),
        pointerEvents: interactive ? 'auto' : 'none',
      }}
      className={`absolute block ${
        isSelected ? 'cursor-move touch-none z-20' : interactive ? 'cursor-move z-10' : 'z-10'
      }`}
    />
  );
};

export const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageState,
  pageNumber,
  zoom,
  activeTool,
  styleDefaults,
  annotations,
  selectedAnnotationId,
  onSelectAnnotation,
  onAddAnnotation,
  onAddMultipleAnnotations,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onRequestReplaceImage,
  onRequestReplaceNativeImage,
  onDeleteNativeImage,
  onSelectedNativeImageChange,
  onSwitchToSelect,
  onPageVisible,
  searchMatches = [],
  activeSearchMatchId = null,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const [textSpans, setTextSpans] = useState<TextSpanItem[]>([]);
  const [nativeImages, setNativeImages] = useState<NativeImageItem[]>([]);
  const [selectedNativeImageId, setSelectedNativeImageId] = useState<string | null>(null);
  const preExtractedNativeRef = useRef<
    Map<string, { dataUrl: string; aspectRatio: number }>
  >(new Map());

  const [editingId, setEditingId] = useState<string | null>(null);
  const editingTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const editingStartedAtRef = useRef<number>(0);
  const prevSelectedIdRef = useRef<string | null>(selectedAnnotationId);
  const [dragState, setDragState] = useState<DragMode>({ kind: 'none' });
  const [draftAnn, setDraftAnn] = useState<Annotation | null>(null);

  const enterEditMode = useCallback((id: string) => {
    editingStartedAtRef.current = performance.now();
    setEditingId(id);
  }, []);

  // Render PDF page canvas
  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderPageToCanvas(pdfDoc, pageState, canvas, zoom).catch(() => {
      if (!cancelled) {
        // Ignore superseded render task
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageState.sourcePageIndex, pageState.extraRotation, pageState.width, pageState.height, zoom]);

  // Extract native PDF text spans grouped by Word, Line, Sentence, or Paragraph when Edit Text tool is active
  useEffect(() => {
    if (activeTool !== 'editText' || pageState.sourcePageIndex === null || !pdfDoc) {
      return;
    }
    let cancelled = false;
    extractPageTextSpans(
      pdfDoc,
      pageState.sourcePageIndex,
      pageState.extraRotation,
      styleDefaults.editTextGranularity
    )
      .then((spans) => {
        if (!cancelled) setTextSpans(spans);
      })
      .catch(() => {
        if (!cancelled) setTextSpans([]);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeTool,
    pdfDoc,
    pageState.sourcePageIndex,
    pageState.extraRotation,
    styleDefaults.editTextGranularity,
  ]);

  // Extract native embedded PDF images automatically
  useEffect(() => {
    if (pageState.sourcePageIndex === null || !pdfDoc) {
      setNativeImages([]);
      return;
    }
    let cancelled = false;
    extractPageImages(pdfDoc, pageState.sourcePageIndex, pageState.extraRotation)
      .then((imgs) => {
        if (!cancelled) setNativeImages(imgs);
      })
      .catch(() => {
        if (!cancelled) setNativeImages([]);
      });
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageState.sourcePageIndex, pageState.extraRotation]);

  // Clear cached crops when document or page rotation changes
  useEffect(() => {
    preExtractedNativeRef.current.clear();
  }, [pdfDoc, pageState.sourcePageIndex, pageState.extraRotation]);

  // Pre-extract crisp 2.2x PNG dataUrl whenever a native PDF image is selected
  useEffect(() => {
    if (!selectedNativeImageId) return;
    const target = nativeImages.find((img) => img.id === selectedNativeImageId);
    if (!target) return;
    if (preExtractedNativeRef.current.has(target.id)) return;

    let cancelled = false;
    extractNativeImageDataUrl(
      pdfDoc,
      target,
      canvasRef.current,
      pageState.width,
      pageState.height,
      pageState.extraRotation
    ).then((res) => {
      if (!cancelled && res.dataUrl.startsWith('data:image/') && res.dataUrl.length > 64) {
        preExtractedNativeRef.current.set(target.id, res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    selectedNativeImageId,
    nativeImages,
    pdfDoc,
    pageState.width,
    pageState.height,
    pageState.extraRotation,
  ]);

  useEffect(() => {
    if (selectedAnnotationId) setSelectedNativeImageId(null);
  }, [selectedAnnotationId]);

  useEffect(() => {
    if (activeTool !== 'editImage') {
      setSelectedNativeImageId(null);
    }
  }, [activeTool]);

  // Notify parent when a native embedded image is selected/deselected
  useEffect(() => {
    if (!onSelectedNativeImageChange) return;
    if (!selectedNativeImageId) {
      onSelectedNativeImageChange(null);
      return;
    }
    const found = nativeImages.find((img) => img.id === selectedNativeImageId);
    if (found) {
      onSelectedNativeImageChange({ pageId: pageState.id, nativeImg: found });
    } else {
      onSelectedNativeImageChange(null);
    }
  }, [selectedNativeImageId, nativeImages, pageState.id, onSelectedNativeImageChange]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onPageVisible) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio > 0.35) {
            onPageVisible(pageState.id);
          }
        });
      },
      { threshold: [0.35, 0.65] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageState.id, onPageVisible]);

  // Only exit edit mode if selectedAnnotationId genuinely changed away from editingId
  // (never race against parent state on the very first tick right after creating a text/note box)
  useEffect(() => {
    const prev = prevSelectedIdRef.current;
    prevSelectedIdRef.current = selectedAnnotationId;
    if (
      editingId &&
      selectedAnnotationId !== editingId &&
      (prev === editingId || selectedAnnotationId !== null)
    ) {
      setEditingId(null);
    }
  }, [selectedAnnotationId, editingId]);

  // Reliably focus the inline textarea whenever entering edit mode (mouse & touch)
  useEffect(() => {
    if (!editingId) return;
    const focusTextarea = () => {
      const el = editingTextareaRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // Ignore selection errors
      }
    };
    focusTextarea();
    const raf = requestAnimationFrame(focusTextarea);
    return () => cancelAnimationFrame(raf);
  }, [editingId]);

  const maskedNativeIds = useMemo(() => {
    const set = new Set<string>();
    for (const ann of annotations) {
      if (ann.type === 'whiteout' && ann.nativeImageMaskFor) {
        set.add(ann.nativeImageMaskFor);
      }
    }
    return set;
  }, [annotations]);

  const visibleNativeImages = useMemo(() => {
    if (activeTool !== 'editImage') return [];
    return nativeImages.filter((img) => {
      if (maskedNativeIds.has(img.id)) return false;
      // Never let a full-page scanned background swallow clicks or area selection
      if (img.isFullPageBg) return false;
      return true;
    });
  }, [nativeImages, maskedNativeIds, activeTool]);

  const toPagePoint = (clientX: number, clientY: number): Point => {
    const rect = overlayRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(pageState.width, (clientX - rect.left) / zoom)),
      y: Math.max(0, Math.min(pageState.height, (clientY - rect.top) / zoom)),
    };
  };

  /**
   * 100% SYNCHRONOUS detach of a native embedded PDF image so pointer capture & dragging/resizing
   * start in the exact same event tick without ever canceling touch or mouse streams.
   */
  const detachAndInteractNativeImageSync = (
    nativeImg: NativeImageItem,
    mode: 'move' | 'resize',
    handle: ResizeHandle | null,
    startPt: Point,
    pointerId: number
  ) => {
    // Capture pointer synchronously BEFORE unmounting the native image overlay box
    try {
      overlayRef.current?.setPointerCapture(pointerId);
    } catch {
      // Ignore if pointer already lifted
    }

    const cached = preExtractedNativeRef.current.get(nativeImg.id);
    const hasValidCached =
      Boolean(cached && cached.dataUrl.startsWith('data:image/') && cached.dataUrl.length > 64);
    const immediate = hasValidCached
      ? cached!
      : cropCanvasRegionSync(canvasRef.current, nativeImg, pageState.width, pageState.height);

    if (!immediate.dataUrl.startsWith('data:image/') || immediate.dataUrl.length <= 64) return;

    const maskAnn: Annotation = {
      id: createId('nmask'),
      pageId: pageState.id,
      type: 'whiteout',
      x: Math.max(0, nativeImg.x - 1),
      y: Math.max(0, nativeImg.y - 1),
      width: nativeImg.width + 2,
      height: nativeImg.height + 2,
      color: '#FFFFFF',
      fillColor: '#FFFFFF',
      opacity: 1,
      strokeWidth: 0,
      nativeImageMaskFor: nativeImg.id,
    };

    const imgAnn: ImageAnnotation = {
      id: createId('img'),
      pageId: pageState.id,
      type: 'image',
      x: nativeImg.x,
      y: nativeImg.y,
      width: nativeImg.width,
      height: nativeImg.height,
      dataUrl: immediate.dataUrl,
      aspectRatio: nativeImg.width / Math.max(1, nativeImg.height),
      color: '#0F172A',
      opacity: 1,
      strokeWidth: 0,
      replacedNativeImageId: nativeImg.id,
    };

    setSelectedNativeImageId(null);
    onAddMultipleAnnotations([maskAnn, imgAnn], imgAnn.id);

    if (mode === 'move') {
      setDragState({
        kind: 'move',
        id: imgAnn.id,
        startPointer: startPt,
        initialAnn: imgAnn,
        moved: false,
        pointerId,
        wasAlreadySelected: false,
      });
    } else if (handle) {
      setDragState({
        kind: 'resize',
        id: imgAnn.id,
        handle,
        startPointer: startPt,
        initialAnn: imgAnn,
        moved: false,
      });
    }

    // Background upgrade to 2.2x offscreen crisp crop if not yet cached
    if (!hasValidCached && pdfDoc) {
      extractNativeImageDataUrl(
        pdfDoc,
        nativeImg,
        canvasRef.current,
        pageState.width,
        pageState.height,
        pageState.extraRotation
      )
        .then((better) => {
          if (
            better.dataUrl.startsWith('data:image/') &&
            better.dataUrl.length > 64 &&
            better.dataUrl !== immediate.dataUrl
          ) {
            preExtractedNativeRef.current.set(nativeImg.id, better);
            onUpdateAnnotation(imgAnn.id, { dataUrl: better.dataUrl }, false);
          }
        })
        .catch(() => {});
    }
  };

  const handleNativeSpanClick = (span: TextSpanItem, e: React.MouseEvent) => {
    e.stopPropagation();

    // Sample the exact text ink color, cover background color, and visual stroke weight directly from the rendered PDF canvas
    const sampled = sampleNativeTextAppearance(
      canvasRef.current,
      span,
      pageState.width,
      pageState.height
    );
    const detectedBold = span.weightKnown ? span.bold : sampled.visualBold;
    const loadedNativeFont =
      span.nativeFontName && isLoadedDocumentFont(span.nativeFontName)
        ? span.nativeFontName
        : undefined;

    const newAnn: TextAnnotation = {
      id: createId('txtedit'),
      pageId: pageState.id,
      type: 'text',
      x: Math.max(0, span.x),
      y: Math.max(0, span.y),
      width: Math.max(span.width + Math.max(12, span.fontSize * 0.55), 48),
      height: Math.max(span.height + (span.lineHeight ? 4 : 0), span.fontSize * 1.1),
      text: span.str,
      fontSize: span.fontSize,
      fontFamily: span.fontFamily,
      nativeFontName: loadedNativeFont,
      nativeFontCssFallback: span.nativeFontCssFallback,
      nativeFontLabel: span.nativeFontLabel,
      nativeFontBold: loadedNativeFont ? detectedBold : undefined,
      nativeFontItalic: loadedNativeFont ? span.italic : undefined,
      lineHeight: span.lineHeight,
      bold: detectedBold,
      italic: span.italic,
      underline: false,
      script: 'normal',
      shadow: false,
      color: sampled.textColor,
      backgroundColor: sampled.backgroundColor,
      opacity: 1,
      strokeWidth: 1,
      isNativeReplacement: true,
    };
    onAddAnnotation(newAnn);
    onSelectAnnotation(newAnn.id);
    enterEditMode(newAnn.id);
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;

    if (activeTool === 'select' || activeTool === 'editText') {
      onSelectAnnotation(null);
      setSelectedNativeImageId(null);
      setEditingId(null);
      return;
    }

    const pt = toPagePoint(e.clientX, e.clientY);

    // In Edit Gambar mode, dragging on any visual region lifts vector illustrations / scanned photos
    if (activeTool === 'editImage') {
      onSelectAnnotation(null);
      setSelectedNativeImageId(null);
      setEditingId(null);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture error
      }
      setDragState({
        kind: 'captureImage',
        origin: pt,
        rect: { x: pt.x, y: pt.y, width: 0, height: 0 },
      });
      return;
    }

    if (activeTool === 'text') {
      e.preventDefault();
      e.stopPropagation();
      const ann: TextAnnotation = {
        id: createId('txt'),
        pageId: pageState.id,
        type: 'text',
        x: Math.min(pt.x, Math.max(0, pageState.width - 180)),
        y: Math.min(pt.y, Math.max(0, pageState.height - 34)),
        width: 210,
        height: Math.max(32, styleDefaults.fontSize * 1.8),
        text: '',
        fontSize: styleDefaults.fontSize,
        fontFamily: styleDefaults.fontFamily,
        bold: styleDefaults.bold,
        italic: styleDefaults.italic,
        underline: styleDefaults.underline,
        script: styleDefaults.script,
        shadow: styleDefaults.shadow,
        color: styleDefaults.color,
        backgroundColor: styleDefaults.textBackground ? '#FFFFFF' : 'transparent',
        opacity: styleDefaults.opacity,
        strokeWidth: 1,
      };
      onAddAnnotation(ann);
      onSelectAnnotation(ann.id);
      enterEditMode(ann.id);
      onSwitchToSelect();
      return;
    }

    if (activeTool === 'note') {
      e.preventDefault();
      e.stopPropagation();
      const ann: Annotation = {
        id: createId('note'),
        pageId: pageState.id,
        type: 'note',
        x: Math.min(pt.x, Math.max(0, pageState.width - 170)),
        y: Math.min(pt.y, Math.max(0, pageState.height - 84)),
        width: 185,
        height: 92,
        text: '',
        color: '#D97706',
        fillColor: '#FEF3C7',
        opacity: 1,
        strokeWidth: 1,
      };
      onAddAnnotation(ann);
      onSelectAnnotation(ann.id);
      enterEditMode(ann.id);
      onSwitchToSelect();
      return;
    }

    if (activeTool === 'stamp') {
      const stampW = 148;
      const stampH = 44;
      const stampColors: Record<string, string> = {
        DISETUJUI: '#15803D',
        LUNAS: '#15803D',
        RAHASIA: '#DC2626',
        REVISI: '#D97706',
        DRAF: '#475569',
        SALINAN: '#1D4ED8',
      };
      const ann: Annotation = {
        id: createId('stamp'),
        pageId: pageState.id,
        type: 'stamp',
        label: styleDefaults.stampLabel,
        x: Math.max(8, Math.min(pt.x - stampW / 2, pageState.width - stampW - 8)),
        y: Math.max(8, Math.min(pt.y - stampH / 2, pageState.height - stampH - 8)),
        width: stampW,
        height: stampH,
        color: stampColors[styleDefaults.stampLabel] || styleDefaults.color,
        opacity: 0.9,
        strokeWidth: 2,
      };
      onAddAnnotation(ann);
      onSelectAnnotation(ann.id);
      onSwitchToSelect();
      return;
    }

    // Drag-to-draw tools
    e.currentTarget.setPointerCapture(e.pointerId);
    let draft: Annotation | null = null;

    if (activeTool === 'freehand') {
      draft = {
        id: createId('ink'),
        pageId: pageState.id,
        type: 'freehand',
        brush: styleDefaults.penBrush,
        x: pt.x,
        y: pt.y,
        width: 1,
        height: 1,
        points: [pt],
        color: styleDefaults.color,
        opacity: styleDefaults.opacity,
        strokeWidth: styleDefaults.strokeWidth,
      };
    } else if (activeTool === 'highlight') {
      draft = {
        id: createId('hl'),
        pageId: pageState.id,
        type: 'highlight',
        x: pt.x,
        y: pt.y,
        width: 2,
        height: 16,
        color: styleDefaults.highlightColor,
        opacity: 0.42,
        strokeWidth: 0,
      };
    } else if (activeTool === 'rect' || activeTool === 'ellipse') {
      draft = {
        id: createId(activeTool),
        pageId: pageState.id,
        type: activeTool,
        x: pt.x,
        y: pt.y,
        width: 2,
        height: 2,
        color: styleDefaults.color,
        fillColor: styleDefaults.fillColor,
        opacity: styleDefaults.opacity,
        strokeWidth: styleDefaults.strokeWidth,
      };
    } else if (activeTool === 'whiteout') {
      draft = {
        id: createId('wo'),
        pageId: pageState.id,
        type: 'whiteout',
        x: pt.x,
        y: pt.y,
        width: 2,
        height: 2,
        color: '#FFFFFF',
        fillColor: '#FFFFFF',
        opacity: 1,
        strokeWidth: 0,
      };
    } else if (activeTool === 'line' || activeTool === 'arrow') {
      draft = {
        id: createId(activeTool),
        pageId: pageState.id,
        type: activeTool,
        x: pt.x,
        y: pt.y,
        width: 2,
        height: 2,
        start: pt,
        end: pt,
        arrowHeadSize: activeTool === 'arrow' ? styleDefaults.arrowHeadSize : undefined,
        color: styleDefaults.color,
        opacity: styleDefaults.opacity,
        strokeWidth: styleDefaults.strokeWidth,
      };
    }

    if (draft) {
      setDraftAnn(draft);
      setDragState({ kind: 'draw', draft, origin: pt });
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragState.kind === 'none') return;
    const pt = toPagePoint(e.clientX, e.clientY);

    if (dragState.kind === 'captureImage') {
      const minX = Math.min(dragState.origin.x, pt.x);
      const minY = Math.min(dragState.origin.y, pt.y);
      setDragState({
        ...dragState,
        rect: {
          x: minX,
          y: minY,
          width: Math.abs(pt.x - dragState.origin.x),
          height: Math.abs(pt.y - dragState.origin.y),
        },
      });
      return;
    }

    if (dragState.kind === 'pendingNativeMove') {
      const dist = Math.hypot(
        pt.x - dragState.startPointer.x,
        pt.y - dragState.startPointer.y
      );
      if (dist > 3) {
        detachAndInteractNativeImageSync(
          dragState.nativeImg,
          'move',
          null,
          dragState.startPointer,
          dragState.pointerId
        );
      }
      return;
    }

    if (dragState.kind === 'draw' && draftAnn) {
      let updated: Annotation = draftAnn;
      if (draftAnn.type === 'freehand') {
        const nextPts = [...draftAnn.points, pt];
        const xs = nextPts.map((p) => p.x);
        const ys = nextPts.map((p) => p.y);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        updated = {
          ...draftAnn,
          points: nextPts,
          x: minX,
          y: minY,
          width: Math.max(4, Math.max(...xs) - minX),
          height: Math.max(4, Math.max(...ys) - minY),
        };
      } else if (draftAnn.type === 'line' || draftAnn.type === 'arrow') {
        const minX = Math.min(dragState.origin.x, pt.x);
        const minY = Math.min(dragState.origin.y, pt.y);
        updated = {
          ...draftAnn,
          start: dragState.origin,
          end: pt,
          x: minX,
          y: minY,
          width: Math.max(4, Math.abs(pt.x - dragState.origin.x)),
          height: Math.max(4, Math.abs(pt.y - dragState.origin.y)),
        };
      } else {
        const minX = Math.min(dragState.origin.x, pt.x);
        const minY = Math.min(dragState.origin.y, pt.y);
        updated = {
          ...draftAnn,
          x: minX,
          y: minY,
          width: Math.max(4, Math.abs(pt.x - dragState.origin.x)),
          height: Math.max(draftAnn.type === 'highlight' ? 14 : 4, Math.abs(pt.y - dragState.origin.y)),
        };
      }
      setDraftAnn(updated);
      return;
    }

    if (dragState.kind === 'move') {
      const dx = pt.x - dragState.startPointer.x;
      const dy = pt.y - dragState.startPointer.y;
      if (!dragState.moved) {
        if (Math.hypot(dx, dy) <= 3) return;
        try {
          overlayRef.current?.setPointerCapture(dragState.pointerId);
        } catch {
          // Ignore capture errors
        }
        setDragState({ ...dragState, moved: true });
      }
      const init = dragState.initialAnn;

      if (init.type === 'freehand') {
        onUpdateAnnotation(
          init.id,
          {
            x: init.x + dx,
            y: init.y + dy,
            points: init.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
          },
          false
        );
      } else if (init.type === 'line' || init.type === 'arrow') {
        onUpdateAnnotation(
          init.id,
          {
            x: init.x + dx,
            y: init.y + dy,
            start: { x: init.start.x + dx, y: init.start.y + dy },
            end: { x: init.end.x + dx, y: init.end.y + dy },
          },
          false
        );
      } else {
        onUpdateAnnotation(
          init.id,
          {
            x: Math.max(0, Math.min(pageState.width - init.width, init.x + dx)),
            y: Math.max(0, Math.min(pageState.height - init.height, init.y + dy)),
          },
          false
        );
      }
      return;
    }

    if (dragState.kind === 'resize') {
      const dx = pt.x - dragState.startPointer.x;
      const dy = pt.y - dragState.startPointer.y;
      if (!dragState.moved && Math.hypot(dx, dy) > 1) {
        setDragState({ ...dragState, moved: true });
      }
      const init = dragState.initialAnn;
      const h = dragState.handle;
      let { x, y, width, height } = init;

      const isCorner = h.length === 2;
      const isImageLike = init.type === 'signature' || init.type === 'image';

      if (h.includes('e')) {
        width = Math.max(20, init.width + dx);
      }
      if (h.includes('w')) {
        const nextW = Math.max(20, init.width - dx);
        x = init.x + (init.width - nextW);
        width = nextW;
      }
      if (h.includes('s')) {
        height = Math.max(16, init.height + dy);
      }
      if (h.includes('n')) {
        const nextH = Math.max(16, init.height - dy);
        y = init.y + (init.height - nextH);
        height = nextH;
      }

      if (isImageLike && isCorner) {
        const aspect = Math.max(0.15, init.aspectRatio || init.width / Math.max(1, init.height));
        const nextH = Math.max(18, width / aspect);
        if (h.includes('n')) {
          y = init.y + (init.height - nextH);
        }
        height = nextH;
      }

      const patch: Partial<Annotation> = { x, y, width, height };
      if (isImageLike && !isCorner) {
        (patch as Partial<ImageAnnotation>).aspectRatio = width / Math.max(1, height);
      }

      onUpdateAnnotation(init.id, patch, false);
      return;
    }

    if (dragState.kind === 'lineEndpoint') {
      const init = dragState.initialAnn;
      const anchor = dragState.endpoint === 'start' ? init.end : init.start;
      let targetPt = pt;

      // Optional Shift-snap to crisp 15-degree increments
      if (e.shiftKey) {
        const dx = pt.x - anchor.x;
        const dy = pt.y - anchor.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 2) {
          const snappedAngle = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
          targetPt = {
            x: Math.max(0, Math.min(pageState.width, anchor.x + Math.cos(snappedAngle) * dist)),
            y: Math.max(0, Math.min(pageState.height, anchor.y + Math.sin(snappedAngle) * dist)),
          };
        }
      }

      if (!dragState.moved) {
        setDragState({ ...dragState, moved: true });
      }

      const nextStart = dragState.endpoint === 'start' ? targetPt : init.start;
      const nextEnd = dragState.endpoint === 'end' ? targetPt : init.end;
      const minX = Math.min(nextStart.x, nextEnd.x);
      const minY = Math.min(nextStart.y, nextEnd.y);

      onUpdateAnnotation(
        init.id,
        {
          start: nextStart,
          end: nextEnd,
          x: minX,
          y: minY,
          width: Math.max(4, Math.abs(nextEnd.x - nextStart.x)),
          height: Math.max(4, Math.abs(nextEnd.y - nextStart.y)),
        },
        false
      );
    }
  };

  const handleOverlayPointerUp = () => {
    if (dragState.kind === 'captureImage') {
      const { rect } = dragState;
      if (rect.width >= 16 && rect.height >= 16) {
        const cropped = cropCanvasRegionSync(
          canvasRef.current,
          rect,
          pageState.width,
          pageState.height
        );
        if (cropped.dataUrl) {
          const regionId = createId('region');
          const maskAnn: Annotation = {
            id: createId('nmask'),
            pageId: pageState.id,
            type: 'whiteout',
            x: Math.max(0, rect.x - 1),
            y: Math.max(0, rect.y - 1),
            width: rect.width + 2,
            height: rect.height + 2,
            color: '#FFFFFF',
            fillColor: '#FFFFFF',
            opacity: 1,
            strokeWidth: 0,
            nativeImageMaskFor: regionId,
          };
          const liftedImg: ImageAnnotation = {
            id: createId('img'),
            pageId: pageState.id,
            type: 'image',
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            dataUrl: cropped.dataUrl,
            aspectRatio: rect.width / Math.max(1, rect.height),
            color: '#0F172A',
            opacity: 1,
            strokeWidth: 0,
            replacedNativeImageId: regionId,
          };
          onAddMultipleAnnotations([maskAnn, liftedImg], liftedImg.id);
        }
      }
      setDragState({ kind: 'none' });
      return;
    }

    if (dragState.kind === 'draw' && draftAnn) {
      const isMeaningful =
        draftAnn.type === 'freehand'
          ? draftAnn.points.length > 2
          : draftAnn.width > 6 || draftAnn.height > 6;
      if (isMeaningful) {
        onAddAnnotation(draftAnn);
        if (draftAnn.type !== 'freehand') {
          onSelectAnnotation(draftAnn.id);
        }
      }
      setDraftAnn(null);
    } else if (
      dragState.kind === 'move' &&
      !dragState.moved &&
      dragState.wasAlreadySelected &&
      (dragState.initialAnn.type === 'text' || dragState.initialAnn.type === 'note')
    ) {
      enterEditMode(dragState.id);
    } else if (
      (dragState.kind === 'move' ||
        dragState.kind === 'resize' ||
        dragState.kind === 'lineEndpoint') &&
      dragState.moved
    ) {
      const current = annotations.find((a) => a.id === dragState.id);
      if (current) {
        onUpdateAnnotation(current.id, {}, true);
      }
    }
    setDragState({ kind: 'none' });
  };

  const startMove = (ann: Annotation, e: React.PointerEvent) => {
    if (activeTool !== 'select' && activeTool !== 'editText' && activeTool !== 'editImage') return;
    if (editingId === ann.id) return;
    e.stopPropagation();

    const wasAlreadySelected = selectedAnnotationId === ann.id;
    if (e.pointerType === 'touch' && !wasAlreadySelected) {
      onSelectAnnotation(ann.id);
      setSelectedNativeImageId(null);
      return;
    }

    onSelectAnnotation(ann.id);
    setSelectedNativeImageId(null);
    setDragState({
      kind: 'move',
      id: ann.id,
      startPointer: toPagePoint(e.clientX, e.clientY),
      initialAnn: ann,
      moved: false,
      pointerId: e.pointerId,
      wasAlreadySelected,
    });
  };

  const startResize = (ann: Annotation, handle: ResizeHandle, e: React.PointerEvent) => {
    e.stopPropagation();
    try {
      overlayRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    setDragState({
      kind: 'resize',
      id: ann.id,
      handle,
      startPointer: toPagePoint(e.clientX, e.clientY),
      initialAnn: ann,
      moved: false,
    });
  };

  const startLineEndpointDrag = (
    ann: LineAnnotation,
    endpoint: 'start' | 'end',
    e: React.PointerEvent
  ) => {
    e.stopPropagation();
    try {
      overlayRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    onSelectAnnotation(ann.id);
    setSelectedNativeImageId(null);
    setDragState({
      kind: 'lineEndpoint',
      id: ann.id,
      endpoint,
      initialAnn: ann,
      moved: false,
    });
  };

  const allRenderAnnotations = draftAnn ? [...annotations, draftAnn] : annotations;
  const isDrawingMode =
    DRAWING_TOOLS.has(activeTool) || activeTool === 'editImage' || dragState.kind !== 'none';

  const penCursor = useMemo(
    () => buildPenCursorUrl(styleDefaults.color),
    [styleDefaults.color]
  );
  const highlighterCursor = useMemo(
    () => buildHighlighterCursorUrl(styleDefaults.highlightColor),
    [styleDefaults.highlightColor]
  );

  const cursorClass =
    activeTool === 'select'
      ? 'cursor-default'
      : activeTool === 'editImage'
        ? 'cursor-crosshair'
        : activeTool === 'editText' || activeTool === 'text'
          ? 'cursor-text'
          : activeTool === 'freehand' || activeTool === 'highlight'
            ? ''
            : 'cursor-crosshair';

  const customCursorStyle: React.CSSProperties | undefined =
    activeTool === 'freehand'
      ? { cursor: penCursor }
      : activeTool === 'highlight'
        ? { cursor: highlighterCursor }
        : undefined;

  const cssW = Math.round(pageState.width * zoom);
  const cssH = Math.round(pageState.height * zoom);
  const interactive =
    activeTool === 'select' || activeTool === 'editText' || activeTool === 'editImage';

  return (
    <div
      ref={containerRef}
      id={`pdf-page-${pageState.id}`}
      className="flex flex-col items-center shrink-0"
    >
      <div
        className="relative bg-white shadow-md ring-1 ring-slate-300/80 dark:ring-slate-700 select-none"
        style={{ width: cssW, height: cssH }}
      >
        <canvas ref={canvasRef} className="block pointer-events-none" />

        {/* PDF Text Search Highlights Layer */}
        {searchMatches.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-25 overflow-hidden">
            {searchMatches.map((m) => {
              const isCurrent = m.id === activeSearchMatchId;
              return (
                <div
                  key={m.id}
                  id={`search-match-${m.id}`}
                  style={{
                    left: m.x * zoom,
                    top: m.y * zoom,
                    width: m.width * zoom,
                    height: m.height * zoom,
                  }}
                  className={`absolute rounded-[2px] transition-colors ${
                    isCurrent
                      ? 'bg-orange-400/55 ring-2 ring-orange-600 shadow-xs'
                      : 'bg-amber-300/45 ring-1 ring-amber-500/70'
                  }`}
                />
              );
            })}
          </div>
        )}

        <div
          ref={overlayRef}
          onPointerDown={handleOverlayPointerDown}
          onPointerMove={handleOverlayPointerMove}
          onPointerUp={handleOverlayPointerUp}
          onPointerCancel={handleOverlayPointerUp}
          style={customCursorStyle}
          className={`absolute inset-0 ${
            isDrawingMode ? 'touch-none' : 'touch-pan-x touch-pan-y'
          } ${cursorClass}`}
        >
          {/* SVG Layer for Shapes, Highlights, Lines, Arrows & Whiteouts */}
          <svg
            width={cssW}
            height={cssH}
            className="absolute inset-0 pointer-events-none overflow-visible"
          >
            {allRenderAnnotations.map((ann) => {
              const isSelected = ann.id === selectedAnnotationId;
              const pointerMode = interactive ? 'auto' : 'none';

              if (ann.type === 'whiteout') {
                const isNativeMask = Boolean(ann.nativeImageMaskFor);
                return (
                  <rect
                    key={ann.id}
                    x={ann.x * zoom}
                    y={ann.y * zoom}
                    width={ann.width * zoom}
                    height={ann.height * zoom}
                    fill={ann.fillColor || '#FFFFFF'}
                    stroke={
                      isNativeMask
                        ? 'none'
                        : isSelected
                          ? '#1D4ED8'
                          : 'rgba(148,163,184,0.45)'
                    }
                    strokeWidth={isNativeMask ? 0 : isSelected ? 1.5 : 0.75}
                    strokeDasharray={isNativeMask ? undefined : isSelected ? '4 2' : '2 2'}
                    style={{
                      pointerEvents: isNativeMask ? 'none' : pointerMode,
                      cursor: isNativeMask ? 'default' : 'move',
                    }}
                    onPointerDown={isNativeMask ? undefined : (e) => startMove(ann, e)}
                  />
                );
              }

              if (ann.type === 'highlight') {
                return (
                  <rect
                    key={ann.id}
                    x={ann.x * zoom}
                    y={ann.y * zoom}
                    width={ann.width * zoom}
                    height={ann.height * zoom}
                    fill={ann.color}
                    fillOpacity={ann.opacity}
                    style={{ mixBlendMode: 'multiply', pointerEvents: pointerMode, cursor: 'move' }}
                    onPointerDown={(e) => startMove(ann, e)}
                  />
                );
              }

              if (ann.type === 'rect') {
                const hasFill = ann.fillColor && ann.fillColor !== 'transparent';
                return (
                  <rect
                    key={ann.id}
                    x={ann.x * zoom}
                    y={ann.y * zoom}
                    width={ann.width * zoom}
                    height={ann.height * zoom}
                    fill={hasFill ? ann.fillColor : 'transparent'}
                    fillOpacity={hasFill ? ann.opacity * 0.35 : 0}
                    stroke={ann.color}
                    strokeOpacity={ann.opacity}
                    strokeWidth={ann.strokeWidth * zoom}
                    style={{ pointerEvents: pointerMode, cursor: 'move' }}
                    onPointerDown={(e) => startMove(ann, e)}
                  />
                );
              }

              if (ann.type === 'ellipse') {
                const hasFill = ann.fillColor && ann.fillColor !== 'transparent';
                return (
                  <ellipse
                    key={ann.id}
                    cx={(ann.x + ann.width / 2) * zoom}
                    cy={(ann.y + ann.height / 2) * zoom}
                    rx={Math.max(1, (ann.width / 2) * zoom)}
                    ry={Math.max(1, (ann.height / 2) * zoom)}
                    fill={hasFill ? ann.fillColor : 'transparent'}
                    fillOpacity={hasFill ? ann.opacity * 0.35 : 0}
                    stroke={ann.color}
                    strokeOpacity={ann.opacity}
                    strokeWidth={ann.strokeWidth * zoom}
                    style={{ pointerEvents: pointerMode, cursor: 'move' }}
                    onPointerDown={(e) => startMove(ann, e)}
                  />
                );
              }

              if (ann.type === 'line' || ann.type === 'arrow') {
                const sx = ann.start.x * zoom;
                const sy = ann.start.y * zoom;
                const ex = ann.end.x * zoom;
                const ey = ann.end.y * zoom;
                const angle = Math.atan2(ey - sy, ex - sx);
                const headLen =
                  Math.max(6, ann.arrowHeadSize ?? Math.max(10, ann.strokeWidth * 4)) * zoom;
                const w1x = ex - headLen * Math.cos(angle - Math.PI / 6);
                const w1y = ey - headLen * Math.sin(angle - Math.PI / 6);
                const w2x = ex - headLen * Math.cos(angle + Math.PI / 6);
                const w2y = ey - headLen * Math.sin(angle + Math.PI / 6);

                return (
                  <g
                    key={ann.id}
                    style={{ pointerEvents: pointerMode, cursor: 'move' }}
                    onPointerDown={(e) => startMove(ann, e)}
                  >
                    <line
                      x1={sx}
                      y1={sy}
                      x2={ex}
                      y2={ey}
                      stroke="transparent"
                      strokeWidth={Math.max(20, ann.strokeWidth * zoom * 3)}
                    />
                    {isSelected && (
                      <line
                        x1={sx}
                        y1={sy}
                        x2={ex}
                        y2={ey}
                        stroke="#2563EB"
                        strokeOpacity={0.35}
                        strokeWidth={Math.max(6, ann.strokeWidth * zoom + 5)}
                        strokeLinecap="round"
                      />
                    )}
                    <line
                      x1={sx}
                      y1={sy}
                      x2={ex}
                      y2={ey}
                      stroke={ann.color}
                      strokeOpacity={ann.opacity}
                      strokeWidth={ann.strokeWidth * zoom}
                      strokeLinecap="round"
                    />
                    {ann.type === 'arrow' && (
                      <polyline
                        points={`${w1x},${w1y} ${ex},${ey} ${w2x},${w2y}`}
                        fill="none"
                        stroke={ann.color}
                        strokeOpacity={ann.opacity}
                        strokeWidth={ann.strokeWidth * zoom}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                  </g>
                );
              }

              return null;
            })}
          </svg>

          {/* 6-Brush Freehand Canvas Layers */}
          {allRenderAnnotations
            .filter((ann): ann is FreehandAnnotation => ann.type === 'freehand')
            .map((ann) => (
              <FreehandBrushLayer
                key={ann.id}
                ann={ann}
                zoom={zoom}
                interactive={interactive}
                isSelected={ann.id === selectedAnnotationId}
                onStartMove={startMove}
              />
            ))}

          {/* Edit Gambar Drag-to-Select Marquee (lifts vector graphics / scanned illustrations) */}
          {dragState.kind === 'captureImage' &&
            dragState.rect.width > 2 &&
            dragState.rect.height > 2 && (
              <div
                style={{
                  left: dragState.rect.x * zoom,
                  top: dragState.rect.y * zoom,
                  width: dragState.rect.width * zoom,
                  height: dragState.rect.height * zoom,
                }}
                className="pointer-events-none absolute border-2 border-dashed border-blue-600 bg-blue-500/12 z-30"
              />
            )}

          {/* Native Embedded PDF Images Layer */}
          {visibleNativeImages.map((img) => {
            const isSelected = selectedNativeImageId === img.id;
            const showDashedGuide = activeTool === 'editImage';
            const placeToolbarBelow = img.y * zoom < 48;

            return (
              <div
                key={img.id}
                style={{
                  left: img.x * zoom,
                  top: img.y * zoom,
                  width: img.width * zoom,
                  height: img.height * zoom,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const startPt = toPagePoint(e.clientX, e.clientY);

                  if (!isSelected) {
                    setSelectedNativeImageId(img.id);
                    onSelectAnnotation(null);
                    setEditingId(null);

                    // On mouse, dragging immediately on first click lifts & moves seamlessly
                    if (e.pointerType !== 'touch') {
                      try {
                        overlayRef.current?.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore capture errors
                      }
                      setDragState({
                        kind: 'pendingNativeMove',
                        nativeImg: img,
                        startPointer: startPt,
                        pointerId: e.pointerId,
                      });
                    }
                    return;
                  }

                  // Already selected: synchronously detach & start moving immediately (works on touch & mouse)
                  detachAndInteractNativeImageSync(img, 'move', null, startPt, e.pointerId);
                }}
                title="Klik gambar untuk menggeser, ubah ukuran, mengganti, atau menghapus"
                className={`absolute transition-colors ${
                  isSelected
                    ? 'ring-2 ring-blue-600 bg-blue-500/8 cursor-move touch-none z-20'
                    : showDashedGuide
                      ? 'border-2 border-dashed border-blue-600/80 bg-blue-500/8 hover:bg-blue-500/18 cursor-pointer z-10'
                      : 'hover:ring-2 hover:ring-blue-500/60 hover:bg-blue-500/5 cursor-pointer z-10'
                }`}
              >
                {showDashedGuide && !isSelected && img.width * zoom > 56 && img.height * zoom > 28 && (
                  <span className="pointer-events-none absolute top-1 left-1 px-1.5 py-0.5 rounded bg-blue-700/90 text-white text-[10px] font-semibold leading-none shadow-xs">
                    Gambar
                  </span>
                )}

                {isSelected && (
                  <>
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className={`absolute left-1/2 -translate-x-1/2 flex items-center gap-1 bg-slate-900 text-white px-2 py-1 rounded-lg shadow-xl whitespace-nowrap z-30 ${
                        placeToolbarBelow ? '-bottom-11' : '-top-11'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRequestReplaceNativeImage(pageState.id, img);
                          setSelectedNativeImageId(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded hover:bg-white/15 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Ganti
                      </button>
                      <div className="w-px h-4 bg-slate-700" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteNativeImage(pageState.id, img);
                          setSelectedNativeImageId(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-red-300 rounded hover:bg-red-500/25 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </div>

                    <NativeResizeHandles
                      onStartResize={(handle, e) => {
                        e.stopPropagation();
                        const startPt = toPagePoint(e.clientX, e.clientY);
                        detachAndInteractNativeImageSync(img, 'resize', handle, startPt, e.pointerId);
                      }}
                    />
                  </>
                )}
              </div>
            );
          })}

          {/* Native PDF Text Hitboxes */}
          {activeTool === 'editText' &&
            textSpans.map((span) => (
              <button
                key={span.id}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => handleNativeSpanClick(span, e)}
                title={`Klik untuk mengedit teks: "${span.str.replace(/\n/g, ' ')}"`}
                className="absolute text-left border border-dashed border-blue-500/45 bg-blue-500/6 hover:bg-blue-500/18 hover:border-blue-600 rounded-[2px] transition-colors cursor-text z-10"
                style={{
                  left: span.x * zoom,
                  top: span.y * zoom,
                  width: Math.max(span.width * zoom, 10),
                  height: Math.max(span.height * zoom, 10),
                }}
              />
            ))}

          {/* HTML Layer for Rich Text, Sticky Notes, Stamps, Images, Signatures + Selection Frames */}
          {allRenderAnnotations.map((ann) => {
            const isSelected = ann.id === selectedAnnotationId;
            const isEditing = ann.id === editingId;
            const placeToolbarBelow = ann.y * zoom < 44;

            const boxStyle: React.CSSProperties = {
              left: ann.x * zoom,
              top: ann.y * zoom,
              width: ann.width * zoom,
              height: ann.height * zoom,
            };

            if (ann.type === 'text') {
              const hasBg = ann.backgroundColor && ann.backgroundColor !== 'transparent';
              const scriptMode = ann.script || 'normal';
              const displayFontSize =
                (scriptMode === 'normal' ? ann.fontSize : Math.max(6, ann.fontSize * 0.68)) * zoom;
              const scriptPaddingTop =
                scriptMode === 'sub' ? ann.fontSize * 0.36 * zoom : 0;
              const scriptTranslateY =
                scriptMode === 'super' ? -ann.fontSize * 0.1 * zoom : 0;

              const textStyle: React.CSSProperties = {
                color: ann.color,
                fontSize: displayFontSize,
                fontFamily: getAnnotationFontCss(ann),
                fontWeight: ann.bold ? 700 : 400,
                fontStyle: ann.italic ? 'italic' : 'normal',
                fontSynthesis: ann.nativeFontName ? 'none' : undefined,
                lineHeight: ann.lineHeight ? String(ann.lineHeight) : undefined,
                textDecoration: ann.underline ? 'underline' : 'none',
                textShadow: ann.shadow ? '1.6px 1.6px 3.2px rgba(15, 23, 42, 0.42)' : 'none',
                opacity: ann.opacity,
                paddingTop: scriptPaddingTop,
                transform: scriptTranslateY ? `translateY(${scriptTranslateY}px)` : undefined,
              };
              const textSpacingClass = ann.isNativeReplacement
                ? ann.lineHeight
                  ? 'px-0'
                  : 'px-0 leading-[1.12]'
                : 'px-0.5 leading-[1.25]';

              return (
                <div
                  key={ann.id}
                  style={{
                    ...boxStyle,
                    backgroundColor: hasBg ? ann.backgroundColor : 'transparent',
                    pointerEvents: interactive ? 'auto' : 'none',
                  }}
                  onPointerDown={(e) => startMove(ann, e)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(ann.id);
                    enterEditMode(ann.id);
                  }}
                  className={`absolute group ${
                    isSelected
                      ? 'ring-1.5 ring-blue-600 touch-none z-20'
                      : 'hover:ring-1 hover:ring-blue-400/60 z-10'
                  }`}
                >
                  {isEditing ? (
                    <textarea
                      ref={editingTextareaRef}
                      autoFocus
                      value={ann.text}
                      placeholder="Ketik teks di sini..."
                      onChange={(e) =>
                        onUpdateAnnotation(ann.id, { text: e.target.value }, false)
                      }
                      onBlur={(e) => {
                        if (performance.now() - editingStartedAtRef.current < 180) {
                          e.currentTarget.focus({ preventScroll: true });
                          return;
                        }
                        onUpdateAnnotation(ann.id, {}, true);
                        setEditingId(null);
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className={`w-full h-full resize-none bg-transparent outline-none overflow-y-auto select-text cursor-text placeholder:text-slate-400/80 ${textSpacingClass}`}
                      style={textStyle}
                    />
                  ) : (
                    <div
                      className={`w-full h-full whitespace-pre-wrap break-words overflow-hidden cursor-move ${textSpacingClass}`}
                      style={textStyle}
                    >
                      {ann.text || (
                        <span className="text-slate-400 italic">Klik untuk ketik teks...</span>
                      )}
                    </div>
                  )}

                  {isSelected && !isEditing && (
                    <SelectionHandles
                      ann={ann}
                      showEdgeHandles={false}
                      placeToolbarBelow={placeToolbarBelow}
                      onResize={startResize}
                      onEdit={() => enterEditMode(ann.id)}
                      onDelete={() => onDeleteAnnotation(ann.id)}
                    />
                  )}
                </div>
              );
            }

            if (ann.type === 'note') {
              return (
                <div
                  key={ann.id}
                  style={{
                    ...boxStyle,
                    pointerEvents: interactive ? 'auto' : 'none',
                  }}
                  onPointerDown={(e) => startMove(ann, e)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(ann.id);
                    enterEditMode(ann.id);
                  }}
                  className={`absolute rounded-md bg-amber-100/95 border border-amber-500 shadow-xs flex flex-col ${
                    isSelected ? 'ring-2 ring-blue-600 touch-none z-20' : 'z-10'
                  }`}
                >
                  <div className="px-2 py-1 rounded-t-[5px] bg-amber-200/75 border-b border-amber-300 flex items-center gap-1 text-amber-900 cursor-move shrink-0">
                    <MessageSquare className="w-3 h-3 shrink-0" />
                    <span
                      className="font-semibold tracking-wide truncate"
                      style={{ fontSize: Math.max(9, 8.5 * zoom) }}
                    >
                      Catatan
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 flex flex-col rounded-b-[5px] overflow-hidden">
                    {isEditing ? (
                      <textarea
                        ref={editingTextareaRef}
                        autoFocus
                        value={ann.text}
                        placeholder="Tulis catatan revisi di sini..."
                        onChange={(e) =>
                          onUpdateAnnotation(ann.id, { text: e.target.value }, false)
                        }
                        onBlur={(e) => {
                          if (performance.now() - editingStartedAtRef.current < 180) {
                            e.currentTarget.focus({ preventScroll: true });
                            return;
                          }
                          onUpdateAnnotation(ann.id, {}, true);
                          setEditingId(null);
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="flex-1 w-full h-full resize-none bg-transparent outline-none p-1.5 text-slate-800 leading-snug select-text cursor-text placeholder:text-amber-800/50"
                        style={{ fontSize: Math.max(10, 9.5 * zoom) }}
                      />
                    ) : (
                      <div
                        onPointerDown={(e) => {
                          if (!interactive) return;
                          e.preventDefault();
                          e.stopPropagation();
                          onSelectAnnotation(ann.id);
                          setSelectedNativeImageId(null);
                          enterEditMode(ann.id);
                        }}
                        className="flex-1 p-1.5 text-slate-800 leading-snug whitespace-pre-wrap break-words overflow-hidden cursor-text"
                        style={{ fontSize: Math.max(10, 9.5 * zoom) }}
                      >
                        {ann.text || (
                          <span className="text-amber-800/60 italic">
                            Tulis catatan revisi di sini...
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {isSelected && !isEditing && (
                    <SelectionHandles
                      ann={ann}
                      showEdgeHandles={false}
                      placeToolbarBelow={placeToolbarBelow}
                      onResize={startResize}
                      onEdit={() => enterEditMode(ann.id)}
                      onDelete={() => onDeleteAnnotation(ann.id)}
                    />
                  )}
                </div>
              );
            }

            if (ann.type === 'stamp') {
              return (
                <div
                  key={ann.id}
                  style={{
                    ...boxStyle,
                    borderColor: ann.color,
                    color: ann.color,
                    opacity: ann.opacity,
                    pointerEvents: interactive ? 'auto' : 'none',
                  }}
                  onPointerDown={(e) => startMove(ann, e)}
                  className={`absolute border-[2.5px] flex items-center justify-center cursor-move ${
                    isSelected ? 'ring-2 ring-offset-1 ring-blue-600 touch-none z-20' : 'z-10'
                  }`}
                >
                  <div
                    className="w-[calc(100%-6px)] h-[calc(100%-6px)] border flex items-center justify-center font-bold tracking-widest uppercase select-none"
                    style={{
                      borderColor: ann.color,
                      fontSize: Math.max(10, Math.min(28, ann.height * 0.44)) * zoom,
                    }}
                  >
                    {ann.label}
                  </div>
                  {isSelected && (
                    <SelectionHandles
                      ann={ann}
                      showEdgeHandles={false}
                      placeToolbarBelow={placeToolbarBelow}
                      onResize={startResize}
                      onDelete={() => onDeleteAnnotation(ann.id)}
                    />
                  )}
                </div>
              );
            }

            if (ann.type === 'image' || ann.type === 'signature') {
              return (
                <div
                  key={ann.id}
                  style={{
                    ...boxStyle,
                    opacity: ann.opacity,
                    pointerEvents: interactive ? 'auto' : 'none',
                  }}
                  onPointerDown={(e) => startMove(ann, e)}
                  className={`absolute cursor-move ${
                    isSelected
                      ? 'ring-2 ring-blue-600 touch-none z-20'
                      : 'hover:ring-2 hover:ring-blue-400/65 z-10'
                  }`}
                >
                  <img
                    src={ann.dataUrl}
                    alt={ann.type === 'signature' ? 'Tanda tangan' : 'Gambar sisipan'}
                    draggable={false}
                    className="w-full h-full object-fill pointer-events-none select-none"
                  />
                  {isSelected && (
                    <SelectionHandles
                      ann={ann}
                      showEdgeHandles={true}
                      placeToolbarBelow={placeToolbarBelow}
                      onResize={startResize}
                      onReplace={() => onRequestReplaceImage(ann.id)}
                      onDelete={() => onDeleteAnnotation(ann.id)}
                    />
                  )}
                </div>
              );
            }

            if (
              isSelected &&
              (ann.type === 'line' || ann.type === 'arrow') &&
              (interactive || activeTool === 'line' || activeTool === 'arrow')
            ) {
              const sx = ann.start.x * zoom;
              const sy = ann.start.y * zoom;
              const ex = ann.end.x * zoom;
              const ey = ann.end.y * zoom;
              const midX = (sx + ex) / 2;
              const topY = Math.min(sy, ey);
              const bottomY = Math.max(sy, ey);
              const delBelow = topY < 42;

              return (
                <React.Fragment key={`sel_line_${ann.id}`}>
                  {/* Draggable Start Endpoint Handle */}
                  <div
                    onPointerDown={(e) => startLineEndpointDrag(ann, 'start', e)}
                    title="Seret titik pangkal untuk memperpanjang, memperpendek, atau mengubah arah"
                    style={{ left: sx, top: sy }}
                    className="pointer-events-auto touch-none absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center cursor-grab active:cursor-grabbing z-30"
                  >
                    <span className="w-4 h-4 rounded-full bg-white border-2 border-blue-600 shadow-md flex items-center justify-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    </span>
                  </div>

                  {/* Draggable End / Arrowhead Endpoint Handle */}
                  <div
                    onPointerDown={(e) => startLineEndpointDrag(ann, 'end', e)}
                    title={
                      ann.type === 'arrow'
                        ? 'Seret ujung panah untuk memperpanjang, memperpendek, atau mengubah arah'
                        : 'Seret titik ujung untuk memperpanjang, memperpendek, atau mengubah arah'
                    }
                    style={{ left: ex, top: ey }}
                    className="pointer-events-auto touch-none absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center cursor-grab active:cursor-grabbing z-30"
                  >
                    <span
                      className={`w-4 h-4 rounded-full shadow-md flex items-center justify-center ${
                        ann.type === 'arrow'
                          ? 'bg-blue-600 border-2 border-white ring-2 ring-blue-600'
                          : 'bg-white border-2 border-blue-600'
                      }`}
                    >
                      {ann.type !== 'arrow' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                      )}
                    </span>
                  </div>

                  {/* Floating Delete Button near line midpoint */}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteAnnotation(ann.id);
                    }}
                    title="Hapus (Delete)"
                    style={{
                      left: midX,
                      top: delBelow ? bottomY + 14 : topY - 38,
                    }}
                    className="pointer-events-auto absolute -translate-x-1/2 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 text-red-300 text-xs font-semibold shadow-lg hover:bg-slate-800 whitespace-nowrap z-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </React.Fragment>
              );
            }

            if (isSelected && interactive) {
              const canResize =
                ann.type === 'rect' ||
                ann.type === 'ellipse' ||
                ann.type === 'highlight' ||
                (ann.type === 'whiteout' && !ann.nativeImageMaskFor);

              return (
                <div
                  key={`sel_${ann.id}`}
                  style={boxStyle}
                  className="absolute pointer-events-none ring-1.5 ring-blue-600 ring-offset-1 z-20"
                >
                  {canResize ? (
                    <SelectionHandles
                      ann={ann}
                      showEdgeHandles={false}
                      placeToolbarBelow={placeToolbarBelow}
                      onResize={startResize}
                      onDelete={() => onDeleteAnnotation(ann.id)}
                    />
                  ) : (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteAnnotation(ann.id);
                      }}
                      title="Hapus anotasi (Delete)"
                      className="pointer-events-auto absolute -top-8 right-0 p-1.5 rounded bg-slate-900 text-red-300 shadow-md hover:bg-slate-800"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            }

            return null;
          })}
        </div>
      </div>

      <div className="mt-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
        Halaman {pageNumber} · {Math.round(pageState.width)} × {Math.round(pageState.height)} pt
      </div>
    </div>
  );
};

const ALL_HANDLES: Array<{
  handle: ResizeHandle;
  posClass: string;
  cursor: string;
  isEdge?: boolean;
}> = [
  { handle: 'nw', posClass: '-top-3 -left-3', cursor: 'cursor-nwse-resize' },
  { handle: 'ne', posClass: '-top-3 -right-3', cursor: 'cursor-nesw-resize' },
  { handle: 'sw', posClass: '-bottom-3 -left-3', cursor: 'cursor-nesw-resize' },
  { handle: 'se', posClass: '-bottom-3 -right-3', cursor: 'cursor-nwse-resize' },
  { handle: 'n', posClass: '-top-3 left-1/2 -translate-x-1/2', cursor: 'cursor-ns-resize', isEdge: true },
  { handle: 's', posClass: '-bottom-3 left-1/2 -translate-x-1/2', cursor: 'cursor-ns-resize', isEdge: true },
  { handle: 'w', posClass: 'top-1/2 -left-3 -translate-y-1/2', cursor: 'cursor-ew-resize', isEdge: true },
  { handle: 'e', posClass: 'top-1/2 -right-3 -translate-y-1/2', cursor: 'cursor-ew-resize', isEdge: true },
];

const NativeResizeHandles: React.FC<{
  onStartResize: (handle: ResizeHandle, e: React.PointerEvent) => void;
}> = ({ onStartResize }) => (
  <>
    {ALL_HANDLES.map((h) => (
      <div
        key={h.handle}
        onPointerDown={(e) => onStartResize(h.handle, e)}
        className={`pointer-events-auto touch-none absolute w-6 h-6 flex items-center justify-center ${h.posClass} ${h.cursor}`}
      >
        <span
          className={`block bg-white border-2 border-blue-600 shadow-sm ${
            h.isEdge ? 'w-3 h-3 rounded-full' : 'w-3.5 h-3.5 rounded-[3px]'
          }`}
        />
      </div>
    ))}
  </>
);

const SelectionHandles: React.FC<{
  ann: Annotation;
  showEdgeHandles: boolean;
  placeToolbarBelow: boolean;
  onResize: (ann: Annotation, handle: ResizeHandle, e: React.PointerEvent) => void;
  onEdit?: () => void;
  onReplace?: () => void;
  onDelete: () => void;
}> = ({ ann, showEdgeHandles, placeToolbarBelow, onResize, onEdit, onReplace, onDelete }) => {
  const handles = showEdgeHandles ? ALL_HANDLES : ALL_HANDLES.filter((h) => !h.isEdge);

  return (
    <>
      {handles.map((h) => (
        <div
          key={h.handle}
          onPointerDown={(e) => onResize(ann, h.handle, e)}
          className={`pointer-events-auto touch-none absolute w-6 h-6 flex items-center justify-center ${h.posClass} ${h.cursor}`}
        >
          <span
            className={`block bg-white border-2 border-blue-600 shadow-sm ${
              h.isEdge ? 'w-3 h-3 rounded-full' : 'w-3.5 h-3.5 rounded-[3px]'
            }`}
          />
        </div>
      ))}

      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`pointer-events-auto absolute left-1/2 -translate-x-1/2 flex items-center gap-1 bg-slate-900 text-white px-2 py-1 rounded-lg shadow-xl whitespace-nowrap z-30 ${
          placeToolbarBelow ? '-bottom-11' : '-top-11'
        }`}
      >
        {onEdit && (
          <>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded hover:bg-white/15 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
            <div className="w-px h-4 bg-slate-700" aria-hidden="true" />
          </>
        )}
        {onReplace && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReplace();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded hover:bg-white/15 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Ganti
            </button>
            <div className="w-px h-4 bg-slate-700" aria-hidden="true" />
          </>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          title="Hapus (Delete)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-red-300 rounded hover:bg-red-500/25 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Hapus
        </button>
      </div>
    </>
  );
};

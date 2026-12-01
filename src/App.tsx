import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileUp,
  CheckCircle2,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sun,
  Moon,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Image as ImageIcon,
  Info,
  User,
  Globe,
  Mail,
  ExternalLink,
  Search,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import type {
  Annotation,
  ImageAnnotation,
  NativeImageItem,
  PageState,
  SavedSignature,
  SearchMatch,
  ToolStyleDefaults,
  ToolType,
  WorkspaceTab,
} from './types/pdf';
import {
  createBlankPdf,
  createId,
  exportAnnotatedPdf,
  formatBytes,
  generateSamplePdf,
  loadPdfDocument,
  printPdfBytes,
  savePdfToDevice,
  searchPdfDocument,
  type PdfJsDocument,
} from './utils/pdfEngine';
import { LandingUpload } from './components/LandingUpload';
import { MenuBar } from './components/MenuBar';
import { Toolbar } from './components/Toolbar';
import { PageThumbnails } from './components/PageThumbnails';
import { PdfPageCanvas } from './components/PdfPageCanvas';
import { PropertiesSidebar } from './components/PropertiesSidebar';
import { SignatureModal } from './components/SignatureModal';
import { CompressionStudio } from './components/CompressionStudio';
import { PageOrganizer } from './components/PageOrganizer';
import { SaveModal } from './components/SaveModal';

const STORAGE_SIG_KEY = 'kreatifpdf_saved_signatures_v1';
const STORAGE_THEME_KEY = 'kreatifpdf_theme_v1';

const DEFAULT_STYLE: ToolStyleDefaults = {
  color: '#1D4ED8',
  fillColor: 'transparent',
  highlightColor: '#FDE047',
  strokeWidth: 2.5,
  arrowHeadSize: 14,
  opacity: 1,
  fontSize: 13,
  fontFamily: 'plus-jakarta',
  bold: false,
  italic: false,
  underline: false,
  script: 'normal',
  shadow: false,
  textBackground: false,
  stampLabel: 'DISETUJUI',
  penBrush: 'ballpoint',
  editTextGranularity: 'line',
};

type ReplaceImageTarget =
  | { kind: 'annotation'; annotationId: string }
  | { kind: 'native'; pageId: string; nativeImg: NativeImageItem };

function loadStoredSignatures(): SavedSignature[] {
  try {
    const raw = localStorage.getItem(STORAGE_SIG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

function cloneAnnotationWithOffset(
  orig: Annotation,
  targetPageId: string,
  offset = 16
): Annotation {
  if (orig.type === 'freehand') {
    return {
      ...orig,
      id: createId('ann'),
      pageId: targetPageId,
      x: orig.x + offset,
      y: orig.y + offset,
      points: orig.points.map((p) => ({ x: p.x + offset, y: p.y + offset })),
    };
  }
  if (orig.type === 'line' || orig.type === 'arrow') {
    return {
      ...orig,
      id: createId('ann'),
      pageId: targetPageId,
      x: orig.x + offset,
      y: orig.y + offset,
      start: { x: orig.start.x + offset, y: orig.start.y + offset },
      end: { x: orig.end.x + offset, y: orig.end.y + offset },
    };
  }
  return {
    ...orig,
    id: createId('ann'),
    pageId: targetPageId,
    x: orig.x + offset,
    y: orig.y + offset,
  };
}

function clampZoom(z: number): number {
  return Math.max(0.25, Math.min(3, Math.round(z * 100) / 100));
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(loadStoredTheme);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PdfJsDocument | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [pages, setPages] = useState<PageState[]>([]);
  const [activePageId, setActivePageId] = useState<string>('');

  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [historyPast, setHistoryPast] = useState<Annotation[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<Annotation[][]>([]);
  const [clipboard, setClipboard] = useState<Annotation | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('editor');
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [styleDefaults, setStyleDefaults] = useState<ToolStyleDefaults>(DEFAULT_STYLE);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [selectedNativeImage, setSelectedNativeImage] = useState<{
    pageId: string;
    nativeImg: NativeImageItem;
  } | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const zoomRef = useRef<number>(1.0);

  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isSavingPdf, setIsSavingPdf] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isExitModalOpen, setIsExitModalOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // PDF Text Search state (Ctrl+F)
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false);
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [activeSearchIdx, setActiveSearchIdx] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>(loadStoredSignatures);

  const headerFileInputRef = useRef<HTMLInputElement>(null);
  const replaceImageInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetRef = useRef<ReplaceImageTarget | null>(null);
  const deskRef = useRef<HTMLElement>(null);
  const pagesWrapperRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  }, []);

  // Persist signatures locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SIG_KEY, JSON.stringify(savedSignatures.slice(0, 8)));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedSignatures]);

  const computeFitWidthZoom = useCallback(
    (pageWidthPt: number) => {
      const containerW =
        deskRef.current?.clientWidth ||
        (window.innerWidth >= 1024
          ? window.innerWidth - 464
          : window.innerWidth >= 768
            ? window.innerWidth - 256
            : window.innerWidth);
      const available = Math.max(240, containerW - 36);
      const fit = available / Math.max(1, pageWidthPt);
      return clampZoom(Math.min(1.5, Math.max(0.35, fit)));
    },
    []
  );

  const handleFitWidth = useCallback(() => {
    const activePage = pages.find((p) => p.id === activePageId) || pages[0];
    if (!activePage) return;
    setZoom(computeFitWidthZoom(activePage.width));
  }, [pages, activePageId, computeFitWidthZoom]);

  const openPdfFromBytes = useCallback(
    async (bytes: Uint8Array, name: string) => {
      setIsLoadingDoc(true);
      setLoadError(null);
      try {
        if (pdfDoc) {
          await pdfDoc.cleanup().catch(() => {});
        }
        const { pdfDoc: nextDoc, pages: nextPages } = await loadPdfDocument(bytes);
        setPdfBytes(bytes);
        setPdfDoc(nextDoc);
        setFileName(name);
        setPages(nextPages);
        setActivePageId(nextPages[0]?.id ?? '');
        setAnnotations([]);
        setHistoryPast([]);
        setHistoryFuture([]);
        setSelectedAnnotationId(null);
        setSelectedNativeImage(null);
        setActiveTool('select');
        setActiveTab('editor');
        setIsSearchOpen(false);
        setSearchQuery('');
        setSearchMatches([]);
        setActiveSearchIdx(0);

        // Auto fit width on narrow/mobile screens so PDF is never clipped on initial load
        const firstW = nextPages[0]?.width || 595;
        if (window.innerWidth < 768) {
          setZoom(clampZoom(Math.min(1, (window.innerWidth - 32) / firstW)));
        } else {
          setZoom(1.0);
        }
      } catch {
        setLoadError(
          'File PDF tidak dapat dibaca. Pastikan dokumen tidak rusak atau terproteksi kata sandi.'
        );
      } finally {
        setIsLoadingDoc(false);
      }
    },
    [pdfDoc]
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      const buffer = await file.arrayBuffer();
      await openPdfFromBytes(new Uint8Array(buffer), file.name);
    },
    [openPdfFromBytes]
  );

  const handleLoadSample = useCallback(async () => {
    setIsLoadingDoc(true);
    setLoadError(null);
    try {
      const { bytes, fileName: sampleName } = await generateSamplePdf();
      await openPdfFromBytes(bytes, sampleName);
      showToast(
        'Dokumen contoh dibuka. Klik gambar atau teks untuk mengedit, geser, ubah ukuran, atau mengganti.'
      );
    } catch {
      setLoadError('Gagal menyiapkan dokumen contoh.');
      setIsLoadingDoc(false);
    }
  }, [openPdfFromBytes, showToast]);

  const handleNewDocument = useCallback(async () => {
    setIsLoadingDoc(true);
    setLoadError(null);
    try {
      const { bytes, fileName: blankName } = await createBlankPdf();
      await openPdfFromBytes(bytes, blankName);
      showToast('Dokumen PDF kosong A4 berhasil dibuat.');
    } catch {
      setLoadError('Gagal membuat dokumen baru.');
      setIsLoadingDoc(false);
    }
  }, [openPdfFromBytes, showToast]);

  const handleOpenFile = useCallback(() => {
    headerFileInputRef.current?.click();
  }, []);

  const closeDocumentNow = useCallback(() => {
    if (pdfDoc) {
      pdfDoc.cleanup().catch(() => {});
    }
    setPdfBytes(null);
    setPdfDoc(null);
    setFileName('');
    setPages([]);
    setActivePageId('');
    setAnnotations([]);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedAnnotationId(null);
    setSelectedNativeImage(null);
    setMobileInspectorOpen(false);
    setIsExitModalOpen(false);
    setIsSearchOpen(false);
    setSearchQuery('');
    setSearchMatches([]);
    setActiveSearchIdx(0);
  }, [pdfDoc]);

  const handleExitDocument = useCallback(() => {
    if (!pdfBytes) return;
    if (annotations.length > 0) {
      setIsExitModalOpen(true);
    } else {
      closeDocumentNow();
    }
  }, [pdfBytes, annotations.length, closeDocumentNow]);

  // History-aware annotation mutators
  const commitAnnotations = useCallback(
    (updater: (prev: Annotation[]) => Annotation[]) => {
      setAnnotations((prev) => {
        const next = updater(prev);
        setHistoryPast((past) => [...past.slice(-49), prev]);
        setHistoryFuture([]);
        return next;
      });
    },
    []
  );

  const handleAddAnnotation = useCallback(
    (ann: Annotation) => {
      commitAnnotations((prev) => [...prev, ann]);
    },
    [commitAnnotations]
  );

  const handleAddMultipleAnnotations = useCallback(
    (anns: Annotation[], selectId?: string | null) => {
      commitAnnotations((prev) => [...prev, ...anns]);
      if (selectId !== undefined) {
        setSelectedAnnotationId(selectId);
      }
    },
    [commitAnnotations]
  );

  const handleUpdateAnnotation = useCallback(
    (id: string, patch: Partial<Annotation>, recordHistory = false) => {
      if (recordHistory) {
        setAnnotations((prev) => {
          const next = prev.map((a) => (a.id === id ? ({ ...a, ...patch } as Annotation) : a));
          setHistoryPast((past) => [...past.slice(-49), prev]);
          setHistoryFuture([]);
          return next;
        });
      } else {
        setAnnotations((prev) =>
          prev.map((a) => (a.id === id ? ({ ...a, ...patch } as Annotation) : a))
        );
      }
    },
    []
  );

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      commitAnnotations((prev) => prev.filter((a) => a.id !== id));
      setSelectedAnnotationId((curr) => (curr === id ? null : curr));
    },
    [commitAnnotations]
  );

  const handleDuplicateAnnotation = useCallback(
    (id: string) => {
      const orig = annotations.find((a) => a.id === id);
      if (!orig) return;
      const cloned = cloneAnnotationWithOffset(orig, orig.pageId, 16);
      commitAnnotations((prev) => [...prev, cloned]);
      setSelectedAnnotationId(cloned.id);
    },
    [annotations, commitAnnotations]
  );

  const handleCopy = useCallback(() => {
    if (!selectedAnnotationId) return;
    const orig = annotations.find((a) => a.id === selectedAnnotationId);
    if (!orig) return;
    setClipboard(cloneAnnotationWithOffset(orig, orig.pageId, 0));
    showToast('Objek disalin ke papan klip.');
  }, [selectedAnnotationId, annotations, showToast]);

  const handleCut = useCallback(() => {
    if (!selectedAnnotationId) return;
    const orig = annotations.find((a) => a.id === selectedAnnotationId);
    if (!orig) return;
    setClipboard(cloneAnnotationWithOffset(orig, orig.pageId, 0));
    commitAnnotations((prev) => prev.filter((a) => a.id !== selectedAnnotationId));
    setSelectedAnnotationId(null);
    showToast('Objek dipotong ke papan klip.');
  }, [selectedAnnotationId, annotations, commitAnnotations, showToast]);

  const handlePaste = useCallback(() => {
    if (!clipboard) return;
    const targetPageId = activePageId || pages[0]?.id;
    if (!targetPageId) return;
    const pasted = cloneAnnotationWithOffset(clipboard, targetPageId, 16);
    commitAnnotations((prev) => [...prev, pasted]);
    setClipboard(cloneAnnotationWithOffset(pasted, targetPageId, 0));
    setSelectedAnnotationId(pasted.id);
    setActiveTool('select');
    setActiveTab('editor');
    showToast('Objek ditempelkan ke halaman aktif.');
  }, [clipboard, activePageId, pages, commitAnnotations, showToast]);

  const handleReorderAnnotation = useCallback(
    (id: string, direction: 'front' | 'back') => {
      commitAnnotations((prev) => {
        const idx = prev.findIndex((a) => a.id === id);
        if (idx === -1) return prev;
        const item = prev[idx];
        const without = prev.filter((a) => a.id !== id);
        return direction === 'front' ? [...without, item] : [item, ...without];
      });
    },
    [commitAnnotations]
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setAnnotations((curr) => {
        setHistoryFuture((fut) => [curr, ...fut.slice(0, 49)]);
        return previous;
      });
      setSelectedAnnotationId(null);
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const next = fut[0];
      setAnnotations((curr) => {
        setHistoryPast((past) => [...past.slice(-49), curr]);
        return next;
      });
      setSelectedAnnotationId(null);
      return fut.slice(1);
    });
  }, []);

  // Delete native PDF image (masks original image with white, undoable via Ctrl+Z)
  const handleDeleteNativeImage = useCallback(
    (pageId: string, nativeImg: NativeImageItem) => {
      const maskAnn: Annotation = {
        id: createId('nmask'),
        pageId,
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
      handleAddAnnotation(maskAnn);
      showToast('Gambar dihapus dari halaman. Gunakan Urungkan (Ctrl+Z) jika ingin mengembalikan.');
    },
    [handleAddAnnotation, showToast]
  );

  // Trigger device file picker to replace either an inserted image OR a native embedded PDF image
  const handleRequestReplaceImage = useCallback((annotationId: string) => {
    replaceTargetRef.current = { kind: 'annotation', annotationId };
    replaceImageInputRef.current?.click();
  }, []);

  const handleRequestReplaceNativeImage = useCallback(
    (pageId: string, nativeImg: NativeImageItem) => {
      replaceTargetRef.current = { kind: 'native', pageId, nativeImg };
      replaceImageInputRef.current?.click();
    },
    []
  );

  const handleReplaceImageFileChosen = useCallback(
    (file: File) => {
      const target = replaceTargetRef.current;
      if (!target) return;

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const img = new Image();
        img.onload = () => {
          const newAspect = img.width / Math.max(1, img.height);

          if (target.kind === 'annotation') {
            setAnnotations((prev) => {
              const existing = prev.find((a) => a.id === target.annotationId);
              if (!existing || (existing.type !== 'image' && existing.type !== 'signature')) {
                return prev;
              }
              // Fit new image neatly within existing bounding box center
              const centerX = existing.x + existing.width / 2;
              const centerY = existing.y + existing.height / 2;
              let nextW = existing.width;
              let nextH = nextW / Math.max(0.15, newAspect);
              if (nextH > existing.height * 1.4) {
                nextH = existing.height;
                nextW = nextH * newAspect;
              }
              const next = prev.map((a) =>
                a.id === target.annotationId
                  ? ({
                      ...a,
                      dataUrl,
                      aspectRatio: newAspect,
                      x: Math.max(0, centerX - nextW / 2),
                      y: Math.max(0, centerY - nextH / 2),
                      width: Math.max(24, nextW),
                      height: Math.max(24, nextH),
                    } as ImageAnnotation)
                  : a
              );
              setHistoryPast((past) => [...past.slice(-49), prev]);
              setHistoryFuture([]);
              return next;
            });
            showToast('Gambar berhasil diganti. Seret atau tarik sudut untuk menyesuaikan ukuran.');
          } else {
            // Replace native PDF image: cover original rect with white mask + place new image cleanly inside box
            const { pageId, nativeImg } = target;
            const maskAnn: Annotation = {
              id: createId('nmask'),
              pageId,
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

            const boxAspect = nativeImg.width / Math.max(1, nativeImg.height);
            let fitW = nativeImg.width;
            let fitH = nativeImg.height;
            if (newAspect > boxAspect) {
              fitH = fitW / newAspect;
            } else {
              fitW = fitH * newAspect;
            }

            const newImgAnn: ImageAnnotation = {
              id: createId('img'),
              pageId,
              type: 'image',
              x: nativeImg.x + (nativeImg.width - fitW) / 2,
              y: nativeImg.y + (nativeImg.height - fitH) / 2,
              width: Math.max(24, fitW),
              height: Math.max(24, fitH),
              dataUrl,
              aspectRatio: newAspect,
              color: '#0F172A',
              opacity: 1,
              strokeWidth: 0,
              replacedNativeImageId: nativeImg.id,
            };

            handleAddMultipleAnnotations([maskAnn, newImgAnn], newImgAnn.id);
            showToast('Gambar PDF diganti. Seret untuk memindahkan atau tarik titik untuk ubah ukuran.');
          }

          replaceTargetRef.current = null;
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    },
    [handleAddMultipleAnnotations, showToast]
  );

  // Insert signature or new image onto active page (centered in currently visible viewport area)
  const placeImageAnnotation = useCallback(
    (kind: 'signature' | 'image', dataUrl: string, aspectRatio: number) => {
      const targetPage = pages.find((p) => p.id === activePageId) || pages[0];
      if (!targetPage) return;

      const defaultW = kind === 'signature' ? 160 : 180;
      const defaultH = Math.max(24, defaultW / Math.max(0.2, aspectRatio));

      let placeX = Math.max(24, (targetPage.width - defaultW) / 2);
      let placeY = Math.max(24, Math.min(targetPage.height - defaultH - 40, targetPage.height * 0.42));

      const desk = deskRef.current;
      const pageEl = document.getElementById(`pdf-page-${targetPage.id}`);
      if (desk && pageEl) {
        const deskRect = desk.getBoundingClientRect();
        const pageRect = pageEl.getBoundingClientRect();
        const z = zoomRef.current || 1;
        const visibleCenterX = (deskRect.left + deskRect.width / 2 - pageRect.left) / z;
        const visibleCenterY = (deskRect.top + deskRect.height / 2 - pageRect.top) / z;
        if (visibleCenterY >= 0 && visibleCenterY <= targetPage.height) {
          placeY = Math.max(
            20,
            Math.min(targetPage.height - defaultH - 20, visibleCenterY - defaultH / 2)
          );
        }
        if (visibleCenterX >= 0 && visibleCenterX <= targetPage.width) {
          placeX = Math.max(
            20,
            Math.min(targetPage.width - defaultW - 20, visibleCenterX - defaultW / 2)
          );
        }
      }

      const ann: Annotation = {
        id: createId(kind === 'signature' ? 'sig' : 'img'),
        pageId: targetPage.id,
        type: kind,
        x: placeX,
        y: placeY,
        width: defaultW,
        height: defaultH,
        dataUrl,
        aspectRatio,
        color: '#0F172A',
        opacity: 1,
        strokeWidth: 0,
      };
      handleAddAnnotation(ann);
      setSelectedAnnotationId(ann.id);
      setActiveTool('select');
      setActiveTab('editor');
      showToast(
        kind === 'signature'
          ? 'Tanda tangan ditambahkan. Seret posisi atau tarik sudut untuk mengubah ukuran.'
          : 'Gambar disisipkan. Seret untuk menggeser atau tarik titik sudut untuk memperbesar/memperkecil.'
      );
    },
    [pages, activePageId, handleAddAnnotation, showToast]
  );

  const handleInsertImageFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const img = new Image();
        img.onload = () => {
          placeImageAnnotation('image', dataUrl, img.width / Math.max(1, img.height));
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    },
    [placeImageAnnotation]
  );

  // Page management handlers
  const handleRotatePage = useCallback((pageId: string, delta: 90 | -90 = 90) => {
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== pageId) return p;
        const nextRot = (((p.extraRotation + delta) % 360) + 360) % 360 as 0 | 90 | 180 | 270;
        const isSwapped = nextRot === 90 || nextRot === 270;
        return {
          ...p,
          extraRotation: nextRot,
          width: isSwapped ? p.baseHeight : p.baseWidth,
          height: isSwapped ? p.baseWidth : p.baseHeight,
        };
      })
    );
  }, []);

  const handleMovePage = useCallback((pageId: string, direction: -1 | 1) => {
    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === pageId);
      if (idx === -1) return prev;
      const nextIdx = idx + direction;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  }, []);

  const handleDuplicatePage = useCallback(
    (pageId: string) => {
      const target = pages.find((p) => p.id === pageId);
      if (!target) return;
      const newPageId = createId('page');
      const clonedPage: PageState = { ...target, id: newPageId };

      setPages((prev) => {
        const idx = prev.findIndex((p) => p.id === pageId);
        const copy = [...prev];
        copy.splice(idx + 1, 0, clonedPage);
        return copy;
      });

      const pageAnns = annotations.filter((a) => a.pageId === pageId);
      if (pageAnns.length > 0) {
        commitAnnotations((prev) => [
          ...prev,
          ...pageAnns.map((a) => ({ ...a, id: createId('dup'), pageId: newPageId })),
        ]);
      }
      showToast('Halaman berhasil digandakan.');
    },
    [pages, annotations, commitAnnotations, showToast]
  );

  const handleDeletePage = useCallback(
    (pageId: string) => {
      if (pages.length <= 1) return;
      setPages((prev) => {
        const next = prev.filter((p) => p.id !== pageId);
        if (activePageId === pageId && next[0]) {
          setActivePageId(next[0].id);
        }
        return next;
      });
      commitAnnotations((prev) => prev.filter((a) => a.pageId !== pageId));
      showToast('Halaman dihapus dari dokumen.');
    },
    [pages.length, activePageId, commitAnnotations, showToast]
  );

  const handleAddBlankPage = useCallback(() => {
    const blank: PageState = {
      id: createId('page'),
      sourcePageIndex: null,
      width: 595.28,
      height: 841.89,
      baseWidth: 595.28,
      baseHeight: 841.89,
      extraRotation: 0,
    };
    setPages((prev) => [...prev, blank]);
    setActivePageId(blank.id);
    showToast('Halaman kosong A4 ditambahkan.');
  }, [showToast]);

  const scrollToPage = useCallback((pageId: string) => {
    setActivePageId(pageId);
    setActiveTab('editor');
    setTimeout(() => {
      const el = document.getElementById(`pdf-page-${pageId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  }, []);

  // Save edited PDF directly to user's device
  const handleSavePdf = useCallback(
    async (outputName: string, useNativePicker: boolean, stripMetadata: boolean) => {
      if (!pdfBytes) return false;
      setIsSavingPdf(true);
      try {
        const compiled = await exportAnnotatedPdf(pdfBytes, pages, annotations, { stripMetadata });
        const outcome = await savePdfToDevice(compiled, outputName, useNativePicker);
        if (outcome === 'picker') {
          setIsSaveModalOpen(false);
          showToast(`Dokumen tersimpan ke perangkat Anda (${formatBytes(compiled.byteLength)}).`);
          return true;
        } else if (outcome === 'download') {
          setIsSaveModalOpen(false);
          showToast(`Unduhan dimulai: ${outputName} (${formatBytes(compiled.byteLength)}).`);
          return true;
        }
        return false;
      } catch {
        showToast('Terjadi kesalahan saat menyusun PDF. Periksa anotasi lalu coba kembali.');
        return false;
      } finally {
        setIsSavingPdf(false);
      }
    },
    [pdfBytes, pages, annotations, showToast]
  );

  const handleQuickSave = useCallback(async () => {
    if (!pdfBytes) return;
    const base = (fileName || 'dokumen.pdf').replace(/\.pdf$/i, '');
    const outputName = base.endsWith('-edit') ? `${base}.pdf` : `${base}-edit.pdf`;
    await handleSavePdf(outputName, false, false);
  }, [pdfBytes, fileName, handleSavePdf]);

  const handlePrint = useCallback(async () => {
    if (!pdfBytes || isPrinting) return;
    setIsPrinting(true);
    showToast('Menyiapkan halaman untuk dicetak...');
    try {
      const compiled = await exportAnnotatedPdf(pdfBytes, pages, annotations, {
        stripMetadata: false,
      });
      await printPdfBytes(compiled, fileName || 'Kreatif PDF');
    } catch {
      showToast('Gagal menyiapkan dialog cetak browser. Coba simpan PDF terlebih dahulu.');
    } finally {
      setIsPrinting(false);
    }
  }, [pdfBytes, isPrinting, pages, annotations, fileName, showToast]);

  // Zoom smoothly anchored around a focal point strictly inside the PDF viewer window
  const applyScopedPdfZoom = useCallback((nextZoomRaw: number, clientX?: number, clientY?: number) => {
    const desk = deskRef.current;
    const prevZoom = zoomRef.current;
    const nextZoom = clampZoom(nextZoomRaw);
    if (nextZoom === prevZoom) return;

    if (desk) {
      const rect = desk.getBoundingClientRect();
      const fx = clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const fy = clientY !== undefined ? clientY - rect.top : rect.height / 2;
      const ratio = nextZoom / prevZoom;
      const nextScrollLeft = (desk.scrollLeft + fx) * ratio - fx;
      const nextScrollTop = (desk.scrollTop + fy) * ratio - fy;

      zoomRef.current = nextZoom;
      setZoom(nextZoom);
      requestAnimationFrame(() => {
        if (deskRef.current) {
          deskRef.current.scrollLeft = Math.max(0, nextScrollLeft);
          deskRef.current.scrollTop = Math.max(0, nextScrollTop);
        }
      });
    } else {
      zoomRef.current = nextZoom;
      setZoom(nextZoom);
    }
  }, []);

  // Prevent browser-level full-app Ctrl+Wheel / trackpad pinch zoom anywhere on the page;
  // zoom ONLY when pointer/fingers are inside the PDF document window (deskRef).
  useEffect(() => {
    const blockGlobalBrowserZoom = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };
    const blockSafariGesture = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('wheel', blockGlobalBrowserZoom, { passive: false });
    window.addEventListener('gesturestart', blockSafariGesture, { passive: false });
    window.addEventListener('gesturechange', blockSafariGesture, { passive: false });
    return () => {
      window.removeEventListener('wheel', blockGlobalBrowserZoom);
      window.removeEventListener('gesturestart', blockSafariGesture);
      window.removeEventListener('gesturechange', blockSafariGesture);
    };
  }, []);

  // Scoped PDF-window-only Zoom:
  // - Desktop: explicit Ctrl/Cmd + Wheel inside PDF window
  // - Mobile/Tablet: deliberate 2-finger pinch (cubit) with 16px deadzone & scroll-vs-pinch check,
  //   GPU-smooth CSS transform preview while pinching, and single crisp canvas re-render on release.
  //   1-finger scrolling (vertical & horizontal) is 100% untouched and NEVER triggers zoom.
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk || activeTab !== 'editor') return;

    type PinchSession = {
      startDist: number;
      startMidX: number;
      startMidY: number;
      lastMidX: number;
      lastMidY: number;
      startZoom: number;
      liveScale: number;
      active: boolean;
    };

    let pinch: PinchSession | null = null;

    const resetWrapperPreview = () => {
      const wrapper = pagesWrapperRef.current;
      if (wrapper) {
        wrapper.style.transform = '';
        wrapper.style.transformOrigin = '';
        wrapper.style.willChange = '';
      }
    };

    const handleWheel = (e: WheelEvent) => {
      // Only zoom when user explicitly holds Ctrl/Cmd; normal wheel/touchpad scroll never zooms
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (Math.abs(e.deltaY) < 2) return;
      const step = Math.max(-0.08, Math.min(0.08, -e.deltaY * 0.002));
      applyScopedPdfZoom(zoomRef.current * (1 + step), e.clientX, e.clientY);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        pinch = {
          startDist: Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY),
          startMidX: midX,
          startMidY: midY,
          lastMidX: midX,
          lastMidY: midY,
          startZoom: zoomRef.current,
          liveScale: 1,
          active: false,
        };
      } else if (e.touches.length === 1) {
        // Pure 1-finger scroll — never interfere
        if (pinch?.active) {
          resetWrapperPreview();
        }
        pinch = null;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinch) return;

      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
      const midX = (t0.clientX + t1.clientX) / 2;
      const midY = (t0.clientY + t1.clientY) / 2;

      if (!pinch.active) {
        const distDelta = Math.abs(dist - pinch.startDist);
        const panDelta = Math.hypot(midX - pinch.startMidX, midY - pinch.startMidY);
        // Require clear pinch/spread intent (16px finger separation change, dominant over parallel pan)
        if (pinch.startDist >= 24 && distDelta >= 16 && distDelta > panDelta * 0.45) {
          pinch.active = true;
          pinch.startDist = Math.max(24, dist);
          pinch.startMidX = midX;
          pinch.startMidY = midY;
        } else {
          return;
        }
      }

      // Deliberate pinch active: prevent browser zoom/scroll & apply smooth 60fps CSS preview on PDF pages only
      e.preventDefault();
      const targetZoom = clampZoom(pinch.startZoom * (dist / pinch.startDist));
      const liveScale = targetZoom / pinch.startZoom;
      pinch.liveScale = liveScale;
      pinch.lastMidX = midX;
      pinch.lastMidY = midY;

      const wrapper = pagesWrapperRef.current;
      if (wrapper) {
        const deskRect = desk.getBoundingClientRect();
        const originX = desk.scrollLeft + (midX - deskRect.left);
        const originY = desk.scrollTop + (midY - deskRect.top);
        wrapper.style.transformOrigin = `${originX}px ${originY}px`;
        wrapper.style.transform = `scale(${liveScale})`;
        wrapper.style.willChange = 'transform';
      }
    };

    const finishPinch = (e: TouchEvent) => {
      if (!pinch || e.touches.length >= 2) return;
      const completed = pinch;
      pinch = null;
      resetWrapperPreview();

      if (completed.active && Math.abs(completed.liveScale - 1) > 0.01) {
        const finalZoom = clampZoom(completed.startZoom * completed.liveScale);
        applyScopedPdfZoom(finalZoom, completed.lastMidX, completed.lastMidY);
      }
    };

    desk.addEventListener('wheel', handleWheel, { passive: false });
    desk.addEventListener('touchstart', handleTouchStart, { passive: true });
    desk.addEventListener('touchmove', handleTouchMove, { passive: false });
    desk.addEventListener('touchend', finishPinch);
    desk.addEventListener('touchcancel', finishPinch);

    return () => {
      resetWrapperPreview();
      desk.removeEventListener('wheel', handleWheel);
      desk.removeEventListener('touchstart', handleTouchStart);
      desk.removeEventListener('touchmove', handleTouchMove);
      desk.removeEventListener('touchend', finishPinch);
      desk.removeEventListener('touchcancel', finishPinch);
    };
  }, [activeTab, pdfBytes, applyScopedPdfZoom]);

  // Global keyboard shortcuts (File, Edit, Zoom, Tools)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const mod = e.ctrlKey || e.metaKey;
      const lower = e.key.toLowerCase();

      if (e.key === 'Escape' && isAboutModalOpen) {
        setIsAboutModalOpen(false);
        return;
      }

      // Ctrl+F / Cmd+F opens & focuses in-app PDF text search (even from inside inputs or other tabs)
      if (mod && lower === 'f' && pdfBytes) {
        e.preventDefault();
        setActiveTab('editor');
        setIsSearchOpen(true);
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        });
        return;
      }

      if (e.key === 'Escape' && isSearchOpen) {
        e.preventDefault();
        setIsSearchOpen(false);
        return;
      }

      // File shortcuts work even outside editor tab
      if (mod && lower === 'o') {
        e.preventDefault();
        handleOpenFile();
        return;
      }
      if (mod && lower === 'n') {
        e.preventDefault();
        handleNewDocument();
        return;
      }
      if (mod && lower === 's' && pdfBytes) {
        e.preventDefault();
        if (e.shiftKey) setIsSaveModalOpen(true);
        else handleQuickSave();
        return;
      }
      if (mod && lower === 'p' && pdfBytes) {
        e.preventDefault();
        handlePrint();
        return;
      }

      if (!pdfBytes || activeTab !== 'editor' || isInput) return;

      if (mod && lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && lower === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && lower === 'c' && selectedAnnotationId) {
        e.preventDefault();
        handleCopy();
        return;
      }
      if (mod && lower === 'x' && selectedAnnotationId) {
        e.preventDefault();
        handleCut();
        return;
      }
      if (mod && lower === 'v' && clipboard) {
        e.preventDefault();
        handlePaste();
        return;
      }
      if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        applyScopedPdfZoom(zoomRef.current + 0.2);
        return;
      }
      if (mod && e.key === '-') {
        e.preventDefault();
        applyScopedPdfZoom(zoomRef.current - 0.2);
        return;
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        applyScopedPdfZoom(1);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnnotationId) {
        e.preventDefault();
        handleDeleteAnnotation(selectedAnnotationId);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNativeImage) {
        e.preventDefault();
        handleDeleteNativeImage(selectedNativeImage.pageId, selectedNativeImage.nativeImg);
        setSelectedNativeImage(null);
        return;
      }
      if (e.key === 'Escape') {
        setSelectedAnnotationId(null);
        setSelectedNativeImage(null);
        setActiveTool('select');
        return;
      }

      if (mod || e.altKey) return;
      const map: Record<string, ToolType> = {
        v: 'select',
        e: 'editText',
        g: 'editImage',
        t: 'text',
        h: 'highlight',
        p: 'freehand',
        r: 'rect',
        o: 'ellipse',
        l: 'line',
        a: 'arrow',
        w: 'whiteout',
        n: 'note',
        m: 'stamp',
      };
      if (map[lower]) {
        setActiveTool(map[lower]);
      } else if (lower === 's') {
        setIsSignatureModalOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    pdfBytes,
    activeTab,
    selectedAnnotationId,
    selectedNativeImage,
    clipboard,
    handleUndo,
    handleRedo,
    handleCopy,
    handleCut,
    handlePaste,
    handleDeleteAnnotation,
    handleDeleteNativeImage,
    handleOpenFile,
    handleNewDocument,
    handleQuickSave,
    handlePrint,
    applyScopedPdfZoom,
    isAboutModalOpen,
    isSearchOpen,
  ]);

  const handleOpenSearch = useCallback(() => {
    if (!pdfBytes) return;
    setActiveTab('editor');
    setIsSearchOpen(true);
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  }, [pdfBytes]);

  const handleToggleSearch = useCallback(() => {
    if (!pdfBytes) return;
    if (isSearchOpen && activeTab === 'editor') {
      setIsSearchOpen(false);
    } else {
      handleOpenSearch();
    }
  }, [pdfBytes, isSearchOpen, activeTab, handleOpenSearch]);

  const handleStepSearchMatch = useCallback(
    (delta: 1 | -1) => {
      if (searchMatches.length === 0) return;
      setActiveSearchIdx((prev) => (prev + delta + searchMatches.length) % searchMatches.length);
    },
    [searchMatches.length]
  );

  // Run multi-page PDF text search whenever query or options change
  useEffect(() => {
    if (!isSearchOpen || !searchQuery.trim() || pages.length === 0) {
      setSearchMatches([]);
      setActiveSearchIdx(0);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = window.setTimeout(() => {
      searchPdfDocument(pdfDoc, pages, annotations, searchQuery, {
        caseSensitive: searchCaseSensitive,
      })
        .then((results) => {
          if (cancelled) return;
          setSearchMatches(results);
          setActiveSearchIdx(0);
          setIsSearching(false);
        })
        .catch(() => {
          if (cancelled) return;
          setSearchMatches([]);
          setIsSearching(false);
        });
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isSearchOpen, searchQuery, searchCaseSensitive, pdfDoc, pages, annotations]);

  const activeSearchMatch =
    isSearchOpen && searchMatches.length > 0
      ? searchMatches[Math.min(activeSearchIdx, searchMatches.length - 1)]
      : null;

  // Smoothly scroll PDF desk to keep the active search match centered
  useEffect(() => {
    if (!activeSearchMatch || activeTab !== 'editor') return;
    setActivePageId(activeSearchMatch.pageId);
    const raf = requestAnimationFrame(() => {
      const el = document.getElementById(`search-match-${activeSearchMatch.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [activeSearchMatch, activeTab]);

  const searchMatchesByPage = useMemo(() => {
    const map: Record<string, SearchMatch[]> = {};
    if (!isSearchOpen || searchMatches.length === 0) return map;
    for (const m of searchMatches) {
      if (!map[m.pageId]) map[m.pageId] = [];
      map[m.pageId].push(m);
    }
    return map;
  }, [isSearchOpen, searchMatches]);

  const annotationCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ann of annotations) {
      counts[ann.pageId] = (counts[ann.pageId] || 0) + 1;
    }
    return counts;
  }, [annotations]);

  const selectedAnnotation = useMemo(
    () => annotations.find((a) => a.id === selectedAnnotationId) ?? null,
    [annotations, selectedAnnotationId]
  );

  const activePageAnnotations = useMemo(
    () =>
      annotations.filter(
        (a) => a.pageId === activePageId && !(a.type === 'whiteout' && a.nativeImageMaskFor)
      ),
    [annotations, activePageId]
  );

  const hasDocument = pdfBytes !== null && pages.length > 0;

  return (
    <div className="h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden transition-colors">
      {/* Hidden input for replacing any native PDF image or inserted image */}
      <input
        ref={replaceImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleReplaceImageFileChosen(file);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Top Bar — Strict 3-Zone Contract */}
      <header className="h-14 shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-8 z-30">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            if (hasDocument) {
              handleExitDocument();
            }
          }}
          title={hasDocument ? 'Tutup dokumen dan kembali ke beranda' : 'Kreatif PDF'}
          className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
        >
          Kreatif PDF
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links (Fits cleanly without scrolling on mobile & desktop) */}
        {hasDocument ? (
          <nav
            aria-label="Navigasi ruang kerja dokumen"
            className="flex items-center justify-center gap-2.5 sm:gap-6 text-[11px] sm:text-sm font-medium shrink-0"
          >
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'editor'
                  ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Editor
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('compress')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'compress'
                  ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Kompresi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('organize')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'organize'
                  ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Halaman
            </button>
          </nav>
        ) : (
          <nav
            aria-label="Navigasi utama"
            className="flex items-center gap-3 sm:gap-6 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <a
              href="#fitur"
              className="hidden md:inline-block hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Anotasi &amp; Edit
            </a>
            <a
              href="#fitur"
              className="hidden md:inline-block hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Kompresi PDF
            </a>
            <a
              href="#privasi"
              className="hidden md:inline-block hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Privasi Lokal
            </a>
            <button
              type="button"
              onClick={() => setIsAboutModalOpen(true)}
              className="inline-flex items-center gap-1 py-1 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Info className="w-3.5 h-3.5 sm:hidden" />
              <span>About</span>
            </button>
          </nav>
        )}

        {/* Zone 3: Theme Toggle + Primary Action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            className="p-1.5 sm:p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          <input
            ref={headerFileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handleFileSelected(file);
                e.target.value = '';
              }
            }}
            className="hidden"
          />
          {hasDocument ? (
            <button
              type="button"
              onClick={() => setIsSaveModalOpen(true)}
              className="inline-flex items-center justify-center px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Simpan</span>
              <span className="hidden sm:inline">&nbsp;PDF</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenFile}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileUp className="w-3.5 h-3.5" />
              Buka PDF
            </button>
          )}
        </div>
      </header>

      {/* Application Menu Bar (File, Edit, Print, Undo, Redo) — Shown when a PDF is open */}
      {hasDocument && (
        <MenuBar
          hasDocument={hasDocument}
          fileName={fileName}
          pageCount={pages.length}
          fileSizeLabel={pdfBytes ? formatBytes(pdfBytes.byteLength) : '0 B'}
          annotationCount={annotations.length}
          canUndo={historyPast.length > 0}
          canRedo={historyFuture.length > 0}
          hasSelection={selectedAnnotationId !== null}
          hasClipboard={clipboard !== null}
          isPrinting={isPrinting}
          onNewDocument={handleNewDocument}
          onOpenFile={handleOpenFile}
          onQuickSave={handleQuickSave}
          onSaveAs={() => setIsSaveModalOpen(true)}
          onPrint={handlePrint}
          onExitDocument={handleExitDocument}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onCopy={handleCopy}
          onCut={handleCut}
          onPaste={handlePaste}
          isSearchOpen={isSearchOpen}
          onToggleSearch={handleToggleSearch}
          onOpenMobileInspector={() => setMobileInspectorOpen(true)}
          showInspectorTrigger={hasDocument && activeTab === 'editor'}
        />
      )}

      {/* Main Content */}
      {!hasDocument ? (
        <LandingUpload
          onFileSelected={handleFileSelected}
          onLoadSample={handleLoadSample}
          onNewDocument={handleNewDocument}
          onOpenAbout={() => setIsAboutModalOpen(true)}
          isLoading={isLoadingDoc}
          errorMessage={loadError}
        />
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {activeTab === 'editor' && (
            <>
              <Toolbar
                activeTool={activeTool}
                onSelectTool={(tool) => {
                  setActiveTool(tool);
                  if (tool !== 'select' && tool !== 'editImage') setSelectedAnnotationId(null);
                  if (tool !== 'editImage') setSelectedNativeImage(null);
                }}
                onOpenSignatureModal={() => setIsSignatureModalOpen(true)}
                onInsertImageFile={handleInsertImageFile}
                canUndo={historyPast.length > 0}
                canRedo={historyFuture.length > 0}
                onUndo={handleUndo}
                onRedo={handleRedo}
                zoom={zoom}
                onZoomChange={(z) => applyScopedPdfZoom(z)}
                onFitWidth={handleFitWidth}
              />

              <div className="flex-1 flex min-h-0 overflow-hidden">
                <PageThumbnails
                  pdfDoc={pdfDoc}
                  pages={pages}
                  activePageId={activePageId}
                  annotationCounts={annotationCounts}
                  onSelectPage={scrollToPage}
                  onRotatePage={(id) => handleRotatePage(id, 90)}
                  onDeletePage={handleDeletePage}
                  onAddBlankPage={handleAddBlankPage}
                />

                {/* Central Scrollable PDF Desk + Search Bar + Contextual Image Bar + Scoped Floating Zoom Controls */}
                <div className="relative flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
                  {/* PDF Text Search Bar (Ctrl+F) */}
                  {isSearchOpen && (
                    <div
                      role="search"
                      aria-label="Cari teks di dalam PDF"
                      className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2 flex flex-wrap items-center gap-2 z-20 shadow-xs"
                    >
                      <div className="relative flex-1 min-w-[160px] max-w-md flex items-center">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleStepSearchMatch(e.shiftKey ? -1 : 1);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setIsSearchOpen(false);
                            }
                          }}
                          placeholder="Cari teks di PDF... (Enter untuk lanjut)"
                          className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              searchInputRef.current?.focus();
                            }}
                            aria-label="Hapus kata pencarian"
                            className="absolute right-1.5 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 min-w-[64px] text-center">
                          {!searchQuery.trim()
                            ? 'Ctrl+F'
                            : isSearching
                              ? 'Mencari...'
                              : searchMatches.length > 0
                                ? `${Math.min(activeSearchIdx + 1, searchMatches.length)} / ${searchMatches.length}`
                                : '0 hasil'}
                        </span>

                        <button
                          type="button"
                          onClick={() => setSearchCaseSensitive((v) => !v)}
                          aria-pressed={searchCaseSensitive}
                          title="Cocokkan huruf besar/kecil (Case Sensitive)"
                          className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors ${
                            searchCaseSensitive
                              ? 'bg-blue-700 text-white border-blue-700'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          Aa
                        </button>

                        <button
                          type="button"
                          disabled={searchMatches.length === 0}
                          onClick={() => handleStepSearchMatch(-1)}
                          title="Hasil sebelumnya (Shift+Enter)"
                          aria-label="Hasil sebelumnya"
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={searchMatches.length === 0}
                          onClick={() => handleStepSearchMatch(1)}
                          title="Hasil berikutnya (Enter)"
                          aria-label="Hasil berikutnya"
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setIsSearchOpen(false)}
                          title="Tutup pencarian (Esc)"
                          aria-label="Tutup pencarian"
                          className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Contextual Image Action / Hint Bar inside PDF Window */}
                  {(selectedNativeImage ||
                    selectedAnnotation?.type === 'image' ||
                    selectedAnnotation?.type === 'signature' ||
                    activeTool === 'editImage') && (
                    <div className="shrink-0 bg-blue-50/95 dark:bg-slate-900 border-b border-blue-200 dark:border-slate-800 px-3 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs z-20">
                      {selectedNativeImage ||
                      selectedAnnotation?.type === 'image' ||
                      selectedAnnotation?.type === 'signature' ? (
                        <>
                          <div className="flex items-center gap-2 text-blue-900 dark:text-blue-200 min-w-0">
                            <ImageIcon className="w-3.5 h-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                            <span className="font-medium truncate">
                              Gambar terpilih — seret untuk geser, tarik titik biru untuk ubah ukuran
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedNativeImage) {
                                  handleRequestReplaceNativeImage(
                                    selectedNativeImage.pageId,
                                    selectedNativeImage.nativeImg
                                  );
                                  setSelectedNativeImage(null);
                                } else if (selectedAnnotation) {
                                  handleRequestReplaceImage(selectedAnnotation.id);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Ganti Gambar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedNativeImage) {
                                  handleDeleteNativeImage(
                                    selectedNativeImage.pageId,
                                    selectedNativeImage.nativeImg
                                  );
                                  setSelectedNativeImage(null);
                                } else if (selectedAnnotation) {
                                  handleDeleteAnnotation(selectedAnnotation.id);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-red-700 dark:text-red-300 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-md transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center gap-2 text-blue-900 dark:text-blue-200">
                          <ImageIcon className="w-3.5 h-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                          <span>
                            <strong>Mode Edit Gambar:</strong> Klik gambar bertanda biru, atau{' '}
                            <strong>seret kotak</strong> di sekitar ilustrasi/foto mana pun untuk
                            memilih, menggeser, ubah ukuran, mengganti, atau menghapus.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <main
                    ref={deskRef}
                    className="flex-1 bg-slate-200/75 dark:bg-slate-950 overflow-auto studio-scroll overscroll-contain touch-pan-x touch-pan-y"
                  >
                    <div
                      ref={pagesWrapperRef}
                      className="w-fit min-w-full flex flex-col items-center gap-8 px-4 sm:px-8 pt-6 pb-20"
                    >
                      {pages.map((page, index) => (
                        <PdfPageCanvas
                          key={page.id}
                          pdfDoc={pdfDoc}
                          pageState={page}
                          pageNumber={index + 1}
                          zoom={zoom}
                          activeTool={activeTool}
                          styleDefaults={styleDefaults}
                          annotations={annotations.filter((a) => a.pageId === page.id)}
                          selectedAnnotationId={selectedAnnotationId}
                          onSelectAnnotation={(id) => {
                            setSelectedAnnotationId(id);
                            if (id) {
                              setActivePageId(page.id);
                              setSelectedNativeImage(null);
                            }
                          }}
                          onAddAnnotation={handleAddAnnotation}
                          onAddMultipleAnnotations={handleAddMultipleAnnotations}
                          onUpdateAnnotation={handleUpdateAnnotation}
                          onDeleteAnnotation={handleDeleteAnnotation}
                          onRequestReplaceImage={handleRequestReplaceImage}
                          onRequestReplaceNativeImage={handleRequestReplaceNativeImage}
                          onDeleteNativeImage={handleDeleteNativeImage}
                          onSelectedNativeImageChange={setSelectedNativeImage}
                          onSwitchToSelect={() => setActiveTool('select')}
                          onPageVisible={setActivePageId}
                          searchMatches={searchMatchesByPage[page.id] || []}
                          activeSearchMatchId={activeSearchMatch?.id ?? null}
                        />
                      ))}
                    </div>
                  </main>

                  {/* Floating Zoom & Fit Bar — Zooms ONLY the PDF Viewer Window */}
                  <div className="pointer-events-none absolute bottom-3 left-0 right-0 flex justify-center px-3 z-20">
                    <div className="pointer-events-auto inline-flex items-center gap-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-300 dark:border-slate-700 shadow-md rounded-lg px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => applyScopedPdfZoom(zoom - 0.2)}
                        disabled={zoom <= 0.25}
                        aria-label="Zoom Out"
                        title="Perkecil halaman PDF (Zoom Out)"
                        className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
                      >
                        <ZoomOut className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => applyScopedPdfZoom(1)}
                        title="Reset zoom PDF ke 100%"
                        className="px-2 py-1 text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md min-w-[50px] text-center transition-colors"
                      >
                        {Math.round(zoom * 100)}%
                      </button>
                      <button
                        type="button"
                        onClick={() => applyScopedPdfZoom(zoom + 0.2)}
                        disabled={zoom >= 3}
                        aria-label="Zoom In"
                        title="Perbesar halaman PDF (Zoom In)"
                        className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                      <div
                        className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        onClick={handleFitWidth}
                        title="Sesuaikan lebar halaman PDF ke jendela"
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap transition-colors"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Pas Layar</span>
                      </button>
                    </div>
                  </div>
                </div>

                <PropertiesSidebar
                  activeTool={activeTool}
                  styleDefaults={styleDefaults}
                  onStyleDefaultsChange={(patch) =>
                    setStyleDefaults((prev) => ({ ...prev, ...patch }))
                  }
                  selectedAnnotation={selectedAnnotation}
                  onUpdateAnnotation={handleUpdateAnnotation}
                  onDeleteAnnotation={handleDeleteAnnotation}
                  onDuplicateAnnotation={handleDuplicateAnnotation}
                  onReorderAnnotation={handleReorderAnnotation}
                  onRequestReplaceImage={handleRequestReplaceImage}
                  pageAnnotations={activePageAnnotations}
                  onSelectAnnotation={(id) => {
                    setSelectedAnnotationId(id);
                    setActiveTool('select');
                  }}
                  mobileOpen={mobileInspectorOpen}
                  onCloseMobile={() => setMobileInspectorOpen(false)}
                />
              </div>
            </>
          )}

          {activeTab === 'compress' && (
            <CompressionStudio
              originalBytes={pdfBytes}
              fileName={fileName}
              pages={pages}
              annotations={annotations}
              onNotify={showToast}
            />
          )}

          {activeTab === 'organize' && (
            <PageOrganizer
              pdfDoc={pdfDoc}
              pages={pages}
              annotationCounts={annotationCounts}
              onRotatePage={handleRotatePage}
              onMovePage={handleMovePage}
              onDuplicatePage={handleDuplicatePage}
              onDeletePage={handleDeletePage}
              onAddBlankPage={handleAddBlankPage}
              onOpenPageInEditor={scrollToPage}
            />
          )}
        </div>
      )}

      {/* Modals */}
      <SignatureModal
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
        onConfirm={(dataUrl, aspectRatio) =>
          placeImageAnnotation('signature', dataUrl, aspectRatio)
        }
        savedSignatures={savedSignatures}
        onSaveSignature={(sig) =>
          setSavedSignatures((prev) => [sig, ...prev.filter((s) => s.id !== sig.id)])
        }
        onDeleteSignature={(id) =>
          setSavedSignatures((prev) => prev.filter((s) => s.id !== id))
        }
      />

      <SaveModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        defaultFileName={fileName || 'dokumen.pdf'}
        pageCount={pages.length}
        annotationCount={annotations.length}
        originalSize={pdfBytes?.byteLength || 0}
        isSaving={isSavingPdf}
        onSave={handleSavePdf}
        onGoToCompression={() => setActiveTab('compress')}
      />

      {/* Exit Confirmation Modal when there are unsaved edits */}
      {isExitModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setIsExitModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Tutup dokumen ini?
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Terdapat {annotations.length} perubahan yang belum tersimpan pada{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {fileName}
                  </span>
                  . Simpan terlebih dahulu agar hasil edit Anda tidak hilang.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsExitModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={closeDocumentNow}
                className="px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/40 rounded-lg hover:bg-red-100 dark:hover:bg-red-950/70 transition-colors"
              >
                Keluar Tanpa Simpan
              </button>
              <button
                type="button"
                disabled={isSavingPdf}
                onClick={async () => {
                  const ok = await handleSavePdf(
                    (fileName || 'dokumen.pdf').replace(/\.pdf$/i, '') + '-edit.pdf',
                    false,
                    false
                  );
                  if (ok) closeDocumentNow();
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
              >
                Simpan &amp; Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* About Application & Developer Modal */}
      {isAboutModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setIsAboutModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 shrink-0">
                  <Info className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="about-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-50 truncate"
                  >
                    Tentang Kreatif PDF
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Editor PDF Mandiri Berbasis Browser
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAboutModalOpen(false)}
                aria-label="Tutup jendela About"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-5">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong className="text-slate-900 dark:text-slate-100">Kreatif PDF</strong> adalah
                aplikasi web editor PDF mandiri yang berjalan 100% lokal di browser tanpa unggah ke
                server. Mendukung anotasi, penyuntingan teks dan gambar PDF, 6 jenis kuas pena,
                tanda tangan digital, pengaturan halaman, cetak, serta kompresi dokumen dengan
                penyimpanan langsung ke perangkat Anda.
              </p>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 divide-y divide-slate-200 dark:divide-slate-800">
                <div className="px-4 py-3 flex items-start gap-3">
                  <User className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Developer
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Ir. Isparmo, S.T., IPM., ASEAN Eng.
                    </p>
                  </div>
                </div>

                <div className="px-4 py-3 flex items-start gap-3">
                  <Globe className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Website
                    </p>
                    <a
                      href="https://www.isparmo.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline break-all"
                    >
                      <span>https://www.isparmo.com</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                </div>

                <div className="px-4 py-3 flex items-start gap-3">
                  <Mail className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Email
                    </p>
                    <a
                      href="mailto:mail@isparmo.com"
                      className="mt-0.5 inline-block text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline break-all"
                    >
                      mail@isparmo.com
                    </a>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex justify-end">
              <button
                type="button"
                onClick={() => setIsAboutModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quiet Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 right-4 z-50 max-w-sm bg-slate-900 dark:bg-slate-800 text-white border border-slate-700 px-4 py-3 rounded-lg shadow-lg flex items-start gap-2.5 text-xs leading-relaxed"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span className="flex-1">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Tutup pemberitahuan"
            className="text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

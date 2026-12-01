import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  LineCapStyle,
  LineJoinStyle,
} from 'pdf-lib';
import type {
  Annotation,
  CompressionResult,
  CompressionSettings,
  FontFamilyKey,
  NativeImageItem,
  PageState,
  SearchMatch,
  TextEditGranularity,
  TextSpanItem,
} from '../types/pdf';
import {
  renderFreehandAnnotationToPng,
  renderStyledTextToPng,
} from './brushEngine';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfJsDocument = pdfjsLib.PDFDocumentProxy;

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}

function hexToRgbTuple(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 0.06, g: 0.09, b: 0.16 };
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function toWinAnsiSafe(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/\u2713|\u2714/g, 'v')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

/**
 * Creates a fresh blank A4 PDF document (used by File -> New).
 */
export async function createBlankPdf(): Promise<{ bytes: Uint8Array; fileName: string }> {
  const doc = await PDFDocument.create();
  doc.setTitle('Dokumen Baru');
  doc.setCreator('Kreatif PDF');
  doc.setProducer('Kreatif PDF');
  doc.addPage([595.28, 841.89]); // A4
  const bytes = await doc.save();
  return { bytes, fileName: 'Dokumen-Baru.pdf' };
}

/**
 * Generates a realistic 2-page Indonesian business document PDF directly in the browser
 * so users can test annotations, text editing, signatures, and compression immediately.
 */
export async function generateSamplePdf(): Promise<{ bytes: Uint8Array; fileName: string }> {
  const doc = await PDFDocument.create();
  doc.setTitle('Proposal Proyek Digitalisasi Arsip 2026');
  doc.setAuthor('Kreatif PDF Studio');
  doc.setCreator('Kreatif PDF');

  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const sansBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);

  // Page 1: Proposal & Summary
  const p1 = doc.addPage([595.28, 841.89]); // A4
  const { width, height } = p1.getSize();

  // Subtle top accent bar
  p1.drawRectangle({
    x: 0,
    y: height - 10,
    width,
    height: 10,
    color: rgb(0.11, 0.31, 0.85),
  });

  // Header metadata
  p1.drawText('PT NUSANTARA KARYA DIGITAL', {
    x: 52,
    y: height - 54,
    size: 10,
    font: sansBold,
    color: rgb(0.11, 0.31, 0.85),
  });
  p1.drawText('No. Dokumen: NKD/PROP/2026/048   |   Tanggal: 28 November 2026', {
    x: 52,
    y: height - 70,
    size: 9,
    font: mono,
    color: rgb(0.39, 0.45, 0.55),
  });

  // Embedded crisp emblem PNG (testable clickable native PDF image)
  try {
    const logoCanvas = document.createElement('canvas');
    logoCanvas.width = 220;
    logoCanvas.height = 120;
    const lctx = logoCanvas.getContext('2d');
    if (lctx) {
      lctx.fillStyle = '#EFF6FF';
      lctx.strokeStyle = '#1D4ED8';
      lctx.lineWidth = 4;
      lctx.beginPath();
      lctx.roundRect(6, 6, 208, 108, 18);
      lctx.fill();
      lctx.stroke();

      lctx.fillStyle = '#1D4ED8';
      lctx.beginPath();
      lctx.arc(54, 60, 26, 0, Math.PI * 2);
      lctx.fill();

      lctx.fillStyle = '#FFFFFF';
      lctx.font = 'bold 26px sans-serif';
      lctx.textAlign = 'center';
      lctx.textBaseline = 'middle';
      lctx.fillText('NK', 54, 61);

      lctx.fillStyle = '#0F172A';
      lctx.font = 'bold 20px sans-serif';
      lctx.textAlign = 'left';
      lctx.fillText('NUSANTARA', 92, 50);
      lctx.fillStyle = '#475569';
      lctx.font = '600 13px sans-serif';
      lctx.fillText('ARSIP DIGITAL', 92, 74);

      const { bytes: logoBytes } = dataUrlToBytes(logoCanvas.toDataURL('image/png'));
      const embeddedLogo = await doc.embedPng(logoBytes);
      p1.drawImage(embeddedLogo, {
        x: width - 168,
        y: height - 108,
        width: 116,
        height: 63,
      });
    }
  } catch {
    // Ignore if canvas unavailable
  }

  // Title
  p1.drawText('Proposal Implementasi Sistem', {
    x: 52,
    y: height - 118,
    size: 24,
    font: sansBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  p1.drawText('Pengelolaan Dokumen Elektronik', {
    x: 52,
    y: height - 148,
    size: 24,
    font: sansBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  // Divider line
  p1.drawLine({
    start: { x: 52, y: height - 168 },
    end: { x: width - 52, y: height - 168 },
    thickness: 1,
    color: rgb(0.88, 0.91, 0.94),
  });

  // Intro paragraph
  p1.drawText('1. Ringkasan Eksekutif', {
    x: 52,
    y: height - 202,
    size: 13,
    font: sansBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  const para1 = [
    'Dokumen contoh ini disiapkan agar Anda dapat langsung menguji seluruh fitur penyuntingan',
    'PDF secara lokal di browser. Gunakan alat "Edit Teks Asli" untuk mengklik baris teks mana',
    'pun di halaman ini dan mengubah isinya, atau gunakan Stabilo, Pena, Catatan, dan Stempel.',
    '',
    'Seluruh pemrosesan dilakukan 100% pada perangkat Anda tanpa mengunggah file ke server',
    'eksternal, sehingga keamanan dokumen kontrak, faktur, dan laporan internal tetap terjaga.',
  ];

  para1.forEach((line, idx) => {
    p1.drawText(line, {
      x: 52,
      y: height - 226 - idx * 18,
      size: 10.5,
      font: sans,
      color: rgb(0.2, 0.25, 0.33),
    });
  });

  // Table header
  p1.drawText('2. Rincian Ruang Lingkup & Estimasi Biaya', {
    x: 52,
    y: height - 364,
    size: 13,
    font: sansBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  const tableTop = height - 388;
  p1.drawRectangle({
    x: 52,
    y: tableTop - 26,
    width: width - 104,
    height: 26,
    color: rgb(0.95, 0.96, 0.98),
    borderColor: rgb(0.85, 0.88, 0.92),
    borderWidth: 0.75,
  });

  p1.drawText('Komponen Pekerjaan', {
    x: 64,
    y: tableTop - 17,
    size: 9.5,
    font: sansBold,
    color: rgb(0.15, 0.2, 0.28),
  });
  p1.drawText('Durasi', {
    x: 345,
    y: tableTop - 17,
    size: 9.5,
    font: sansBold,
    color: rgb(0.15, 0.2, 0.28),
  });
  p1.drawText('Biaya (IDR)', {
    x: 440,
    y: tableTop - 17,
    size: 9.5,
    font: sansBold,
    color: rgb(0.15, 0.2, 0.28),
  });

  const rows = [
    ['Audit & Pemetaan Arsip Digital', '2 Minggu', 'Rp 14.500.000'],
    ['Integrasi Alur Persetujuan & Tanda Tangan', '3 Minggu', 'Rp 28.000.000'],
    ['Optimasi Kompresi & Penyimpanan Lokal', '2 Minggu', 'Rp 16.500.000'],
    ['Pelatihan Tim Operasional & Dokumentasi', '1 Minggu', 'Rp 8.500.000'],
  ];

  rows.forEach((row, idx) => {
    const rowY = tableTop - 26 - (idx + 1) * 30;
    p1.drawRectangle({
      x: 52,
      y: rowY,
      width: width - 104,
      height: 30,
      borderColor: rgb(0.89, 0.91, 0.94),
      borderWidth: 0.5,
    });
    p1.drawText(row[0], {
      x: 64,
      y: rowY + 11,
      size: 10,
      font: sans,
      color: rgb(0.15, 0.2, 0.28),
    });
    p1.drawText(row[1], {
      x: 345,
      y: rowY + 11,
      size: 10,
      font: sans,
      color: rgb(0.32, 0.38, 0.48),
    });
    p1.drawText(row[2], {
      x: 440,
      y: rowY + 11,
      size: 10,
      font: mono,
      color: rgb(0.06, 0.09, 0.16),
    });
  });

  // Total row
  const totalY = tableTop - 26 - (rows.length + 1) * 30;
  p1.drawRectangle({
    x: 52,
    y: totalY,
    width: width - 104,
    height: 32,
    color: rgb(0.94, 0.97, 1),
    borderColor: rgb(0.75, 0.85, 0.98),
    borderWidth: 0.75,
  });
  p1.drawText('Total Estimasi Investasi (Belum termasuk PPN 11%)', {
    x: 64,
    y: totalY + 11,
    size: 10,
    font: sansBold,
    color: rgb(0.09, 0.23, 0.54),
  });
  p1.drawText('Rp 67.500.000', {
    x: 440,
    y: totalY + 11,
    size: 10.5,
    font: sansBold,
    color: rgb(0.09, 0.23, 0.54),
  });

  // Notes box
  p1.drawText('3. Catatan Revisi & Peninjauan', {
    x: 52,
    y: totalY - 46,
    size: 13,
    font: sansBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  p1.drawRectangle({
    x: 52,
    y: totalY - 144,
    width: width - 104,
    height: 84,
    color: rgb(0.98, 0.99, 1),
    borderColor: rgb(0.84, 0.87, 0.91),
    borderWidth: 0.75,
  });
  p1.drawText('Area catatan peninjau — coba tambahkan teks, sorotan stabilo, atau catatan tempel di sini.', {
    x: 66,
    y: totalY - 82,
    size: 9.5,
    font: sans,
    color: rgb(0.42, 0.48, 0.58),
  });

  // Embed a crisp raster illustration badge on Page 1 so users can immediately test image edit/move/resize/replace/delete
  try {
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 240;
    badgeCanvas.height = 150;
    const bctx = badgeCanvas.getContext('2d');
    if (bctx) {
      bctx.fillStyle = '#EFF6FF';
      bctx.fillRect(0, 0, 240, 150);
      bctx.strokeStyle = '#1D4ED8';
      bctx.lineWidth = 4;
      bctx.strokeRect(4, 4, 232, 142);

      // Decorative chart bars
      bctx.fillStyle = '#93C5FD';
      bctx.fillRect(28, 78, 28, 46);
      bctx.fillStyle = '#3B82F6';
      bctx.fillRect(68, 56, 28, 68);
      bctx.fillStyle = '#1D4ED8';
      bctx.fillRect(108, 34, 28, 90);

      bctx.fillStyle = '#0F172A';
      bctx.font = 'bold 16px sans-serif';
      bctx.fillText('KREATIF PDF', 146, 62);
      bctx.fillStyle = '#1D4ED8';
      bctx.font = '600 12px sans-serif';
      bctx.fillText('Ilustrasi Contoh', 146, 84);
      bctx.fillStyle = '#475569';
      bctx.font = '11px sans-serif';
      bctx.fillText('Klik untuk edit', 146, 104);

      const { bytes: pngBytes } = dataUrlToBytes(badgeCanvas.toDataURL('image/png'));
      const embeddedBadge = await doc.embedPng(pngBytes);
      p1.drawImage(embeddedBadge, {
        x: 382,
        y: height - 156,
        width: 158,
        height: 98,
      });
    }
  } catch {
    // Skip embedded sample graphic if canvas is unavailable
  }

  p1.drawText('Halaman 1 dari 2  ·  Dokumen Contoh Kreatif PDF', {
    x: 52,
    y: 34,
    size: 8.5,
    font: sans,
    color: rgb(0.52, 0.58, 0.67),
  });

  // Page 2: Approval & Signature Page
  const p2 = doc.addPage([595.28, 841.89]);
  p2.drawRectangle({
    x: 0,
    y: height - 10,
    width,
    height: 10,
    color: rgb(0.11, 0.31, 0.85),
  });

  p2.drawText('4. Jadwal Pelaksanaan & Lembar Persetujuan', {
    x: 52,
    y: height - 66,
    size: 15,
    font: sansBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  const milestones = [
    'Minggu 1 - 2 : Inisiasi proyek, wawancara pengguna, dan audit struktur dokumen.',
    'Minggu 3 - 5 : Implementasi editor PDF, anotasi digital, dan modul tanda tangan.',
    'Minggu 6 - 7 : Pengujian kompresi dokumen, keamanan lokal, dan uji beban.',
    'Minggu 8     : Serah terima aplikasi statis siap deploy ke server lokal / GitHub Pages.',
  ];
  milestones.forEach((m, idx) => {
    p2.drawText(m, {
      x: 52,
      y: height - 104 - idx * 22,
      size: 10.5,
      font: sans,
      color: rgb(0.2, 0.25, 0.33),
    });
  });

  // Signature area
  p2.drawText('Lembar Pengesahan Pihak Terkait', {
    x: 52,
    y: height - 245,
    size: 13,
    font: sansBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  p2.drawText(
    'Gunakan alat "Tanda Tangan" atau "Stempel" pada bilah alat untuk membubuhkan pengesahan di kotak bawah.',
    {
      x: 52,
      y: height - 266,
      size: 9.5,
      font: sans,
      color: rgb(0.39, 0.45, 0.55),
    }
  );

  // Two signature boxes
  const sigY = height - 418;
  p2.drawRectangle({
    x: 52,
    y: sigY,
    width: 225,
    height: 126,
    borderColor: rgb(0.8, 0.84, 0.89),
    borderWidth: 1,
  });
  p2.drawText('Pihak Pertama (Penyedia)', {
    x: 66,
    y: sigY + 106,
    size: 9.5,
    font: sansBold,
    color: rgb(0.2, 0.25, 0.33),
  });
  p2.drawLine({
    start: { x: 66, y: sigY + 28 },
    end: { x: 260, y: sigY + 28 },
    thickness: 0.75,
    color: rgb(0.75, 0.79, 0.85),
  });
  p2.drawText('Nama & Jabatan', {
    x: 66,
    y: sigY + 13,
    size: 8.5,
    font: sans,
    color: rgb(0.48, 0.54, 0.63),
  });

  p2.drawRectangle({
    x: 318,
    y: sigY,
    width: 225,
    height: 126,
    borderColor: rgb(0.8, 0.84, 0.89),
    borderWidth: 1,
  });
  p2.drawText('Pihak Kedua (Klien / Penyetuju)', {
    x: 332,
    y: sigY + 106,
    size: 9.5,
    font: sansBold,
    color: rgb(0.2, 0.25, 0.33),
  });
  p2.drawLine({
    start: { x: 332, y: sigY + 28 },
    end: { x: 526, y: sigY + 28 },
    thickness: 0.75,
    color: rgb(0.75, 0.79, 0.85),
  });
  p2.drawText('Nama & Jabatan', {
    x: 332,
    y: sigY + 13,
    size: 8.5,
    font: sans,
    color: rgb(0.48, 0.54, 0.63),
  });

  p2.drawText('Halaman 2 dari 2  ·  Dokumen Contoh Kreatif PDF', {
    x: 52,
    y: 34,
    size: 8.5,
    font: sans,
    color: rgb(0.52, 0.58, 0.67),
  });

  const bytes = await doc.save();
  return { bytes, fileName: 'Proposal-Proyek-Contoh.pdf' };
}

/**
 * Loads a PDF Uint8Array with pdf.js and extracts metadata for each page.
 */
export async function loadPdfDocument(bytes: Uint8Array): Promise<{
  pdfDoc: PdfJsDocument;
  pages: PageState[];
}> {
  // Pass a copy because pdf.js may transfer/detach the underlying ArrayBuffer to the worker
  // fontExtraProperties preserves real PDF font names/weights in page.commonObjs for faithful text editing
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    fontExtraProperties: true,
  });
  const pdfDoc = await loadingTask.promise;

  const pages: PageState[] = [];
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    pages.push({
      id: createId('page'),
      sourcePageIndex: i - 1,
      width: viewport.width,
      height: viewport.height,
      baseWidth: viewport.width,
      baseHeight: viewport.height,
      extraRotation: 0,
    });
  }

  return { pdfDoc, pages };
}

interface PdfJsFontLike {
  name?: string;
  loadedName?: string;
  bold?: boolean;
  black?: boolean;
  italic?: boolean;
  isType3Font?: boolean;
  missingFile?: boolean;
  disableFontFace?: boolean;
  composite?: boolean;
  fallbackName?: string;
  toFontChar?: Array<number | undefined>;
}

/**
 * Checks whether a pdf.js @font-face (e.g. "g_d0_f1") is currently loaded in document.fonts.
 */
export function isLoadedDocumentFont(fontName?: string): boolean {
  if (!fontName || typeof document === 'undefined' || !document.fonts) return false;
  const target = fontName.replace(/^["']|["']$/g, '');
  for (const face of document.fonts) {
    const fam = face.family.replace(/^["']|["']$/g, '');
    if (fam === target && face.status === 'loaded') {
      return true;
    }
  }
  return false;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function medianChannel(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Synchronously samples the actual rendered PDF page canvas around and inside a text span
 * to recover the exact original text color, exact background cover color (white, tinted badge,
 * colored table cell, etc.), and a visual bold fallback when PDF font metadata is obfuscated.
 */
export function sampleNativeTextAppearance(
  pageCanvas: HTMLCanvasElement | null,
  rect: { x: number; y: number; width: number; height: number },
  pageWidthPt: number,
  pageHeightPt: number
): { textColor: string; backgroundColor: string; visualBold: boolean } {
  const fallback = { textColor: '#0F172A', backgroundColor: '#FFFFFF', visualBold: false };
  if (!pageCanvas || pageCanvas.width <= 0 || pageCanvas.height <= 0) return fallback;

  const ctx = pageCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return fallback;

  const scaleX = pageCanvas.width / Math.max(1, pageWidthPt);
  const scaleY = pageCanvas.height / Math.max(1, pageHeightPt);
  const padPx = Math.max(2, Math.round(2.5 * Math.min(scaleX, scaleY)));

  const rx = Math.max(0, Math.floor(rect.x * scaleX));
  const ry = Math.max(0, Math.floor(rect.y * scaleY));
  const rw = Math.max(2, Math.min(pageCanvas.width - rx, Math.ceil(rect.width * scaleX)));
  const rh = Math.max(2, Math.min(pageCanvas.height - ry, Math.ceil(rect.height * scaleY)));

  const sx = Math.max(0, rx - padPx);
  const sy = Math.max(0, ry - padPx);
  const sw = Math.min(pageCanvas.width - sx, rw + padPx * 2);
  const sh = Math.min(pageCanvas.height - sy, rh + padPx * 2);
  if (sw < 2 || sh < 2) return fallback;

  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(sx, sy, sw, sh);
  } catch {
    return fallback;
  }

  const data = imgData.data;

  // 1. Sample outer perimeter pixels to determine the exact background color behind this text
  const bgR: number[] = [];
  const bgG: number[] = [];
  const bgB: number[] = [];
  const sampleEdgePixel = (px: number, py: number) => {
    const idx = (py * sw + px) * 4;
    if (data[idx + 3] < 200) return;
    bgR.push(data[idx]);
    bgG.push(data[idx + 1]);
    bgB.push(data[idx + 2]);
  };

  for (let x = 0; x < sw; x++) {
    sampleEdgePixel(x, 0);
    sampleEdgePixel(x, sh - 1);
  }
  for (let y = 1; y < sh - 1; y++) {
    sampleEdgePixel(0, y);
    sampleEdgePixel(sw - 1, y);
  }

  const medBgR = bgR.length > 0 ? medianChannel(bgR) : 255;
  const medBgG = bgG.length > 0 ? medianChannel(bgG) : 255;
  const medBgB = bgB.length > 0 ? medianChannel(bgB) : 255;
  const backgroundColor = rgbToHex(medBgR, medBgG, medBgB);

  // 2. Inspect interior pixels to recover exact ink color (top contrasting cluster avoids anti-aliasing)
  const innerStartX = rx - sx;
  const innerEndX = Math.min(sw, innerStartX + rw);
  const innerStartY = ry - sy;
  const innerEndY = Math.min(sh, innerStartY + rh);

  const candidates: Array<{ r: number; g: number; b: number; dist: number; x: number; y: number }> = [];
  const rowRuns: number[] = [];

  for (let y = innerStartY; y < innerEndY; y++) {
    let currentRun = 0;
    for (let x = innerStartX; x < innerEndX; x++) {
      const idx = (y * sw + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const dist = Math.hypot(r - medBgR, g - medBgG, b - medBgB);
      if (dist > 34) {
        candidates.push({ r, g, b, dist, x, y });
        currentRun++;
      } else if (currentRun > 0) {
        rowRuns.push(currentRun);
        currentRun = 0;
      }
    }
    if (currentRun > 0) {
      rowRuns.push(currentRun);
    }
  }

  if (candidates.length === 0) {
    return { textColor: '#0F172A', backgroundColor, visualBold: false };
  }

  // Sort by contrast distance descending and take the crispest 35% core glyph pixels
  candidates.sort((a, b) => b.dist - a.dist);
  const coreCount = Math.max(4, Math.floor(candidates.length * 0.35));
  const core = candidates.slice(0, coreCount);
  const textColor = rgbToHex(
    medianChannel(core.map((p) => p.r)),
    medianChannel(core.map((p) => p.g)),
    medianChannel(core.map((p) => p.b))
  );

  // 3. Visual stroke-width heuristic for obfuscated fonts without Bold/Regular metadata
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of candidates) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const inkHeight = Math.max(6, maxY - minY + 1);
  // Ignore tiny 1px speckles and wide horizontal bars (like underlines)
  const stemRuns = rowRuns.filter((run) => run >= 1.5 && run <= inkHeight * 0.45);
  const medianStem = stemRuns.length > 0 ? medianChannel(stemRuns) : 0;
  const visualBold = medianStem / inkHeight >= 0.142;

  return { textColor, backgroundColor, visualBold };
}

function cleanPdfFontName(rawName: string): {
  displayLabel: string;
  baseFamily: string;
  bold: boolean;
  italic: boolean;
  weightKnown: boolean;
} {
  // Strip 6-letter PDF subset tag e.g. "ABCDEF+Poppins-Bold" -> "Poppins-Bold"
  const stripped = rawName.replace(/^[A-Z]{6}\+/, '').trim();
  const normalized = stripped.replace(/[_]/g, ' ');

  const hasBoldToken =
    /bold|black|heavy|semibold|demibold|extrabold|ultrabold|demi|(?:-|,)bd\b|700|800|900|600/i.test(
      normalized
    );
  const hasRegularToken =
    /regular|normal|book|light|thin|roman|medium|400|300|200|100/i.test(normalized);
  const hasItalicToken = /italic|oblique|slant|ital|(?:-|,)it\b/i.test(normalized);

  // Clean base family name for CSS fallback & readable label
  const baseRaw = stripped
    .split(/[-,]/)[0]
    .replace(/(PS|MT|Std|Pro|LT|W3|W6|Regular|Bold|Italic|Oblique|Light|Medium|SemiBold|ExtraBold|Black|Heavy)$/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  const isCrypticCode =
    !baseRaw ||
    baseRaw.length <= 2 ||
    /^(g_d\d+_f\d+|f\d+|tt\d+|c\d+|cidfont|font\d+|t\d+)$/i.test(baseRaw);

  const baseFamily = isCrypticCode ? '' : baseRaw;

  const styleParts: string[] = [];
  if (hasBoldToken) styleParts.push('Bold');
  if (hasItalicToken) styleParts.push('Italic');
  const displayLabel = baseFamily
    ? styleParts.length > 0
      ? `${baseFamily} ${styleParts.join(' ')}`
      : baseFamily
    : '';

  return {
    displayLabel,
    baseFamily,
    bold: hasBoldToken,
    italic: hasItalicToken,
    weightKnown: hasBoldToken || hasRegularToken,
  };
}

function matchClosestFontKey(
  rawFontName: string,
  styleFamily?: string,
  fallbackName?: string
): FontFamilyKey {
  const hay = `${rawFontName} ${styleFamily || ''} ${fallbackName || ''}`.toLowerCase();

  if (/montserrat/.test(hay)) return 'montserrat';
  if (/poppins|nunito|quicksand|fredoka|rubik|varela|comfortaa|mulish|manrope/.test(hay)) {
    return 'poppins';
  }
  if (/jakarta/.test(hay)) return 'plus-jakarta';
  if (
    /dm\s*sans|inter|roboto|open\s*sans|lato|helvetica|arial|calibri|segoe|verdana|tahoma|noto\s*sans|source\s*sans|work\s*sans|liberation\s*sans|dejavu\s*sans/.test(
      hay
    )
  ) {
    return 'dm-sans';
  }
  if (/oswald|condensed|narrow|impact|bebas|anton/.test(hay)) return 'oswald';
  if (/playfair|didot|bodoni|cinzel|baskerville/.test(hay)) return 'playfair';
  if (/merriweather|georgia|cambria|garamond|palatino|charter/.test(hay)) return 'merriweather';
  if (/lora|times|crimson|noto\s*serif|pt\s*serif|\bserif\b/.test(hay) && !/sans-serif/.test(hay)) {
    return 'lora';
  }
  if (/caveat|comic|hand|marker|kalam|patrick|indie|shadows/.test(hay)) return 'caveat';
  if (/pacifico|script|brush|cursive|lobster|dancing|satisfy/.test(hay)) return 'pacifico';
  if (/jetbrains|fira\s*code|consolas|menlo|monaco|source\s*code|inconsolata/.test(hay)) {
    return 'jetbrains-mono';
  }
  if (/courier|mono|typewriter|andale/.test(hay)) return 'courier-prime';

  if (styleFamily === 'monospace' || fallbackName === 'monospace') return 'courier-prime';
  if (styleFamily === 'serif' || fallbackName === 'serif') return 'lora';
  if (styleFamily === 'cursive' || fallbackName === 'cursive') return 'caveat';
  return 'plus-jakarta';
}

function isUnicodeSafeEmbeddedFont(fontObj: PdfJsFontLike | null, sampleStr: string): boolean {
  if (!fontObj) return false;
  if (fontObj.isType3Font || fontObj.missingFile || fontObj.disableFontFace) return false;
  // Composite CID/Identity-H subset fonts often remap glyphs to PUA/custom indices in pdf.js
  if (fontObj.composite) return false;
  if (!fontObj.loadedName) return false;

  if (Array.isArray(fontObj.toFontChar) && fontObj.toFontChar.length > 0) {
    for (let i = 0; i < sampleStr.length; i++) {
      const code = sampleStr.charCodeAt(i);
      if (code <= 32 || code > 126) continue;
      const mapped = fontObj.toFontChar[code];
      if (mapped !== undefined && mapped !== code) {
        return false;
      }
    }
  }
  return true;
}

interface RawGlyphSpan {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  baselineY: number;
  fontSize: number;
  fontFamily: FontFamilyKey;
  bold: boolean;
  italic: boolean;
  weightKnown: boolean;
  nativeFontName?: string;
  nativeFontCssFallback?: string;
  nativeFontLabel?: string;
  hasLeadingSpace: boolean;
  hasTrailingSpace: boolean;
}

interface WordChunk {
  str: string;
  x: number;
  y: number;
  right: number;
  bottom: number;
  baselineY: number;
  fontSize: number;
  fontFamily: FontFamilyKey;
  bold: boolean;
  italic: boolean;
  weightKnown: boolean;
  nativeFontName?: string;
  nativeFontCssFallback?: string;
  nativeFontLabel?: string;
  charCount: number;
}

interface LineRun {
  str: string;
  words: WordChunk[];
  x: number;
  y: number;
  right: number;
  bottom: number;
  baselineY: number;
  fontSize: number;
  fontFamily: FontFamilyKey;
  bold: boolean;
  italic: boolean;
  weightKnown: boolean;
  nativeFontName?: string;
  nativeFontCssFallback?: string;
  nativeFontLabel?: string;
}

const ABBREV_WORDS = new Set([
  'no.',
  'dr.',
  'drs.',
  'dra.',
  'ir.',
  'prof.',
  'mr.',
  'mrs.',
  'ms.',
  'st.',
  'rp.',
  'h.',
  'hj.',
  's.t.',
  's.pd.',
  's.kom.',
  's.e.',
  's.h.',
  'm.t.',
  'm.pd.',
  'm.sc.',
  'ph.d.',
  'dll.',
  'dsb.',
  'dkk.',
  'hal.',
  'hlm.',
  'tgl.',
  'a.n.',
  'u.p.',
  'etc.',
  'e.g.',
  'i.e.',
  'vs.',
]);

function isSentenceEndingWord(rawWord: string): boolean {
  const cleaned = rawWord.trim().replace(/["')\]»”’]+$/, '');
  if (!cleaned) return false;
  if (!/[.!?]$/.test(cleaned)) return false;
  const lower = cleaned.toLowerCase();
  if (ABBREV_WORDS.has(lower)) return false;
  // Single number or letter list markers like "1.", "2.", "a."
  if (/^(\d+|[a-zA-Z])\.$/.test(cleaned)) return false;
  // Multi-dot acronyms like "S.T." or "A.S."
  if (/^([A-Za-z]\.){2,}$/.test(cleaned)) return false;
  return true;
}

function pickDominantStyle<
  T extends {
    fontSize: number;
    fontFamily: FontFamilyKey;
    bold: boolean;
    italic: boolean;
    weightKnown: boolean;
    nativeFontName?: string;
    nativeFontCssFallback?: string;
    nativeFontLabel?: string;
  }
>(items: T[], weights: number[]): T {
  let bestIdx = 0;
  let bestScore = -1;
  const buckets = new Map<string, { score: number; idx: number }>();

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const w = Math.max(1, weights[i] || 1);
    const key = `${it.fontFamily}|${it.bold ? 1 : 0}|${it.italic ? 1 : 0}|${it.nativeFontName || ''}|${Math.round(it.fontSize * 2)}`;
    const prev = buckets.get(key);
    const nextScore = (prev ? prev.score : 0) + w;
    const refIdx = prev ? prev.idx : i;
    buckets.set(key, { score: nextScore, idx: refIdx });
    if (nextScore > bestScore) {
      bestScore = nextScore;
      bestIdx = refIdx;
    }
  }
  return items[bestIdx];
}

const pageRawGlyphCache = new WeakMap<PdfJsDocument, Map<string, RawGlyphSpan[]>>();

async function getCachedRawGlyphs(
  pdfDoc: PdfJsDocument,
  sourcePageIndex: number,
  extraRotation: 0 | 90 | 180 | 270
): Promise<RawGlyphSpan[]> {
  let docMap = pageRawGlyphCache.get(pdfDoc);
  if (!docMap) {
    docMap = new Map();
    pageRawGlyphCache.set(pdfDoc, docMap);
  }
  const cacheKey = `${sourcePageIndex}_${extraRotation}`;
  const cached = docMap.get(cacheKey);
  if (cached) return cached;

  const page = await pdfDoc.getPage(sourcePageIndex + 1);
  const totalRotation = (page.rotate + extraRotation) % 360;
  const viewport = page.getViewport({ scale: 1, rotation: totalRotation });

  // Ensure pdf.js populates page.commonObjs with real font descriptors before reading text
  try {
    await page.getOperatorList();
  } catch {
    // Continue even if operator list fails
  }

  const textContent = await page.getTextContent();
  const styles = (textContent.styles || {}) as Record<
    string,
    { fontFamily?: string; ascent?: number; descent?: number; vertical?: boolean }
  >;

  const glyphs: RawGlyphSpan[] = [];

  for (const raw of textContent.items) {
    if (!('str' in raw)) continue;
    const rawStr = raw.str;
    if (!rawStr || !rawStr.trim()) continue;

    const tx = pdfjsLib.Util.transform(viewport.transform, raw.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12;
    const skewRatio = fontHeight > 0 ? Math.abs(tx[2]) / fontHeight : 0;

    const styleInfo = raw.fontName ? styles[raw.fontName] : undefined;
    const ascentRatio =
      styleInfo?.ascent && styleInfo.ascent > 0.65 && styleInfo.ascent < 1.05
        ? styleInfo.ascent
        : 0.84;
    const descentRatio =
      styleInfo?.descent && Math.abs(styleInfo.descent) > 0.1 && Math.abs(styleInfo.descent) < 0.35
        ? Math.abs(styleInfo.descent)
        : 0.21;

    const x = tx[4];
    const baselineY = tx[5];
    const y = baselineY - fontHeight * ascentRatio;
    const totalWidth = Math.max(raw.width * viewport.scale, fontHeight * 0.22);
    const height = Math.max(fontHeight * (ascentRatio + descentRatio), 9);

    let fontObj: PdfJsFontLike | null = null;
    if (raw.fontName) {
      try {
        if (page.commonObjs.has(raw.fontName)) {
          fontObj = page.commonObjs.get(raw.fontName) as PdfJsFontLike;
        } else if (page.objs.has(raw.fontName)) {
          fontObj = page.objs.get(raw.fontName) as PdfJsFontLike;
        }
      } catch {
        fontObj = null;
      }
    }

    const parsedName = cleanPdfFontName(fontObj?.name || '');
    const bold = Boolean(fontObj?.bold || fontObj?.black || parsedName.bold);
    const italic = Boolean(fontObj?.italic || parsedName.italic || skewRatio > 0.08);
    const weightKnown = Boolean(
      parsedName.weightKnown ||
        typeof fontObj?.bold === 'boolean' ||
        typeof fontObj?.black === 'boolean'
    );
    const fontFamily = matchClosestFontKey(
      fontObj?.name || '',
      styleInfo?.fontFamily,
      fontObj?.fallbackName
    );
    const safeNativeFont = isUnicodeSafeEmbeddedFont(fontObj, rawStr)
      ? fontObj?.loadedName
      : undefined;
    const clampedFontSize = Math.max(7, Math.min(72, Math.round(fontHeight * 10) / 10));

    // If a single PDF text item contains multiple words separated by spaces, split proportionally
    // so "Per Kata" mode can select individual words cleanly even on whole-line PDFs.
    const totalChars = Math.max(1, rawStr.length);
    const tokenRegex = /\S+/g;
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(rawStr)) !== null) {
      const token = match[0];
      const startIdx = match.index;
      const endIdx = startIdx + token.length;
      const subX = x + (startIdx / totalChars) * totalWidth;
      const subW = Math.max((token.length / totalChars) * totalWidth, fontHeight * 0.2);

      glyphs.push({
        str: token,
        x: subX,
        y,
        width: subW,
        height,
        baselineY,
        fontSize: clampedFontSize,
        fontFamily,
        bold,
        italic,
        weightKnown,
        nativeFontName: safeNativeFont,
        nativeFontCssFallback: parsedName.baseFamily || undefined,
        nativeFontLabel: parsedName.displayLabel || undefined,
        hasLeadingSpace: startIdx > 0,
        hasTrailingSpace: endIdx < rawStr.length,
      });
    }
  }

  docMap.set(cacheKey, glyphs);
  return glyphs;
}

function buildLineRunsFromGlyphs(glyphs: RawGlyphSpan[]): LineRun[] {
  if (glyphs.length === 0) return [];

  // 1. Cluster glyphs onto visual lines by baselineY
  const rawLines: Array<{ avgBaselineY: number; avgFontSize: number; items: RawGlyphSpan[] }> = [];
  for (const g of glyphs) {
    let placed = false;
    for (let i = rawLines.length - 1; i >= Math.max(0, rawLines.length - 12); i--) {
      const line = rawLines[i];
      const tol = Math.max(3.5, Math.min(line.avgFontSize, g.fontSize) * 0.42);
      if (Math.abs(line.avgBaselineY - g.baselineY) <= tol) {
        const n = line.items.length;
        line.avgBaselineY = (line.avgBaselineY * n + g.baselineY) / (n + 1);
        line.avgFontSize = (line.avgFontSize * n + g.fontSize) / (n + 1);
        line.items.push(g);
        placed = true;
        break;
      }
    }
    if (!placed) {
      rawLines.push({ avgBaselineY: g.baselineY, avgFontSize: g.fontSize, items: [g] });
    }
  }

  const lineRuns: LineRun[] = [];

  for (const rawLine of rawLines) {
    const sorted = [...rawLine.items].sort((a, b) => a.x - b.x);
    if (sorted.length === 0) continue;

    // 2. Split wide horizontal column gaps into independent LineRuns
    const runGroups: RawGlyphSpan[][] = [[sorted[0]]];
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const gap = curr.x - (prev.x + prev.width);
      const colThreshold = Math.max(24, Math.min(prev.fontSize, curr.fontSize) * 2.4);
      if (gap > colThreshold) {
        runGroups.push([curr]);
      } else {
        runGroups[runGroups.length - 1].push(curr);
      }
    }

    // 3. Within each LineRun, merge per-letter/kerning glyphs into whole WordChunks
    for (const runGlyphs of runGroups) {
      const wordGroups: RawGlyphSpan[][] = [[runGlyphs[0]]];
      for (let i = 1; i < runGlyphs.length; i++) {
        const prev = runGlyphs[i - 1];
        const curr = runGlyphs[i];
        const gap = curr.x - (prev.x + prev.width);
        const spaceThreshold = Math.max(1.8, Math.min(prev.fontSize, curr.fontSize) * 0.16);
        if (gap > spaceThreshold || prev.hasTrailingSpace || curr.hasLeadingSpace) {
          wordGroups.push([curr]);
        } else {
          wordGroups[wordGroups.length - 1].push(curr);
        }
      }

      const words: WordChunk[] = wordGroups.map((wg) => {
        const minX = Math.min(...wg.map((g) => g.x));
        const minY = Math.min(...wg.map((g) => g.y));
        const maxRight = Math.max(...wg.map((g) => g.x + g.width));
        const maxBottom = Math.max(...wg.map((g) => g.y + g.height));
        const avgBase = wg.reduce((s, g) => s + g.baselineY, 0) / wg.length;
        const dom = pickDominantStyle(
          wg,
          wg.map((g) => g.str.length)
        );
        const str = wg.map((g) => g.str).join('');
        return {
          str,
          x: minX,
          y: minY,
          right: maxRight,
          bottom: maxBottom,
          baselineY: avgBase,
          fontSize: dom.fontSize,
          fontFamily: dom.fontFamily,
          bold: dom.bold,
          italic: dom.italic,
          weightKnown: dom.weightKnown,
          nativeFontName: dom.nativeFontName,
          nativeFontCssFallback: dom.nativeFontCssFallback,
          nativeFontLabel: dom.nativeFontLabel,
          charCount: str.length,
        };
      });

      const minX = Math.min(...words.map((w) => w.x));
      const minY = Math.min(...words.map((w) => w.y));
      const maxRight = Math.max(...words.map((w) => w.right));
      const maxBottom = Math.max(...words.map((w) => w.bottom));
      const avgBase = words.reduce((s, w) => s + w.baselineY, 0) / words.length;
      const dom = pickDominantStyle(
        words,
        words.map((w) => w.charCount)
      );

      lineRuns.push({
        str: words.map((w) => w.str).join(' '),
        words,
        x: minX,
        y: minY,
        right: maxRight,
        bottom: maxBottom,
        baselineY: avgBase,
        fontSize: dom.fontSize,
        fontFamily: dom.fontFamily,
        bold: dom.bold,
        italic: dom.italic,
        weightKnown: dom.weightKnown,
        nativeFontName: dom.nativeFontName,
        nativeFontCssFallback: dom.nativeFontCssFallback,
        nativeFontLabel: dom.nativeFontLabel,
      });
    }
  }

  lineRuns.sort((a, b) => (Math.abs(a.y - b.y) > 4 ? a.y - b.y : a.x - b.x));
  return lineRuns;
}

function buildParagraphGroups(lines: LineRun[]): LineRun[][] {
  if (lines.length === 0) return [];
  const paragraphs: LineRun[][] = [];

  for (const line of lines) {
    let attached = false;
    // Check recent paragraphs (handles multi-column pages cleanly)
    for (let i = paragraphs.length - 1; i >= Math.max(0, paragraphs.length - 4); i--) {
      const para = paragraphs[i];
      const prev = para[para.length - 1];
      const maxFs = Math.max(prev.fontSize, line.fontSize);
      const fsDiffRatio = Math.abs(prev.fontSize - line.fontSize) / Math.max(1, maxFs);
      if (fsDiffRatio > 0.22) continue;

      const baselineGap = line.baselineY - prev.baselineY;
      const boxGap = line.y - prev.bottom;
      if (baselineGap <= maxFs * 0.5 || baselineGap > maxFs * 1.95) continue;
      if (boxGap > maxFs * 0.9) continue;

      // Require horizontal overlap and compatible left column alignment
      const paraLeftX = Math.min(...para.map((l) => l.x));
      const overlapW = Math.min(prev.right, line.right) - Math.max(prev.x, line.x);
      if (overlapW <= 0) continue;
      if (Math.abs(line.x - paraLeftX) > Math.max(48, maxFs * 3.5)) continue;

      // Keep short bold headings separate from regular body paragraphs below them
      if (para.length === 1 && prev.bold && !line.bold && prev.words.length <= 6) continue;

      para.push(line);
      attached = true;
      break;
    }

    if (!attached) {
      paragraphs.push([line]);
    }
  }

  return paragraphs;
}

function computeLineHeightRatio(lines: LineRun[], fontSize: number): number | undefined {
  if (lines.length < 2 || fontSize <= 0) return undefined;
  let sum = 0;
  let count = 0;
  for (let i = 1; i < lines.length; i++) {
    const gap = lines[i].baselineY - lines[i - 1].baselineY;
    if (gap > fontSize * 0.8 && gap < fontSize * 2.4) {
      sum += gap / fontSize;
      count++;
    }
  }
  if (count === 0) return undefined;
  return Math.max(1.12, Math.min(2.0, Math.round((sum / count) * 100) / 100));
}

function wordsToSpanItem(
  id: string,
  words: WordChunk[],
  textOverride?: string,
  lineHeight?: number
): TextSpanItem {
  const minX = Math.min(...words.map((w) => w.x));
  const minY = Math.min(...words.map((w) => w.y));
  const maxRight = Math.max(...words.map((w) => w.right));
  const maxBottom = Math.max(...words.map((w) => w.bottom));
  const dom = pickDominantStyle(
    words,
    words.map((w) => w.charCount)
  );
  return {
    id,
    str: textOverride ?? words.map((w) => w.str).join(' '),
    x: minX,
    y: minY,
    width: Math.max(maxRight - minX, dom.fontSize * 0.45),
    height: Math.max(maxBottom - minY, dom.fontSize * 1.05),
    fontSize: dom.fontSize,
    fontFamily: dom.fontFamily,
    bold: dom.bold,
    italic: dom.italic,
    weightKnown: dom.weightKnown,
    nativeFontName: dom.nativeFontName,
    nativeFontCssFallback: dom.nativeFontCssFallback,
    nativeFontLabel: dom.nativeFontLabel,
    lineHeight,
  };
}

/**
 * Extracts clickable native text items from a specific PDF page in top-left logical coordinates (pt),
 * automatically merging per-letter PDF glyphs into clean Words, Lines, Sentences, or Paragraphs.
 */
export async function extractPageTextSpans(
  pdfDoc: PdfJsDocument,
  sourcePageIndex: number,
  extraRotation: 0 | 90 | 180 | 270,
  granularity: TextEditGranularity = 'line'
): Promise<TextSpanItem[]> {
  const glyphs = await getCachedRawGlyphs(pdfDoc, sourcePageIndex, extraRotation);
  const lineRuns = buildLineRunsFromGlyphs(glyphs);
  const items: TextSpanItem[] = [];
  let idx = 0;

  if (granularity === 'word') {
    for (const line of lineRuns) {
      for (const word of line.words) {
        items.push(wordsToSpanItem(`txt_w_${sourcePageIndex}_${idx++}`, [word], word.str));
      }
    }
    return items;
  }

  if (granularity === 'line') {
    for (const line of lineRuns) {
      items.push(wordsToSpanItem(`txt_l_${sourcePageIndex}_${idx++}`, line.words, line.str));
    }
    return items;
  }

  const paragraphs = buildParagraphGroups(lineRuns);

  if (granularity === 'paragraph') {
    for (const paraLines of paragraphs) {
      const allWords = paraLines.flatMap((l) => l.words);
      const dom = pickDominantStyle(
        allWords,
        allWords.map((w) => w.charCount)
      );
      const lineHeight = computeLineHeightRatio(paraLines, dom.fontSize);
      const joinedText = paraLines.map((l) => l.str).join('\n');
      items.push(
        wordsToSpanItem(`txt_p_${sourcePageIndex}_${idx++}`, allWords, joinedText, lineHeight)
      );
    }
    return items;
  }

  // granularity === 'sentence':
  // Split lines at sentence endings (. ! ?) while merging full-width multi-line sentences
  // that don't share a line with another sentence (prevents whiteout overlap on mid-line breaks).
  for (const paraLines of paragraphs) {
    type LineSeg = {
      line: LineRun;
      words: WordChunk[];
      endsSentence: boolean;
      isFullLine: boolean;
    };

    const segsByLine: LineSeg[][] = paraLines.map((line) => {
      const segs: LineSeg[] = [];
      let current: WordChunk[] = [];
      for (const w of line.words) {
        current.push(w);
        if (isSentenceEndingWord(w.str)) {
          segs.push({ line, words: current, endsSentence: true, isFullLine: false });
          current = [];
        }
      }
      if (current.length > 0) {
        segs.push({ line, words: current, endsSentence: false, isFullLine: false });
      }
      if (segs.length === 1) {
        segs[0].isFullLine = true;
      }
      return segs;
    });

    let pendingLines: LineRun[] = [];
    let pendingWords: WordChunk[] = [];
    const flushPending = () => {
      if (pendingWords.length === 0) return;
      const dom = pickDominantStyle(
        pendingWords,
        pendingWords.map((w) => w.charCount)
      );
      const lh = computeLineHeightRatio(pendingLines, dom.fontSize);
      const text = pendingLines.map((l) => l.str).join('\n');
      items.push(wordsToSpanItem(`txt_s_${sourcePageIndex}_${idx++}`, pendingWords, text, lh));
      pendingLines = [];
      pendingWords = [];
    };

    for (const lineSegs of segsByLine) {
      if (lineSegs.length === 1 && lineSegs[0].isFullLine) {
        const seg = lineSegs[0];
        pendingLines.push(seg.line);
        pendingWords.push(...seg.words);
        if (seg.endsSentence) {
          flushPending();
        }
      } else {
        // Mid-line sentence break: flush any pending full-line run first, then emit clean non-overlapping segments
        flushPending();
        for (const seg of lineSegs) {
          items.push(
            wordsToSpanItem(
              `txt_s_${sourcePageIndex}_${idx++}`,
              seg.words,
              seg.words.map((w) => w.str).join(' ')
            )
          );
        }
      }
    }
    flushPending();
  }

  return items;
}

interface CachedSearchSpan {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  baselineY: number;
  fontSize: number;
}

const pageSearchTextCache = new WeakMap<PdfJsDocument, Map<string, CachedSearchSpan[]>>();

async function getCachedPageSearchSpans(
  pdfDoc: PdfJsDocument,
  sourcePageIndex: number,
  extraRotation: 0 | 90 | 180 | 270
): Promise<CachedSearchSpan[]> {
  let docMap = pageSearchTextCache.get(pdfDoc);
  if (!docMap) {
    docMap = new Map();
    pageSearchTextCache.set(pdfDoc, docMap);
  }
  const cacheKey = `${sourcePageIndex}_${extraRotation}`;
  const cached = docMap.get(cacheKey);
  if (cached) return cached;

  const page = await pdfDoc.getPage(sourcePageIndex + 1);
  const totalRotation = (page.rotate + extraRotation) % 360;
  const viewport = page.getViewport({ scale: 1, rotation: totalRotation });
  const textContent = await page.getTextContent();
  const styles = (textContent.styles || {}) as Record<
    string,
    { ascent?: number; descent?: number }
  >;

  const spans: CachedSearchSpan[] = [];
  for (const raw of textContent.items) {
    if (!('str' in raw) || !raw.str) continue;
    const tx = pdfjsLib.Util.transform(viewport.transform, raw.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12;
    const styleInfo = raw.fontName ? styles[raw.fontName] : undefined;
    const ascent =
      styleInfo?.ascent && styleInfo.ascent > 0.65 && styleInfo.ascent < 1.05
        ? styleInfo.ascent
        : 0.84;
    const descent =
      styleInfo?.descent && Math.abs(styleInfo.descent) > 0.1 && Math.abs(styleInfo.descent) < 0.35
        ? Math.abs(styleInfo.descent)
        : 0.21;

    spans.push({
      str: raw.str,
      x: tx[4],
      y: tx[5] - fontHeight * ascent,
      width: Math.max(raw.width * viewport.scale, fontHeight * 0.4),
      height: Math.max(fontHeight * (ascent + descent), 9),
      baselineY: tx[5],
      fontSize: fontHeight,
    });
  }

  docMap.set(cacheKey, spans);
  return spans;
}

/**
 * Searches text across all PDF pages (including multi-span lines and added/edited text annotations)
 * and returns precise bounding boxes in top-left PDF points for highlighting & auto-scrolling.
 */
export async function searchPdfDocument(
  pdfDoc: PdfJsDocument | null,
  pages: PageState[],
  annotations: Annotation[],
  rawQuery: string,
  options?: { caseSensitive?: boolean }
): Promise<SearchMatch[]> {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];

  const caseSensitive = Boolean(options?.caseSensitive);
  const needle = caseSensitive ? trimmed : trimmed.toLowerCase();
  const matches: SearchMatch[] = [];
  let matchCounter = 0;

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const page = pages[pIdx];
    const pageNumber = pIdx + 1;

    if (pdfDoc && page.sourcePageIndex !== null) {
      let spans: CachedSearchSpan[] = [];
      try {
        spans = await getCachedPageSearchSpans(pdfDoc, page.sourcePageIndex, page.extraRotation);
      } catch {
        spans = [];
      }

      // Group spans onto visual lines so queries spanning multiple PDF text chunks still match
      const lines: CachedSearchSpan[][] = [];
      for (const span of spans) {
        if (!span.str) continue;
        let placed = false;
        for (let i = lines.length - 1; i >= Math.max(0, lines.length - 8); i--) {
          const ref = lines[i][0];
          const tol = Math.max(4, Math.min(ref.fontSize, span.fontSize) * 0.45);
          if (Math.abs(ref.baselineY - span.baselineY) <= tol) {
            lines[i].push(span);
            placed = true;
            break;
          }
        }
        if (!placed) {
          lines.push([span]);
        }
      }

      for (const lineSpans of lines) {
        lineSpans.sort((a, b) => a.x - b.x);
        let lineText = '';
        const segments: Array<{ start: number; end: number; span: CachedSearchSpan }> = [];

        for (let i = 0; i < lineSpans.length; i++) {
          const sp = lineSpans[i];
          if (i > 0) {
            const prev = lineSpans[i - 1];
            const gap = sp.x - (prev.x + prev.width);
            const needsSpace =
              gap > sp.fontSize * 0.16 && !lineText.endsWith(' ') && !sp.str.startsWith(' ');
            if (needsSpace) {
              lineText += ' ';
            }
          }
          const start = lineText.length;
          lineText += sp.str;
          const end = lineText.length;
          segments.push({ start, end, span: sp });
        }

        const haystack = caseSensitive ? lineText : lineText.toLowerCase();
        let searchFrom = 0;
        while (searchFrom <= haystack.length - needle.length) {
          const foundIdx = haystack.indexOf(needle, searchFrom);
          if (foundIdx === -1) break;
          const foundEnd = foundIdx + needle.length;
          searchFrom = foundIdx + Math.max(1, needle.length);

          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;

          for (const seg of segments) {
            if (seg.end <= foundIdx || seg.start >= foundEnd) continue;
            const localStart = Math.max(0, foundIdx - seg.start);
            const localEnd = Math.min(seg.span.str.length, foundEnd - seg.start);
            const len = Math.max(1, seg.span.str.length);
            const sx = seg.span.x + seg.span.width * (localStart / len);
            const ex = seg.span.x + seg.span.width * (localEnd / len);
            minX = Math.min(minX, sx);
            maxX = Math.max(maxX, Math.max(ex, sx + 6));
            minY = Math.min(minY, seg.span.y);
            maxY = Math.max(maxY, seg.span.y + seg.span.height);
          }

          if (Number.isFinite(minX) && Number.isFinite(minY)) {
            matches.push({
              id: `sm_${page.id}_${matchCounter++}`,
              pageId: page.id,
              pageNumber,
              x: Math.max(0, minX - 1),
              y: Math.max(0, minY - 1),
              width: Math.max(8, maxX - minX + 2),
              height: Math.max(10, maxY - minY + 2),
              snippet: lineText.slice(
                Math.max(0, foundIdx - 16),
                Math.min(lineText.length, foundEnd + 16)
              ),
            });
          }
        }
      }
    }

    // Also search user-added or edited TextAnnotations on this page
    const pageTexts = annotations.filter(
      (a): a is Extract<Annotation, { type: 'text' }> => a.pageId === page.id && a.type === 'text'
    );
    for (const ann of pageTexts) {
      if (!ann.text) continue;
      const hay = caseSensitive ? ann.text : ann.text.toLowerCase();
      if (hay.includes(needle)) {
        matches.push({
          id: `sm_ann_${ann.id}_${matchCounter++}`,
          pageId: page.id,
          pageNumber,
          x: ann.x,
          y: ann.y,
          width: ann.width,
          height: ann.height,
          snippet: ann.text.slice(0, 48),
        });
      }
    }
  }

  return matches;
}

/**
 * Extracts clickable embedded images and their exact bounding boxes from a PDF page
 * by walking pdf.js operator lists (including Form XObjects and nested CTM transforms).
 */
export async function extractPageImages(
  pdfDoc: PdfJsDocument,
  sourcePageIndex: number,
  extraRotation: 0 | 90 | 180 | 270
): Promise<NativeImageItem[]> {
  const page = await pdfDoc.getPage(sourcePageIndex + 1);
  const totalRotation = (page.rotate + extraRotation) % 360;
  const viewport = page.getViewport({ scale: 1, rotation: totalRotation });
  const opList = await page.getOperatorList();
  const OPS = pdfjsLib.OPS;

  let ctm: number[] = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const rawImages: NativeImageItem[] = [];
  let idx = 0;

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];

    if (fn === OPS.save) {
      stack.push([...ctm]);
    } else if (fn === OPS.restore) {
      ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
      ctm = pdfjsLib.Util.transform(ctm, args as number[]);
    } else if (fn === OPS.paintFormXObjectBegin) {
      stack.push([...ctm]);
      if (Array.isArray(args) && Array.isArray(args[0]) && args[0].length >= 6) {
        ctm = pdfjsLib.Util.transform(ctm, args[0] as number[]);
      }
    } else if (fn === OPS.paintFormXObjectEnd) {
      ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    } else if (
      fn === OPS.paintImageXObject ||
      fn === OPS.paintInlineImageXObject ||
      fn === OPS.paintImageXObjectRepeat ||
      fn === OPS.paintImageMaskXObject ||
      fn === OPS.paintImageMaskXObjectRepeat
    ) {
      const full = pdfjsLib.Util.transform(viewport.transform, ctm);
      const corners = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ].map(([u, v]) => ({
        x: full[0] * u + full[2] * v + full[4],
        y: full[1] * u + full[3] * v + full[5],
      }));

      const minX = Math.max(0, Math.min(...corners.map((c) => c.x)));
      const maxX = Math.min(viewport.width, Math.max(...corners.map((c) => c.x)));
      const minY = Math.max(0, Math.min(...corners.map((c) => c.y)));
      const maxY = Math.min(viewport.height, Math.max(...corners.map((c) => c.y)));

      const width = maxX - minX;
      const height = maxY - minY;

      // Ignore tiny 1px spacer/clip artifacts
      if (width < 14 || height < 14) continue;

      const isFullPageBg =
        width > viewport.width * 0.92 && height > viewport.height * 0.92;

      const imgName =
        fn === OPS.paintImageXObject && Array.isArray(args) && typeof args[0] === 'string'
          ? args[0]
          : undefined;

      // Deduplicate near-identical overlapping rects (e.g. image + soft mask pair)
      const isDuplicate = rawImages.some(
        (existing) =>
          Math.abs(existing.x - minX) < 4 &&
          Math.abs(existing.y - minY) < 4 &&
          Math.abs(existing.width - width) < 4 &&
          Math.abs(existing.height - height) < 4
      );
      if (isDuplicate) continue;

      rawImages.push({
        id: `nimg_${sourcePageIndex}_${idx++}`,
        sourcePageIndex,
        imgName,
        x: minX,
        y: minY,
        width,
        height,
        isFullPageBg,
      });
    }
  }

  // Sort largest area first so smaller foreground images sit on top of larger background images
  rawImages.sort((a, b) => b.width * b.height - a.width * a.height);

  return rawImages;
}

/**
 * Synchronously crops a rectangular region from the rendered PDF page canvas at full backing resolution.
 * Guarantees 0ms latency so pointer-capture dragging and resizing never cancel or lag on desktop/mobile.
 */
export function cropCanvasRegionSync(
  pageCanvas: HTMLCanvasElement | null,
  rect: { x: number; y: number; width: number; height: number },
  pageWidthPt: number,
  pageHeightPt: number
): { dataUrl: string; aspectRatio: number } {
  const fallbackAspect = rect.width / Math.max(1, rect.height);
  if (!pageCanvas || pageCanvas.width <= 0 || pageCanvas.height <= 0) {
    return { dataUrl: '', aspectRatio: fallbackAspect };
  }

  const scaleX = pageCanvas.width / Math.max(1, pageWidthPt);
  const scaleY = pageCanvas.height / Math.max(1, pageHeightPt);
  const sx = Math.max(0, Math.round(rect.x * scaleX));
  const sy = Math.max(0, Math.round(rect.y * scaleY));
  const sw = Math.max(2, Math.min(pageCanvas.width - sx, Math.round(rect.width * scaleX)));
  const sh = Math.max(2, Math.min(pageCanvas.height - sy, Math.round(rect.height * scaleY)));

  const crop = document.createElement('canvas');
  crop.width = sw;
  crop.height = sh;
  const ctx = crop.getContext('2d');
  if (!ctx) return { dataUrl: '', aspectRatio: fallbackAspect };

  ctx.drawImage(pageCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return {
    dataUrl: crop.toDataURL('image/png'),
    aspectRatio: sw / Math.max(1, sh),
  };
}

/**
 * Verifies a dataUrl is a real non-empty PNG/JPEG image (never "data:,").
 */
function isValidImageDataUrl(url: string): boolean {
  return typeof url === 'string' && url.startsWith('data:image/') && url.length > 64;
}

/**
 * Extracts a crisp, guaranteed-visible PNG dataUrl for a native embedded PDF image.
 * Always renders/crops from the actual PDF visual output so clipping masks, rotations,
 * CMYK color spaces, and pdf.js v5 closed ImageBitmaps NEVER cause blank/missing images.
 */
export async function extractNativeImageDataUrl(
  pdfDoc: PdfJsDocument | null,
  nativeImage: NativeImageItem,
  pageCanvas: HTMLCanvasElement | null,
  pageWidthPt: number,
  pageHeightPt: number,
  extraRotation: 0 | 90 | 180 | 270 = 0
): Promise<{ dataUrl: string; aspectRatio: number }> {
  const fallbackAspect = nativeImage.width / Math.max(1, nativeImage.height);

  // 1. Prefer rendering the source page cleanly at crisp 2.2x offscreen resolution so even zoomed-out crops stay razor sharp
  if (pdfDoc && nativeImage.sourcePageIndex >= 0) {
    try {
      const page = await pdfDoc.getPage(nativeImage.sourcePageIndex + 1);
      const totalRotation = (page.rotate + extraRotation) % 360;
      const hiResScale = 2.2;
      const viewport = page.getViewport({ scale: hiResScale, rotation: totalRotation });

      const offscreen = document.createElement('canvas');
      offscreen.width = Math.max(2, Math.round(viewport.width));
      offscreen.height = Math.max(2, Math.round(viewport.height));
      const octx = offscreen.getContext('2d');
      if (octx) {
        octx.fillStyle = '#FFFFFF';
        octx.fillRect(0, 0, offscreen.width, offscreen.height);
        await page.render({ canvasContext: octx, viewport, canvas: offscreen }).promise;

        const cropped = cropCanvasRegionSync(
          offscreen,
          nativeImage,
          pageWidthPt,
          pageHeightPt
        );
        if (isValidImageDataUrl(cropped.dataUrl)) {
          return cropped;
        }
      }
    } catch {
      // Fall back to visible page canvas crop below
    }
  }

  // 2. Fallback: synchronous crop from the already-rendered visible page canvas
  const syncCrop = cropCanvasRegionSync(pageCanvas, nativeImage, pageWidthPt, pageHeightPt);
  if (isValidImageDataUrl(syncCrop.dataUrl)) {
    return syncCrop;
  }

  return { dataUrl: '', aspectRatio: fallbackAspect };
}

const activeCanvasRenderTasks = new WeakMap<HTMLCanvasElement, { cancel: () => void }>();

/**
 * Renders a PDF page (or blank page) to a given HTMLCanvasElement at crisp HiDPI resolution.
 */
export async function renderPageToCanvas(
  pdfDoc: PdfJsDocument | null,
  pageState: PageState,
  canvas: HTMLCanvasElement,
  scale: number
): Promise<void> {
  const existingTask = activeCanvasRenderTasks.get(canvas);
  if (existingTask) {
    try {
      existingTask.cancel();
    } catch {
      // Ignore already settled task
    }
    activeCanvasRenderTasks.delete(canvas);
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const cssWidth = Math.round(pageState.width * scale);
  const cssHeight = Math.round(pageState.height * scale);

  canvas.width = Math.max(1, Math.round(cssWidth * dpr));
  canvas.height = Math.max(1, Math.round(cssHeight * dpr));
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (pageState.sourcePageIndex === null || !pdfDoc) {
    return;
  }

  const page = await pdfDoc.getPage(pageState.sourcePageIndex + 1);
  const totalRotation = (page.rotate + pageState.extraRotation) % 360;
  const viewport = page.getViewport({ scale: scale * dpr, rotation: totalRotation });

  const renderTask = page.render({
    canvasContext: ctx,
    viewport,
    canvas,
  });

  activeCanvasRenderTasks.set(canvas, renderTask);
  try {
    await renderTask.promise;
  } finally {
    if (activeCanvasRenderTasks.get(canvas) === renderTask) {
      activeCanvasRenderTasks.delete(canvas);
    }
  }
}

function selectStandardFont(family: FontFamilyKey, bold?: boolean, italic?: boolean): StandardFonts {
  if (family === 'lora' || family === 'playfair' || family === 'merriweather') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family === 'jetbrains-mono' || family === 'courier-prime') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

function wrapTextLines(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (t: string, size: number) => number },
  fontSize: number
): string[] {
  const safe = toWinAnsiSafe(text);
  const paragraphs = safe.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (maxWidth > 20 && font.widthOfTextAtSize(candidate, fontSize) > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; isPng: boolean } {
  const [header, base64] = dataUrl.split(',');
  const isPng = header.toLowerCase().includes('image/png');
  const bin = atob(base64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    arr[i] = bin.charCodeAt(i);
  }
  return { bytes: arr, isPng };
}

/**
 * Compiles the full edited PDF (page ordering, rotation, blank pages, and all annotations)
 * into a standards-compliant PDF Uint8Array using pdf-lib.
 */
export async function exportAnnotatedPdf(
  originalBytes: Uint8Array,
  pages: PageState[],
  annotations: Annotation[],
  options?: { stripMetadata?: boolean }
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(originalBytes, { ignoreEncryption: true });
  const srcPageCount = srcDoc.getPageCount();

  const isOriginalPageOrder =
    pages.length === srcPageCount &&
    pages.every((p, idx) => p.sourcePageIndex === idx && p.extraRotation === 0);

  // Fast path: untouched document with no annotations and no metadata stripping
  if (isOriginalPageOrder && annotations.length === 0 && !options?.stripMetadata) {
    return originalBytes;
  }

  // Check whether any page requires upright coordinate normalization
  const pageNeedsNorm = pages.map((pageState) => {
    if (pageState.sourcePageIndex === null) return false;
    const srcPage = srcDoc.getPage(pageState.sourcePageIndex);
    const origRot = ((srcPage.getRotation().angle % 360) + 360) % 360;
    const totalRot = (origRot + pageState.extraRotation) % 360;
    const cropBox = srcPage.getCropBox();
    const mediaBox = srcPage.getMediaBox();
    const box = cropBox || mediaBox;
    return totalRot !== 0 || Math.abs(box.x) > 0.5 || Math.abs(box.y) > 0.5;
  });

  // In-place fast path: preserves 100% of shared PDF objects/fonts without duplicating resources
  const canEditInPlace =
    isOriginalPageOrder &&
    pages.every((pageState, idx) => {
      if (!pageNeedsNorm[idx]) return true;
      return !annotations.some((a) => a.pageId === pageState.id);
    });

  const outDoc = canEditInPlace ? srcDoc : await PDFDocument.create();

  if (options?.stripMetadata) {
    outDoc.setTitle('');
    outDoc.setAuthor('');
    outDoc.setSubject('');
    outDoc.setKeywords([]);
    outDoc.setProducer('Kreatif PDF');
    outDoc.setCreator('');
  } else if (!canEditInPlace) {
    const title = srcDoc.getTitle();
    const author = srcDoc.getAuthor();
    if (title) outDoc.setTitle(title);
    if (author) outDoc.setAuthor(author);
    outDoc.setProducer('Kreatif PDF');
  }

  // Font cache
  const fontCache = new Map<StandardFonts, Awaited<ReturnType<PDFDocument['embedFont']>>>();
  const getFont = async (key: StandardFonts) => {
    const cached = fontCache.get(key);
    if (cached) return cached;
    const embedded = await outDoc.embedFont(key);
    fontCache.set(key, embedded);
    return embedded;
  };

  // When building a new document, batch all un-normalized copyPages into ONE call so pdf-lib
  // shares a single PDFObjectCopier and NEVER duplicates shared fonts/images across pages.
  const batchedCopiedPages = new Map<number, ReturnType<PDFDocument['getPage']>>();
  if (!canEditInPlace) {
    const copySlotMap: Array<{ slotIdx: number; srcIdx: number }> = [];
    pages.forEach((pageState, slotIdx) => {
      if (pageState.sourcePageIndex !== null && !pageNeedsNorm[slotIdx]) {
        copySlotMap.push({ slotIdx, srcIdx: pageState.sourcePageIndex });
      }
    });
    if (copySlotMap.length > 0) {
      const copied = await outDoc.copyPages(
        srcDoc,
        copySlotMap.map((entry) => entry.srcIdx)
      );
      copySlotMap.forEach((entry, i) => {
        batchedCopiedPages.set(entry.slotIdx, copied[i]);
      });
    }
  }

  for (let slotIdx = 0; slotIdx < pages.length; slotIdx++) {
    const pageState = pages[slotIdx];
    let targetPage;

    if (canEditInPlace) {
      targetPage = outDoc.getPage(slotIdx);
    } else if (pageState.sourcePageIndex === null) {
      targetPage = outDoc.addPage([pageState.width, pageState.height]);
    } else if (!pageNeedsNorm[slotIdx]) {
      const copied = batchedCopiedPages.get(slotIdx)!;
      targetPage = outDoc.addPage(copied);
    } else {
      const srcPage = srcDoc.getPage(pageState.sourcePageIndex);
      const origRot = ((srcPage.getRotation().angle % 360) + 360) % 360;
      const totalRot = (origRot + pageState.extraRotation) % 360;
      const cropBox = srcPage.getCropBox();
      const mediaBox = srcPage.getMediaBox();
      const box = cropBox || mediaBox;

      // Normalize rotated or cropped pages cleanly into an upright coordinate space
      const embedded = await outDoc.embedPage(srcPage, {
        left: box.x,
        bottom: box.y,
        right: box.x + box.width,
        top: box.y + box.height,
      });

      const visW = totalRot === 90 || totalRot === 270 ? box.height : box.width;
      const visH = totalRot === 90 || totalRot === 270 ? box.width : box.height;
      targetPage = outDoc.addPage([visW, visH]);

      if (totalRot === 0) {
        targetPage.drawPage(embedded, { x: 0, y: 0, width: box.width, height: box.height });
      } else if (totalRot === 90) {
        targetPage.drawPage(embedded, {
          x: 0,
          y: visH,
          width: box.width,
          height: box.height,
          rotate: degrees(-90),
        });
      } else if (totalRot === 180) {
        targetPage.drawPage(embedded, {
          x: visW,
          y: visH,
          width: box.width,
          height: box.height,
          rotate: degrees(180),
        });
      } else if (totalRot === 270) {
        targetPage.drawPage(embedded, {
          x: visW,
          y: 0,
          width: box.width,
          height: box.height,
          rotate: degrees(90),
        });
      }
    }

    const pageH = targetPage.getHeight();
    const pageAnnotations = annotations.filter((a) => a.pageId === pageState.id);

    for (const ann of pageAnnotations) {
      const col = hexToRgbTuple(ann.color);
      const pdfColor = rgb(col.r, col.g, col.b);

      if (ann.type === 'whiteout') {
        const fill = hexToRgbTuple(ann.fillColor || '#FFFFFF');
        targetPage.drawRectangle({
          x: ann.x,
          y: pageH - ann.y - ann.height,
          width: ann.width,
          height: ann.height,
          color: rgb(fill.r, fill.g, fill.b),
          opacity: ann.opacity,
        });
      } else if (ann.type === 'highlight') {
        targetPage.drawRectangle({
          x: ann.x,
          y: pageH - ann.y - ann.height,
          width: ann.width,
          height: ann.height,
          color: pdfColor,
          opacity: Math.min(ann.opacity, 0.42),
        });
      } else if (ann.type === 'rect') {
        const hasFill = ann.fillColor && ann.fillColor !== 'transparent';
        const fillRgb = hasFill ? hexToRgbTuple(ann.fillColor!) : null;
        targetPage.drawRectangle({
          x: ann.x,
          y: pageH - ann.y - ann.height,
          width: ann.width,
          height: ann.height,
          borderColor: pdfColor,
          borderWidth: ann.strokeWidth,
          borderOpacity: ann.opacity,
          color: fillRgb ? rgb(fillRgb.r, fillRgb.g, fillRgb.b) : undefined,
          opacity: fillRgb ? ann.opacity * 0.35 : undefined,
        });
      } else if (ann.type === 'ellipse') {
        const hasFill = ann.fillColor && ann.fillColor !== 'transparent';
        const fillRgb = hasFill ? hexToRgbTuple(ann.fillColor!) : null;
        targetPage.drawEllipse({
          x: ann.x + ann.width / 2,
          y: pageH - (ann.y + ann.height / 2),
          xScale: Math.max(1, ann.width / 2),
          yScale: Math.max(1, ann.height / 2),
          borderColor: pdfColor,
          borderWidth: ann.strokeWidth,
          borderOpacity: ann.opacity,
          color: fillRgb ? rgb(fillRgb.r, fillRgb.g, fillRgb.b) : undefined,
          opacity: fillRgb ? ann.opacity * 0.35 : undefined,
        });
      } else if (ann.type === 'line' || ann.type === 'arrow') {
        const sx = ann.start.x;
        const sy = pageH - ann.start.y;
        const ex = ann.end.x;
        const ey = pageH - ann.end.y;

        targetPage.drawLine({
          start: { x: sx, y: sy },
          end: { x: ex, y: ey },
          thickness: ann.strokeWidth,
          color: pdfColor,
          opacity: ann.opacity,
          lineCap: LineCapStyle.Round,
        });

        if (ann.type === 'arrow') {
          const angle = Math.atan2(ey - sy, ex - sx);
          const headLen = Math.max(6, ann.arrowHeadSize ?? Math.max(10, ann.strokeWidth * 4));
          const wing1 = {
            x: ex - headLen * Math.cos(angle - Math.PI / 6),
            y: ey - headLen * Math.sin(angle - Math.PI / 6),
          };
          const wing2 = {
            x: ex - headLen * Math.cos(angle + Math.PI / 6),
            y: ey - headLen * Math.sin(angle + Math.PI / 6),
          };
          targetPage.drawLine({
            start: { x: ex, y: ey },
            end: wing1,
            thickness: ann.strokeWidth,
            color: pdfColor,
            opacity: ann.opacity,
            lineCap: LineCapStyle.Round,
          });
          targetPage.drawLine({
            start: { x: ex, y: ey },
            end: wing2,
            thickness: ann.strokeWidth,
            color: pdfColor,
            opacity: ann.opacity,
            lineCap: LineCapStyle.Round,
          });
        }
      } else if (ann.type === 'freehand') {
        const rendered = renderFreehandAnnotationToPng(
          ann.points,
          ann.brush || 'ballpoint',
          ann.color,
          ann.strokeWidth,
          ann.opacity,
          3
        );
        if (rendered) {
          try {
            const { bytes } = dataUrlToBytes(rendered.dataUrl);
            const png = await outDoc.embedPng(bytes);
            targetPage.drawImage(png, {
              x: rendered.x,
              y: pageH - rendered.y - rendered.height,
              width: rendered.width,
              height: rendered.height,
            });
          } catch {
            // Fallback to simple polyline
            for (let i = 1; i < ann.points.length; i++) {
              const p0 = ann.points[i - 1];
              const p1 = ann.points[i];
              targetPage.drawLine({
                start: { x: p0.x, y: pageH - p0.y },
                end: { x: p1.x, y: pageH - p1.y },
                thickness: ann.strokeWidth,
                color: pdfColor,
                opacity: ann.opacity,
                lineCap: LineCapStyle.Round,
              });
            }
          }
        }
      } else if (ann.type === 'text') {
        const rendered = renderStyledTextToPng(ann, 4);
        if (rendered) {
          try {
            const { bytes } = dataUrlToBytes(rendered.dataUrl);
            const png = await outDoc.embedPng(bytes);
            targetPage.drawImage(png, {
              x: rendered.x,
              y: pageH - rendered.y - rendered.height,
              width: rendered.width,
              height: rendered.height,
            });
          } catch {
            const font = await getFont(selectStandardFont(ann.fontFamily, ann.bold, ann.italic));
            const lines = wrapTextLines(ann.text, Math.max(ann.width - 6, 40), font, ann.fontSize);
            const lineHeight = ann.fontSize * 1.25;
            lines.forEach((line, i) => {
              if (!line) return;
              targetPage.drawText(line, {
                x: ann.x + 2,
                y: pageH - ann.y - ann.fontSize * 0.92 - i * lineHeight,
                size: ann.fontSize,
                font,
                color: pdfColor,
                opacity: ann.opacity,
              });
            });
          }
        }
      } else if (ann.type === 'note') {
        const noteBg = hexToRgbTuple('#FEF3C7');
        const noteBorder = hexToRgbTuple('#D97706');
        const font = await getFont(StandardFonts.Helvetica);
        const fontBold = await getFont(StandardFonts.HelveticaBold);

        const boxW = Math.max(ann.width, 150);
        const lines = wrapTextLines(ann.text || 'Catatan', boxW - 16, font, 9);
        const boxH = Math.max(ann.height, 26 + lines.length * 12);

        targetPage.drawRectangle({
          x: ann.x,
          y: pageH - ann.y - boxH,
          width: boxW,
          height: boxH,
          color: rgb(noteBg.r, noteBg.g, noteBg.b),
          borderColor: rgb(noteBorder.r, noteBorder.g, noteBorder.b),
          borderWidth: 1,
          opacity: 0.95,
        });
        targetPage.drawText('CATATAN', {
          x: ann.x + 8,
          y: pageH - ann.y - 13,
          size: 7.5,
          font: fontBold,
          color: rgb(noteBorder.r, noteBorder.g, noteBorder.b),
        });
        lines.forEach((line, idx) => {
          targetPage.drawText(line, {
            x: ann.x + 8,
            y: pageH - ann.y - 25 - idx * 11.5,
            size: 9,
            font,
            color: rgb(0.15, 0.17, 0.2),
          });
        });
      } else if (ann.type === 'stamp') {
        const fontBold = await getFont(StandardFonts.HelveticaBold);
        const label = toWinAnsiSafe(ann.label.toUpperCase());
        const fontSize = Math.max(10, Math.min(28, ann.height * 0.44));
        const textW = fontBold.widthOfTextAtSize(label, fontSize);

        targetPage.drawRectangle({
          x: ann.x,
          y: pageH - ann.y - ann.height,
          width: ann.width,
          height: ann.height,
          borderColor: pdfColor,
          borderWidth: 2.2,
          borderOpacity: ann.opacity,
          borderLineCap: LineCapStyle.Butt,
        });
        targetPage.drawRectangle({
          x: ann.x + 3.5,
          y: pageH - ann.y - ann.height + 3.5,
          width: Math.max(2, ann.width - 7),
          height: Math.max(2, ann.height - 7),
          borderColor: pdfColor,
          borderWidth: 0.8,
          borderOpacity: ann.opacity,
        });
        targetPage.drawText(label, {
          x: ann.x + Math.max(6, (ann.width - textW) / 2),
          y: pageH - ann.y - ann.height / 2 - fontSize * 0.34,
          size: fontSize,
          font: fontBold,
          color: pdfColor,
          opacity: ann.opacity,
        });
      } else if (ann.type === 'image' || ann.type === 'signature') {
        try {
          const { bytes, isPng } = dataUrlToBytes(ann.dataUrl);
          const embeddedImg = isPng ? await outDoc.embedPng(bytes) : await outDoc.embedJpg(bytes);
          targetPage.drawImage(embeddedImg, {
            x: ann.x,
            y: pageH - ann.y - ann.height,
            width: ann.width,
            height: ann.height,
            opacity: ann.opacity,
          });
        } catch {
          // Skip malformed image gracefully
        }
      }
    }
  }

  // Keep LineJoinStyle referenced cleanly if needed in future paths
  void LineJoinStyle;

  return outDoc.save({ useObjectStreams: true });
}

/**
 * Real client-side PDF compression engine supporting:
 * 1. Structural lossless optimization (object streams + optional metadata stripping)
 * 2. Smart DPI + JPEG Quality + optional Grayscale compression via pdf.js canvas rendering + pdf-lib
 */
export async function compressPdfBytes(
  inputBytes: Uint8Array,
  settings: CompressionSettings,
  onProgress?: (currentPage: number, totalPages: number) => void,
  referenceOriginalSize?: number
): Promise<CompressionResult> {
  const startedAt = performance.now();
  const originalSize =
    referenceOriginalSize && referenceOriginalSize > 0
      ? referenceOriginalSize
      : inputBytes.byteLength;

  if (settings.mode === 'lossless') {
    const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
    if (settings.stripMetadata) {
      doc.setTitle('');
      doc.setAuthor('');
      doc.setSubject('');
      doc.setKeywords([]);
      doc.setProducer('Kreatif PDF');
      doc.setCreator('');
    }
    onProgress?.(1, 1);
    const compressed = await doc.save({
      useObjectStreams: true,
      addDefaultPage: false,
      objectsPerTick: 50,
    });
    const compressedSize = compressed.byteLength;
    const savingsPercent = ((originalSize - compressedSize) / Math.max(1, originalSize)) * 100;
    return {
      bytes: compressed,
      originalSize,
      compressedSize,
      savingsPercent,
      durationMs: Math.round(performance.now() - startedAt),
    };
  }

  // Rasterized smart compression (DPI + JPEG Quality + optional Grayscale)
  const loadingTask = pdfjsLib.getDocument({ data: inputBytes.slice() });
  const pdfJsDoc = await loadingTask.promise;
  const totalPages = pdfJsDoc.numPages;

  const outDoc = await PDFDocument.create();
  if (settings.stripMetadata) {
    outDoc.setProducer('Kreatif PDF');
  } else {
    outDoc.setProducer('Kreatif PDF Compressor');
  }

  const scale = settings.dpi / 72;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: settings.grayscale });

  if (!ctx) {
    throw new Error('Canvas 2D tidak tersedia pada browser ini.');
  }

  for (let p = 1; p <= totalPages; p++) {
    onProgress?.(p, totalPages);
    const page = await pdfJsDoc.getPage(p);
    const baseViewport = page.getViewport({ scale: 1 });
    const renderViewport = page.getViewport({ scale });

    canvas.width = Math.max(1, Math.round(renderViewport.width));
    canvas.height = Math.max(1, Math.round(renderViewport.height));

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport: renderViewport,
      canvas,
    }).promise;

    if (settings.grayscale) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        data[i] = lum;
        data[i + 1] = lum;
        data[i + 2] = lum;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const jpegDataUrl = canvas.toDataURL('image/jpeg', settings.jpegQuality);
    const { bytes: jpgBytes } = dataUrlToBytes(jpegDataUrl);
    const embeddedJpg = await outDoc.embedJpg(jpgBytes);

    const newPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
    newPage.drawImage(embeddedJpg, {
      x: 0,
      y: 0,
      width: baseViewport.width,
      height: baseViewport.height,
    });
  }

  await loadingTask.destroy();

  const compressed = await outDoc.save({ useObjectStreams: true });
  const compressedSize = compressed.byteLength;
  const savingsPercent = ((originalSize - compressedSize) / Math.max(1, originalSize)) * 100;

  return {
    bytes: compressed,
    originalSize,
    compressedSize,
    savingsPercent,
    durationMs: Math.round(performance.now() - startedAt),
  };
}

interface SaveFilePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export function supportsNativeFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as SaveFilePickerWindow).showSaveFilePicker === 'function';
}

/**
 * Saves a PDF Uint8Array directly to the user's device.
 * Supports modern File System Access API (Save As dialog to any folder) with automatic fallback to browser download.
 */
export async function savePdfToDevice(
  bytes: Uint8Array,
  suggestedName: string,
  preferNativePicker = false
): Promise<'picker' | 'download' | 'cancelled'> {
  const safeName = suggestedName.toLowerCase().endsWith('.pdf')
    ? suggestedName
    : `${suggestedName}.pdf`;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });

  const win = window as SaveFilePickerWindow;
  if (preferNativePicker && typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: safeName,
        types: [
          {
            description: 'Dokumen PDF',
            accept: { 'application/pdf': ['.pdf'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'picker';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fallback to direct download if blocked by iframe/sandbox permissions
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'download';
}

/**
 * Prints a compiled PDF reliably across desktop, mobile, and iframe environments
 * by rasterizing each page at crisp print resolution into a hidden print iframe.
 */
export async function printPdfBytes(bytes: Uint8Array, docTitle = 'Kreatif PDF'): Promise<void> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdfJsDoc = await loadingTask.promise;
  const pageDataUrls: string[] = [];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    await loadingTask.destroy();
    throw new Error('Canvas cetak tidak tersedia.');
  }

  for (let p = 1; p <= pdfJsDoc.numPages; p++) {
    const page = await pdfJsDoc.getPage(p);
    const viewport = page.getViewport({ scale: 2.0 }); // 144 DPI crisp print
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    pageDataUrls.push(canvas.toDataURL('image/png'));
  }

  await loadingTask.destroy();

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow?.document;
  if (!iframeDoc) {
    document.body.removeChild(iframe);
    throw new Error('Gagal membuka dialog cetak browser.');
  }

  const safeTitle = docTitle.replace(/[<>&"]/g, '');
  const imgsHtml = pageDataUrls
    .map((url) => `<div class="page"><img src="${url}" /></div>`)
    .join('');

  iframeDoc.open();
  iframeDoc.write(`<!doctype html>
<html>
  <head>
    <title>${safeTitle}</title>
    <style>
      @page { margin: 0; }
      html, body { margin: 0; padding: 0; background: #fff; }
      .page { page-break-after: always; break-after: page; display: flex; justify-content: center; }
      .page:last-child { page-break-after: auto; break-after: auto; }
      img { display: block; width: 100%; height: auto; max-width: 100%; }
    </style>
  </head>
  <body>${imgsHtml}</body>
</html>`);
  iframeDoc.close();

  await new Promise<void>((resolve) => {
    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          resolve();
        }, 1200);
      }
    };

    const imgs = Array.from(iframeDoc.images);
    if (imgs.every((img) => img.complete)) {
      setTimeout(triggerPrint, 120);
    } else {
      let loaded = 0;
      const done = () => {
        loaded++;
        if (loaded >= imgs.length) setTimeout(triggerPrint, 120);
      };
      imgs.forEach((img) => {
        img.onload = done;
        img.onerror = done;
      });
    }
  });
}


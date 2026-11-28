import React, { useRef, useState } from 'react';
import {
  FileUp,
  FileText,
  FilePlus,
  PenTool,
  Type,
  Minimize2,
  ShieldCheck,
  HardDriveDownload,
  Layers,
} from 'lucide-react';

interface LandingUploadProps {
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  onNewDocument: () => void;
  onOpenAbout?: () => void;
  isLoading: boolean;
  errorMessage: string | null;
}

export const LandingUpload: React.FC<LandingUploadProps> = ({
  onFileSelected,
  onLoadSample,
  onNewDocument,
  onOpenAbout,
  isLoading,
  errorMessage,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) {
      onFileSelected(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
      e.target.value = '';
    }
  };

  return (
    <main className="flex-1 bg-slate-50 dark:bg-slate-950 overflow-y-auto studio-scroll">
      <div className="max-w-6xl mx-auto px-5 sm:px-6 py-10 lg:py-16">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-sm font-medium text-blue-700 dark:text-blue-400 mb-3">
              Editor PDF Kreatif Mandiri Berbasis Browser
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.12] [text-wrap:balance]">
              Anotasi, edit teks, dan kompres PDF langsung di perangkat Anda
            </h1>
            <p className="mt-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Sunting teks asli dengan 12 pilihan huruf &amp; efek cetak lengkap, gambar bebas
              dengan 6 jenis kuas pena, edit gambar PDF, cetak, serta kompres dokumen sepenuhnya
              di browser tanpa unggah ke server.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <FileUp className="w-4 h-4" />
                Pilih File PDF
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={onNewDocument}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <FilePlus className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                Dokumen Baru
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={onLoadSample}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                Coba Contoh
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>100% Proses Lokal</span>
              <span aria-hidden="true">·</span>
              <span>Simpan &amp; Cetak Langsung</span>
              <span aria-hidden="true">·</span>
              <span>Mode Terang &amp; Gelap</span>
            </div>
          </div>

          {/* Interactive Dropzone */}
          <div className="lg:col-span-7 flex">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => !isLoading && inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isLoading) {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              aria-label="Unggah file PDF dari perangkat"
              className={`w-full min-h-[320px] rounded-xl border-2 border-dashed transition-colors flex flex-col items-center justify-center p-8 lg:p-12 text-center select-none ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 dark:hover:border-blue-500 hover:bg-slate-50/50 dark:hover:bg-slate-900/80'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="w-14 h-14 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 flex items-center justify-center mb-5 border border-blue-100 dark:border-blue-900">
                <FileUp className="w-7 h-7" />
              </div>

              {isLoading ? (
                <div>
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Memuat dokumen PDF...
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                    Menyiapkan halaman, lapisan teks, dan gambar interaktif
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Seret &amp; lepas file PDF di sini
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md">
                    atau klik area ini untuk memilih dokumen dari perangkat Anda. File diproses
                    sepenuhnya secara lokal di browser.
                  </p>
                  <p className="mt-6 text-xs font-mono text-slate-400 dark:text-slate-500">
                    Format didukung: .PDF · Semua ukuran dokumen
                  </p>
                </>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-5 px-4 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 max-w-md"
                >
                  {errorMessage}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Core Capabilities Section */}
        <section id="fitur" className="mt-16 pt-12 border-t border-slate-200 dark:border-slate-800">
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">
              Semua alat utama dalam satu ruang kerja
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Dirancang untuk pekerjaan dokumen harian—dari menyunting teks, mengganti gambar di
              dalam PDF, memberi coretan kuas kreatif, mencetak, hingga mengompres lampiran besar.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <PenTool className="w-5 h-5 text-blue-700 dark:text-blue-400 mb-3.5" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                01. 6 Jenis Pena &amp; Kuas Kreatif
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Ballpoint, Pensil, Pena Tinta, Pena Kaligrafi, Kuas Cat Air, dan Kuas Cat Minyak,
                dilengkapi stabilo, bentuk, catatan tempel, stempel, dan tanda tangan digital.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <Type className="w-5 h-5 text-blue-700 dark:text-blue-400 mb-3.5" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                02. 12 Jenis Huruf &amp; Format Lengkap
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Sunting teks asli PDF atau tambahkan teks baru dengan 12 pilihan huruf, Tebal,
                Miring, Garis Bawah, Superscript, Subscript, dan efek Bayangan.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <Minimize2 className="w-5 h-5 text-blue-700 dark:text-blue-400 mb-3.5" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                03. Kompresi PDF Terukur
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Pilih preset Ringan, Seimbang, Maksimal, atau Tanpa Raster. Atur DPI, kualitas
                JPEG, dan mode hitam-putih dengan perbandingan ukuran sebelum &amp; sesudah.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <Layers className="w-5 h-5 text-blue-700 dark:text-blue-400 mb-3.5" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                04. Edit Gambar &amp; Kelola Halaman
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Klik langsung gambar di dalam PDF untuk menggeser, memperbesar/memperkecil,
                mengganti, atau menghapusnya, serta atur urutan &amp; rotasi halaman.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <HardDriveDownload className="w-5 h-5 text-blue-700 dark:text-blue-400 mb-3.5" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                05. Menu File, Edit, Simpan &amp; Cetak
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Akses cepat New, Open, Save, Save As, Print, Exit, serta Undo, Redo, Cut, Copy, dan
                Paste dengan penyimpanan langsung ke folder perangkat Anda.
              </p>
            </div>

            <div
              id="privasi"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6"
            >
              <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400 mb-3.5" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                06. Privasi Lokal &amp; Siap Deploy
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Seluruh mesin pemrosesan PDF berjalan mandiri di browser (HTML, CSS, JS). Aman
                untuk dokumen rahasia dan langsung jalan di server lokal maupun GitHub Pages.
              </p>
            </div>
          </div>
        </section>

        {/* Quiet Landing Footer */}
        <footer className="mt-14 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p>
            <span className="font-semibold text-slate-700 dark:text-slate-200">Kreatif PDF</span> ·
            Developer: Ir. Isparmo, S.T., IPM., ASEAN Eng.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://www.isparmo.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
            >
              www.isparmo.com
            </a>
            <a
              href="mailto:mail@isparmo.com"
              className="hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
            >
              mail@isparmo.com
            </a>
            {onOpenAbout && (
              <button
                type="button"
                onClick={onOpenAbout}
                className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                About
              </button>
            )}
          </div>
        </footer>
      </div>
    </main>
  );
};

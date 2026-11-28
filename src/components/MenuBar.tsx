import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  FilePlus,
  FolderOpen,
  Save,
  FileDown,
  LogOut,
  Printer,
  Undo2,
  Redo2,
  Copy,
  Scissors,
  ClipboardPaste,
  SlidersHorizontal,
  Search,
} from 'lucide-react';

interface MenuBarProps {
  hasDocument: boolean;
  fileName: string;
  pageCount: number;
  fileSizeLabel: string;
  annotationCount: number;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  hasClipboard: boolean;
  isPrinting: boolean;
  onNewDocument: () => void;
  onOpenFile: () => void;
  onQuickSave: () => void;
  onSaveAs: () => void;
  onPrint: () => void;
  onExitDocument: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  isSearchOpen: boolean;
  onToggleSearch: () => void;
  onOpenMobileInspector?: () => void;
  showInspectorTrigger?: boolean;
}

type OpenMenu = 'file' | 'edit' | null;

export const MenuBar: React.FC<MenuBarProps> = ({
  hasDocument,
  fileName,
  pageCount,
  fileSizeLabel,
  annotationCount,
  canUndo,
  canRedo,
  hasSelection,
  hasClipboard,
  isPrinting,
  onNewDocument,
  onOpenFile,
  onQuickSave,
  onSaveAs,
  onPrint,
  onExitDocument,
  onUndo,
  onRedo,
  onCopy,
  onCut,
  onPaste,
  isSearchOpen,
  onToggleSearch,
  onOpenMobileInspector,
  showInspectorTrigger,
}) => {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenu]);

  const runAction = (fn: () => void) => {
    setOpenMenu(null);
    fn();
  };

  return (
    <div
      ref={barRef}
      className="relative bg-slate-100/80 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-1 flex items-center justify-between gap-3 z-30 select-none"
    >
      {/* Left: File / Edit / Print Menus */}
      <div className="flex items-center gap-1 shrink-0">
        {/* File Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
            aria-expanded={openMenu === 'file'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              openMenu === 'file'
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <span>File</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {openMenu === 'file' && (
            <div
              role="menu"
              className="absolute left-0 top-full mt-1 w-48 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 z-50"
            >
              <MenuItem
                icon={FilePlus}
                label="New"
                shortcut="Ctrl+N"
                onClick={() => runAction(onNewDocument)}
              />
              <MenuItem
                icon={FolderOpen}
                label="Open"
                shortcut="Ctrl+O"
                onClick={() => runAction(onOpenFile)}
              />
              <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
              <MenuItem
                icon={Save}
                label="Save"
                shortcut="Ctrl+S"
                disabled={!hasDocument}
                onClick={() => runAction(onQuickSave)}
              />
              <MenuItem
                icon={FileDown}
                label="Save As"
                shortcut="Ctrl+Shift+S"
                disabled={!hasDocument}
                onClick={() => runAction(onSaveAs)}
              />
              <MenuItem
                icon={Printer}
                label="Print"
                shortcut="Ctrl+P"
                disabled={!hasDocument || isPrinting}
                onClick={() => runAction(onPrint)}
              />
              <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
              <MenuItem
                icon={LogOut}
                label="Exit"
                disabled={!hasDocument}
                danger
                onClick={() => runAction(onExitDocument)}
              />
            </div>
          )}
        </div>

        {/* Edit Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'edit' ? null : 'edit'))}
            aria-expanded={openMenu === 'edit'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              openMenu === 'edit'
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <span>Edit</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {openMenu === 'edit' && (
            <div
              role="menu"
              className="absolute left-0 top-full mt-1 w-44 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 z-50"
            >
              <MenuItem
                icon={Undo2}
                label="Undo"
                shortcut="Ctrl+Z"
                disabled={!canUndo}
                onClick={() => runAction(onUndo)}
              />
              <MenuItem
                icon={Redo2}
                label="Redo"
                shortcut="Ctrl+Y"
                disabled={!canRedo}
                onClick={() => runAction(onRedo)}
              />
              <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
              <MenuItem
                icon={Scissors}
                label="Cut"
                shortcut="Ctrl+X"
                disabled={!hasSelection}
                onClick={() => runAction(onCut)}
              />
              <MenuItem
                icon={Copy}
                label="Copy"
                shortcut="Ctrl+C"
                disabled={!hasSelection}
                onClick={() => runAction(onCopy)}
              />
              <MenuItem
                icon={ClipboardPaste}
                label="Paste"
                shortcut="Ctrl+V"
                disabled={!hasClipboard || !hasDocument}
                onClick={() => runAction(onPaste)}
              />
              <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
              <MenuItem
                icon={Search}
                label="Find"
                shortcut="Ctrl+F"
                disabled={!hasDocument}
                onClick={() => runAction(onToggleSearch)}
              />
            </div>
          )}
        </div>

        {/* Direct Print Button */}
        <button
          type="button"
          disabled={!hasDocument || isPrinting}
          onClick={onPrint}
          title="Print (Ctrl+P)"
          className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{isPrinting ? 'Printing...' : 'Print'}</span>
        </button>

        {/* Always-Visible Undo & Redo Buttons (Never scrolled off-screen on Mobile) */}
        {hasDocument && (
          <>
            <div className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-0.5" aria-hidden="true" />
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo / Urungkan (Ctrl+Z)"
              aria-label="Undo"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo / Ulangi (Ctrl+Y)"
              aria-label="Redo"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors whitespace-nowrap"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Redo</span>
            </button>
            <div className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={onToggleSearch}
              title="Find Text (Ctrl+F)"
              aria-label="Find Text"
              aria-pressed={isSearchOpen}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                isSearchOpen
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Find</span>
            </button>
          </>
        )}
      </div>

      {/* Right: Quiet Document Info + Mobile Properties Drawer Button */}
      <div className="flex items-center gap-3 min-w-0">
        {hasDocument && (
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 min-w-0">
            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px] lg:max-w-xs">
              {fileName}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              ·
            </span>
            <span className="font-mono tabular-nums whitespace-nowrap">{pageCount} hal.</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden md:inline">
              ·
            </span>
            <span className="font-mono tabular-nums whitespace-nowrap hidden md:inline">
              {fileSizeLabel}
            </span>
            {annotationCount > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden lg:inline">
                  ·
                </span>
                <span className="tabular-nums text-blue-700 dark:text-blue-400 font-medium whitespace-nowrap hidden lg:inline">
                  {annotationCount} perubahan
                </span>
              </>
            )}
          </div>
        )}

        {showInspectorTrigger && onOpenMobileInspector && (
          <button
            type="button"
            onClick={onOpenMobileInspector}
            className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
            <span>Gaya &amp; Alat</span>
          </button>
        )}
      </div>
    </div>
  );
};

const MenuItem: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}> = ({ icon: Icon, label, shortcut, disabled, danger, onClick }) => (
  <button
    type="button"
    role="menuitem"
    disabled={disabled}
    onClick={onClick}
    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-3 transition-colors disabled:opacity-35 ${
      danger
        ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50'
        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
    }`}
  >
    <span className="inline-flex items-center gap-2 min-w-0 truncate">
      <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
      <span className="truncate">{label}</span>
    </span>
    {shortcut && (
      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
        {shortcut}
      </span>
    )}
  </button>
);

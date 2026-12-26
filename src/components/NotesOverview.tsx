import React, { useState, useMemo, useRef, useEffect, useDeferredValue, useCallback, startTransition, memo } from 'react';
import { createPortal } from 'react-dom';
import {
  StickyNote,
  FileText,
  Search,
  Plus,
  BookOpen,
  Pin,
  Trash2,
  Edit2,
  Copy,
  Check,
  X,
  FolderOpen,
  FolderPlus,
  Folder,
  Upload,
  ChevronDown,
  ExternalLink,
  Image as ImageIcon,
  Eye,
  CheckSquare,
  Clock,
  RotateCcw,
  CheckCircle2,
  ZoomIn,
  ArrowUpDown,
  Calendar,
  Volume2,
  Pause,
  Loader2,
} from 'lucide-react';
import {
  SpeechStatus,
  buildStickySpeechText,
  setStickyAutoAdvanceListener,
  setStickySpeechQueue,
  toggleStickySpeech,
  useStickySpeech,
} from '../utils/stickySpeech';
import { StickySpeechBar } from './StickySpeechBar';
import { AnchoredPopover } from './AnchoredPopover';
import { CardActionsMenu } from './CardActionsMenu';
import { ActiveStudyTarget, NoteItem, NoteFolder, StudyFile, StickyNoteItem, StudyTask, extractTimestampFromAny, formatDisplayDate, toEnglishDigits } from '../types';

export type NoteSortOption = 'newest' | 'oldest';

export const NOTE_SORT_OPTIONS: Record<
  NoteSortOption,
  { label: string; shortLabel: string; icon: React.FC<{ className?: string }> }
> = {
  newest: { label: 'جدیدترین یادداشت‌ها', shortLabel: 'جدیدترین', icon: Clock },
  oldest: { label: 'قدیمی‌ترین یادداشت‌ها', shortLabel: 'قدیمی‌ترین', icon: Calendar },
};

export const NOTES_SORT_STORAGE_KEY = 'study_notes_sort_by';
const STICKY_SORT_STORAGE_KEY = 'study_sticky_sort_by';
type StickySortOption = 'newest' | 'oldest' | 'page-asc' | 'page-desc';
const STICKY_SORT_OPTIONS: Record<
  StickySortOption,
  { label: string; shortLabel: string; icon: React.FC<{ className?: string }> }
> = {
  newest: { label: 'جدیدترین استیکی‌نوت‌ها', shortLabel: 'جدیدترین', icon: Clock },
  oldest: { label: 'قدیمی‌ترین استیکی‌نوت‌ها', shortLabel: 'قدیمی‌ترین', icon: Calendar },
  'page-asc': { label: 'شماره صفحه (۱ به آخر)', shortLabel: 'صفحه (صعودی)', icon: BookOpen },
  'page-desc': { label: 'شماره صفحه (آخر به ۱)', shortLabel: 'صفحه (نزولی)', icon: BookOpen },
};

export function getNoteTimestamp(note: NoteItem, field?: 'createdAt' | 'updatedAt'): number {
  if (field === 'createdAt') {
    return extractTimestampFromAny(note.id, note.createdAt);
  }
  if (field === 'updatedAt') {
    return extractTimestampFromAny(note.id, note.updatedAt || note.createdAt);
  }
  const tCreated = extractTimestampFromAny(note.id, note.createdAt);
  const tUpdated = extractTimestampFromAny(note.id, note.updatedAt);
  return Math.max(tCreated, tUpdated);
}
import { getAllTasksFromStorage, normalizeFileName, saveAllTasksToStorage } from '../utils/fileStorage';
import { playTaskCompleteSound, playTaskUndoSound } from '../utils/pomodoroAudio';
import {
  cleanPlainTitleText,
  htmlToCleanPlainText,
  normalizeStickyContentToHtml,
} from '../utils/richPaste';
import { ImageZoomLightbox } from './ImageZoomLightbox';
import { StickyNoteDrawer } from './StickyNoteDrawer';
import {
  normalizePersianSearchText,
  analyzeSearchMatch,
  HighlightedText,
  highlightHtmlContent,
  SearchMatchAnalysis,
} from '../utils/searchHighlight';

export interface FileStickyNoteEntry {
  fileId: string;
  fileName: string;
  file: StudyFile;
  note: StickyNoteItem;
}

interface NotesOverviewProps {
  notes: NoteItem[];
  folders: NoteFolder[];
  studyFiles?: StudyFile[];
  onSelectNoteToEdit: (noteId: string) => void;
  onStartNewNote: () => void;
  onTogglePinNote: (noteId: string, currentPin?: boolean) => void;
  onDeleteNote: (noteId: string) => void;
  onOpenFileAtPage?: (file: StudyFile, pageNumber: number) => void;
  onUpdateStickyNote?: (fileId: string, updatedNote: StickyNoteItem) => void;
  onDeleteStickyNote?: (fileId: string, stickyNoteId: string) => void;
  onSwitchToEditor: () => void;
  onAddFolder?: (folder: Omit<NoteFolder, 'id' | 'createdAt'>) => void;
  onUpdateFolder?: (folderId: string, name: string, color?: string, parentId?: string | null) => void;
  onDeleteFolder?: (folderId: string) => void;
  onTriggerNewFile?: () => void;
  onActiveStudyTargetChange?: (target: ActiveStudyTarget | null) => void;
}

const FOLDER_COLOR_PALETTE = [
  { name: 'آبی', value: '#2563eb', bg: 'bg-blue-50 dark:bg-blue-950/60', text: 'text-blue-700 dark:text-blue-300', dot: 'bg-blue-500' },
  { name: 'زمردی', value: '#059669', bg: 'bg-emerald-50 dark:bg-emerald-950/60', text: 'text-emerald-700 dark:text-emerald-300', dot: 'bg-emerald-500' },
  { name: 'کهربایی', value: '#d97706', bg: 'bg-amber-50 dark:bg-amber-950/60', text: 'text-amber-700 dark:text-amber-300', dot: 'bg-amber-500' },
  { name: 'بنفش', value: '#7c3aed', bg: 'bg-purple-50 dark:bg-purple-950/60', text: 'text-purple-700 dark:text-purple-300', dot: 'bg-purple-500' },
  { name: 'رز', value: '#e11d48', bg: 'bg-rose-50 dark:bg-rose-950/60', text: 'text-rose-700 dark:text-rose-300', dot: 'bg-rose-500' },
  { name: 'فیروزه‌ای', value: '#0891b2', bg: 'bg-cyan-50 dark:bg-cyan-950/60', text: 'text-cyan-700 dark:text-cyan-300', dot: 'bg-cyan-500' },
  { name: 'نارنجی', value: '#ea580c', bg: 'bg-orange-50 dark:bg-orange-950/60', text: 'text-orange-700 dark:text-orange-300', dot: 'bg-orange-500' },
  { name: 'دودی', value: '#4b5563', bg: 'bg-neutral-100 dark:bg-neutral-800', text: 'text-neutral-700 dark:text-neutral-300', dot: 'bg-neutral-500' },
];

/**
 * Converts HTML content to clean readable plain text while strictly preserving
 * paragraph and line breaks so preview cards and text viewers match how the user wrote them.
 */
function htmlToPreviewText(html: string): string {
  return htmlToCleanPlainText(html);
}

/**
 * Helper to get all descendant folder IDs for a given folder ID
 */
function getFolderAndDescendantIds(folderId: string, allFolders: NoteFolder[]): string[] {
  const result: string[] = [folderId];
  const queue: string[] = [folderId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const children = allFolders.filter((f) => f.parentId === curr);
    children.forEach((c) => {
      result.push(c.id);
      queue.push(c.id);
    });
  }
  return result;
}

function extractImagesFromHtml(html: string): string[] {
  if (!html || !html.includes('<img')) return [];
  const imgs: string[] = [];
  const imgTagRegex = /<img\b([^>]*)>/gi;
  let match: RegExpExecArray | null;
  while ((match = imgTagRegex.exec(html)) !== null) {
    const attrs = match[1];
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const src = srcMatch ? (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '') : '';
    if (src) imgs.push(src);
  }
  return imgs;
}

const STICKY_DISPLAY_CACHE = new WeakMap<
  StickyNoteItem,
  {
    contentRef: string;
    titleRef: string | undefined;
    pageRef: number;
    rawContent: string;
    displayTitle: string;
  }
>();

function getStickyDisplayData(note: StickyNoteItem): { rawContent: string; displayTitle: string } {
  const cached = STICKY_DISPLAY_CACHE.get(note);
  if (
    cached &&
    cached.contentRef === (note.content || '') &&
    cached.titleRef === note.title &&
    cached.pageRef === note.pageNumber
  ) {
    return cached;
  }
  const rawContent = htmlToCleanPlainText(note.content || '');
  const displayTitle = cleanPlainTitleText(note.title || `یادداشت صفحه ${note.pageNumber}`);
  const entry = {
    contentRef: note.content || '',
    titleRef: note.title,
    pageRef: note.pageNumber,
    rawContent,
    displayTitle,
  };
  STICKY_DISPLAY_CACHE.set(note, entry);
  return entry;
}

const NOTE_DISPLAY_CACHE = new WeakMap<
  NoteItem,
  {
    contentRef: string;
    preview: string;
    images: string[];
  }
>();

function getNoteDisplayData(note: NoteItem): { preview: string; images: string[] } {
  const content = note.content || '';
  const cached = NOTE_DISPLAY_CACHE.get(note);
  if (cached && cached.contentRef === content) {
    return cached;
  }
  const entry = {
    contentRef: content,
    preview: htmlToPreviewText(content),
    images: extractImagesFromHtml(content),
  };
  NOTE_DISPLAY_CACHE.set(note, entry);
  return entry;
}

const STICKY_SEARCH_CACHE = new WeakMap<
  StickyNoteItem,
  {
    contentRef: string;
    titleRef: string | undefined;
    pageRef: number;
    fileNameRef: string;
    normTitle: string;
    normContent: string;
    normFileName: string;
    normPage: string;
    searchableText: string;
  }
>();

const NOTE_SEARCH_CACHE = new WeakMap<
  NoteItem,
  {
    contentRef: string;
    titleRef: string;
    folderNameRef: string;
    searchContent: string;
    normTitle: string;
    normFolder: string;
    searchableText: string;
  }
>();

const CARD_THUMB_CACHE = new Map<string, string>();
const MAX_CARD_THUMB_CACHE = 260;
const CARD_THUMB_IN_FLIGHT = new Map<string, Promise<string>>();
let activeThumbWorkers = 0;
const MAX_THUMB_WORKERS = 3;
const thumbWorkQueue: Array<() => void> = [];

function pumpThumbQueue() {
  while (activeThumbWorkers < MAX_THUMB_WORKERS && thumbWorkQueue.length > 0) {
    const task = thumbWorkQueue.shift();
    if (task) {
      activeThumbWorkers++;
      task();
    }
  }
}

async function createDownscaledThumbnail(src: string): Promise<string> {
  if (typeof window === 'undefined' || typeof createImageBitmap !== 'function') {
    return src;
  }
  const commaIdx = src.indexOf(',');
  if (commaIdx === -1) return src;
  const header = src.slice(0, commaIdx);
  if (!header.includes('base64')) return src;
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const base64 = src.slice(commaIdx + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime });
  const bitmap = await createImageBitmap(blob);
  try {
    const maxDim = Math.max(bitmap.width, bitmap.height);
    if (maxDim <= 240) {
      return src;
    }
    const scale = 220 / maxDim;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return src;
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.75);
  } finally {
    bitmap.close();
  }
}

function getOrBuildCardThumbnail(src: string): Promise<string> {
  const cached = CARD_THUMB_CACHE.get(src);
  if (cached) return Promise.resolve(cached);
  const pending = CARD_THUMB_IN_FLIGHT.get(src);
  if (pending) return pending;

  const promise = new Promise<string>((resolve) => {
    thumbWorkQueue.push(() => {
      createDownscaledThumbnail(src)
        .then((thumb) => {
          if (CARD_THUMB_CACHE.size >= MAX_CARD_THUMB_CACHE) {
            const firstKey = CARD_THUMB_CACHE.keys().next().value;
            if (firstKey !== undefined) CARD_THUMB_CACHE.delete(firstKey);
          }
          CARD_THUMB_CACHE.set(src, thumb);
          resolve(thumb);
        })
        .catch(() => resolve(src))
        .finally(() => {
          CARD_THUMB_IN_FLIGHT.delete(src);
          activeThumbWorkers--;
          pumpThumbQueue();
        });
    });
    pumpThumbQueue();
  });

  CARD_THUMB_IN_FLIGHT.set(src, promise);
  return promise;
}

const LazyCardThumbnail = memo<{ src: string; alt: string; className?: string }>(({ src, alt, className }) => {
  const needsDownscale = src.startsWith('data:image/') && src.length > 24000;
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (!needsDownscale) return src;
    return CARD_THUMB_CACHE.get(src) ?? null;
  });

  useEffect(() => {
    if (!needsDownscale) {
      setResolvedSrc(src);
      return;
    }
    const cached = CARD_THUMB_CACHE.get(src);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }
    setResolvedSrc(null);
    let cancelled = false;
    getOrBuildCardThumbnail(src).then((thumb) => {
      if (!cancelled) {
        setResolvedSrc(thumb);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [src, needsDownscale]);

  if (!resolvedSrc) {
    return <div className="w-full h-full bg-neutral-200/60 dark:bg-neutral-700/60" aria-hidden="true" />;
  }

  return <img src={resolvedSrc} alt={alt} className={className} decoding="async" />;
});

interface ActiveViewerItem {
  type: 'sticky' | 'note';
  id: string;
  title: string;
  content: string;
  rawHtml?: string;
  sourceLabel: string;
  pageNumber?: number;
  color?: string;
  textColor?: string;
  date?: string;
  originalEntry?: FileStickyNoteEntry;
  originalNote?: NoteItem;
  isBold?: boolean;
  imageUrl?: string;
  images?: string[];
}

const CARD_BATCH_SIZE = 48;

interface StickyNoteGridCardProps {
  entry: FileStickyNoteEntry;
  rawContent: string;
  displayTitle: string;
  speechStatus: SpeechStatus;
  onOpenViewer: (entry: FileStickyNoteEntry) => void;
  onOpenFileAtPage?: (file: StudyFile, pageNumber: number) => void;
  onCopyText: (text: string, label: string) => void;
  onToggleSpeak: (entry: FileStickyNoteEntry, displayTitle: string, rawContent: string) => void;
  onOpenEdit: (entry: FileStickyNoteEntry, e?: React.MouseEvent) => void;
  onRequestDelete: (entry: FileStickyNoteEntry) => void;
  onOpenLightbox: (state: { images: string[]; index: number; title?: string }) => void;
}

const StickyNoteGridCard = memo<StickyNoteGridCardProps>(
  ({
    entry,
    rawContent,
    displayTitle,
    speechStatus,
    onOpenViewer,
    onOpenFileAtPage,
    onCopyText,
    onToggleSpeak,
    onOpenEdit,
    onRequestDelete,
    onOpenLightbox,
  }) => {
    const noteBg = entry.note.color || '#fef08a';
    const hasImages = Boolean((entry.note.images && entry.note.images.length > 0) || entry.note.imageUrl);
    const imagesList = entry.note.images && entry.note.images.length > 0
      ? entry.note.images
      : entry.note.imageUrl
      ? [entry.note.imageUrl]
      : [];
    const formattedDate = formatDisplayDate(entry.note.createdAt) || 'ثبت شده';
    const isSpeaking = speechStatus === 'playing';
    const isSpeechLoading = speechStatus === 'loading';
    const canSpeak = Boolean(rawContent.trim() || (displayTitle && displayTitle !== 'یادداشت چسبان'));

    return (
      <article
        onClick={() => onOpenViewer(entry)}
        className={`sticky-card-contain sticky-paper-box rounded-2xl ios-spring-card flex flex-col group cursor-pointer overflow-hidden relative select-none px-3 py-2 sm:px-3.5 sm:py-2.5 transition-colors ${
          isSpeaking || isSpeechLoading
            ? 'bg-white dark:bg-neutral-900 border border-neutral-400 dark:border-neutral-500 shadow-[0_3px_12px_-3px_rgba(0,0,0,0.12)]'
            : 'bg-white dark:bg-neutral-900 border border-neutral-200/75 dark:border-neutral-800/90 shadow-[0_1px_6px_-2px_rgba(0,0,0,0.045)] dark:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.38)] hover:border-neutral-300/90 dark:hover:border-neutral-700'
        }`}
        title="برای باز کردن و مطالعه کامل کلیک کنید"
      >
        <div className="flex items-center gap-2.5 min-w-0" dir="rtl">
          <div className="flex-1 min-w-0">
            {/* Row 1: Color swatch dot + full Title + three-dot menu */}
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="flex items-start gap-1.5 min-w-0 flex-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0 mt-[5px] ring-1 ring-black/15 dark:ring-white/20"
                  style={{ backgroundColor: noteBg }}
                  aria-hidden="true"
                />
                <h3 className="text-[12px] sm:text-[12.5px] font-bold text-neutral-950 dark:text-neutral-50 leading-snug tracking-tight break-words text-right min-w-0">
                  {displayTitle}
                </h3>
              </div>

              <div className="-mt-0.5 shrink-0">
              <CardActionsMenu
                ariaLabel="گزینه‌های استیکی‌نوت"
                items={[
                  {
                    id: 'speak',
                    label: isSpeechLoading
                      ? 'در حال آماده‌سازی...'
                      : isSpeaking
                      ? 'مکث خواندن صوتی'
                      : 'خواندن صوتی',
                    icon: isSpeechLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isSpeaking ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    ),
                    disabled: !canSpeak,
                    active: isSpeaking || isSpeechLoading,
                    onClick: () => onToggleSpeak(entry, displayTitle, rawContent),
                  },
                  {
                    id: 'copy',
                    label: 'کپی متن',
                    icon: <Copy className="w-3.5 h-3.5" />,
                    onClick: () =>
                      onCopyText(rawContent || htmlToCleanPlainText(entry.note.content), 'متن یادداشت'),
                  },
                  {
                    id: 'edit',
                    label: 'ویرایش سریع',
                    icon: <Edit2 className="w-3.5 h-3.5" />,
                    onClick: (e) => onOpenEdit(entry, e),
                  },
                  {
                    id: 'delete',
                    label: 'حذف',
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    tone: 'danger',
                    onClick: () => onRequestDelete(entry),
                  },
                ]}
              />
              </div>
            </div>

            {/* Row 2: Quiet unboxed metadata line */}
            <div className="mt-1 flex items-center gap-1.5 min-w-0 text-[10px] font-medium text-neutral-400 dark:text-neutral-500">
              <span className="truncate max-w-[130px] sm:max-w-[210px] text-neutral-500 dark:text-neutral-400" title={entry.fileName}>
                {entry.fileName}
              </span>
              <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">·</span>
              <span className="tabular-nums whitespace-nowrap shrink-0">
                ص {entry.note.pageNumber}
              </span>
              <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">·</span>
              <span className="tabular-nums whitespace-nowrap shrink-0">{formattedDate}</span>
              {onOpenFileAtPage && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFileAtPage(entry.file, entry.note.pageNumber);
                  }}
                  className="mr-1 p-0.5 text-neutral-400 hover:text-neutral-900 dark:hover:text-white rounded cursor-pointer inline-flex items-center shrink-0 transition-colors"
                  title="مشاهده در فایل"
                  aria-label="مشاهده در فایل"
                >
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {hasImages && (
            <div
              className="shrink-0 self-center"
              onClick={(e) => {
                e.stopPropagation();
                onOpenLightbox({
                  images: imagesList,
                  index: 0,
                  title: displayTitle,
                });
              }}
              title="برای نمایش تمام‌صفحه با قابلیت زوم کلیک کنید"
            >
              <div className="relative rounded-xl overflow-hidden w-10 h-10 sm:w-11 sm:h-11 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/60 dark:border-neutral-700/60 group/cardimg">
                <LazyCardThumbnail
                  src={imagesList[0]}
                  alt="پیوست استیکی‌نوت"
                  className="w-full h-full object-cover transition-transform duration-200 group-hover/cardimg:scale-105"
                />
                {imagesList.length > 1 && (
                  <div className="absolute bottom-0.5 left-0.5 px-1 py-0.5 rounded bg-black/65 text-white text-[9px] font-bold tabular-nums leading-none">
                    +{imagesList.length - 1}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </article>
    );
  }
);

interface StandaloneNoteGridCardProps {
  note: NoteItem;
  noteFolder?: NoteFolder;
  preview: string;
  cardImages: string[];
  onOpenViewer: (note: NoteItem) => void;
  onTogglePinNote: (noteId: string, currentPin?: boolean) => void;
  onCopyText: (text: string, label: string) => void;
  onSelectNoteToEdit: (noteId: string) => void;
  onRequestDelete: (note: NoteItem) => void;
  onOpenLightbox: (state: { images: string[]; index: number; title?: string }) => void;
}

const StandaloneNoteGridCard = memo<StandaloneNoteGridCardProps>(
  ({
    note,
    noteFolder,
    preview,
    cardImages,
    onOpenViewer,
    onTogglePinNote,
    onCopyText,
    onSelectNoteToEdit,
    onRequestDelete,
    onOpenLightbox,
  }) => {
    const noteTitle = note.title || 'بدون عنوان';
    const dotColor = noteFolder?.color || (note.category ? '#2563eb' : undefined);
    const folderLabel = noteFolder?.name || note.category || 'عمومی';
    const displayDate = note.updatedAt
      ? formatDisplayDate(note.updatedAt)
      : formatDisplayDate(note.createdAt);

    return (
      <article
        onClick={() => onOpenViewer(note)}
        className={`sticky-card-contain rounded-2xl ios-spring-card flex flex-col group cursor-pointer overflow-hidden relative select-none px-3 py-2 sm:px-3.5 sm:py-2.5 transition-colors ${
          note.isPinned
            ? 'bg-gradient-to-b from-amber-50/45 to-white dark:from-amber-950/20 dark:to-neutral-900 border border-amber-300/75 dark:border-amber-700/55 shadow-[0_2px_10px_-4px_rgba(245,158,11,0.16)]'
            : 'bg-white dark:bg-neutral-900 border border-neutral-200/75 dark:border-neutral-800/90 shadow-[0_1px_6px_-2px_rgba(0,0,0,0.045)] dark:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.38)] hover:border-neutral-300/90 dark:hover:border-neutral-700'
        }`}
        title="برای مشاهده متن کامل کلیک کنید"
      >
        <div className="flex items-center gap-2.5 min-w-0" dir="rtl">
          <div className="flex-1 min-w-0">
            {/* Row 1: Full Title + subtle pin badge + three-dot menu */}
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="flex items-start gap-1.5 min-w-0 flex-1">
                {note.isPinned && (
                  <Pin
                    className="w-3 h-3 mt-[3px] text-amber-500 fill-amber-500 shrink-0"
                    aria-label="سنجاق‌شده"
                  />
                )}
                <h3 className="text-[12px] sm:text-[12.5px] font-bold text-neutral-950 dark:text-neutral-50 leading-snug tracking-tight break-words text-right min-w-0">
                  {noteTitle}
                </h3>
              </div>

              <div className="-mt-0.5 shrink-0">
              <CardActionsMenu
                ariaLabel="گزینه‌های یادداشت"
                items={[
                  {
                    id: 'pin',
                    label: note.isPinned ? 'برداشتن سنجاق' : 'سنجاق کردن',
                    icon: <Pin className={`w-3.5 h-3.5 ${note.isPinned ? 'fill-amber-500' : ''}`} />,
                    active: note.isPinned,
                    onClick: () => onTogglePinNote(note.id, note.isPinned),
                  },
                  {
                    id: 'copy',
                    label: 'کپی متن',
                    icon: <Copy className="w-3.5 h-3.5" />,
                    onClick: () =>
                      onCopyText(preview || htmlToPreviewText(note.content), 'متن یادداشت'),
                  },
                  {
                    id: 'edit',
                    label: 'ویرایش در ویرایشگر',
                    icon: <Edit2 className="w-3.5 h-3.5" />,
                    onClick: () => onSelectNoteToEdit(note.id),
                  },
                  {
                    id: 'delete',
                    label: 'حذف',
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    tone: 'danger',
                    onClick: () => onRequestDelete(note),
                  },
                ]}
              />
              </div>
            </div>

            {/* Row 2: Quiet unboxed metadata line */}
            <div className="mt-1 flex items-center gap-1.5 min-w-0 text-[10px] font-medium text-neutral-400 dark:text-neutral-500">
              {dotColor && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
              )}
              <span className="truncate max-w-[140px] sm:max-w-[200px]">{folderLabel}</span>
              <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">·</span>
              <span className="tabular-nums whitespace-nowrap shrink-0">{displayDate}</span>
            </div>
          </div>

          {cardImages.length > 0 && (
            <div
              className="shrink-0 self-center"
              onClick={(e) => {
                e.stopPropagation();
                onOpenLightbox({
                  images: cardImages,
                  index: 0,
                  title: note.title || 'تصویر یادداشت',
                });
              }}
              title="برای نمایش تمام‌صفحه با قابلیت زوم کلیک کنید"
            >
              <div className="relative rounded-xl overflow-hidden w-10 h-10 sm:w-11 sm:h-11 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/60 dark:border-neutral-700/60 group/cardimg">
                <LazyCardThumbnail
                  src={cardImages[0]}
                  alt="تصویر یادداشت"
                  className="w-full h-full object-cover transition-transform duration-200 group-hover/cardimg:scale-105"
                />
                {cardImages.length > 1 && (
                  <div className="absolute bottom-0.5 left-0.5 px-1 py-0.5 rounded bg-black/65 text-white text-[9px] font-bold tabular-nums leading-none">
                    +{cardImages.length - 1}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </article>
    );
  }
);

const NotesOverviewComponent: React.FC<NotesOverviewProps> = ({
  notes,
  folders,
  studyFiles = [],
  onSelectNoteToEdit,
  onStartNewNote,
  onTogglePinNote,
  onDeleteNote,
  onOpenFileAtPage,
  onUpdateStickyNote,
  onDeleteStickyNote,
  onAddFolder,
  onUpdateFolder,
  onDeleteFolder,
  onTriggerNewFile,
  onActiveStudyTargetChange,
}) => {
  // Main Tab State: 'notes' (یادداشت‌ها) | 'tasks' (تسک‌ها) | 'sticky-notes' (استیکی‌نوت‌ها)
  const [activeTab, setActiveTab] = useState<'notes' | 'tasks' | 'sticky-notes'>('notes');
  const stickySpeech = useStickySpeech();
  const filteredStickyNotesRef = useRef<FileStickyNoteEntry[]>([]);
  const handleToggleStickySpeak = useCallback(
    (entry: FileStickyNoteEntry, displayTitle: string, rawContent: string) => {
      const queueSource =
        filteredStickyNotesRef.current.length > 0
          ? filteredStickyNotesRef.current
          : [entry];
      setStickySpeechQueue(
        queueSource.map((item) => {
          const data = getStickyDisplayData(item.note);
          return {
            id: item.note.id,
            title: data.displayTitle,
            text: buildStickySpeechText(data.displayTitle, item.note.content || data.rawContent),
          };
        })
      );
      const text = buildStickySpeechText(displayTitle, entry.note.content || rawContent);
      void toggleStickySpeech(entry.note.id, text);
    },
    []
  );

  // Sticky Notes Filter (by file)
  const [selectedFileId, setSelectedFileId] = useState<string>('all');

  // Standalone Notes Filter (by folder)
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');

  // Search input (immediate input state + deferred heavy filtering/highlighting)
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [searchResultLimit, setSearchResultLimit] = useState(50);

  // Incremental card rendering limits so switching tabs with hundreds of sticky notes/notes stays 60fps
  const [stickyCardLimit, setStickyCardLimit] = useState(CARD_BATCH_SIZE);
  const [noteCardLimit, setNoteCardLimit] = useState(CARD_BATCH_SIZE);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const stickyLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const noteLoadMoreRef = useRef<HTMLDivElement | null>(null);

  const handleSelectTab = useCallback((tab: 'notes' | 'tasks' | 'sticky-notes') => {
    setActiveTab(tab);
    setIsCategorySubmenuOpen(false);
    setIsFileSubmenuOpen(false);
    setSearchResultLimit(50);
    if (tab === 'sticky-notes') {
      setStickyCardLimit(CARD_BATCH_SIZE);
    } else if (tab === 'notes') {
      setNoteCardLimit(CARD_BATCH_SIZE);
    }
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, []);

  const handleSelectFileFilter = useCallback((fileId: string) => {
    setSelectedFileId(fileId);
    setStickyCardLimit(CARD_BATCH_SIZE);
    setSearchResultLimit(50);
    setIsFileSubmenuOpen(false);
  }, []);

  const handleSelectFolderFilter = useCallback((folderId: string) => {
    setSelectedFolderId(folderId);
    setNoteCardLimit(CARD_BATCH_SIZE);
    setSearchResultLimit(50);
    setIsCategorySubmenuOpen(false);
  }, []);

  useEffect(() => {
    setSearchResultLimit(50);
  }, [deferredSearchQuery]);

  // Sort State persisted in localStorage (مرتب‌سازی بر اساس جدیدترین، آخرین ویرایش، قدیمی‌ترین و الفبا)
  const [sortBy, setSortBy] = useState<NoteSortOption>(() => {
    try {
      const saved = localStorage.getItem(NOTES_SORT_STORAGE_KEY);
      if (saved && saved in NOTE_SORT_OPTIONS) return saved as NoteSortOption;
    } catch {}
    return 'newest';
  });
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
  const sortDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_SORT_STORAGE_KEY, sortBy);
    } catch {}
  }, [sortBy]);

  const [stickySortBy, setStickySortBy] = useState<StickySortOption>(() => {
    try {
      const saved = localStorage.getItem(STICKY_SORT_STORAGE_KEY);
      if (saved && saved in STICKY_SORT_OPTIONS) return saved as StickySortOption;
    } catch {}
    return 'newest';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STICKY_SORT_STORAGE_KEY, stickySortBy);
    } catch {}
  }, [stickySortBy]);

  // Category Submenu Dropdown Popover Anchor (زیرمجموعه کشویی دسته‌بندی‌ها دقیقاً مانند کتابخانه)
  const [isCategorySubmenuOpen, setIsCategorySubmenuOpen] = useState(false);
  const categorySubmenuRef = useRef<HTMLDivElement | null>(null);

  // File Submenu Dropdown Popover Anchor for Sticky Notes (زیرمجموعه کشویی فیلتر فایل‌ها)
  const [isFileSubmenuOpen, setIsFileSubmenuOpen] = useState(false);
  const fileSubmenuRef = useRef<HTMLDivElement | null>(null);

  // Close category, file & sort submenus on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (categorySubmenuRef.current && !categorySubmenuRef.current.contains(e.target as Node)) {
        setIsCategorySubmenuOpen(false);
      }
      if (fileSubmenuRef.current && !fileSubmenuRef.current.contains(e.target as Node)) {
        setIsFileSubmenuOpen(false);
      }
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target as Node)) {
        setIsSortDropdownOpen(false);
      }
    };
    if (isCategorySubmenuOpen || isFileSubmenuOpen || isSortDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }
  }, [isCategorySubmenuOpen, isFileSubmenuOpen, isSortDropdownOpen]);

  // Clean Reader Window Modal State (پنجره تمیز، شارپ و خلوت برای مرور و خواندن کامل)
  const [viewingItem, setViewingItem] = useState<ActiveViewerItem | null>(null);
  const [readerFontSize, setReaderFontSize] = useState<'normal' | 'large' | 'huge'>('normal');
  const viewerBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!viewingItem || !searchQuery.trim()) return;
    const timer = setTimeout(() => {
      const hit = viewerBodyRef.current?.querySelector('mark');
      if (hit) {
        const isEco = document.documentElement.classList.contains('eco-mode');
        hit.scrollIntoView({ block: 'center', behavior: isEco ? 'auto' : 'smooth' });
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [viewingItem, searchQuery]);

  // Fullscreen Zoom Lightbox State
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    index: number;
    title?: string;
  } | null>(null);

  // Sticky Note Edit Drawer
  const [editingStickyNote, setEditingStickyNote] = useState<FileStickyNoteEntry | null>(null);

  // Folder Management Modal State (ایجاد و ویرایش پوشه‌ها هماهنگ با دیزاین سراسری)
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<NoteFolder | null>(null);
  const [parentFolderIdInput, setParentFolderIdInput] = useState<string | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderColorInput, setFolderColorInput] = useState('#2563eb');
  const [folderToDelete, setFolderToDelete] = useState<NoteFolder | null>(null);

  // Delete Confirmations
  const [deletingStickyNote, setDeletingStickyNote] = useState<FileStickyNoteEntry | null>(null);
  const [deletingNote, setDeletingNote] = useState<NoteItem | null>(null);
  const [deletingTask, setDeletingTask] = useState<StudyTask | null>(null);
  const [isConfirmClearCompletedTasksOpen, setIsConfirmClearCompletedTasksOpen] = useState(false);

  // Copy toast notification
  const [copiedToast, setCopiedToast] = useState<string | null>(null);
  const copyToastTimerRef = useRef<number | null>(null);
  const taskCompleteTimersRef = useRef<number[]>([]);

  const showCopyToast = useCallback((msg: string) => {
    setCopiedToast(msg);
    if (copyToastTimerRef.current !== null) {
      window.clearTimeout(copyToastTimerRef.current);
    }
    copyToastTimerRef.current = window.setTimeout(() => {
      setCopiedToast(null);
      copyToastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (copyToastTimerRef.current !== null) {
        window.clearTimeout(copyToastTimerRef.current);
      }
      taskCompleteTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      taskCompleteTimersRef.current = [];
    };
  }, []);

  // Tasks State & Operations (تسک‌های مطالعه با محیط خلوت، تمیز و امکان ثبت آسان)
  const [tasks, setTasks] = useState<StudyTask[]>(() => getAllTasksFromStorage());
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<StudyTask | null>(null);
  const [taskTitleInput, setTaskTitleInput] = useState('');
  const [taskDescInput, setTaskDescInput] = useState('');
  const [taskPriorityInput, setTaskPriorityInput] = useState<'low' | 'medium' | 'high'>('medium');
  const [taskDueDateInput, setTaskDueDateInput] = useState('');
  const [animatingTaskIds, setAnimatingTaskIds] = useState<Record<string, boolean>>({});

  // Handle Escape key to close any active modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxState) {
          setLightboxState(null);
          return;
        }
        if (isCategorySubmenuOpen) {
          setIsCategorySubmenuOpen(false);
          return;
        }
        if (isSortDropdownOpen) {
          setIsSortDropdownOpen(false);
          return;
        }
        if (isTaskModalOpen) setIsTaskModalOpen(false);
        if (viewingItem) setViewingItem(null);
        if (isFolderModalOpen) setIsFolderModalOpen(false);
        if (editingStickyNote) setEditingStickyNote(null);
        if (folderToDelete) setFolderToDelete(null);
        if (deletingStickyNote) setDeletingStickyNote(null);
        if (deletingNote) setDeletingNote(null);
        if (deletingTask) setDeletingTask(null);
        if (isConfirmClearCompletedTasksOpen) setIsConfirmClearCompletedTasksOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxState, isCategorySubmenuOpen, isSortDropdownOpen, isTaskModalOpen, viewingItem, isFolderModalOpen, editingStickyNote, folderToDelete, deletingStickyNote, deletingNote, deletingTask, isConfirmClearCompletedTasksOpen]);

  // Persist tasks whenever changed (skip redundant initial mount write)
  const didMountTasksRef = useRef(false);
  useEffect(() => {
    if (!didMountTasksRef.current) {
      didMountTasksRef.current = true;
      return;
    }
    saveAllTasksToStorage(tasks);
  }, [tasks]);

  const activeTasks = useMemo(() => {
    const priorityWeights: Record<string, number> = { high: 3, medium: 2, low: 1 };
    const decorated = tasks
      .filter((t) => !t.completed)
      .map((t) => ({
        task: t,
        weight: priorityWeights[t.priority || 'medium'] || 2,
        time: new Date(t.createdAt).getTime() || 0,
      }));
    decorated.sort((a, b) => (b.weight !== a.weight ? b.weight - a.weight : b.time - a.time));
    return decorated.map((item) => item.task);
  }, [tasks]);

  const completedTasks = useMemo(() => {
    return tasks
      .filter((t) => t.completed)
      .sort((a, b) => {
        const timeA = a.completedAt || a.createdAt;
        const timeB = b.completedAt || b.createdAt;
        return new Date(timeB).getTime() - new Date(timeA).getTime();
      });
  }, [tasks]);

  const activeTasksCount = activeTasks.length;
  const completedTasksCount = completedTasks.length;

  const handleToggleTask = (taskId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    if (!task.completed) {
      // پخش صدای دیرینگ مینیمال و آرام‌بخش با وب آودیو
      playTaskCompleteSound(0.6);

      // فعال‌سازی انیمیشن اسلایدی و مشکی شدن کارت قبل از انتقال
      setAnimatingTaskIds((prev) => ({ ...prev, [taskId]: true }));
      const timerId = window.setTimeout(() => {
        taskCompleteTimersRef.current = taskCompleteTimersRef.current.filter((id) => id !== timerId);
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  completed: true,
                  completedAt: toEnglishDigits(new Date().toLocaleTimeString('fa-IR-u-nu-latn', { hour: '2-digit', minute: '2-digit' })),
                  completedTimestamp: new Date().toISOString(),
                }
              : t
          )
        );
        setAnimatingTaskIds((prev) => {
          const next = { ...prev };
          delete next[taskId];
          return next;
        });
        showCopyToast('تسک تکمیل شد و به ستون چپ منتقل گردید');
      }, 480);
      taskCompleteTimersRef.current.push(timerId);
    } else {
      // پخش صدای ملایم برای بازگردانی تسک
      playTaskUndoSound(0.35);

      // بازگردانی از ستون انجام‌شده‌ها به لیست فعال
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                completed: false,
                completedAt: undefined,
                completedTimestamp: undefined,
              }
            : t
        )
      );
      showCopyToast('تسک مجدداً به لیست کارهای فعال اضافه شد');
    }
  };

  const handleConfirmDeleteTask = () => {
    if (!deletingTask) return;
    setTasks((prev) => prev.filter((t) => t.id !== deletingTask.id));
    setDeletingTask(null);
    showCopyToast('تسک حذف شد');
  };

  const handleOpenAddTaskModal = () => {
    setEditingTask(null);
    setTaskTitleInput('');
    setTaskDescInput('');
    setTaskPriorityInput('medium');
    setTaskDueDateInput('');
    setIsTaskModalOpen(true);
  };

  const handleOpenEditTaskModal = (task: StudyTask) => {
    setEditingTask(task);
    setTaskTitleInput(task.title);
    setTaskDescInput(task.description || '');
    setTaskPriorityInput(task.priority || 'medium');
    setTaskDueDateInput(task.dueDate || '');
    setIsTaskModalOpen(true);
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = taskTitleInput.trim();
    if (!trimmed) return;

    if (editingTask) {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === editingTask.id
            ? {
                ...t,
                title: trimmed,
                description: taskDescInput.trim() || undefined,
                priority: taskPriorityInput,
                dueDate: taskDueDateInput.trim() || undefined,
              }
            : t
        )
      );
      showCopyToast('تسک بروزرسانی شد');
    } else {
      const newTask: StudyTask = {
        id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        title: trimmed,
        description: taskDescInput.trim() || undefined,
        completed: false,
        priority: taskPriorityInput,
        dueDate: taskDueDateInput.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      setTasks((prev) => [newTask, ...prev]);
      showCopyToast('تسک جدید اضافه شد');
    }

    setIsTaskModalOpen(false);
  };

  const handleConfirmClearCompletedTasks = () => {
    setTasks((prev) => prev.filter((t) => !t.completed));
    setIsConfirmClearCompletedTasksOpen(false);
    showCopyToast('تسک‌های انجام‌شده پاکسازی شدند');
  };

  // Organize root folders and subcategories map
  const rootFolders = useMemo(() => {
    return folders.filter((f) => !f.parentId || !folders.some((p) => p.id === f.parentId));
  }, [folders]);

  const subfoldersMap = useMemo(() => {
    const map: Record<string, NoteFolder[]> = {};
    folders.forEach((f) => {
      if (f.parentId) {
        if (!map[f.parentId]) map[f.parentId] = [];
        map[f.parentId].push(f);
      }
    });
    return map;
  }, [folders]);

  // Flatten & index sticky notes once per studyFiles update (decoupled from sortBy)
  const rawStickyEntries = useMemo(() => {
    const items: {
      entry: FileStickyNoteEntry;
      time: number;
      numId: number;
      idStr: string;
    }[] = [];

    const seenExactKeys = new Set<string>();
    (studyFiles || []).forEach((file) => {
      const notesList = file.stickyNotes;
      if (!notesList || notesList.length === 0) return;
      for (let i = 0; i < notesList.length; i++) {
        const note = notesList[i];
        if (!note) continue;
        const rawId = note.id !== undefined && note.id !== null ? String(note.id).trim() : '';
        const normalizedPage = Number(note.pageNumber) || 1;
        const idStr = rawId || `legacy_${file.id}_${normalizedPage}_${i}`;
        const normalizedNote =
          rawId && note.pageNumber === normalizedPage
            ? note
            : { ...note, id: idStr, pageNumber: normalizedPage };
        const rx = Math.round((note.x || 0) * 100);
        const ry = Math.round((note.y || 0) * 100);
        const exactKey = `${file.id}::${idStr}::${normalizedPage}::${(note.title || '').trim()}::${(note.content || '').trim()}::${rx}::${ry}`;
        if (seenExactKeys.has(exactKey)) continue;
        seenExactKeys.add(exactKey);
        const idMatch = idStr.match(/(\d{10,14})/);
        items.push({
          entry: {
            fileId: file.id,
            fileName: file.name,
            file,
            note: normalizedNote,
          },
          time: extractTimestampFromAny(idStr, note.createdAt),
          numId: idMatch ? Number(idMatch[1]) : 0,
          idStr,
        });
      }
    });

    return items;
  }, [studyFiles]);

  // Sort sticky notes in O(N log N) over lightweight pre-indexed metadata
  const allStickyNotes: FileStickyNoteEntry[] = useMemo(() => {
    const items = rawStickyEntries.slice();
    items.sort((a, b) => {
      if (stickySortBy === 'page-asc' || stickySortBy === 'page-desc') {
        if (a.entry.fileName !== b.entry.fileName) {
          return a.entry.fileName.localeCompare(b.entry.fileName, 'fa');
        }
        const pageA = Number(a.entry.note.pageNumber) || 1;
        const pageB = Number(b.entry.note.pageNumber) || 1;
        if (pageA !== pageB) {
          return stickySortBy === 'page-asc' ? pageA - pageB : pageB - pageA;
        }
        if (a.time !== b.time) return b.time - a.time;
        return a.idStr.localeCompare(b.idStr, undefined, { numeric: true });
      }
      if (stickySortBy === 'newest') {
        if (a.time !== b.time) return b.time - a.time;
        if (a.numId !== b.numId) return b.numId - a.numId;
        if (a.idStr !== b.idStr) {
          const idComp = b.idStr.localeCompare(a.idStr, undefined, { numeric: true });
          if (idComp !== 0) return idComp;
        }
        return (b.entry.note.pageNumber || 1) - (a.entry.note.pageNumber || 1);
      } else if (stickySortBy === 'oldest') {
        if (a.time !== b.time) return a.time - b.time;
        if (a.numId !== b.numId) return a.numId - b.numId;
        if (a.idStr !== b.idStr) {
          const idComp = a.idStr.localeCompare(b.idStr, undefined, { numeric: true });
          if (idComp !== 0) return idComp;
        }
        return (a.entry.note.pageNumber || 1) - (b.entry.note.pageNumber || 1);
      }

      if (a.entry.fileName !== b.entry.fileName) {
        return a.entry.fileName.localeCompare(b.entry.fileName, 'fa');
      }
      return (a.entry.note.pageNumber || 1) - (b.entry.note.pageNumber || 1);
    });

    return items.map((item) => item.entry);
  }, [rawStickyEntries, stickySortBy]);

  useEffect(() => {
    return () => {
      onActiveStudyTargetChange?.(null);
    };
  }, [onActiveStudyTargetChange]);

  // Unique files that have sticky notes (independent of sortBy)
  const filesWithStickyNotes = useMemo(() => {
    const fileMap = new Map<string, { id: string; name: string; count: number }>();
    for (let i = 0; i < rawStickyEntries.length; i++) {
      const entry = rawStickyEntries[i].entry;
      const existing = fileMap.get(entry.fileId);
      if (existing) {
        existing.count += 1;
      } else {
        fileMap.set(entry.fileId, {
          id: entry.fileId,
          name: entry.fileName,
          count: 1,
        });
      }
    }
    return Array.from(fileMap.values());
  }, [rawStickyEntries]);

  // Active selected file info for sticky notes filter button label
  const activeSelectedFile = useMemo(() => {
    if (selectedFileId === 'all') return null;
    return filesWithStickyNotes.find((f) => f.id === selectedFileId) || null;
  }, [selectedFileId, filesWithStickyNotes]);

  // Reset stale file filter if the filtered file ID changed (e.g. after duplicate merge or delete)
  useEffect(() => {
    if (selectedFileId !== 'all' && !filesWithStickyNotes.some((f) => f.id === selectedFileId)) {
      setSelectedFileId('all');
    }
  }, [selectedFileId, filesWithStickyNotes]);

  // Count notes per folder with hierarchy rollup
  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: notes.length,
      uncategorized: notes.filter((n) => !n.folderId && !n.category).length,
    };
    folders.forEach((f) => {
      const familyIds = getFolderAndDescendantIds(f.id, folders);
      const folderNameLower = f.name?.trim().toLowerCase();
      counts[f.id] = notes.filter((n) => {
        if (n.folderId && familyIds.includes(n.folderId)) return true;
        if (n.category && folderNameLower && n.category.trim().toLowerCase() === folderNameLower) return true;
        return false;
      }).length;
      counts[`${f.id}_direct`] = notes.filter((n) => {
        if (n.folderId === f.id) return true;
        if (!n.folderId && n.category && folderNameLower && n.category.trim().toLowerCase() === folderNameLower) return true;
        return false;
      }).length;
    });
    return counts;
  }, [notes, folders]);

  // Active selected folder info for breadcrumb display
  const activeSelectedFolder = useMemo(() => {
    if (selectedFolderId === 'all') return null;
    if (selectedFolderId === 'uncategorized') {
      return {
        id: 'uncategorized',
        name: 'عمومی (بدون پوشه)',
        color: '#737373',
        breadcrumb: 'عمومی و بدون پوشه',
        parent: null,
      };
    }
    const curr = folders.find((f) => f.id === selectedFolderId);
    if (!curr) return null;
    const parent = curr.parentId ? folders.find((f) => f.id === curr.parentId) : null;
    return {
      id: curr.id,
      folder: curr,
      parent,
      name: curr.name,
      breadcrumb: parent ? `${parent.name} › ${curr.name}` : curr.name,
      color: curr.color || '#2563eb',
    };
  }, [selectedFolderId, folders]);

  useEffect(() => {
    if (!onActiveStudyTargetChange) return;

    const notifyTarget = (target: ActiveStudyTarget | null) => {
      startTransition(() => {
        onActiveStudyTargetChange(target);
      });
    };

    if (editingStickyNote) {
      const norm = normalizeFileName(editingStickyNote.fileName);
      notifyTarget({
        key: norm ? `sticky-file:${norm}` : `sticky:${editingStickyNote.note.id}`,
        kind: 'sticky',
        title: editingStickyNote.fileName || editingStickyNote.note.title || 'استیکی نوت',
        fileName: editingStickyNote.fileName,
      });
      return;
    }

    if (viewingItem) {
      if (viewingItem.type === 'sticky') {
        const stickyFileName = viewingItem.originalEntry?.fileName;
        const norm = stickyFileName ? normalizeFileName(stickyFileName) : '';
        notifyTarget({
          key: norm ? `sticky-file:${norm}` : `sticky:${viewingItem.id}`,
          kind: 'sticky',
          title: stickyFileName || viewingItem.title || 'استیکی نوت',
          fileName: stickyFileName,
        });
      } else {
        const attachedFileName = viewingItem.originalNote?.attachedFileName;
        const noteLabel = `یادداشت: ${viewingItem.title || 'بدون عنوان'}`;
        notifyTarget({
          key: `note:${viewingItem.id}`,
          kind: 'note',
          title: noteLabel,
          fileName: attachedFileName || noteLabel,
        });
      }
      return;
    }

    if (activeTab === 'sticky-notes') {
      if (rawStickyEntries.length === 0) {
        notifyTarget(null);
        return;
      }
      if (activeSelectedFile) {
        const norm = normalizeFileName(activeSelectedFile.name);
        notifyTarget({
          key: norm ? `sticky-file:${norm}` : `sticky-file-id:${activeSelectedFile.id}`,
          kind: 'sticky',
          title: activeSelectedFile.name,
          fileName: activeSelectedFile.name,
        });
        return;
      }
      notifyTarget({
        key: 'sticky:overview',
        kind: 'sticky',
        title: 'مرور استیکی نوت‌ها',
        fileName: 'مرور استیکی نوت‌ها',
      });
      return;
    }

    if (activeTab === 'notes') {
      if (notes.length === 0) {
        notifyTarget(null);
        return;
      }
      if (activeSelectedFolder) {
        const folderLabel = `یادداشت‌های ${activeSelectedFolder.name}`;
        notifyTarget({
          key: `note:folder:${activeSelectedFolder.id}`,
          kind: 'note',
          title: folderLabel,
          fileName: folderLabel,
        });
        return;
      }
      notifyTarget({
        key: 'note:overview',
        kind: 'note',
        title: 'مرور یادداشت‌ها',
        fileName: 'مرور یادداشت‌ها',
      });
      return;
    }

    notifyTarget(null);
  }, [
    activeTab,
    editingStickyNote,
    viewingItem,
    activeSelectedFile,
    activeSelectedFolder,
    rawStickyEntries.length,
    notes.length,
    onActiveStudyTargetChange,
  ]);

  // Fast O(1) folder lookup maps (zero HTML parsing on mount!)
  const { folderById, folderByName } = useMemo(() => {
    const byId = new Map<string, NoteFolder>();
    const byName = new Map<string, NoteFolder>();
    for (const f of folders) {
      byId.set(f.id, f);
      byName.set(f.name.trim().toLowerCase(), f);
    }
    return { folderById: byId, folderByName: byName };
  }, [folders]);

  const hasDeferredSearch = Boolean(deferredSearchQuery.trim());

  // Lazy search normalization indexes: ONLY built when the user actually types a search query, backed by WeakMap caches
  const stickySearchIndexMap = useMemo(() => {
    const map = new Map<
      string,
      {
        normTitle: string;
        normContent: string;
        normFileName: string;
        normPage: string;
        searchableText: string;
      }
    >();
    if (!hasDeferredSearch) return map;

    for (const entry of allStickyNotes) {
      const key = `${entry.fileId}-${entry.note.id}-${entry.note.pageNumber || 1}`;
      const contentRef = entry.note.content || '';
      const cached = STICKY_SEARCH_CACHE.get(entry.note);
      if (
        cached &&
        cached.contentRef === contentRef &&
        cached.titleRef === entry.note.title &&
        cached.pageRef === entry.note.pageNumber &&
        cached.fileNameRef === entry.fileName
      ) {
        map.set(key, cached);
        continue;
      }
      const { rawContent, displayTitle } = getStickyDisplayData(entry.note);
      const normTitle = normalizePersianSearchText(displayTitle);
      const normContent = normalizePersianSearchText(rawContent);
      const normFileName = normalizePersianSearchText(entry.fileName || '');
      const normPage = normalizePersianSearchText(String(entry.note.pageNumber || ''));
      const computed = {
        contentRef,
        titleRef: entry.note.title,
        pageRef: entry.note.pageNumber,
        fileNameRef: entry.fileName,
        normTitle,
        normContent,
        normFileName,
        normPage,
        searchableText: `${normTitle} ${normContent} ${normFileName} صفحه ${normPage} ص ${normPage} ${normPage}`,
      };
      STICKY_SEARCH_CACHE.set(entry.note, computed);
      map.set(key, computed);
    }
    return map;
  }, [allStickyNotes, hasDeferredSearch]);

  const noteSearchIndexMap = useMemo(() => {
    const map = new Map<
      string,
      {
        searchContent: string;
        normTitle: string;
        normFolder: string;
        searchableText: string;
      }
    >();
    if (!hasDeferredSearch) return map;

    for (const note of notes) {
      const folder =
        (note.folderId ? folderById.get(note.folderId) : undefined) ||
        (note.category ? folderByName.get(note.category.trim().toLowerCase()) : undefined);
      const folderName = folder?.name || note.category || '';
      const contentRef = note.content || '';
      const titleRef = note.title || '';
      const cached = NOTE_SEARCH_CACHE.get(note);
      if (
        cached &&
        cached.contentRef === contentRef &&
        cached.titleRef === titleRef &&
        cached.folderNameRef === folderName
      ) {
        map.set(note.id, cached);
        continue;
      }
      const { preview } = getNoteDisplayData(note);
      const searchContent = normalizePersianSearchText(preview);
      const normTitle = normalizePersianSearchText(titleRef);
      const normFolder = normalizePersianSearchText(folderName);
      const computed = {
        contentRef,
        titleRef,
        folderNameRef: folderName,
        searchContent,
        normTitle,
        normFolder,
        searchableText: `${normTitle} ${searchContent} ${normFolder}`,
      };
      NOTE_SEARCH_CACHE.set(note, computed);
      map.set(note.id, computed);
    }
    return map;
  }, [notes, folderById, folderByName, hasDeferredSearch]);

  // Filtered Sticky Notes (بدون تاخیر؛ فیلتر معمولی بدون کوچک‌ترین پردازش متنی اضافی انجام می‌شود)
  const { filteredStickyNotes, stickySearchMetaMap } = useMemo(() => {
    const trimmedQuery = deferredSearchQuery.trim();
    const normalizedQuery = trimmedQuery ? normalizePersianSearchText(trimmedQuery) : '';
    const queryTokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];
    const metaMap = new Map<
      string,
      {
        matchAnalysis: SearchMatchAnalysis;
      }
    >();

    const matched =
      selectedFileId === 'all' && queryTokens.length === 0
        ? allStickyNotes
        : allStickyNotes.filter((entry) => {
            if (selectedFileId !== 'all' && entry.fileId !== selectedFileId) {
              return false;
            }
            if (queryTokens.length > 0) {
              const key = `${entry.fileId}-${entry.note.id}-${entry.note.pageNumber || 1}`;
              const searchIdx = stickySearchIndexMap.get(key);
              const searchableText = searchIdx
                ? searchIdx.searchableText
                : normalizePersianSearchText(
                    `${entry.note.title || ''} ${getStickyDisplayData(entry.note).rawContent} ${entry.fileName || ''} ص ${entry.note.pageNumber || ''}`
                  );
              for (let i = 0; i < queryTokens.length; i++) {
                if (!searchableText.includes(queryTokens[i])) return false;
              }
            }
            return true;
          });

    if (queryTokens.length === 0) {
      return { filteredStickyNotes: matched, stickySearchMetaMap: metaMap };
    }

    const scored = matched.map((entry) => {
      const key = `${entry.fileId}-${entry.note.id}-${entry.note.pageNumber || 1}`;
      const searchIdx = stickySearchIndexMap.get(key);
      const { rawContent, displayTitle } = getStickyDisplayData(entry.note);
      const matchAnalysis = analyzeSearchMatch(
        {
          title: displayTitle,
          content: rawContent,
          metaLabel: entry.fileName,
          pageLabel: String(entry.note.pageNumber || ''),
        },
        trimmedQuery,
        searchIdx
          ? {
              title: searchIdx.normTitle,
              content: searchIdx.normContent,
              meta: searchIdx.normFileName,
              page: searchIdx.normPage,
            }
          : undefined
      );
      metaMap.set(key, {
        matchAnalysis,
      });
      return { entry, score: matchAnalysis.relevanceScore };
    });

    scored.sort((a, b) => b.score - a.score);
    const sortedEntries = scored.map((s) => s.entry);

    return { filteredStickyNotes: sortedEntries, stickySearchMetaMap: metaMap };
  }, [allStickyNotes, stickySearchIndexMap, selectedFileId, deferredSearchQuery]);

  // Filtered Standalone Notes (سریع و بدون تاخیر)
  const { filteredNotes, noteSearchMetaMap } = useMemo(() => {
    const trimmedQuery = deferredSearchQuery.trim();
    const normalizedQuery = trimmedQuery ? normalizePersianSearchText(trimmedQuery) : '';
    const queryTokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];
    const metaMap = new Map<
      string,
      {
        matchAnalysis: SearchMatchAnalysis;
      }
    >();

    const allowedFolderIds =
      selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized'
        ? getFolderAndDescendantIds(selectedFolderId, folders)
        : null;
    const targetFolder =
      selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized'
        ? folderById.get(selectedFolderId)
        : undefined;
    const targetNameLower = targetFolder?.name?.trim().toLowerCase();

    const matched = notes.filter((note) => {
      if (selectedFolderId !== 'all') {
        if (selectedFolderId === 'uncategorized') {
          if (note.folderId || note.category) return false;
        } else {
          const matchesCategoryName =
            targetNameLower &&
            note.category &&
            note.category.trim().toLowerCase() === targetNameLower;
          const matchesFolderId = note.folderId && allowedFolderIds?.includes(note.folderId);
          if (!matchesFolderId && !matchesCategoryName) {
            return false;
          }
        }
      }
      if (queryTokens.length > 0) {
        const searchIdx = noteSearchIndexMap.get(note.id);
        const searchableText = searchIdx
          ? searchIdx.searchableText
          : normalizePersianSearchText(`${note.title || ''} ${getNoteDisplayData(note).preview} ${note.category || ''}`);
        for (let i = 0; i < queryTokens.length; i++) {
          if (!searchableText.includes(queryTokens[i])) return false;
        }
      }
      return true;
    });

    if (queryTokens.length > 0) {
      const scored = matched.map((note) => {
        const searchIdx = noteSearchIndexMap.get(note.id);
        const { preview } = getNoteDisplayData(note);
        const matchAnalysis = analyzeSearchMatch(
          {
            title: note.title || '',
            content: preview,
            metaLabel: note.category || '',
          },
          trimmedQuery,
          searchIdx
            ? {
                title: searchIdx.normTitle,
                content: searchIdx.searchContent,
                meta: searchIdx.normFolder,
              }
            : undefined
        );
        metaMap.set(note.id, {
          matchAnalysis,
        });
        return {
          note,
          score: matchAnalysis.relevanceScore,
          time: getNoteTimestamp(note),
        };
      });

      scored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.note.isPinned && !b.note.isPinned) return -1;
        if (!a.note.isPinned && b.note.isPinned) return 1;
        return b.time - a.time;
      });

      return { filteredNotes: scored.map((s) => s.note), noteSearchMetaMap: metaMap };
    }

    const withTimes = matched.map((note) => {
      const idStr = String(note.id);
      const idMatch = idStr.match(/(\d{10,14})/);
      return {
        note,
        time: getNoteTimestamp(note),
        numId: idMatch ? Number(idMatch[1]) : 0,
      };
    });

    withTimes.sort((a, b) => {
      if (a.note.isPinned && !b.note.isPinned) return -1;
      if (!a.note.isPinned && b.note.isPinned) return 1;

      if (sortBy === 'newest') {
        if (a.time !== b.time) return b.time - a.time;
        if (a.numId !== b.numId) return b.numId - a.numId;
        return String(b.note.id).localeCompare(String(a.note.id), undefined, { numeric: true });
      } else if (sortBy === 'oldest') {
        if (a.time !== b.time) return a.time - b.time;
        if (a.numId !== b.numId) return a.numId - b.numId;
        return String(a.note.id).localeCompare(String(b.note.id), undefined, { numeric: true });
      }
      return 0;
    });

    return { filteredNotes: withTimes.map((item) => item.note), noteSearchMetaMap: metaMap };
  }, [notes, folderById, noteSearchIndexMap, selectedFolderId, deferredSearchQuery, folders, sortBy]);

  // Automatic incremental batch loading as user scrolls
  useEffect(() => {
    if (activeTab !== 'sticky-notes' || hasDeferredSearch) return;
    if (stickyCardLimit >= filteredStickyNotes.length) return;
    const sentinel = stickyLoadMoreRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          startTransition(() => {
            setStickyCardLimit((prev) => Math.min(prev + CARD_BATCH_SIZE, filteredStickyNotes.length));
          });
        }
      },
      {
        root: mainScrollRef.current,
        rootMargin: '450px 0px',
      }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab, hasDeferredSearch, stickyCardLimit, filteredStickyNotes.length]);

  useEffect(() => {
    if (activeTab !== 'notes' || hasDeferredSearch) return;
    if (noteCardLimit >= filteredNotes.length) return;
    const sentinel = noteLoadMoreRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          startTransition(() => {
            setNoteCardLimit((prev) => Math.min(prev + CARD_BATCH_SIZE, filteredNotes.length));
          });
        }
      },
      {
        root: mainScrollRef.current,
        rootMargin: '450px 0px',
      }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab, hasDeferredSearch, noteCardLimit, filteredNotes.length]);

  // Open Clean Viewer for a Sticky Note
  const handleOpenStickyViewer = useCallback((entry: FileStickyNoteEntry) => {
    const { rawContent, displayTitle } = getStickyDisplayData(entry.note);
    setViewingItem({
      type: 'sticky',
      id: entry.note.id,
      title: displayTitle,
      content: rawContent,
      rawHtml: normalizeStickyContentToHtml(entry.note.content || ''),
      sourceLabel: entry.fileName,
      pageNumber: entry.note.pageNumber,
      color: entry.note.color,
      textColor: '#000000',
      date: entry.note.createdAt,
      originalEntry: entry,
      isBold: entry.note.isBold,
      imageUrl: entry.note.imageUrl,
      images: entry.note.images && entry.note.images.length > 0 ? entry.note.images : (entry.note.imageUrl ? [entry.note.imageUrl] : []),
    });
  }, []);

  useEffect(() => {
    filteredStickyNotesRef.current = filteredStickyNotes;
  }, [filteredStickyNotes]);

  useEffect(() => {
    if (!viewingItem || viewingItem.type !== 'sticky') return;
    setStickyAutoAdvanceListener((nextNoteId) => {
      const nextEntry = filteredStickyNotesRef.current.find(
        (item) => item.note.id === nextNoteId
      );
      if (nextEntry) {
        handleOpenStickyViewer(nextEntry);
      }
    });
    return () => {
      setStickyAutoAdvanceListener(null);
    };
  }, [viewingItem, handleOpenStickyViewer]);

  // Open Clean Viewer for a Standalone Note
  const handleOpenNoteViewer = useCallback((note: NoteItem) => {
    const folder =
      (note.folderId ? folderById.get(note.folderId) : undefined) ||
      (note.category ? folderByName.get(note.category.trim().toLowerCase()) : undefined);
    const { preview } = getNoteDisplayData(note);
    setViewingItem({
      type: 'note',
      id: note.id,
      title: note.title || 'بدون عنوان',
      content: preview,
      rawHtml: normalizeStickyContentToHtml(note.content || ''),
      sourceLabel: folder ? folder.name : (note.category || 'عمومی'),
      date: note.updatedAt || note.createdAt,
      originalNote: note,
    });
  }, [folderById, folderByName]);

  // Open Edit Drawer for Sticky Note
  const handleOpenEditStickyNote = useCallback((entry: FileStickyNoteEntry, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingStickyNote(entry);
  }, []);

  const editingFileStickyNotes = useMemo(() => {
    if (!editingStickyNote) return undefined;
    return allStickyNotes
      .filter((e) => e.fileId === editingStickyNote.fileId)
      .map((e) => e.note);
  }, [editingStickyNote, allStickyNotes]);

  const handleCloseStickyDrawer = useCallback(() => {
    setEditingStickyNote(null);
  }, []);

  const handleUpdateStickyDrawer = useCallback(
    (updatedNote: StickyNoteItem) => {
      if (!editingStickyNote || !onUpdateStickyNote) return;
      onUpdateStickyNote(editingStickyNote.fileId, updatedNote);
      setViewingItem((prev) => {
        if (!prev || prev.id !== updatedNote.id) return prev;
        return {
          ...prev,
          title: cleanPlainTitleText(updatedNote.title || `یادداشت صفحه ${updatedNote.pageNumber}`),
          content: htmlToCleanPlainText(updatedNote.content || ''),
          rawHtml: normalizeStickyContentToHtml(updatedNote.content || ''),
          color: updatedNote.color,
          textColor: '#000000',
          isBold: updatedNote.isBold,
          imageUrl: updatedNote.imageUrl,
          images:
            updatedNote.images && updatedNote.images.length > 0
              ? updatedNote.images
              : updatedNote.imageUrl
              ? [updatedNote.imageUrl]
              : [],
        };
      });
      showCopyToast('تغییرات ذخیره شد');
    },
    [editingStickyNote, onUpdateStickyNote, showCopyToast]
  );

  const handleDeleteStickyDrawer = useCallback(
    (noteId: string) => {
      if (!editingStickyNote || !onDeleteStickyNote) return;
      onDeleteStickyNote(editingStickyNote.fileId, noteId);
      setViewingItem((prev) => (prev?.id === noteId ? null : prev));
      setEditingStickyNote(null);
      showCopyToast('استیکی‌نوت حذف شد');
    },
    [editingStickyNote, onDeleteStickyNote, showCopyToast]
  );

  const handleSelectStickyDrawerNote = useCallback(
    (note: StickyNoteItem) => {
      const entry = allStickyNotes.find((e) => e.note.id === note.id);
      if (entry) {
        setEditingStickyNote(entry);
      }
    },
    [allStickyNotes]
  );

  const handleNavigateStickyDrawerPage = useMemo(() => {
    if (!onOpenFileAtPage || !editingStickyNote) return undefined;
    const targetFile = editingStickyNote.file;
    return (pageNum: number) => onOpenFileAtPage(targetFile, pageNum);
  }, [onOpenFileAtPage, editingStickyNote]);

  // Confirm delete sticky note
  const handleConfirmDeleteStickyNote = () => {
    if (!deletingStickyNote || !onDeleteStickyNote) return;
    onDeleteStickyNote(deletingStickyNote.fileId, deletingStickyNote.note.id);
    if (viewingItem?.id === deletingStickyNote.note.id) {
      setViewingItem(null);
    }
    setDeletingStickyNote(null);
    showCopyToast('استیکی‌نوت حذف شد');
  };

  // Confirm delete standalone note
  const handleConfirmDeleteNote = () => {
    if (!deletingNote) return;
    onDeleteNote(deletingNote.id);
    if (viewingItem?.id === deletingNote.id) {
      setViewingItem(null);
    }
    setDeletingNote(null);
    showCopyToast('یادداشت حذف شد');
  };

  // Copy to clipboard helper
  const handleCopyText = useCallback((text: string, label: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    showCopyToast(`${label} کپی شد`);
  }, [showCopyToast]);

  // Folder management handlers
  const handleOpenAddFolder = (initialParentId: string | null = null) => {
    setEditingFolder(null);
    setParentFolderIdInput(initialParentId);
    setFolderNameInput('');
    setFolderColorInput('#2563eb');
    setIsFolderModalOpen(true);
  };

  const handleOpenEditFolder = (f: NoteFolder, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingFolder(f);
    setParentFolderIdInput(f.parentId || null);
    setFolderNameInput(f.name);
    setFolderColorInput(f.color || '#2563eb');
    setIsFolderModalOpen(true);
  };

  const handleSaveFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const name = folderNameInput.trim();
    if (!name) return;

    if (editingFolder) {
      if (onUpdateFolder) {
        onUpdateFolder(editingFolder.id, name, folderColorInput, parentFolderIdInput);
      }
    } else {
      if (onAddFolder) {
        onAddFolder({
          name,
          color: folderColorInput,
          parentId: parentFolderIdInput,
        });
      }
    }
    setIsFolderModalOpen(false);
  };

  const handleConfirmDeleteFolder = () => {
    if (!folderToDelete) return;
    if (onDeleteFolder) {
      onDeleteFolder(folderToDelete.id);
    }
    if (selectedFolderId === folderToDelete.id) {
      handleSelectFolderFilter('all');
    }
    setFolderToDelete(null);
    showCopyToast('پوشه حذف شد');
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#f1f2f4] dark:bg-neutral-950 overflow-hidden relative select-none font-sans" dir="rtl">
      {/* 1. Unified Studio Header + Integrated Command Strip */}
      <div
        className={`bg-white/85 dark:bg-neutral-900/85 backdrop-blur-md border-b border-neutral-200/70 dark:border-neutral-800/80 shrink-0 relative select-none ${
          isCategorySubmenuOpen || isFileSubmenuOpen || isSortDropdownOpen ? 'z-40' : 'z-20'
        }`}
      >
        <header className="px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Section Identity */}
            <div className="flex items-center justify-between gap-3 min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="app-accent-soft w-9 h-9 sm:w-10 sm:h-10 rounded-2xl border flex items-center justify-center shrink-0 transition-colors">
                  {activeTab === 'tasks' ? (
                    <CheckSquare className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                  ) : activeTab === 'sticky-notes' ? (
                    <StickyNote className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                  ) : (
                    <FileText className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h1 className="text-base sm:text-lg font-extrabold text-neutral-950 dark:text-neutral-50 tracking-tight whitespace-nowrap truncate leading-tight">
                    یادداشت‌ها
                  </h1>
                  <p className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 whitespace-nowrap truncate">
                    {activeTab === 'tasks'
                      ? 'وظایف و اولویت‌های روزانه'
                      : activeTab === 'sticky-notes'
                      ? 'یادداشت‌های حاشیه‌ای'
                      : 'یادداشت‌های شخصی و پوشه‌ها'}
                  </p>
                </div>
              </div>

              {activeTab === 'notes' ? (
                <button
                  type="button"
                  onClick={onStartNewNote}
                  className="sm:hidden inline-flex items-center gap-1.5 px-3.5 h-10 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-bold rounded-2xl cursor-pointer ios-spring-btn whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>جدید</span>
                </button>
              ) : activeTab === 'tasks' ? (
                <button
                  type="button"
                  onClick={handleOpenAddTaskModal}
                  className="sm:hidden inline-flex items-center gap-1.5 px-3.5 h-10 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-bold rounded-2xl cursor-pointer ios-spring-btn whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>افزودن</span>
                </button>
              ) : null}
            </div>

            {/* Segmented Mode Switcher + Desktop Primary CTA */}
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 min-w-0">
              <nav
                aria-label="بخش‌های فضای یادداشت"
                className="flex items-center gap-1 p-1 bg-neutral-100/90 dark:bg-neutral-800/85 border border-neutral-200/60 dark:border-neutral-700/60 rounded-2xl w-full sm:w-auto max-w-full overflow-x-auto no-scrollbar"
              >
                {/* Tab 1: یادداشت‌ها */}
                <button
                  type="button"
                  aria-pressed={activeTab === 'notes'}
                  onClick={() => handleSelectTab('notes')}
                  className={`flex-1 sm:flex-initial min-w-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition-all whitespace-nowrap ${
                    activeTab === 'notes'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="truncate">یادداشت‌ها</span>
                  <span className="text-[10.5px] tabular-nums opacity-55 shrink-0">
                    {notes.length}
                  </span>
                </button>

                {/* Tab 2: تسک‌ها */}
                <button
                  type="button"
                  aria-pressed={activeTab === 'tasks'}
                  onClick={() => handleSelectTab('tasks')}
                  className={`flex-1 sm:flex-initial min-w-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition-all whitespace-nowrap ${
                    activeTab === 'tasks'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="truncate">تسک‌ها</span>
                  <span className="text-[10.5px] tabular-nums opacity-55 shrink-0">
                    {activeTasksCount}
                  </span>
                </button>

                {/* Tab 3: استیکی‌نوت‌ها */}
                <button
                  type="button"
                  aria-pressed={activeTab === 'sticky-notes'}
                  onClick={() => handleSelectTab('sticky-notes')}
                  className={`flex-1 sm:flex-initial min-w-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition-all whitespace-nowrap ${
                    activeTab === 'sticky-notes'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  <StickyNote className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="truncate sm:hidden">استیکی</span>
                  <span className="hidden sm:inline">استیکی‌نوت‌ها</span>
                  <span className="text-[10.5px] tabular-nums opacity-55 shrink-0">
                    {allStickyNotes.length}
                  </span>
                </button>
              </nav>

              {activeTab === 'notes' ? (
                <button
                  type="button"
                  onClick={onStartNewNote}
                  className="hidden sm:inline-flex h-10 items-center justify-center gap-1.5 px-4 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-bold rounded-2xl cursor-pointer ios-spring-btn whitespace-nowrap transition-colors shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>جدید</span>
                </button>
              ) : activeTab === 'tasks' ? (
                <button
                  type="button"
                  onClick={handleOpenAddTaskModal}
                  className="hidden sm:inline-flex h-10 items-center justify-center gap-1.5 px-4 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-bold rounded-2xl cursor-pointer ios-spring-btn whitespace-nowrap transition-colors shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>افزودن</span>
                </button>
              ) : null}
            </div>
          </div>
        </header>

        {/* 2. Unified Command Strip */}
        <div className="border-t border-neutral-100/90 dark:border-neutral-800/70 bg-neutral-50/45 dark:bg-neutral-900/35 px-4 sm:px-6 lg:px-8 py-2.5">
          {activeTab === 'tasks' ? (
            <div className="max-w-3xl mx-auto min-h-[36px] flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                فهرست وظایف
              </span>
              <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">·</span>
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums">
                {activeTasksCount} در حال انجام
              </span>
              {completedTasksCount > 0 && (
                <>
                  <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">·</span>
                  <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {completedTasksCount} تکمیل‌شده
                  </span>
                </>
              )}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto flex flex-col md:flex-row md:items-center gap-2">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-neutral-400 dark:text-neutral-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder={
                    activeTab === 'notes'
                      ? 'جستجو در عنوان، متن یا پوشه یادداشت‌ها...'
                      : 'جستجو در استیکی‌نوت‌ها و فایل‌ها...'
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-10 pr-10 pl-9 bg-white dark:bg-neutral-800/85 border border-neutral-200/75 dark:border-neutral-700/65 hover:border-neutral-300 dark:hover:border-neutral-600 focus:border-neutral-400 dark:focus:border-neutral-500 focus:ring-2 focus:ring-neutral-900/10 dark:focus:ring-white/10 rounded-2xl text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-700 cursor-pointer transition-colors"
                    title="پاک کردن جستجو"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Filter & Sort Controls Cluster */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap sm:flex-wrap min-w-0 max-w-full">
                {activeTab === 'notes' ? (
                  <>
                    {/* 1. All Notes (همه یادداشت‌ها) */}
                    <button
                      type="button"
                      onClick={() => handleSelectFolderFilter('all')}
                      className={`h-10 px-3 sm:px-3.5 rounded-2xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                        selectedFolderId === 'all'
                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-transparent shadow-xs'
                          : 'bg-white dark:bg-neutral-800/90 border-neutral-200/80 dark:border-neutral-700/70 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">همه</span>
                      <span className="hidden sm:inline">همه یادداشت‌ها</span>
                      <span className="text-[11px] font-mono tabular-nums opacity-70">
                        {notes.length}
                      </span>
                    </button>

                    {/* 2. Category Submenu Dropdown */}
                    <div className={`relative min-w-0 flex-1 sm:flex-initial shrink sm:shrink-0 ${isCategorySubmenuOpen ? 'z-50' : ''}`} ref={categorySubmenuRef}>
                      <button
                        type="button"
                        onClick={() => setIsCategorySubmenuOpen(!isCategorySubmenuOpen)}
                        className={`w-full sm:w-auto min-w-0 h-10 px-3 sm:px-3.5 rounded-2xl text-xs font-bold transition-all cursor-pointer inline-flex items-center justify-between sm:justify-start gap-1.5 border whitespace-nowrap ${
                          activeSelectedFolder && activeSelectedFolder.id !== 'uncategorized'
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-transparent shadow-xs'
                            : selectedFolderId === 'uncategorized'
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-transparent shadow-xs'
                            : isCategorySubmenuOpen
                            ? 'bg-neutral-200/80 dark:bg-neutral-700 border-neutral-300 dark:border-neutral-600 text-neutral-900 dark:text-white'
                            : 'bg-white dark:bg-neutral-800/90 border-neutral-200/80 dark:border-neutral-700/70 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <Folder className="w-3.5 h-3.5 shrink-0" />
                          {activeSelectedFolder && activeSelectedFolder.id !== 'uncategorized' ? (
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: activeSelectedFolder.color || '#2563eb' }}
                              />
                              <span className="truncate">
                                <span className="hidden sm:inline">دسته: </span>
                                {activeSelectedFolder.name}
                              </span>
                            </span>
                          ) : selectedFolderId === 'uncategorized' ? (
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span className="w-2 h-2 rounded-full bg-neutral-400 shrink-0" />
                              <span className="truncate">
                                <span className="sm:hidden">عمومی</span>
                                <span className="hidden sm:inline">عمومی (بدون پوشه)</span>
                              </span>
                            </span>
                          ) : (
                            <span className="truncate">دسته‌بندی‌ها</span>
                          )}
                        </span>
                        <ChevronDown
                          className={`w-3 h-3 shrink-0 transition-transform duration-200 opacity-60 ${
                            isCategorySubmenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {/* Submenu Dropdown Popover */}
                      <AnchoredPopover isOpen={isCategorySubmenuOpen} align="right" className="w-64 sm:w-72">
                        <div className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-2xl shadow-[0_20px_50px_-6px_rgba(0,0,0,0.22),0_4px_12px_-2px_rgba(0,0,0,0.08)] dark:shadow-[0_20px_50px_-6px_rgba(0,0,0,0.65)] p-2.5 select-none">
                          <div className="flex items-center justify-between pb-2 px-2 mb-1">
                            <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400">
                              انتخاب دسته‌بندی
                            </span>
                          </div>

                          <div className="max-h-60 overflow-y-auto space-y-1 py-1">
                            {/* Option to clear category filter */}
                            {selectedFolderId !== 'all' && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectFolderFilter('all');
                                }}
                                className="w-full text-right px-2.5 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50/80 dark:bg-rose-950/50 hover:bg-rose-100/80 dark:hover:bg-rose-950/80 rounded-xl flex items-center justify-between transition-colors cursor-pointer mb-1"
                              >
                                <div className="flex items-center gap-1.5">
                                  <Trash2 className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                                  <span>حذف فیلتر دسته‌بندی (نمایش همه)</span>
                                </div>
                                <X className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                              </button>
                            )}

                            {/* All Categories Option */}
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectFolderFilter('all');
                              }}
                              className={`w-full text-right px-2.5 py-2 rounded-xl text-xs flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors ${
                                selectedFolderId === 'all'
                                  ? 'font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
                                  : 'text-neutral-700 dark:text-neutral-300'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <FolderOpen className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500" />
                                <span>همه یادداشت‌ها</span>
                              </div>
                              {selectedFolderId === 'all' && (
                                <Check className="w-3.5 h-3.5 text-neutral-800 dark:text-neutral-100 shrink-0" />
                              )}
                            </button>

                            {/* Categories List */}
                            {rootFolders.map((f) => {
                              const isCurrent = selectedFolderId === f.id;
                              const count = folderCounts[f.id] || 0;
                              const children = subfoldersMap[f.id] || [];

                              return (
                                <React.Fragment key={f.id}>
                                  <div
                                    className={`group flex items-center justify-between rounded-xl px-2.5 py-1.5 transition-colors ${
                                      isCurrent ? 'bg-neutral-100 dark:bg-neutral-800' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleSelectFolderFilter(f.id);
                                      }}
                                      className="flex items-center gap-2 min-w-0 flex-1 text-right text-xs cursor-pointer py-0.5"
                                    >
                                      <span
                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                        style={{ backgroundColor: f.color || '#2563eb' }}
                                      />
                                      <span
                                        className={`truncate ${
                                          isCurrent ? 'font-bold text-neutral-900 dark:text-neutral-100' : 'text-neutral-700 dark:text-neutral-300'
                                        }`}
                                      >
                                        {f.name}
                                      </span>
                                      {children.length > 0 && (
                                        <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-normal">
                                          ({children.length} زیردسته)
                                        </span>
                                      )}
                                    </button>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <span
                                        className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full font-bold ${
                                          isCurrent
                                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                                        }`}
                                      >
                                        {count}
                                      </span>

                                      {/* Quick Add Subcategory */}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleOpenAddFolder(f.id);
                                          setIsCategorySubmenuOpen(false);
                                        }}
                                        className="opacity-0 group-hover:opacity-100 p-1 text-neutral-400 dark:text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-100 rounded cursor-pointer transition-opacity"
                                        title="افزودن زیرمجموعه جدید به این دسته"
                                      >
                                        <Plus className="w-3 h-3" />
                                      </button>

                                      {/* Edit Trigger */}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          handleOpenEditFolder(f, e);
                                          setIsCategorySubmenuOpen(false);
                                        }}
                                        className="opacity-0 group-hover:opacity-100 p-1 text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200 rounded cursor-pointer transition-opacity"
                                        title="ویرایش دسته‌بندی"
                                      >
                                        <Edit2 className="w-3 h-3" />
                                      </button>

                                      {/* Delete Trigger */}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setFolderToDelete(f);
                                          setIsCategorySubmenuOpen(false);
                                        }}
                                        className="opacity-0 group-hover:opacity-100 p-1 text-neutral-400 dark:text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 rounded cursor-pointer transition-opacity"
                                        title="حذف دسته‌بندی"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>

                                      {isCurrent && (
                                        <Check className="w-3.5 h-3.5 text-neutral-800 dark:text-neutral-100 shrink-0 mr-1" />
                                      )}
                                    </div>
                                  </div>

                                  {/* Children / Subcategories */}
                                  {children.map((child) => {
                                    const isChildCurrent = selectedFolderId === child.id;
                                    const childCount = folderCounts[child.id] || 0;
                                    return (
                                      <div
                                        key={child.id}
                                        className={`group flex items-center justify-between rounded-xl pr-6 pl-2.5 py-1 transition-colors ${
                                          isChildCurrent ? 'bg-neutral-100 dark:bg-neutral-800' : 'hover:bg-neutral-50/80 dark:hover:bg-neutral-800/60'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => {
                                            handleSelectFolderFilter(child.id);
                                          }}
                                          className="flex items-center gap-1.5 min-w-0 flex-1 text-right text-xs cursor-pointer py-0.5"
                                        >
                                          <span className="text-neutral-300 dark:text-neutral-600 text-xs select-none">↳</span>
                                          <span
                                            className="w-2 h-2 rounded-full shrink-0"
                                            style={{ backgroundColor: child.color || '#2563eb' }}
                                          />
                                          <span
                                            className={`truncate ${
                                              isChildCurrent
                                                ? 'font-bold text-neutral-900 dark:text-neutral-100'
                                                : 'text-neutral-600 dark:text-neutral-400 text-[11px]'
                                            }`}
                                          >
                                            {child.name}
                                          </span>
                                        </button>

                                        <div className="flex items-center gap-1 shrink-0">
                                          <span
                                            className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full font-bold ${
                                              isChildCurrent
                                                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400'
                                            }`}
                                          >
                                            {childCount}
                                          </span>

                                          {/* Edit Child */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              handleOpenEditFolder(child, e);
                                              setIsCategorySubmenuOpen(false);
                                            }}
                                            className="opacity-0 group-hover:opacity-100 p-1 text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200 rounded cursor-pointer transition-opacity"
                                            title="ویرایش زیرمجموعه"
                                          >
                                            <Edit2 className="w-2.5 h-2.5" />
                                          </button>

                                          {/* Delete Child */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setFolderToDelete(child);
                                              setIsCategorySubmenuOpen(false);
                                            }}
                                            className="opacity-0 group-hover:opacity-100 p-1 text-neutral-400 dark:text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 rounded cursor-pointer transition-opacity"
                                            title="حذف زیرمجموعه"
                                          >
                                            <Trash2 className="w-2.5 h-2.5" />
                                          </button>

                                          {isChildCurrent && (
                                            <Check className="w-3 h-3 text-neutral-800 dark:text-neutral-100 shrink-0 mr-1" />
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </React.Fragment>
                              );
                            })}

                            {/* Uncategorized Option */}
                            <div
                              className={`group flex items-center justify-between rounded-xl px-2.5 py-1.5 transition-colors mt-1 pt-1.5 ${
                                selectedFolderId === 'uncategorized'
                                  ? 'bg-neutral-100 dark:bg-neutral-800'
                                  : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectFolderFilter('uncategorized');
                                }}
                                className="flex items-center gap-2 min-w-0 flex-1 text-right text-xs cursor-pointer py-0.5"
                              >
                                <span className="w-2.5 h-2.5 rounded-full bg-neutral-400 shrink-0" />
                                <span
                                  className={`truncate ${
                                    selectedFolderId === 'uncategorized'
                                      ? 'font-bold text-neutral-900 dark:text-neutral-100'
                                      : 'text-neutral-700 dark:text-neutral-300'
                                  }`}
                                >
                                  عمومی (بدون پوشه)
                                </span>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
                                  {folderCounts.uncategorized || 0}
                                </span>
                                {selectedFolderId === 'uncategorized' && (
                                  <Check className="w-3.5 h-3.5 text-neutral-800 dark:text-neutral-100 shrink-0 mr-1" />
                                )}
                              </div>
                            </div>
                          </div>

                          {onAddFolder && (
                            <div className="pt-1.5 mt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsCategorySubmenuOpen(false);
                                  handleOpenAddFolder(null);
                                }}
                                className="w-full py-1.5 px-2.5 rounded-xl text-xs font-bold text-neutral-800 dark:text-neutral-200 hover:text-white dark:hover:text-neutral-950 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-900 dark:hover:bg-white transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                                title="ساخت دسته‌بندی جدید"
                              >
                                <FolderPlus className="w-3.5 h-3.5" />
                                <span>ساخت دسته‌بندی جدید</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </AnchoredPopover>
                    </div>
                  </>
                ) : (
                  <>
                    {/* 1. All Files (همه فایل‌ها) */}
                    <button
                      type="button"
                      onClick={() => handleSelectFileFilter('all')}
                      className={`h-10 px-3 sm:px-3.5 rounded-2xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                        selectedFileId === 'all'
                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-transparent shadow-xs'
                          : 'bg-white dark:bg-neutral-800/90 border-neutral-200/80 dark:border-neutral-700/70 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">همه</span>
                      <span className="hidden sm:inline">همه فایل‌ها</span>
                      <span className="text-[11px] font-mono tabular-nums opacity-70">
                        {allStickyNotes.length}
                      </span>
                    </button>

                    {/* 2. File Submenu Dropdown */}
                    <div className={`relative min-w-0 flex-1 sm:flex-initial shrink sm:shrink-0 ${isFileSubmenuOpen ? 'z-50' : ''}`} ref={fileSubmenuRef}>
                      <button
                        type="button"
                        onClick={() => setIsFileSubmenuOpen(!isFileSubmenuOpen)}
                        className={`w-full sm:w-auto min-w-0 h-10 px-3 sm:px-3.5 rounded-2xl text-xs font-bold transition-all cursor-pointer inline-flex items-center justify-between sm:justify-start gap-1.5 border whitespace-nowrap ${
                          activeSelectedFile
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-transparent shadow-xs'
                            : isFileSubmenuOpen
                            ? 'bg-neutral-200/80 dark:bg-neutral-700 border-neutral-300 dark:border-neutral-600 text-neutral-900 dark:text-white'
                            : 'bg-white dark:bg-neutral-800/90 border-neutral-200/80 dark:border-neutral-700/70 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          {activeSelectedFile ? (
                            <span className="flex items-center gap-1.5 min-w-0 sm:max-w-[240px]">
                              <span className="truncate">
                                <span className="hidden sm:inline">فایل: </span>
                                {activeSelectedFile.name}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums opacity-80 shrink-0">
                                {activeSelectedFile.count}
                              </span>
                            </span>
                          ) : (
                            <span className="truncate">فایل‌ها و منابع</span>
                          )}
                        </span>
                        <ChevronDown
                          className={`w-3 h-3 shrink-0 transition-transform duration-200 opacity-60 ${
                            isFileSubmenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {/* Submenu Dropdown Popover */}
                      <AnchoredPopover isOpen={isFileSubmenuOpen} align="right" className="w-64 sm:w-72">
                        <div className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-2xl shadow-[0_20px_50px_-6px_rgba(0,0,0,0.22),0_4px_12px_-2px_rgba(0,0,0,0.08)] dark:shadow-[0_20px_50px_-6px_rgba(0,0,0,0.65)] p-2.5 select-none">
                          <div className="flex items-center justify-between pb-2 px-2 mb-1">
                            <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400">
                              انتخاب منبع و فایل
                            </span>
                            <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-mono tabular-nums">
                              {filesWithStickyNotes.length} منبع
                            </span>
                          </div>

                          <div className="max-h-60 overflow-y-auto space-y-1 py-1">
                            {/* Option to clear file filter */}
                            {selectedFileId !== 'all' && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectFileFilter('all');
                                }}
                                className="w-full text-right px-2.5 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50/80 dark:bg-rose-950/50 hover:bg-rose-100/80 dark:hover:bg-rose-950/80 rounded-xl flex items-center justify-between transition-colors cursor-pointer mb-1"
                              >
                                <div className="flex items-center gap-1.5">
                                  <Trash2 className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                                  <span>حذف فیلتر (نمایش همه فایل‌ها)</span>
                                </div>
                                <X className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                              </button>
                            )}

                            {/* All Files Option */}
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectFileFilter('all');
                              }}
                              className={`w-full text-right px-2.5 py-2 rounded-xl text-xs flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors ${
                                selectedFileId === 'all'
                                  ? 'font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
                                  : 'text-neutral-700 dark:text-neutral-300'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <BookOpen className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500" />
                                <span>همه فایل‌ها و استیکی‌نوت‌ها</span>
                              </div>
                              {selectedFileId === 'all' && (
                                <Check className="w-3.5 h-3.5 text-neutral-800 dark:text-neutral-100 shrink-0" />
                              )}
                            </button>

                            {/* Files List */}
                            {filesWithStickyNotes.map((f) => {
                              const isCurrent = selectedFileId === f.id;
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => {
                                    handleSelectFileFilter(f.id);
                                  }}
                                  className={`w-full text-right px-2.5 py-2 rounded-xl text-xs flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors group ${
                                    isCurrent
                                      ? 'font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
                                      : 'text-neutral-700 dark:text-neutral-300'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <FileText className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 group-hover:text-neutral-700 dark:group-hover:text-neutral-200 shrink-0" />
                                    <span className="truncate">{f.name}</span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0 mr-1.5">
                                    <span
                                      className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full font-bold ${
                                        isCurrent
                                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                                          : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                                      }`}
                                    >
                                      {f.count}
                                    </span>
                                    {isCurrent && (
                                      <Check className="w-3.5 h-3.5 text-neutral-800 dark:text-neutral-100 shrink-0 mr-1" />
                                    )}
                                  </div>
                                </button>
                              );
                            })}

                            {filesWithStickyNotes.length === 0 && (
                              <div className="p-3 text-center text-xs text-neutral-400 dark:text-neutral-500">
                                هنوز استیکی‌نوتی در هیچ فایلی ثبت نشده است.
                              </div>
                            )}
                          </div>
                        </div>
                      </AnchoredPopover>
                    </div>
                  </>
                )}

                {/* Sort Dropdown Button & Popover */}
                <div className={`relative shrink-0 ${isSortDropdownOpen ? 'z-50' : ''}`} ref={sortDropdownRef}>
                  <button
                    type="button"
                    aria-expanded={isSortDropdownOpen}
                    onClick={() => setIsSortDropdownOpen(!isSortDropdownOpen)}
                    className={`h-10 px-2.5 sm:px-3.5 rounded-2xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                      (activeTab === 'sticky-notes' ? stickySortBy !== 'newest' : sortBy !== 'newest')
                        ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-transparent shadow-xs'
                        : isSortDropdownOpen
                        ? 'bg-neutral-200/80 dark:bg-neutral-700 border-neutral-300 dark:border-neutral-600 text-neutral-900 dark:text-white'
                        : 'bg-white dark:bg-neutral-800/90 hover:bg-neutral-100 dark:hover:bg-neutral-800 border-neutral-200/80 dark:border-neutral-700/70 text-neutral-700 dark:text-neutral-200'
                    }`}
                    title="مرتب‌سازی و ترتیب یادداشت‌ها"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">
                      {activeTab === 'sticky-notes'
                        ? STICKY_SORT_OPTIONS[stickySortBy]?.shortLabel || 'جدیدترین'
                        : NOTE_SORT_OPTIONS[sortBy]?.shortLabel || 'جدیدترین'}
                    </span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform duration-200 opacity-60 ${
                        isSortDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnchoredPopover isOpen={isSortDropdownOpen} align="left" className="w-60">
                    <div className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-2xl shadow-[0_20px_50px_-6px_rgba(0,0,0,0.22),0_4px_12px_-2px_rgba(0,0,0,0.08)] dark:shadow-[0_20px_50px_-6px_rgba(0,0,0,0.65)] p-2 select-none">
                      <div className="px-2.5 py-1.5 text-[11px] font-bold text-neutral-400 dark:text-neutral-500 mb-1 flex items-center justify-between">
                        <span>{activeTab === 'sticky-notes' ? 'مرتب‌سازی استیکی‌نوت‌ها' : 'مرتب‌سازی یادداشت‌ها'}</span>
                        <ArrowUpDown className="w-3 h-3 text-neutral-400 dark:text-neutral-500" />
                      </div>

                      <div className="space-y-0.5">
                        {activeTab === 'sticky-notes'
                          ? (Object.keys(STICKY_SORT_OPTIONS) as StickySortOption[]).map((key) => {
                              const opt = STICKY_SORT_OPTIONS[key];
                              const Icon = opt.icon;
                              const isCurrent = stickySortBy === key;

                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => {
                                    setStickySortBy(key);
                                    setIsSortDropdownOpen(false);
                                  }}
                                  className={`w-full text-right px-2.5 py-2 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                                    isCurrent
                                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold shadow-xs'
                                      : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <Icon
                                      className={`w-3.5 h-3.5 shrink-0 ${
                                        isCurrent ? 'text-white dark:text-neutral-950' : 'text-neutral-400 dark:text-neutral-500'
                                      }`}
                                    />
                                    <span>{opt.label}</span>
                                  </div>
                                  {isCurrent && <Check className="w-3.5 h-3.5 text-white dark:text-neutral-950 shrink-0" />}
                                </button>
                              );
                            })
                          : (Object.keys(NOTE_SORT_OPTIONS) as NoteSortOption[]).map((key) => {
                              const opt = NOTE_SORT_OPTIONS[key];
                              const Icon = opt.icon;
                              const isCurrent = sortBy === key;

                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => {
                                    setSortBy(key);
                                    setIsSortDropdownOpen(false);
                                  }}
                                  className={`w-full text-right px-2.5 py-2 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                                    isCurrent
                                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold shadow-xs'
                                      : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <Icon
                                      className={`w-3.5 h-3.5 shrink-0 ${
                                        isCurrent ? 'text-white dark:text-neutral-950' : 'text-neutral-400 dark:text-neutral-500'
                                      }`}
                                    />
                                    <span>{opt.label}</span>
                                  </div>
                                  {isCurrent && <Check className="w-3.5 h-3.5 text-white dark:text-neutral-950 shrink-0" />}
                                </button>
                              );
                            })}
                      </div>
                    </div>
                  </AnchoredPopover>
                </div>

                {/* Filter Reset Button */}
                {((activeTab === 'notes' && (selectedFolderId !== 'all' || searchQuery || sortBy !== 'newest')) ||
                  (activeTab === 'sticky-notes' && (selectedFileId !== 'all' || searchQuery || stickySortBy !== 'newest'))) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeTab === 'notes') {
                        handleSelectFolderFilter('all');
                        setSortBy('newest');
                      }
                      if (activeTab === 'sticky-notes') {
                        handleSelectFileFilter('all');
                        setStickySortBy('newest');
                      }
                      setSearchQuery('');
                    }}
                    className="h-10 px-2.5 sm:px-3 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-2xl transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    title="پاک کردن فیلترها"
                    aria-label="پاک کردن فیلترها"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">پاکسازی</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Main List: کلیک روی هر کارت پنجره تمیز و خلوت را با فیزیک ژله‌ای باز می‌کند */}
      <main
        ref={mainScrollRef}
        style={{ animationDelay: '35ms' }}
        className="tab-section-rise flex-1 [scrollbar-gutter:stable] overflow-y-auto overflow-x-hidden px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-[calc(5.25rem+env(safe-area-inset-bottom)*0.4)] md:pb-6 relative z-0 bg-[#f1f2f4] dark:bg-neutral-950"
      >
        <div className="w-full max-w-3xl mx-auto">
          {activeTab === 'tasks' ? (
            /* =========================================================
               TAB: ظاهر تمیز و تک‌ستونه تسک‌ها با اسکرول یکپارچه
               ========================================================= */
            <div className="w-full">

              {/* Single-Column Stacked Sections: Active Tasks then Completed Tasks */}
              <div className="grid grid-cols-1 gap-5 pb-4">
                {/* 1. کارهای در حال انجام */}
                <div className="bg-white border border-neutral-200/80 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl p-4 sm:p-5 shadow-[0_2px_10px_-3px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.4)] flex flex-col">
                  {/* Column Header */}
                  <div className="flex items-center justify-between pb-3 mb-1 shrink-0">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center justify-center shrink-0">
                        <CheckSquare className="w-3.5 h-3.5" />
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                        کارهای در حال انجام
                      </h3>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-bold tabular-nums">
                        {activeTasksCount}
                      </span>
                    </div>
                  </div>

                  {/* Active Tasks List */}
                  <div className="space-y-2.5">
                    {activeTasks.length === 0 ? (
                      <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center space-y-2.5 p-6 text-neutral-400 dark:text-neutral-500">
                        <div className="w-12 h-12 rounded-2xl bg-white dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500 flex items-center justify-center shadow-xs">
                          <CheckSquare className="w-6 h-6 stroke-[1.5]" />
                        </div>
                        <h4 className="text-xs sm:text-sm font-bold text-neutral-800 dark:text-neutral-200">
                          {tasks.length === 0 ? 'هیچ تسکی ثبت نشده است' : 'تمامی تسک‌های فعال تکمیل شده‌اند!'}
                        </h4>
                        <p className="text-[11px] text-neutral-400 dark:text-neutral-500 max-w-xs leading-relaxed">
                          {tasks.length === 0
                            ? 'برای شروع برنامه‌ریزی، روی دکمه «افزودن تسک» در بالای صفحه کلیک کنید.'
                            : 'همه وظایف فعلی انجام شده‌اند. می‌توانید تسک‌های جدید اضافه کنید.'}
                        </p>
                      </div>
                    ) : (
                      activeTasks.map((task) => {
                        const isAnimating = Boolean(animatingTaskIds[task.id]);
                        const priority = task.priority || 'medium';

                        return (
                          <div
                            key={task.id}
                            onClick={() => handleToggleTask(task.id)}
                            className={`task-card-contain relative overflow-hidden group rounded-2xl transition-[transform,box-shadow,background-color] duration-200 h-[74px] px-3.5 sm:px-4 flex items-center cursor-pointer select-none hover:-translate-y-0.5 ${
                              isAnimating
                                ? 'bg-neutral-900 dark:bg-black text-white shadow-xl scale-[0.99]'
                                : 'bg-neutral-50/80 border border-neutral-200/80 dark:bg-neutral-800/50 dark:border-neutral-700/70 hover:bg-white dark:hover:bg-neutral-800 hover:shadow-xs'
                            }`}
                          >
                            {/* Sliding Black Overlay Animation */}
                            <div
                              className={`absolute inset-0 bg-neutral-900 dark:bg-black transition-transform duration-500 ease-out pointer-events-none z-0 ${
                                isAnimating ? 'translate-x-0' : 'translate-x-full'
                              }`}
                            />

                            <div className="relative z-10 flex items-center justify-between gap-3 w-full min-w-0">
                              {/* Big Tick Button & Single-Row Title */}
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                {/* Big Tick Button with iOS spring physics */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleTask(task.id);
                                  }}
                                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer ios-spring-btn ${
                                    isAnimating
                                      ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30 scale-105'
                                      : 'bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-500 dark:hover:bg-emerald-500 text-emerald-600 dark:text-emerald-400 hover:text-white dark:hover:text-white shadow-xs hover:shadow-md'
                                  }`}
                                  title="تیک زدن و تکمیل تسک"
                                >
                                  <Check
                                    className={`w-5 h-5 stroke-[3] transition-all duration-300 ${
                                      isAnimating
                                        ? 'text-white scale-110'
                                        : 'text-emerald-600 dark:text-emerald-400 group-hover:scale-105'
                                    }`}
                                  />
                                </button>

                                <div className="flex items-center flex-wrap gap-x-2 gap-y-1 min-w-0 flex-1">
                                  <span
                                    title={task.title}
                                    className={`text-sm font-bold leading-snug break-words min-w-0 transition-colors duration-300 ${
                                      isAnimating ? 'text-white line-through opacity-90' : 'text-neutral-900 dark:text-neutral-100'
                                    }`}
                                  >
                                    {task.title}
                                  </span>

                                  {/* Priority badge */}
                                  {!isAnimating && priority === 'high' && (
                                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-lg bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 shadow-2xs shrink-0 whitespace-nowrap">
                                      فوری
                                    </span>
                                  )}
                                  {!isAnimating && priority === 'medium' && (
                                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-lg bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 shadow-2xs shrink-0 whitespace-nowrap">
                                      مهم
                                    </span>
                                  )}
                                  {!isAnimating && priority === 'low' && (
                                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-lg bg-neutral-200/80 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 shadow-2xs shrink-0 whitespace-nowrap">
                                      عادی
                                    </span>
                                  )}

                                  {/* Due date badge */}
                                  {task.dueDate && (
                                    <span
                                      className={`hidden sm:inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-lg shrink-0 whitespace-nowrap transition-colors duration-300 ${
                                        isAnimating ? 'text-neutral-400 bg-neutral-800' : 'text-neutral-600 dark:text-neutral-300 bg-neutral-100 dark:bg-neutral-800'
                                      }`}
                                    >
                                      <Clock className="w-3 h-3 shrink-0" />
                                      <span>{task.dueDate}</span>
                                    </span>
                                  )}

                                  {/* Subtle description indicator (keeps card height fixed to title) */}
                                  {!isAnimating && task.description && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenEditTaskModal(task);
                                      }}
                                      title={task.description}
                                      className="p-1 rounded-md text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0 cursor-pointer transition-colors"
                                      aria-label="مشاهده توضیحات تسک"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Action Buttons */}
                              {!isAnimating && (
                                <div
                                  className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditTaskModal(task)}
                                    className="p-1.5 text-neutral-400 dark:text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg cursor-pointer transition-colors ios-spring-btn"
                                    title="ویرایش"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingTask(task)}
                                    className="p-1.5 text-neutral-400 dark:text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg cursor-pointer transition-colors ios-spring-btn"
                                    title="حذف"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 2. تسک‌های انجام‌شده */}
                <div className="bg-white border border-neutral-200/80 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl p-4 sm:p-5 shadow-[0_2px_10px_-3px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.4)] flex flex-col">
                  {/* Column Header */}
                  <div className="flex items-center justify-between pb-3 mb-1 shrink-0">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-neutral-900 dark:text-neutral-100">
                        تسک‌های انجام‌شده
                      </h3>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold shadow-2xs">
                        {completedTasksCount}
                      </span>
                    </div>

                    {completedTasksCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsConfirmClearCompletedTasksOpen(true)}
                        className="text-[11px] font-medium text-neutral-400 dark:text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 px-2 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer ios-spring-btn"
                      >
                        پاک‌سازی همه
                      </button>
                    )}
                  </div>

                  {/* Completed Tasks List */}
                  <div className="space-y-2.5">
                    {completedTasks.length === 0 ? (
                      <div className="min-h-[150px] flex flex-col items-center justify-center text-center space-y-2 p-6 text-neutral-400 dark:text-neutral-500">
                        <div className="w-11 h-11 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500 flex items-center justify-center">
                          <CheckCircle2 className="w-5 h-5 stroke-[1.5]" />
                        </div>
                        <h4 className="text-xs sm:text-sm font-bold text-neutral-700 dark:text-neutral-200">
                          هنوز تسکی تکمیل نشده است
                        </h4>
                        <p className="text-[11px] text-neutral-400 dark:text-neutral-500 max-w-xs leading-relaxed">
                          با زدن تیک روی هر تسک فعال، به این بخش منتقل می‌شود.
                        </p>
                      </div>
                    ) : (
                      completedTasks.map((task) => {
                        const priority = task.priority || 'medium';

                        return (
                          <div
                            key={task.id}
                            className="task-card-contain group relative bg-neutral-900 dark:bg-neutral-800/90 dark:border dark:border-neutral-700/70 text-white rounded-2xl shadow-xs h-[74px] px-3.5 sm:px-4 flex items-center justify-between gap-3 select-none transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5"
                          >
                            {/* Big Completed Check Icon & Single-Row Title */}
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              {/* Big Tick Button */}
                              <button
                                type="button"
                                onClick={() => handleToggleTask(task.id)}
                                className="w-10 h-10 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-md shadow-emerald-500/30 hover:bg-emerald-600 ios-spring-btn"
                                title="کلیک برای بازگردانی به لیست کارهای در حال انجام"
                              >
                                <Check className="w-5 h-5 stroke-[3]" />
                              </button>

                              <div className="flex items-center flex-wrap gap-x-2 gap-y-1 min-w-0 flex-1">
                                <span
                                  title={task.title}
                                  className="text-sm font-bold leading-snug text-neutral-200 line-through opacity-90 break-words min-w-0"
                                >
                                  {task.title}
                                </span>

                                {/* Priority badge (subtle dark style) */}
                                {priority === 'high' && (
                                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-lg bg-rose-950/80 text-rose-300 shadow-2xs shrink-0 whitespace-nowrap">
                                    فوری
                                  </span>
                                )}
                                {priority === 'medium' && (
                                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-lg bg-amber-950/80 text-amber-300 shadow-2xs shrink-0 whitespace-nowrap">
                                    مهم
                                  </span>
                                )}
                                {priority === 'low' && (
                                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-lg bg-neutral-800 text-neutral-300 shadow-2xs shrink-0 whitespace-nowrap">
                                    عادی
                                  </span>
                                )}

                                {/* Due date badge */}
                                {task.dueDate && (
                                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-lg bg-neutral-800 text-neutral-400 shrink-0 whitespace-nowrap">
                                    <Clock className="w-3 h-3 shrink-0" />
                                    <span>{task.dueDate}</span>
                                  </span>
                                )}

                                {/* Completed timestamp badge */}
                                {task.completedAt && (
                                  <span className="hidden lg:inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 bg-emerald-950/70 px-2 py-0.5 rounded-md shadow-2xs shrink-0 whitespace-nowrap">
                                    <span>انجام شد در {toEnglishDigits(task.completedAt)}</span>
                                  </span>
                                )}

                                {/* Subtle description indicator (keeps card height fixed to title) */}
                                {task.description && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenEditTaskModal(task);
                                    }}
                                    title={task.description}
                                    className="p-1 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 shrink-0 cursor-pointer transition-colors"
                                    aria-label="مشاهده توضیحات تسک"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Actions: Undo & Delete */}
                            <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleTask(task.id)}
                                className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg cursor-pointer transition-colors ios-spring-btn"
                                title="بازگردانی به لیست کارهای فعال"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTask(task)}
                                className="p-1.5 text-neutral-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg cursor-pointer transition-colors ios-spring-btn"
                                title="حذف تسک"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : activeTab === 'sticky-notes' ? (
            /* =========================================================
               TAB: لیست استیکی‌نوت‌ها با انیمیشن فنری کارت‌ها
               ========================================================= */
            <div>
              {filteredStickyNotes.length === 0 ? (
                <div className="bg-white border border-neutral-200/70 dark:bg-neutral-900 dark:border-neutral-800/90 rounded-[28px] px-6 py-12 sm:py-16 text-center flex flex-col items-center justify-center space-y-3.5 shadow-[0_2px_14px_-4px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_28px_-8px_rgba(0,0,0,0.45)]">
                  <div className="app-accent-soft w-14 h-14 rounded-[20px] border flex items-center justify-center">
                    <StickyNote className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-extrabold text-neutral-900 dark:text-neutral-50 tracking-tight">
                      {deferredSearchQuery || selectedFileId !== 'all'
                        ? 'هیچ استیکی‌نوتی با این فیلتر یافت نشد'
                        : 'هنوز هیچ استیکی‌نوتی ثبت نشده است'}
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-xs mx-auto leading-relaxed">
                      استیکی‌نوت‌های بازیابی‌شده از فایل پشتیبان در اینجا نمایش داده می‌شوند.
                    </p>
                  </div>
                  {onTriggerNewFile && (
                    <button
                      type="button"
                      onClick={onTriggerNewFile}
                      className="mt-1 min-h-[44px] px-5 text-xs font-bold text-white dark:text-neutral-950 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-2xl cursor-pointer ios-spring-btn inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-4 h-4" />
                      <span>افزودن فایل دلخواه</span>
                    </button>
                  )}
                </div>
              ) : deferredSearchQuery.trim() ? (
                <div className="space-y-2.5" dir="rtl">
                  <div className="px-1 flex items-baseline justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                    <span>
                      <strong className="text-neutral-900 dark:text-neutral-100 tabular-nums">{filteredStickyNotes.length}</strong> نتیجه برای «{deferredSearchQuery.trim()}»
                    </span>
                    <span className="hidden sm:inline text-[11px] text-neutral-400 dark:text-neutral-500">
                      برای مطالعه کامل روی کارت کلیک کنید
                    </span>
                  </div>
                  <div className="space-y-2">
                    {filteredStickyNotes.slice(0, searchResultLimit).map((entry, idx) => {
                      const key = `${entry.fileId}-${entry.note.id}-${entry.note.pageNumber || 1}`;
                      const renderKey = `${key}-${idx}`;
                      const { rawContent, displayTitle } = getStickyDisplayData(entry.note);
                      const noteBg = entry.note.color || '#fef08a';
                      const meta = stickySearchMetaMap.get(key);
                      const matchAnalysis = meta?.matchAnalysis;

                      return (
                        <article
                          key={renderKey}
                          onClick={() => {
                            if (typeof window !== 'undefined' && window.getSelection()?.toString()) return;
                            handleOpenStickyViewer(entry);
                          }}
                          className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/75 dark:border-neutral-800/90 px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_1px_6px_-2px_rgba(0,0,0,0.045)] dark:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.38)] hover:border-neutral-300/90 dark:hover:border-neutral-700 transition-colors cursor-pointer group ios-spring-card"
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="flex items-start gap-1.5 min-w-0 flex-1">
                              <span
                                className="w-2 h-2 rounded-full shrink-0 mt-[5px] ring-1 ring-black/15 dark:ring-white/20"
                                style={{ backgroundColor: noteBg }}
                              />
                              <h3 className="text-[12px] sm:text-[12.5px] font-bold text-neutral-950 dark:text-neutral-50 leading-snug break-words text-right">
                                <HighlightedText text={displayTitle} query={deferredSearchQuery} />
                              </h3>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0 -ml-1 -mt-0.5">
                              {onOpenFileAtPage && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenFileAtPage(entry.file, entry.note.pageNumber);
                                  }}
                                  className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-neutral-400 dark:text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
                                  title="رفتن به این صفحه در فایل"
                                  aria-label="رفتن به این صفحه در فایل"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyText(rawContent, 'متن استیکی‌نوت');
                                }}
                                className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-neutral-400 dark:text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
                                title="کپی متن"
                                aria-label="کپی متن"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleOpenEditStickyNote(entry, e)}
                                className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-neutral-400 dark:text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
                                title="ویرایش سریع"
                                aria-label="ویرایش سریع"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-1 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[10px] font-medium text-neutral-400 dark:text-neutral-500">
                            <span className="text-neutral-500 dark:text-neutral-400 truncate max-w-[160px] sm:max-w-[240px]">
                              <HighlightedText text={entry.fileName} query={deferredSearchQuery} />
                            </span>
                            <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">·</span>
                            <span className="tabular-nums">
                              ص <HighlightedText text={String(entry.note.pageNumber)} query={deferredSearchQuery} />
                            </span>
                            {matchAnalysis?.isMultiWord && (
                              <>
                                <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">·</span>
                                <span
                                  className={`font-bold ${
                                    matchAnalysis.isExactPhraseMatch
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {matchAnalysis.isExactPhraseMatch ? 'تطابق دقیق' : 'شامل کلمات'}
                                </span>
                              </>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {filteredStickyNotes.length > searchResultLimit && (
                    <div className="pt-2 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setSearchResultLimit((prev) => prev + 50)}
                        className="min-h-[40px] px-5 text-xs font-bold text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 rounded-2xl shadow-2xs cursor-pointer ios-spring-btn"
                      >
                        نمایش نتایج بیشتر ({filteredStickyNotes.length - searchResultLimit} مورد باقی‌مانده)
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {(() => {
                    const effectiveStickyLimit =
                      selectedFileId !== 'all'
                        ? Math.max(stickyCardLimit, Math.min(filteredStickyNotes.length, 250))
                        : stickyCardLimit;
                    return (
                      <>
                        <div className="grid grid-cols-1 gap-2 sm:gap-2.5">
                          {filteredStickyNotes.slice(0, effectiveStickyLimit).map((entry, idx) => {
                            const key = `${entry.fileId}-${entry.note.id}-${entry.note.pageNumber || 1}-${idx}`;
                            const { rawContent, displayTitle } = getStickyDisplayData(entry.note);

                            return (
                              <StickyNoteGridCard
                                key={key}
                                entry={entry}
                                rawContent={rawContent}
                                displayTitle={displayTitle}
                                speechStatus={
                                  stickySpeech.activeNoteId === entry.note.id
                                    ? stickySpeech.status
                                    : 'idle'
                                }
                                onOpenViewer={handleOpenStickyViewer}
                                onOpenFileAtPage={onOpenFileAtPage}
                                onCopyText={handleCopyText}
                                onToggleSpeak={handleToggleStickySpeak}
                                onOpenEdit={handleOpenEditStickyNote}
                                onRequestDelete={setDeletingStickyNote}
                                onOpenLightbox={setLightboxState}
                              />
                            );
                          })}
                        </div>
                        {effectiveStickyLimit < filteredStickyNotes.length && (
                          <div ref={stickyLoadMoreRef} className="pt-5 flex justify-center">
                            <button
                              type="button"
                              onClick={() =>
                                startTransition(() => {
                                  setStickyCardLimit((prev) =>
                                    Math.min(prev + CARD_BATCH_SIZE, filteredStickyNotes.length)
                                  );
                                })
                              }
                              className="min-h-[40px] px-5 text-xs font-bold text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 rounded-2xl shadow-2xs cursor-pointer ios-spring-btn"
                            >
                              نمایش استیکی‌نوت‌های بیشتر ({filteredStickyNotes.length - effectiveStickyLimit} مورد باقی‌مانده)
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </>
              )}
            </div>
          ) : (
            /* =========================================================
               TAB: لیست یادداشت‌های اختصاصی با انیمیشن فنری کارت‌ها
               ========================================================= */
            <div>
              {filteredNotes.length === 0 ? (
                <div className="bg-white border border-neutral-200/70 dark:bg-neutral-900 dark:border-neutral-800/90 rounded-[28px] px-6 py-12 sm:py-16 text-center flex flex-col items-center justify-center space-y-3.5 shadow-[0_2px_14px_-4px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_28px_-8px_rgba(0,0,0,0.45)]">
                  <div className="app-accent-soft w-14 h-14 rounded-[20px] border flex items-center justify-center">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-extrabold text-neutral-900 dark:text-neutral-50 tracking-tight">
                      {deferredSearchQuery || selectedFolderId !== 'all'
                        ? 'هیچ یادداشتی با این فیلتر یافت نشد'
                        : 'هنوز یادداشتی ثبت نشده است'}
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-xs mx-auto leading-relaxed">
                      برای شروع، یک یادداشت جدید بنویسید یا از تنظیمات فایل پشتیبان را بازیابی کنید.
                    </p>
                  </div>
                  <div className="flex items-center justify-center flex-wrap gap-2 pt-1.5">
                    <button
                      type="button"
                      onClick={onStartNewNote}
                      className="min-h-[44px] px-5 text-xs font-bold text-white dark:text-neutral-950 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-2xl cursor-pointer ios-spring-btn inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>ایجاد یادداشت جدید</span>
                    </button>
                    {onTriggerNewFile && (
                      <button
                        type="button"
                        onClick={onTriggerNewFile}
                        className="min-h-[44px] px-4 text-xs font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-2xl cursor-pointer ios-spring-btn inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-4 h-4" />
                        <span>افزودن فایل دلخواه</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : deferredSearchQuery.trim() ? (
                <div className="space-y-3" dir="rtl">
                  <div className="px-1 flex items-baseline justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                    <span>
                      <strong className="text-neutral-900 dark:text-neutral-100 tabular-nums">{filteredNotes.length}</strong> نتیجه برای «{deferredSearchQuery.trim()}»
                    </span>
                    <span className="hidden sm:inline text-[11px] text-neutral-400 dark:text-neutral-500">
                      برای مطالعه کامل روی عنوان کلیک کنید
                    </span>
                  </div>
                  <div className="space-y-2">
                    {filteredNotes.slice(0, searchResultLimit).map((note) => {
                      const noteFolder =
                        (note.folderId ? folderById.get(note.folderId) : undefined) ||
                        (note.category ? folderByName.get(note.category.trim().toLowerCase()) : undefined);
                      const { preview } = getNoteDisplayData(note);
                      const noteTitle = note.title || 'بدون عنوان';
                      const dotColor = noteFolder?.color || (note.isPinned ? '#f59e0b' : undefined);
                      const meta = noteSearchMetaMap.get(note.id);
                      const matchAnalysis = meta?.matchAnalysis;

                      return (
                        <article
                          key={note.id}
                          onClick={() => {
                            if (typeof window !== 'undefined' && window.getSelection()?.toString()) return;
                            handleOpenNoteViewer(note);
                          }}
                          className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/75 dark:border-neutral-800/90 px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_1px_6px_-2px_rgba(0,0,0,0.045)] dark:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.38)] hover:border-neutral-300/90 dark:hover:border-neutral-700 transition-colors cursor-pointer group ios-spring-card"
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <h3 className="text-[12px] sm:text-[12.5px] font-bold text-neutral-950 dark:text-neutral-50 leading-snug break-words text-right flex-1 min-w-0">
                              <HighlightedText text={noteTitle} query={deferredSearchQuery} />
                            </h3>

                            <div className="flex items-center gap-0.5 shrink-0 -ml-1 -mt-0.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyText(preview, 'متن یادداشت');
                                }}
                                className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-neutral-400 dark:text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
                                title="کپی متن"
                                aria-label="کپی متن"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectNoteToEdit(note.id);
                                }}
                                className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-neutral-400 dark:text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
                                title="ویرایش در ویرایشگر پیشرفته"
                                aria-label="ویرایش در ویرایشگر پیشرفته"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-1 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[10px] font-medium text-neutral-400 dark:text-neutral-500">
                            {(noteFolder || note.category) && (
                              <>
                                <span className="inline-flex items-center gap-1">
                                  {dotColor && (
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: dotColor }}
                                    />
                                  )}
                                  <HighlightedText text={noteFolder?.name || note.category || ''} query={deferredSearchQuery} />
                                </span>
                                <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">·</span>
                              </>
                            )}
                            <span className="tabular-nums">
                              {note.updatedAt ? formatDisplayDate(note.updatedAt) : formatDisplayDate(note.createdAt)}
                            </span>
                            {matchAnalysis?.isMultiWord && (
                              <>
                                <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">·</span>
                                <span
                                  className={`font-bold ${
                                    matchAnalysis.isExactPhraseMatch
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {matchAnalysis.isExactPhraseMatch ? 'تطابق دقیق' : 'شامل کلمات'}
                                </span>
                              </>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {filteredNotes.length > searchResultLimit && (
                    <div className="pt-2 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setSearchResultLimit((prev) => prev + 50)}
                        className="min-h-[40px] px-5 text-xs font-bold text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 rounded-2xl shadow-2xs cursor-pointer ios-spring-btn"
                      >
                        نمایش نتایج بیشتر ({filteredNotes.length - searchResultLimit} مورد باقی‌مانده)
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-2 sm:gap-2.5">
                    {filteredNotes.slice(0, noteCardLimit).map((note) => {
                      const noteFolder =
                        (note.folderId ? folderById.get(note.folderId) : undefined) ||
                        (note.category ? folderByName.get(note.category.trim().toLowerCase()) : undefined);
                      const { preview, images: cardImages } = getNoteDisplayData(note);

                      return (
                        <StandaloneNoteGridCard
                          key={note.id}
                          note={note}
                          noteFolder={noteFolder}
                          preview={preview}
                          cardImages={cardImages}
                          onOpenViewer={handleOpenNoteViewer}
                          onTogglePinNote={onTogglePinNote}
                          onCopyText={handleCopyText}
                          onSelectNoteToEdit={onSelectNoteToEdit}
                          onRequestDelete={setDeletingNote}
                          onOpenLightbox={setLightboxState}
                        />
                      );
                    })}
                  </div>
                  {noteCardLimit < filteredNotes.length && (
                    <div ref={noteLoadMoreRef} className="pt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          startTransition(() => {
                            setNoteCardLimit((prev) => Math.min(prev + CARD_BATCH_SIZE, filteredNotes.length));
                          })
                        }
                        className="min-h-[40px] px-5 text-xs font-bold text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 rounded-2xl shadow-2xs cursor-pointer ios-spring-btn"
                      >
                        نمایش یادداشت‌های بیشتر ({filteredNotes.length - noteCardLimit} مورد باقی‌مانده)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </main>

      {/* ========================================================
          POPUP MODALS & DIALOGS
          ======================================================== */}

      {/* Clean Reader Modal (پنجره خلوت، کاملاً شارپ و با وضوح بالا برای خواندن استیکی‌نوت یا یادداشت) */}
      {viewingItem && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/60 dark:bg-black/75 backdrop-blur-2xs flex items-center justify-center p-1.5 sm:p-3 overflow-y-auto animate-in fade-in duration-150"
          onClick={() => setViewingItem(null)}
          dir="rtl"
        >
          <div
            className="bg-white border border-neutral-200/80 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl max-w-3xl w-full p-3 sm:p-4 shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] flex flex-col h-[92dvh] max-h-[92dvh] sm:h-[88vh] sm:max-h-[820px] overflow-hidden my-auto shrink-0 animate-ios-modal select-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100 dark:border-neutral-800 shrink-0 gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: viewingItem.color || '#2563eb' }}
                />
                <div className="flex items-center gap-1.5 truncate">
                  <span className="text-[11.5px] sm:text-xs font-bold text-neutral-800 dark:text-neutral-200 truncate">
                    {viewingItem.sourceLabel}
                  </span>
                  {viewingItem.pageNumber && (
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-black font-mono shrink-0 shadow-2xs text-black"
                      style={{
                        backgroundColor: viewingItem.color || '#fef08a',
                        color: '#000000',
                      }}
                    >
                      صفحه {viewingItem.pageNumber}
                    </span>
                  )}
                </div>
              </div>

              {/* Font Size Adjusters, Voice Read-Aloud & Close */}
              <div className="flex items-center gap-1 shrink-0">
                {viewingItem.type === 'sticky' && (() => {
                  const vSpeechText = buildStickySpeechText(
                    viewingItem.title,
                    viewingItem.rawHtml || viewingItem.content
                  );
                  const isActive = stickySpeech.activeNoteId === viewingItem.id;
                  const isPlaying = isActive && stickySpeech.status === 'playing';
                  const isLoading = isActive && stickySpeech.status === 'loading';
                  return (
                    <button
                      type="button"
                      disabled={!vSpeechText}
                      onClick={() => {
                        if (viewingItem.originalEntry) {
                          handleToggleStickySpeak(
                            viewingItem.originalEntry,
                            viewingItem.title,
                            viewingItem.rawHtml || viewingItem.content
                          );
                        } else {
                          void toggleStickySpeech(viewingItem.id, vSpeechText);
                        }
                      }}
                      className={`h-7 px-2 rounded-lg flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                        isPlaying || isLoading
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700 dark:text-neutral-200'
                      }`}
                      title={isPlaying ? 'مکث خواندن صوتی' : 'خواندن صوتی'}
                      aria-label={isPlaying ? 'مکث خواندن صوتی' : 'خواندن صوتی'}
                    >
                      {isLoading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="w-3 h-3 fill-current" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span className="hidden sm:inline">{isPlaying ? 'مکث' : 'پخش'}</span>
                    </button>
                  );
                })()}

                <div className="flex items-center gap-0.5 bg-neutral-100 dark:bg-neutral-800 p-0.5 rounded-lg text-[10.5px] font-bold text-neutral-600 dark:text-neutral-300">
                  <button
                    type="button"
                    onClick={() => setReaderFontSize('normal')}
                    className={`px-1.5 py-0.5 rounded-md transition-colors cursor-pointer text-[10.5px] ${
                      readerFontSize === 'normal'
                        ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-2xs font-extrabold'
                        : 'hover:text-neutral-900 dark:hover:text-white'
                    }`}
                    title="اندازه فونت استاندارد (پیش‌فرض)"
                  >
                    A
                  </button>
                  <button
                    type="button"
                    onClick={() => setReaderFontSize('large')}
                    className={`px-1.5 py-0.5 rounded-md transition-colors cursor-pointer text-[11px] ${
                      readerFontSize === 'large'
                        ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-2xs font-extrabold'
                        : 'hover:text-neutral-900 dark:hover:text-white'
                    }`}
                    title="اندازه فونت بزرگ"
                  >
                    A+
                  </button>
                  <button
                    type="button"
                    onClick={() => setReaderFontSize('huge')}
                    className={`px-1.5 py-0.5 rounded-md transition-colors cursor-pointer text-[11.5px] ${
                      readerFontSize === 'huge'
                        ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-2xs font-extrabold'
                        : 'hover:text-neutral-900 dark:hover:text-white'
                    }`}
                    title="اندازه فونت بسیار بزرگ"
                  >
                    A++
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setViewingItem(null)}
                  className="w-7 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  title="خروج و بستن پنجره (Esc)"
                  aria-label="خروج و بستن پنجره"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {viewingItem.type === 'sticky' && (
              <StickySpeechBar
                noteId={viewingItem.id}
                speechText={buildStickySpeechText(
                  viewingItem.title,
                  viewingItem.rawHtml || viewingItem.content
                )}
                speech={stickySpeech}
                compact
              />
            )}

            {/* Modal Title & Content Body (Scrollable with min-h-0 so it NEVER overflows!) */}
            <div ref={viewerBodyRef} className="overflow-y-auto flex-1 min-h-0 flex flex-col gap-2 pl-1 pr-0.5 custom-column-scroll select-text mt-2" dir="rtl">
              <h2 className="text-sm sm:text-base font-extrabold text-neutral-950 dark:text-neutral-100 leading-snug tracking-tight text-right w-full shrink-0">
                <HighlightedText text={viewingItem.title} query={searchQuery} />
              </h2>

              {viewingItem.type === 'sticky' ? (
                /* Styled Sticky Note Card Box with authentic paper look & high contrast */
                <div
                  className="sticky-paper-box flex-1 px-3 py-2.5 sm:px-4 sm:py-3 rounded-2xl border border-black/15 select-text shadow-[0_6px_18px_-4px_rgba(0,0,0,0.11),0_2px_4px_-1px_rgba(0,0,0,0.06)] flex flex-col justify-start items-start text-right w-full mx-auto"
                  style={{
                    backgroundColor: viewingItem.color || '#fef08a',
                    color: '#0a0a0a',
                  }}
                  dir="rtl"
                >
                  {viewingItem.rawHtml ? (
                    <div
                      dangerouslySetInnerHTML={{
                        __html: searchQuery.trim()
                          ? highlightHtmlContent(viewingItem.rawHtml, searchQuery)
                          : viewingItem.rawHtml,
                      }}
                      className={`study-rich-content font-sans text-right w-full break-words text-neutral-950 ${
                        viewingItem.isBold ? 'font-extrabold' : 'font-normal'
                      } ${
                        readerFontSize === 'normal'
                          ? 'text-[14px] sm:text-[15px] leading-[1.85]'
                          : readerFontSize === 'large'
                          ? 'text-[16px] sm:text-[17px] leading-[2.0]'
                          : 'text-[18px] sm:text-[20px] leading-[2.2]'
                      }`}
                      dir="rtl"
                      style={{ color: '#0a0a0a' }}
                    />
                  ) : (
                    <div
                      className={`whitespace-pre-wrap font-sans text-right w-full break-words text-neutral-950 ${
                        viewingItem.isBold ? 'font-extrabold' : 'font-normal'
                      } ${
                        readerFontSize === 'normal'
                          ? 'text-[14px] sm:text-[15px] leading-[1.85]'
                          : readerFontSize === 'large'
                          ? 'text-[16px] sm:text-[17px] leading-[2.0]'
                          : 'text-[18px] sm:text-[20px] leading-[2.2]'
                      }`}
                      dir="rtl"
                      style={{ color: '#0a0a0a' }}
                    >
                      {viewingItem.content ? (
                        <HighlightedText text={viewingItem.content} query={searchQuery} />
                      ) : (
                        <span className="text-neutral-500 italic">بدون متن</span>
                      )}
                    </div>
                  )}

                  {((viewingItem.images && viewingItem.images.length > 0) || viewingItem.imageUrl) && (
                    <div className="mt-4 pt-3.5 border-t border-black/10 w-full">
                      <div className="text-xs font-bold mb-2 opacity-80 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>تصاویر ضمیمه ({viewingItem.images?.length || 1}):</span>
                          <span className="text-[10px] font-normal opacity-70">
                            (برای نمایش تمام‌صفحه با قابلیت زوم کلیک کنید)
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 overflow-x-auto pb-1.5 custom-column-scroll">
                        {(viewingItem.images && viewingItem.images.length > 0
                          ? viewingItem.images
                          : [viewingItem.imageUrl!]
                        ).map((img, idx) => (
                          <div
                            key={idx}
                            onClick={(e) => {
                              e.stopPropagation();
                              const allImgs =
                                viewingItem.images && viewingItem.images.length > 0
                                  ? viewingItem.images
                                  : [viewingItem.imageUrl!];
                              setLightboxState({
                                images: allImgs,
                                index: idx,
                                title: viewingItem.title,
                              });
                            }}
                            className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-white/80 group shadow-xs shrink-0 cursor-pointer hover:ring-2 hover:ring-black/40 transition-all select-none"
                            title="کلیک برای نمایش تمام‌صفحه و زوم"
                          >
                            <img
                              src={img}
                              alt={`تصویر ${idx + 1}`}
                              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105 pointer-events-none"
                              loading="lazy"
                            />
                            <div className="absolute top-1 right-1 px-1.5 py-0.2 rounded-md bg-black/70 text-white text-[9px] font-mono font-bold backdrop-blur-xs">
                              {idx + 1}
                            </div>
                            <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <ZoomIn className="w-4 h-4 drop-shadow-xs" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Regular Note Clean Reader with rich formatting or preserved paragraphs */
                viewingItem.rawHtml && /<[a-z][\s\S]*>/i.test(viewingItem.rawHtml) ? (
                  <div
                    dangerouslySetInnerHTML={{
                      __html: searchQuery.trim()
                        ? highlightHtmlContent(viewingItem.rawHtml, searchQuery)
                        : viewingItem.rawHtml,
                    }}
                    dir="rtl"
                    onClick={(e) => {
                      const target = e.target as HTMLElement | null;
                      if (target && target.tagName === 'IMG') {
                        e.preventDefault();
                        e.stopPropagation();
                        const imgEl = target as HTMLImageElement;
                        const imgs = Array.from(e.currentTarget.querySelectorAll('img'));
                        const srcs = imgs.map((el) => (el as HTMLImageElement).src).filter(Boolean);
                        const idx = Math.max(0, imgs.indexOf(imgEl));
                        if (srcs.length > 0) {
                          setLightboxState({
                            images: srcs,
                            index: idx,
                            title: viewingItem.title,
                          });
                        }
                      }
                    }}
                    className={`study-rich-content study-rich-content-light flex-1 text-neutral-950 dark:text-neutral-100 leading-relaxed font-sans select-text prose max-w-none text-right prose-p:my-2 prose-p:leading-[1.9] prose-headings:my-2.5 prose-headings:text-right prose-ul:my-1.5 prose-li:my-0.5 prose-img:rounded-xl prose-img:shadow-sm prose-img:cursor-zoom-in prose-img:transition-transform hover:prose-img:scale-[1.01] ${
                      readerFontSize === 'normal'
                        ? 'text-[14px] sm:text-[15px] prose-p:text-[14px] sm:prose-p:text-[15px]'
                        : readerFontSize === 'large'
                        ? 'text-[16px] sm:text-[17px] prose-p:text-[16px] sm:prose-p:text-[17px]'
                        : 'text-[18px] sm:text-[20px] prose-p:text-[18px] sm:prose-p:text-[20px]'
                    }`}
                  />
                ) : (
                  <div
                    dir="rtl"
                    className={`flex-1 text-neutral-950 dark:text-neutral-100 leading-relaxed whitespace-pre-wrap font-sans select-text text-right w-full ${
                      readerFontSize === 'normal'
                        ? 'text-[14px] sm:text-[15px] leading-[1.9]'
                        : readerFontSize === 'large'
                        ? 'text-[16px] sm:text-[17px] leading-[2.1]'
                        : 'text-[18px] sm:text-[20px] leading-[2.3]'
                    }`}
                  >
                    {viewingItem.content ? (
                      <HighlightedText text={viewingItem.content} query={searchQuery} />
                    ) : (
                      <span className="text-neutral-400 dark:text-neutral-500 italic">بدون متن</span>
                    )}
                  </div>
                )
              )}
            </div>

            {/* Modal Footer Actions - Always Pinned & Compact */}
            <div className="pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between shrink-0 gap-1.5 mt-2.5">
              <span className="text-[10px] text-neutral-400 dark:text-neutral-500 tabular-nums whitespace-nowrap">
                {viewingItem.date ? formatDisplayDate(viewingItem.date) : ''}
              </span>

              <div className="flex items-center gap-1 flex-wrap justify-end">
                {/* Direct Jump to PDF page button if reading a sticky note */}
                {viewingItem.type === 'sticky' && viewingItem.originalEntry && onOpenFileAtPage && (
                  <button
                    type="button"
                    onClick={() => {
                      const entry = viewingItem.originalEntry!;
                      setViewingItem(null);
                      onOpenFileAtPage(entry.file, entry.note.pageNumber);
                    }}
                    className="h-7 px-2 text-[11px] font-bold text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg cursor-pointer flex items-center gap-1 ios-spring-btn"
                    title="رفتن به این صفحه در کتاب"
                  >
                    <BookOpen className="w-3 h-3 text-neutral-600 dark:text-neutral-400" />
                    <span>مشاهده در کتاب</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleCopyText(htmlToPreviewText(viewingItem.rawHtml || viewingItem.content), 'متن')}
                  className="h-7 px-2.5 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg cursor-pointer flex items-center gap-1 ios-spring-btn"
                >
                  <Copy className="w-3 h-3" />
                  <span>کپی</span>
                </button>

                {viewingItem.type === 'sticky' && viewingItem.originalEntry && (
                  <button
                    type="button"
                    onClick={() => {
                      const entry = viewingItem.originalEntry!;
                      setViewingItem(null);
                      setEditingStickyNote(entry);
                    }}
                    className="h-7 px-2.5 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg cursor-pointer flex items-center gap-1 ios-spring-btn"
                  >
                    <Edit2 className="w-3 h-3" />
                    <span>ویرایش</span>
                  </button>
                )}

                {viewingItem.type === 'note' && viewingItem.originalNote && (
                  <button
                    type="button"
                    onClick={() => {
                      const noteId = viewingItem.originalNote!.id;
                      setViewingItem(null);
                      onSelectNoteToEdit(noteId);
                    }}
                    className="h-7 px-2.5 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg cursor-pointer flex items-center gap-1 ios-spring-btn"
                  >
                    <Edit2 className="w-3 h-3" />
                    <span>ویرایش</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setViewingItem(null)}
                  className="h-7 px-3 text-[11px] font-bold text-white dark:text-neutral-950 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-lg cursor-pointer ios-spring-btn"
                >
                  بستن
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Folder Creation / Edit Modal (هماهنگ با سبک دیزاین سراسری) */}
      {isFolderModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setIsFolderModalOpen(false)}
          dir="rtl"
        >
          <div
            className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] space-y-4 animate-ios-modal max-h-[min(88vh,600px)] overflow-y-auto my-auto shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shadow-xs">
                  <FolderPlus className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                  {editingFolder ? 'ویرایش پوشه' : 'ایجاد پوشه جدید'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFolderModalOpen(false)}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-rose-500 hover:bg-rose-600 active:scale-90 text-white flex items-center justify-center cursor-pointer shadow-lg shadow-rose-500/30 shrink-0 transition-transform ios-spring-btn"
                title="خروج و بستن پنجره (Esc)"
                aria-label="خروج و بستن پنجره"
              >
                <X className="w-5 h-5 sm:w-5.5 sm:h-5.5 stroke-[2.5]" />
              </button>
            </div>

            <form onSubmit={handleSaveFolder} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1.5">
                  نام دسته‌بندی:
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="مثلاً: نکات کنکور، فیزیک پایه، خلاصه‌ها..."
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-100/80 dark:bg-neutral-800 rounded-xl text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 dark:focus:ring-white/20 focus:bg-white dark:focus:bg-neutral-800 transition-all"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1.5">
                  دسته‌بندی والد (اختیاری - برای زیرمجموعه‌سازی):
                </label>
                <select
                  value={parentFolderIdInput || ''}
                  onChange={(e) => setParentFolderIdInput(e.target.value ? e.target.value : null)}
                  className="w-full px-3.5 py-2.5 bg-neutral-100/80 dark:bg-neutral-800 rounded-xl text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 dark:focus:ring-white/20 focus:bg-white dark:focus:bg-neutral-800 cursor-pointer transition-all"
                >
                  <option value="">بدون والد (دسته‌بندی اصلی)</option>
                  {folders
                    .filter((f) => !f.parentId && (!editingFolder || f.id !== editingFolder.id))
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-1">
                  با انتخاب والد، این دسته‌بندی در زیرمجموعه قرار می‌گیرد تا نوار اصلی همیشه خلوت و مرتب بماند.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-2">
                  رنگ برچسب:
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {FOLDER_COLOR_PALETTE.map((pal) => {
                    const isSelected = folderColorInput === pal.value;
                    return (
                      <button
                        key={pal.value}
                        type="button"
                        onClick={() => setFolderColorInput(pal.value)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ios-spring-tool transition-all ${
                          pal.bg
                        } ${pal.text} ${
                          isSelected
                            ? 'ring-2 ring-neutral-900 dark:ring-white shadow-xs'
                            : 'hover:opacity-85'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${pal.dot}`} />
                        <span className="text-[11px] truncate">{pal.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFolderModalOpen(false)}
                  className="flex-1 py-2.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer ios-spring-btn"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 text-xs font-bold text-white dark:text-neutral-950 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-xl cursor-pointer shadow-xs ios-spring-btn"
                >
                  {editingFolder ? 'ذخیره تغییرات' : 'ایجاد پوشه'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Folder Confirmation Dialog */}
      {folderToDelete && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setFolderToDelete(null)}
          dir="rtl"
        >
          <div
            className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl max-w-sm w-full p-6 shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] space-y-4 animate-ios-modal text-center my-auto shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-xs">
              <Folder className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                حذف پوشه «{folderToDelete.name}»
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2 leading-relaxed">
                با حذف این پوشه، یادداشت‌های داخل آن حذف نخواهند شد و به وضعیت «عمومی و بدون پوشه» منتقل می‌شوند.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setFolderToDelete(null)}
                className="flex-1 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer ios-spring-btn"
              >
                انصراف
              </button>
              <button
                onClick={handleConfirmDeleteFolder}
                className="flex-1 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md cursor-pointer ios-spring-btn"
              >
                حذف پوشه
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Sticky Note Edit Drawer (پنجره کامل و یکپارچه ویرایش یادداشت همانند محیط مطالعه فایل) */}
      <StickyNoteDrawer
        note={editingStickyNote ? editingStickyNote.note : null}
        isOpen={Boolean(editingStickyNote)}
        fileName={editingStickyNote?.fileName}
        onClose={handleCloseStickyDrawer}
        onUpdate={handleUpdateStickyDrawer}
        onDelete={handleDeleteStickyDrawer}
        allNotes={editingFileStickyNotes}
        onSelectNote={handleSelectStickyDrawerNote}
        onNavigateToPage={handleNavigateStickyDrawerPage}
      />

      {/* Delete Sticky Note Dialog */}
      {deletingStickyNote && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setDeletingStickyNote(null)}
          dir="rtl"
        >
          <div
            className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl max-w-sm w-full p-6 shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] space-y-4 animate-ios-modal text-center my-auto shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-xs">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                حذف استیکی‌نوت
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2 leading-relaxed">
                آیا از حذف این یادداشت چسبان اطمینان دارید؟
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setDeletingStickyNote(null)}
                className="flex-1 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer ios-spring-btn"
              >
                انصراف
              </button>
              <button
                onClick={handleConfirmDeleteStickyNote}
                className="flex-1 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md cursor-pointer ios-spring-btn"
              >
                بله، حذف شود
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Standalone Note Dialog */}
      {deletingNote && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setDeletingNote(null)}
          dir="rtl"
        >
          <div
            className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl max-w-sm w-full p-6 shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] space-y-4 animate-ios-modal text-center my-auto shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-xs">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                حذف یادداشت
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2 leading-relaxed">
                آیا از حذف یادداشت «{deletingNote.title || 'بدون عنوان'}» اطمینان دارید؟ این عملیات قابل بازگشت نیست.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setDeletingNote(null)}
                className="flex-1 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer ios-spring-btn"
              >
                انصراف
              </button>
              <button
                onClick={handleConfirmDeleteNote}
                className="flex-1 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md cursor-pointer ios-spring-btn"
              >
                بله، حذف شود
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Single Task Dialog */}
      {deletingTask && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setDeletingTask(null)}
          dir="rtl"
        >
          <div
            className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl max-w-sm w-full p-6 shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] space-y-4 animate-ios-modal text-center my-auto shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-xs">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                حذف تسک
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2 leading-relaxed">
                آیا از حذف تسک «{deletingTask.title}» اطمینان دارید؟
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingTask(null)}
                className="flex-1 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer ios-spring-btn"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTask}
                className="flex-1 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md cursor-pointer ios-spring-btn"
              >
                بله، حذف شود
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Clear All Completed Tasks Dialog */}
      {isConfirmClearCompletedTasksOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setIsConfirmClearCompletedTasksOpen(false)}
          dir="rtl"
        >
          <div
            className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl max-w-sm w-full p-6 shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] space-y-4 animate-ios-modal text-center my-auto shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-xs">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                پاک‌سازی تسک‌های انجام‌شده
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2 leading-relaxed">
                آیا از حذف همه {completedTasksCount} تسک انجام‌شده اطمینان دارید؟ این عملیات قابل بازگشت نیست.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmClearCompletedTasksOpen(false)}
                className="flex-1 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer ios-spring-btn"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmClearCompletedTasks}
                className="flex-1 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md cursor-pointer ios-spring-btn"
              >
                بله، پاک‌سازی شود
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Task Add/Edit Modal */}
      {isTaskModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150"
          onClick={() => setIsTaskModalOpen(false)}
          dir="rtl"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl p-5 sm:p-6 md:p-7 max-w-md w-full shadow-[0_25px_60px_-15px_rgba(0,0,0,0.25)] dark:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.75)] space-y-4 animate-ios-modal max-h-[min(88vh,640px)] overflow-y-auto my-auto shrink-0"
          >
            <div className="flex items-center justify-between pb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shadow-2xs">
                  <CheckSquare className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                  {editingTask ? 'ویرایش تسک' : 'افزودن تسک جدید'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTaskModalOpen(false)}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-rose-500 hover:bg-rose-600 active:scale-90 text-white flex items-center justify-center cursor-pointer shadow-lg shadow-rose-500/30 shrink-0 transition-transform ios-spring-btn"
                title="خروج و بستن پنجره (Esc)"
                aria-label="خروج و بستن پنجره"
              >
                <X className="w-5 h-5 sm:w-5.5 sm:h-5.5 stroke-[2.5]" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  عنوان تسک <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={taskTitleInput}
                  onChange={(e) => setTaskTitleInput(e.target.value)}
                  placeholder="مثال: مطالعه فصل 3 یا حل تمرین‌ها"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100/80 dark:bg-neutral-800 focus:bg-white dark:focus:bg-neutral-800 focus:ring-2 focus:ring-neutral-900/10 dark:focus:ring-white/20 focus:outline-none text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 shadow-2xs transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  توضیحات تکمیلی (اختیاری)
                </label>
                <textarea
                  rows={3}
                  value={taskDescInput}
                  onChange={(e) => setTaskDescInput(e.target.value)}
                  placeholder="نکات مهم، منابع یا توضیحات تسک..."
                  className="w-full px-3.5 py-2 rounded-xl bg-neutral-100/80 dark:bg-neutral-800 focus:bg-white dark:focus:bg-neutral-800 focus:ring-2 focus:ring-neutral-900/10 dark:focus:ring-white/20 focus:outline-none text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 resize-none shadow-2xs transition-all"
                />
              </div>

              {/* Priority Selector */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">اولویت</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'low', label: 'عادی', color: 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-700', active: 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-sm' },
                    { id: 'medium', label: 'مهم', color: 'bg-amber-100/70 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/70', active: 'bg-amber-600 text-white shadow-sm' },
                    { id: 'high', label: 'فوری', color: 'bg-rose-100/70 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/70', active: 'bg-rose-600 text-white shadow-sm' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setTaskPriorityInput(p.id as 'low' | 'medium' | 'high')}
                      className={`py-2 text-xs font-bold rounded-xl cursor-pointer transition-all shadow-2xs ios-spring-btn ${
                        taskPriorityInput === p.id ? p.active : p.color
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Due Date / Tag */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">مهلت یا زمان‌بندی (اختیاری)</label>
                <div className="flex items-center gap-1.5 flex-wrap mb-2">
                  {['امروز', 'فردا', 'این هفته'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setTaskDueDateInput(chip)}
                      className={`px-2.5 py-1 text-[11px] rounded-lg cursor-pointer transition-all ios-spring-btn ${
                        taskDueDateInput === chip
                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold shadow-xs'
                          : 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={taskDueDateInput}
                  onChange={(e) => setTaskDueDateInput(e.target.value)}
                  placeholder="مثال: امروز، فردا یا تاریخ دلخواه..."
                  className="w-full px-3.5 py-2 rounded-xl bg-neutral-100/80 dark:bg-neutral-800 focus:bg-white dark:focus:bg-neutral-800 focus:ring-2 focus:ring-neutral-900/10 dark:focus:ring-white/20 focus:outline-none text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 shadow-2xs transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-xl cursor-pointer ios-spring-btn"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white dark:text-neutral-950 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-xl cursor-pointer shadow-sm hover:shadow ios-spring-btn"
                >
                  {editingTask ? 'ذخیره تغییرات' : 'افزودن تسک'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 3b. Floating Sticky Note Voice Player (visible when playing from grid) */}
      {stickySpeech.activeNoteId &&
        stickySpeech.status !== 'idle' &&
        !viewingItem &&
        !editingStickyNote && (() => {
          const activeEntry = rawStickyEntries.find(
            (item) => item.entry.note.id === stickySpeech.activeNoteId
          );
          if (!activeEntry) return null;
          const { rawContent, displayTitle } = getStickyDisplayData(activeEntry.entry.note);
          const activeSpeechText = buildStickySpeechText(
            displayTitle,
            activeEntry.entry.note.content || rawContent
          );
          return (
            <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom)*0.4)] md:bottom-5 inset-x-0 mx-auto w-[min(92vw,460px)] z-40 shadow-[0_14px_40px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_14px_40px_-8px_rgba(0,0,0,0.72)] rounded-2xl overflow-hidden bg-white dark:bg-neutral-900 border border-neutral-200/90 dark:border-neutral-800">
              <div className="px-3.5 pt-2 flex items-center gap-2 text-[11px] font-bold text-neutral-600 dark:text-neutral-300 truncate" dir="rtl">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activeEntry.entry.note.color || '#fef08a' }}
                />
                <span className="truncate">{displayTitle}</span>
              </div>
              <StickySpeechBar
                noteId={activeEntry.entry.note.id}
                speechText={activeSpeechText}
                speech={stickySpeech}
                compact
              />
            </div>
          );
        })()}

      {/* 4. Copied Toast Notification with Jelly Physics */}
      {copiedToast && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom)*0.4)] md:bottom-6 inset-x-0 mx-auto w-fit max-w-[calc(100vw-2rem)] z-50 bg-neutral-900 dark:bg-neutral-800 dark:border dark:border-neutral-700 text-white px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 text-xs font-bold animate-ios-jelly">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{copiedToast}</span>
        </div>
      )}

      {/* 5. Fullscreen Interactive Lightbox Modal with Zoom & Pan */}
      {lightboxState && (
        <ImageZoomLightbox
          images={lightboxState.images}
          initialIndex={lightboxState.index}
          isOpen={Boolean(lightboxState)}
          onClose={() => setLightboxState(null)}
          title={lightboxState.title}
        />
      )}
    </div>
  );
};

export const NotesOverview = memo(NotesOverviewComponent);

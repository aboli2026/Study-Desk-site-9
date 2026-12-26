import React, { useState, useEffect, useRef } from 'react';
import {
  Sun,
  Moon,
  Check,
  X,
  Download,
  Upload,
  CheckCircle2,
  Loader2,
  FileCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  EyeComfortSettings,
  PerformanceSettings,
} from '../types';
import {
  ACCENT_COLORS,
  ACCENT_CHANGE_EVENT,
  AccentColorId,
  getAccentColorOption,
  getSavedAccentColor,
  setAccentColor as persistAccentColor,
} from '../utils/accentColor';
import {
  downloadFullWorkspaceBackupFile,
  inspectBackupFile,
  restoreFullWorkspaceBackup,
  formatBytes,
  BackupInspectionResult,
} from '../utils/backupService';
import { getAllStudyFiles } from '../utils/fileStorage';
import { showAppToast } from '../utils/appToast';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  eyeComfortSettings?: EyeComfortSettings;
  onUpdateEyeComfortSettings?: (newSettings: EyeComfortSettings) => void;
  studyFilesCount?: number;
  stickyNotesCount?: number;
  notesCount?: number;
  isModal?: boolean;
  onClose?: () => void;
  fileName?: string;
  onDataRestored?: () => Promise<void> | void;
  performanceSettings?: PerformanceSettings;
  onUpdatePerformanceSettings?: (newSettings: PerformanceSettings) => void;
}

const SolidStorageIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <ellipse cx="12" cy="6" rx="8.5" ry="3.2" />
    <path d="M3.5 7.85A8.5 3.2 0 0 0 20.5 7.85V11.6A8.5 3.2 0 0 1 3.5 11.6Z" />
    <path d="M3.5 13.45A8.5 3.2 0 0 0 20.5 13.45V17.2A8.5 3.2 0 0 1 3.5 17.2Z" />
  </svg>
);

const SettingsViewComponent: React.FC<SettingsViewProps> = ({
  studyFilesCount = 0,
  stickyNotesCount,
  notesCount = 0,
  isModal = false,
  onClose,
  onDataRestored,
}) => {
  // Full Backup & Restore state
  const [isExportingFullBackup, setIsExportingFullBackup] = useState(false);
  const [exportProgressText, setExportProgressText] = useState('');
  const [exportSuccessInfo, setExportSuccessInfo] = useState<{
    fileName: string;
    sizeBytes: number;
    filesCount: number;
    stickyNotesCount: number;
  } | null>(null);

  // Restore states & modal
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [inspectionResult, setInspectionResult] = useState<BackupInspectionResult | null>(null);
  const [selectedBackupFiles, setSelectedBackupFiles] = useState<File[]>([]);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const restoreIncludeSettings = true;
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreProgressText, setRestoreProgressText] = useState('');
  const [restoreSuccessStats, setRestoreSuccessStats] = useState<{
    filesRestored: number;
    stickyNotesRestored: number;
    notesRestored: number;
    sessionsRestored: number;
  } | null>(null);
  const [totalStickyNotesCount, setTotalStickyNotesCount] = useState<number>(stickyNotesCount ?? 0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Escape handler for restore modal
  useEffect(() => {
    if (!inspectModalOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRestoring) {
        setInspectModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [inspectModalOpen, isRestoring]);

  // Keep sticky note count synced if backup restore runs
  useEffect(() => {
    if (typeof stickyNotesCount === 'number') {
      setTotalStickyNotesCount(stickyNotesCount);
      return;
    }
    let isCancelled = false;
    getAllStudyFiles({ includeBinary: false }).then((files) => {
      if (isCancelled) return;
      const count = files.reduce((acc, f) => acc + (f.stickyNotes?.length || 0), 0);
      setTotalStickyNotesCount(count);
    });
    return () => {
      isCancelled = true;
    };
  }, [studyFilesCount, stickyNotesCount]);

  const handleDownloadFullBackup = async () => {
    if (isExportingFullBackup) return;
    setIsExportingFullBackup(true);
    setExportProgressText('در حال آماده‌سازی فایل‌ها...');
    setExportSuccessInfo(null);
    try {
      const result = await downloadFullWorkspaceBackupFile((status) => {
        setExportProgressText(status);
      });
      setExportSuccessInfo({
        fileName: result.fileName,
        sizeBytes: result.sizeBytes,
        filesCount: result.stats.filesCount,
        stickyNotesCount: result.stats.stickyNotesCount,
      });
    } catch (err: any) {
      console.error('Failed to create full workspace backup:', err);
      showAppToast(
        'خطا در تهیه نسخه پشتیبان کامل: ' + (err?.message || 'لطفاً دوباره تلاش کنید.'),
        'error'
      );
    } finally {
      setIsExportingFullBackup(false);
      setExportProgressText('');
    }
  };

  const handleFileSelectedForRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setSelectedBackupFiles(files);
    try {
      const inspections = await Promise.all(files.map((f) => inspectBackupFile(f)));
      const validInspections = inspections.filter((ins) => ins.isValid);
      if (validInspections.length === 0) {
        setInspectionResult(inspections[0]);
      } else {
        const aggregated: BackupInspectionResult = {
          isValid: true,
          version: validInspections[0].version,
          exportedAt: validInspections[0].exportedAt,
          stats: {
            filesCount: validInspections.reduce((acc, i) => acc + i.stats.filesCount, 0),
            stickyNotesCount: validInspections.reduce(
              (acc, i) => acc + i.stats.stickyNotesCount,
              0
            ),
            notesCount: validInspections.reduce((acc, i) => acc + i.stats.notesCount, 0),
            sessionsCount: validInspections.reduce((acc, i) => acc + i.stats.sessionsCount, 0),
            totalSizeBytes: validInspections.reduce((acc, i) => acc + i.stats.totalSizeBytes, 0),
          },
          filesPreview: validInspections.flatMap((i) => i.filesPreview),
        };
        setInspectionResult(aggregated);
      }
      setInspectModalOpen(true);
    } catch (err: any) {
      showAppToast(
        'خطا در ارزیابی فایل پشتیبان JSON: ' + (err?.message || 'قالب نامعتبر است.'),
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleExecuteRestore = async () => {
    if (selectedBackupFiles.length === 0 || !inspectionResult?.isValid) return;
    setIsRestoring(true);
    setRestoreProgressText('در حال آماده‌سازی بازیابی...');
    try {
      const totalStats = {
        filesRestored: 0,
        stickyNotesRestored: 0,
        notesRestored: 0,
        sessionsRestored: 0,
      };
      for (let i = 0; i < selectedBackupFiles.length; i++) {
        const file = selectedBackupFiles[i];
        const modeForFile: 'merge' | 'replace' = i === 0 ? restoreMode : 'merge';
        const stats = await restoreFullWorkspaceBackup(
          file,
          {
            mode: modeForFile,
            restoreSettings: restoreIncludeSettings,
          },
          (status) => {
            const prefix =
              selectedBackupFiles.length > 1
                ? `[فایل ${i + 1} از ${selectedBackupFiles.length}] `
                : '';
            setRestoreProgressText(`${prefix}${status}`);
          }
        );
        totalStats.filesRestored += stats.filesRestored;
        totalStats.stickyNotesRestored += stats.stickyNotesRestored;
        if (stats.notesRestored > 0) {
          totalStats.notesRestored = Math.max(totalStats.notesRestored, stats.notesRestored);
        }
        if (stats.sessionsRestored > 0) {
          totalStats.sessionsRestored = Math.max(
            totalStats.sessionsRestored,
            stats.sessionsRestored
          );
        }
      }
      setRestoreSuccessStats(totalStats);
      setInspectModalOpen(false);
      if (onDataRestored) {
        await onDataRestored();
      }
      const updatedFiles = await getAllStudyFiles({ includeBinary: false });
      setTotalStickyNotesCount(
        updatedFiles.reduce((acc, f) => acc + (f.stickyNotes?.length || 0), 0)
      );
    } catch (err: any) {
      console.error('Failed to restore backup:', err);
      showAppToast(
        'خطا در بازیابی اطلاعات: ' + (err?.message || 'فایل JSON نامعتبر یا خراب است.'),
        'error'
      );
    } finally {
      setIsRestoring(false);
      setRestoreProgressText('');
    }
  };

  // Dark Mode toggle state (persisted in localStorage, synced with <html>.dark)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('study_dark_mode') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const syncDark = () => {
      try {
        setIsDarkMode(localStorage.getItem('study_dark_mode') === 'true');
      } catch {}
    };
    window.addEventListener('study_dark_mode_changed', syncDark);
    window.addEventListener('storage', syncDark);
    return () => {
      window.removeEventListener('study_dark_mode_changed', syncDark);
      window.removeEventListener('storage', syncDark);
    };
  }, []);

  const handleToggleDarkMode = (enabled: boolean) => {
    setIsDarkMode(enabled);
    try {
      localStorage.setItem('study_dark_mode', String(enabled));
    } catch {}
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', enabled);
    }
    window.dispatchEvent(new Event('study_dark_mode_changed'));
  };

  // App Accent Color state (persisted in localStorage, synced with <html data-accent="...">)
  const [accentColor, setAccentColorState] = useState<AccentColorId>(() => getSavedAccentColor());

  useEffect(() => {
    const syncAccent = () => {
      setAccentColorState(getSavedAccentColor());
    };
    window.addEventListener(ACCENT_CHANGE_EVENT, syncAccent);
    window.addEventListener('storage', syncAccent);
    return () => {
      window.removeEventListener(ACCENT_CHANGE_EVENT, syncAccent);
      window.removeEventListener('storage', syncAccent);
    };
  }, []);

  const handleSelectAccentColor = (color: AccentColorId) => {
    setAccentColorState(color);
    persistAccentColor(color);
  };

  const activeAccentOption = getAccentColorOption(accentColor);
  const lightPreviewAccent = activeAccentOption.swatch;
  const darkPreviewAccent = activeAccentOption.darkSwatch;
  const activeRingColor = isDarkMode ? activeAccentOption.darkSwatch : activeAccentOption.swatch;
  const activeGlowColor = isDarkMode ? activeAccentOption.darkGlow : activeAccentOption.glow;
  const activeCheckClass =
    isDarkMode && activeAccentOption.id === 'black' ? 'text-neutral-950' : 'text-white';

  const backupSummaryParts: string[] = [];
  if (notesCount > 0) backupSummaryParts.push(`${notesCount} یادداشت`);
  if (totalStickyNotesCount > 0) backupSummaryParts.push(`${totalStickyNotesCount} استیکی‌نوت`);
  if (studyFilesCount > 0) backupSummaryParts.push(`${studyFilesCount} فایل`);
  const backupSummaryText = backupSummaryParts.join(' · ');

  const content = (
    <div
      className={`bg-[#f1f2f4] dark:bg-neutral-950 flex flex-col select-none overflow-hidden font-sans ${
        isModal
          ? 'w-[96vw] sm:w-[94vw] max-w-2xl h-[86vh] max-h-[780px] rounded-[28px] my-auto animate-ios-modal shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.72)] border border-neutral-200/70 dark:border-neutral-800'
          : 'w-full h-full'
      }`}
      dir="rtl"
    >
      {/* Hidden File Input for Restore */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelectedForRestore}
        accept=".json,application/json,.studybackup"
        multiple
        className="hidden"
      />

      {/* Clean Translucent Header */}
      <header className="bg-white/85 dark:bg-neutral-900/85 backdrop-blur-md border-b border-neutral-200/70 dark:border-neutral-800/80 relative z-20 px-4 sm:px-6 lg:px-8 py-3.5 shrink-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="app-accent-soft w-9 h-9 sm:w-10 sm:h-10 rounded-2xl border flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-neutral-950 dark:text-neutral-50 tracking-tight whitespace-nowrap truncate leading-tight">
                تنظیمات
              </h1>
              <p className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 whitespace-nowrap truncate">
                شخصی‌سازی ظاهر و پشتیبان‌گیری
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            {isModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-2xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                title="بستن تنظیمات"
                aria-label="بستن تنظیمات"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Single-Column Settings Workspace */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-3.5 py-5 sm:p-6 lg:p-8 custom-column-scroll [scrollbar-gutter:stable] min-h-0">
        <div
          style={!isModal ? { animationDelay: '60ms' } : undefined}
          className={`${!isModal ? 'tab-section-rise ' : ''}max-w-3xl mx-auto space-y-7 ${!isModal ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom)*0.4)] md:pb-8' : 'pb-8'} min-w-0`}
        >
          {/* Section 1: ظاهر و تم */}
          <section className="space-y-2.5">
            <div className="px-2 flex items-baseline justify-between gap-3">
              <h2 className="text-[13px] font-bold text-neutral-700 dark:text-neutral-300 tracking-tight">
                تم و ظاهر
              </h2>
              <span className="text-[11px] font-medium text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
                {isDarkMode ? 'تیره' : 'روشن'}
                <span aria-hidden="true" className="mx-1.5">·</span>
                {activeAccentOption.label}
              </span>
            </div>

            <div className="bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800/90 rounded-[28px] shadow-[0_2px_14px_-4px_rgba(0,0,0,0.055)] dark:shadow-[0_10px_28px_-8px_rgba(0,0,0,0.45)] overflow-hidden divide-y divide-neutral-100 dark:divide-neutral-800/80">
              {/* Visual Theme Mode Previews (روشن / تیره) */}
              <div className="p-4 sm:p-6 space-y-4">
                <div className="min-w-0">
                  <span className="text-[13px] sm:text-sm font-bold text-neutral-900 dark:text-neutral-100 block">
                    پوسته ظاهری
                  </span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 block mt-0.5">
                    انتخاب حالت نمایش روشن یا تیره
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="انتخاب پوسته ظاهری"
                  className="grid grid-cols-2 gap-3 sm:gap-4"
                >
                  {/* Light Mode Preview Card */}
                  <button
                    type="button"
                    aria-pressed={!isDarkMode}
                    onClick={() => handleToggleDarkMode(false)}
                    className={`group text-right rounded-2xl p-2 sm:p-2.5 cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 dark:focus-visible:ring-offset-neutral-900 ${
                      !isDarkMode
                        ? 'bg-neutral-50 dark:bg-neutral-800/60'
                        : 'bg-transparent hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <div
                      style={
                        !isDarkMode
                          ? {
                              borderColor: activeRingColor,
                              boxShadow: `0 0 0 1px ${activeRingColor}, 0 8px 20px -8px ${activeGlowColor}`,
                            }
                          : undefined
                      }
                      className={`w-full aspect-[16/10] rounded-[14px] overflow-hidden border transition-all duration-200 bg-[#f3f4f6] flex flex-col p-2 sm:p-2.5 gap-1.5 sm:gap-2 ${
                        !isDarkMode
                          ? 'border-transparent'
                          : 'border-neutral-200 dark:border-neutral-700/80 group-hover:border-neutral-300 dark:group-hover:border-neutral-600'
                      }`}
                    >
                      {/* Mini header bar */}
                      <div className="h-3.5 sm:h-4 rounded-md bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex items-center justify-between px-1.5">
                        <div className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-300" />
                          <span className="w-5 sm:w-7 h-1 rounded-full bg-neutral-300" />
                        </div>
                        <span
                          className="w-4 sm:w-5 h-1.5 rounded-full transition-colors duration-200"
                          style={{ backgroundColor: lightPreviewAccent }}
                        />
                      </div>
                      {/* Mini content cards */}
                      <div className="flex-1 grid grid-cols-1 gap-1.5 min-h-0">
                        <div className="rounded-lg bg-white p-1.5 sm:p-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex flex-col justify-center gap-1">
                          <span className="w-2/3 h-1.5 rounded-full bg-neutral-800/75" />
                          <span className="w-full h-1 rounded-full bg-neutral-200" />
                        </div>
                        <div className="rounded-lg bg-white p-1.5 sm:p-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 transition-colors duration-200"
                            style={{ backgroundColor: lightPreviewAccent }}
                          />
                          <span className="w-1/2 h-1 rounded-full bg-neutral-300" />
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 px-1 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors ${
                          !isDarkMode
                            ? 'text-neutral-950 dark:text-white'
                            : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <Sun className="w-3.5 h-3.5 shrink-0" />
                        <span>روشن</span>
                      </span>
                      <span
                        style={
                          !isDarkMode
                            ? {
                                backgroundColor: activeRingColor,
                                borderColor: activeRingColor,
                              }
                            : undefined
                        }
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all shrink-0 ${
                          !isDarkMode
                            ? ''
                            : 'border-neutral-300 dark:border-neutral-600 bg-transparent'
                        }`}
                      >
                        {!isDarkMode && (
                          <Check className={`w-3 h-3 stroke-[3] ${activeCheckClass}`} />
                        )}
                      </span>
                    </div>
                  </button>

                  {/* Dark Mode Preview Card */}
                  <button
                    type="button"
                    aria-pressed={isDarkMode}
                    onClick={() => handleToggleDarkMode(true)}
                    className={`group text-right rounded-2xl p-2 sm:p-2.5 cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 dark:focus-visible:ring-offset-neutral-900 ${
                      isDarkMode
                        ? 'bg-neutral-50 dark:bg-neutral-800/60'
                        : 'bg-transparent hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <div
                      style={
                        isDarkMode
                          ? {
                              borderColor: activeRingColor,
                              boxShadow: `0 0 0 1px ${activeRingColor}, 0 8px 20px -8px ${activeGlowColor}`,
                            }
                          : undefined
                      }
                      className={`w-full aspect-[16/10] rounded-[14px] overflow-hidden border transition-all duration-200 bg-[#0d0d11] flex flex-col p-2 sm:p-2.5 gap-1.5 sm:gap-2 ${
                        isDarkMode
                          ? 'border-transparent'
                          : 'border-neutral-200 dark:border-neutral-700/80 group-hover:border-neutral-400'
                      }`}
                    >
                      {/* Mini header bar */}
                      <div className="h-3.5 sm:h-4 rounded-md bg-[#222226] flex items-center justify-between px-1.5">
                        <div className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                          <span className="w-5 sm:w-7 h-1 rounded-full bg-neutral-600" />
                        </div>
                        <span
                          className="w-4 sm:w-5 h-1.5 rounded-full transition-colors duration-200"
                          style={{ backgroundColor: darkPreviewAccent }}
                        />
                      </div>
                      {/* Mini content cards */}
                      <div className="flex-1 grid grid-cols-1 gap-1.5 min-h-0">
                        <div className="rounded-lg bg-[#222226] p-1.5 sm:p-2 flex flex-col justify-center gap-1">
                          <span className="w-2/3 h-1.5 rounded-full bg-neutral-200/80" />
                          <span className="w-full h-1 rounded-full bg-neutral-700" />
                        </div>
                        <div className="rounded-lg bg-[#222226] p-1.5 sm:p-2 flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 transition-colors duration-200"
                            style={{ backgroundColor: darkPreviewAccent }}
                          />
                          <span className="w-1/2 h-1 rounded-full bg-neutral-600" />
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 px-1 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors ${
                          isDarkMode
                            ? 'text-neutral-950 dark:text-white'
                            : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <Moon className="w-3.5 h-3.5 shrink-0" />
                        <span>تیره</span>
                      </span>
                      <span
                        style={
                          isDarkMode
                            ? {
                                backgroundColor: activeRingColor,
                                borderColor: activeRingColor,
                              }
                            : undefined
                        }
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all shrink-0 ${
                          isDarkMode
                            ? ''
                            : 'border-neutral-300 dark:border-neutral-600 bg-transparent'
                        }`}
                      >
                        {isDarkMode && (
                          <Check className={`w-3 h-3 stroke-[3] ${activeCheckClass}`} />
                        )}
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Tactile Accent Color Picker */}
              <div className="p-4 sm:p-6 space-y-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[13px] sm:text-sm font-bold text-neutral-900 dark:text-neutral-100 block">
                      رنگ تاکیدی
                    </span>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400 block mt-0.5">
                      رنگ دکمه‌ها و حالت‌های فعال در کل برنامه
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
                    {activeAccentOption.label}
                    {activeAccentOption.isDefault ? ' · پیش‌فرض' : ''}
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="انتخاب رنگ تاکیدی برنامه"
                  className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-2.5"
                >
                  {ACCENT_COLORS.map((color) => {
                    const isSelected = accentColor === color.id;
                    const swatchColor = isDarkMode ? color.darkSwatch : color.swatch;
                    const swatchGradient = isDarkMode
                      ? color.darkSwatchGradient
                      : color.swatchGradient;
                    const swatchGlow = isDarkMode ? color.darkGlow : color.glow;
                    const checkColorClass =
                      isDarkMode && color.id === 'black' ? 'text-neutral-950' : 'text-white';
                    const accessibleLabel = color.isDefault
                      ? `${color.label} (پیش‌فرض)`
                      : color.label;

                    return (
                      <button
                        key={color.id}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={accessibleLabel}
                        title={accessibleLabel}
                        onClick={() => handleSelectAccentColor(color.id)}
                        className={`flex flex-col items-center justify-center gap-2 py-2.5 px-1 rounded-2xl cursor-pointer transition-colors min-h-[72px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 dark:focus-visible:ring-offset-neutral-900 ${
                          isSelected
                            ? 'bg-neutral-100/90 dark:bg-neutral-800/80'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/45'
                        }`}
                      >
                        <span
                          style={{
                            backgroundImage: swatchGradient,
                            backgroundColor: swatchColor,
                            boxShadow: isSelected
                              ? `inset 0 1px 1.5px rgba(255,255,255,0.45), 0 0 0 2.5px ${
                                  isDarkMode ? '#313137' : '#f4f4f5'
                                }, 0 0 0 4.5px ${swatchColor}, 0 8px 18px -4px ${swatchGlow}`
                              : 'inset 0 1px 1.5px rgba(255,255,255,0.34), 0 2px 6px rgba(0,0,0,0.16)',
                          }}
                          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-shadow duration-200 shrink-0"
                        >
                          {isSelected && (
                            <Check
                              className={`w-4 h-4 stroke-[3] drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)] ${checkColorClass}`}
                            />
                          )}
                        </span>
                        <span
                          className={`text-[11px] leading-none transition-colors whitespace-nowrap ${
                            isSelected
                              ? 'font-extrabold text-neutral-950 dark:text-white'
                              : 'font-medium text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {color.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: ایمپورت و اکسپورت */}
          <section className="space-y-2.5">
            <div className="px-2 flex items-baseline justify-between gap-3">
              <h2 className="text-[13px] font-bold text-neutral-700 dark:text-neutral-300 tracking-tight">
                ایمپورت و اکسپورت
              </h2>
              {backupSummaryText && (
                <span className="text-[11px] font-medium text-neutral-400 dark:text-neutral-500 tabular-nums whitespace-nowrap truncate">
                  {backupSummaryText}
                </span>
              )}
            </div>

            {exportSuccessInfo && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-900/70 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between gap-2.5 animate-ios-card-expand">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="tabular-nums leading-relaxed">
                    پشتیبان کامل دانلود شد ({exportSuccessInfo.filesCount} فایل
                    <span aria-hidden="true" className="mx-1">·</span>
                    {exportSuccessInfo.stickyNotesCount} استیکی‌نوت
                    <span aria-hidden="true" className="mx-1">·</span>
                    {formatBytes(exportSuccessInfo.sizeBytes)}).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setExportSuccessInfo(null)}
                  className="p-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl text-emerald-700 dark:text-emerald-300 cursor-pointer shrink-0"
                  aria-label="بستن اعلان"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {restoreSuccessStats && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-900/70 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between gap-2.5 animate-ios-card-expand">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="tabular-nums leading-relaxed">
                    اطلاعات بازیابی شد ({restoreSuccessStats.filesRestored} فایل
                    <span aria-hidden="true" className="mx-1">·</span>
                    {restoreSuccessStats.stickyNotesRestored} استیکی‌نوت
                    <span aria-hidden="true" className="mx-1">·</span>
                    {restoreSuccessStats.notesRestored} یادداشت).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setRestoreSuccessStats(null)}
                  className="p-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl text-emerald-700 dark:text-emerald-300 cursor-pointer shrink-0"
                  aria-label="بستن اعلان"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800/90 rounded-[28px] shadow-[0_2px_14px_-4px_rgba(0,0,0,0.055)] dark:shadow-[0_10px_28px_-8px_rgba(0,0,0,0.45)] overflow-hidden divide-y divide-neutral-100 dark:divide-neutral-800/80">
              {/* Export Row */}
              <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors hover:bg-neutral-50/45 dark:hover:bg-neutral-800/25">
                <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                  <div className="app-accent-soft w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0">
                    <Download className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="text-[13px] sm:text-sm font-bold text-neutral-900 dark:text-neutral-100 block leading-snug">
                      اکسپورت پشتیبان کامل
                    </span>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                      ذخیره همه یادداشت‌ها، پوشه‌ها، استیکی‌نوت‌ها و تنظیمات در فایل JSON
                    </p>
                    {isExportingFullBackup && (
                      <div className="pt-1.5 space-y-1.5 max-w-md">
                        <span className="text-[11px] text-neutral-600 dark:text-neutral-300 font-medium block">
                          {exportProgressText || 'در حال آماده‌سازی فایل‌ها...'}
                        </span>
                        <div className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="h-1.5 rounded-full animate-pulse w-full"
                            style={{ backgroundColor: activeRingColor }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadFullBackup}
                  disabled={isExportingFullBackup}
                  className="w-full sm:w-44 min-h-[44px] px-4 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-bold rounded-2xl cursor-pointer flex items-center justify-center gap-2 shrink-0 transition-all ios-spring-btn disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {isExportingFullBackup ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال دریافت...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>دانلود نسخه کامل</span>
                    </>
                  )}
                </button>
              </div>

              {/* Import Row */}
              <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors hover:bg-neutral-50/45 dark:hover:bg-neutral-800/25">
                <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-11 h-11 rounded-2xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/70 dark:border-neutral-700/70 text-neutral-700 dark:text-neutral-200 flex items-center justify-center shrink-0">
                    <SolidStorageIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="text-[13px] sm:text-sm font-bold text-neutral-900 dark:text-neutral-100 block leading-snug">
                      ایمپورت از فایل پشتیبان
                    </span>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                      انتخاب یک یا چند فایل JSON برای بازگردانی و ادغام خودکار داده‌ها
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full sm:w-44 min-h-[44px] px-4 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/80 dark:border-neutral-700/80 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-100 text-xs font-bold rounded-2xl cursor-pointer flex items-center justify-center gap-2 shrink-0 transition-all ios-spring-btn whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  <span>انتخاب فایل JSON</span>
                </button>
              </div>
            </div>

            <p className="px-2 pt-0.5 text-[11px] text-neutral-400 dark:text-neutral-500 leading-relaxed">
              اطلاعات شما به‌صورت محلی روی همین دستگاه ذخیره می‌شود و بدون نیاز به اینترنت در دسترس است.
            </p>
          </section>
        </div>
      </div>

      {/* Restore Confirmation Modal */}
      {inspectModalOpen && inspectionResult && (
        <div
          className="fixed inset-0 z-[100] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => {
            if (!isRestoring) setInspectModalOpen(false);
          }}
        >
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="restore-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-neutral-200/80 dark:bg-neutral-900 dark:border-neutral-800 rounded-[28px] shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.68)] overflow-hidden animate-ios-modal flex flex-col my-auto shrink-0"
          >
            <div className="px-5 py-4 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="app-accent-soft w-8 h-8 rounded-xl border flex items-center justify-center shrink-0">
                  <FileCheck className="w-4 h-4" />
                </div>
                <h4
                  id="restore-modal-title"
                  className="text-sm font-extrabold text-neutral-950 dark:text-neutral-50 truncate"
                >
                  تایید بازیابی اطلاعات
                </h4>
              </div>
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => setInspectModalOpen(false)}
                className="w-8 h-8 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {inspectionResult.isValid ? (
                <>
                  <div className="p-3.5 bg-neutral-100/80 dark:bg-neutral-800/75 rounded-2xl divide-y divide-neutral-200/60 dark:divide-neutral-700/50 text-neutral-600 dark:text-neutral-400 tabular-nums">
                    {selectedBackupFiles.length > 1 && (
                      <div className="flex justify-between pb-2">
                        <span>فایل‌های انتخاب‌شده</span>
                        <strong className="text-neutral-950 dark:text-neutral-100">
                          {selectedBackupFiles.length} فایل JSON
                        </strong>
                      </div>
                    )}
                    <div
                      className={`flex justify-between ${
                        selectedBackupFiles.length > 1 ? 'py-2' : 'pb-2'
                      }`}
                    >
                      <span>فایل‌ها</span>
                      <strong className="text-neutral-950 dark:text-neutral-100">
                        {inspectionResult.stats.filesCount} فایل
                      </strong>
                    </div>
                    <div className="flex justify-between py-2">
                      <span>استیکی‌نوت‌ها</span>
                      <strong className="text-neutral-950 dark:text-neutral-100">
                        {inspectionResult.stats.stickyNotesCount} عدد
                      </strong>
                    </div>
                    <div className="flex justify-between pt-2">
                      <span>یادداشت‌های متنی</span>
                      <strong className="text-neutral-950 dark:text-neutral-100">
                        {inspectionResult.stats.notesCount} مورد
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="font-bold text-neutral-700 dark:text-neutral-300 block px-0.5">
                      شیوه بازیابی
                    </span>
                    <div role="radiogroup" aria-label="شیوه بازیابی" className="space-y-2">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={restoreMode === 'merge'}
                        onClick={() => setRestoreMode('merge')}
                        style={
                          restoreMode === 'merge'
                            ? {
                                borderColor: activeRingColor,
                                boxShadow: `0 0 0 1px ${activeRingColor}`,
                              }
                            : undefined
                        }
                        className={`w-full text-right flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                          restoreMode === 'merge'
                            ? 'bg-neutral-50 dark:bg-neutral-800/80 border-transparent'
                            : 'bg-neutral-100/60 dark:bg-neutral-800/45 border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800/70'
                        }`}
                      >
                        <span
                          style={
                            restoreMode === 'merge'
                              ? { borderColor: activeRingColor, backgroundColor: activeRingColor }
                              : undefined
                          }
                          className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                            restoreMode === 'merge'
                              ? ''
                              : 'border-neutral-300 dark:border-neutral-600'
                          }`}
                        >
                          {restoreMode === 'merge' && (
                            <Check className={`w-2.5 h-2.5 stroke-[3.5] ${activeCheckClass}`} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <span className="font-bold text-neutral-900 dark:text-neutral-100 block">
                            ادغام با اطلاعات فعلی (پیشنهادی)
                          </span>
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                            داده‌های فعلی حفظ و با فایل پشتیبان ترکیب می‌شوند
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={restoreMode === 'replace'}
                        onClick={() => setRestoreMode('replace')}
                        style={
                          restoreMode === 'replace'
                            ? {
                                borderColor: activeRingColor,
                                boxShadow: `0 0 0 1px ${activeRingColor}`,
                              }
                            : undefined
                        }
                        className={`w-full text-right flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                          restoreMode === 'replace'
                            ? 'bg-neutral-50 dark:bg-neutral-800/80 border-transparent'
                            : 'bg-neutral-100/60 dark:bg-neutral-800/45 border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800/70'
                        }`}
                      >
                        <span
                          style={
                            restoreMode === 'replace'
                              ? { borderColor: activeRingColor, backgroundColor: activeRingColor }
                              : undefined
                          }
                          className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                            restoreMode === 'replace'
                              ? ''
                              : 'border-neutral-300 dark:border-neutral-600'
                          }`}
                        >
                          {restoreMode === 'replace' && (
                            <Check className={`w-2.5 h-2.5 stroke-[3.5] ${activeCheckClass}`} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <span className="font-bold text-neutral-900 dark:text-neutral-100 block">
                            جایگزینی کامل
                          </span>
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                            داده‌های فعلی پاک شده و فقط این فایل جایگزین می‌شود
                          </span>
                        </div>
                      </button>
                    </div>
                  </div>

                  {isRestoring && (
                    <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100 flex items-center gap-2 text-xs">
                      <Loader2
                        className="w-4 h-4 animate-spin shrink-0"
                        style={{ color: activeRingColor }}
                      />
                      <span>{restoreProgressText || 'در حال بازیابی فایل‌ها...'}</span>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 space-y-1">
                  <span className="font-bold block">فایل پشتیبان نامعتبر است</span>
                  <p className="leading-relaxed">
                    {inspectionResult.errorMessage || 'قالب این فایل معتبر نیست.'}
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-neutral-50/80 dark:bg-neutral-950/50 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => setInspectModalOpen(false)}
                className="min-h-[40px] px-4 bg-white dark:bg-neutral-800 border border-neutral-200/80 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-semibold rounded-2xl cursor-pointer transition-colors"
              >
                انصراف
              </button>
              {inspectionResult.isValid && (
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={handleExecuteRestore}
                  className="min-h-[40px] px-5 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-bold rounded-2xl cursor-pointer ios-spring-btn flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isRestoring ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>در حال اجرا...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>تایید و بازیابی</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 backdrop-blur-2xs flex items-center justify-center p-2 sm:p-3 md:p-4 overflow-y-auto transition-opacity duration-150">
        {content}
      </div>
    );
  }

  return <div className="w-full h-full">{content}</div>;
};

export const SettingsView = React.memo(SettingsViewComponent);

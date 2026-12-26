import React from 'react';
import {
  Loader2,
  Pause,
  Play,
  X,
  AlertCircle,
  ListOrdered,
  SkipBack,
} from 'lucide-react';
import {
  StickySpeechState,
  cycleStickySpeechRate,
  formatAudioTime,
  seekStickySpeech,
  setStickySpeechVoice,
  skipToNextStickyInQueue,
  stopStickySpeech,
  toggleStickyAutoAdvance,
  toggleStickySpeech,
} from '../utils/stickySpeech';

interface StickySpeechBarProps {
  noteId: string;
  speechText: string;
  speech: StickySpeechState;
  compact?: boolean;
}

export const StickySpeechBar: React.FC<StickySpeechBarProps> = ({
  noteId,
  speechText,
  speech,
  compact = false,
}) => {
  if (speech.activeNoteId !== noteId || speech.status === 'idle') {
    return null;
  }

  const isLoading = speech.status === 'loading';
  const isPlaying = speech.status === 'playing';
  const isError = speech.status === 'error';
  const progressPct =
    speech.duration > 0
      ? Math.min(100, (speech.currentTime / speech.duration) * 100)
      : speech.totalChunks > 1
        ? Math.min(100, ((speech.currentChunkIndex + 0.5) / speech.totalChunks) * 100)
        : 0;

  if (isError) {
    return (
      <div
        className={`flex items-center justify-between gap-2 bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 ${
          compact ? 'px-3 py-2 rounded-xl text-[11px]' : 'px-4 sm:px-5 py-2 border-x-0 border-t-0 text-xs'
        }`}
        dir="rtl"
      >
        <div className="flex items-start gap-1.5 min-w-0 leading-relaxed">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="font-medium break-words">{speech.errorMessage}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void toggleStickySpeech(noteId, speechText, true)}
            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer transition-colors"
          >
            تلاش مجدد
          </button>
          <button
            type="button"
            onClick={stopStickySpeech}
            className="p-1 rounded-lg hover:bg-rose-200/60 dark:hover:bg-rose-900/60 cursor-pointer transition-colors"
            title="بستن"
            aria-label="بستن"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={compact ? 'mt-2' : 'shrink-0'}
      dir="rtl"
    >
      <div
        className={`flex flex-wrap items-center gap-2 bg-neutral-100/85 dark:bg-neutral-800/85 border-b border-neutral-200/80 dark:border-neutral-700/70 ${
          compact ? 'px-3 py-2 rounded-xl border' : 'px-3 sm:px-5 py-2'
        }`}
      >
        <button
          type="button"
          onClick={() => void toggleStickySpeech(noteId, speechText)}
          disabled={isLoading}
          className="w-7 h-7 rounded-full bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 disabled:opacity-60 flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-default transition-colors"
          title={isPlaying ? 'مکث' : 'پخش'}
          aria-label={isPlaying ? 'مکث' : 'پخش'}
        >
          {isLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current -mr-0.5" />
          )}
        </button>

        {isLoading ? (
          <span className="flex-1 text-xs font-medium text-neutral-600 dark:text-neutral-300 truncate">
            {speech.loadingMessage || 'در حال آماده‌سازی صدا...'}
          </span>
        ) : (
          <div className="flex-1 min-w-0 flex items-center gap-2" dir="ltr">
            <span className="text-[10.5px] font-mono font-bold tabular-nums text-neutral-600 dark:text-neutral-300 w-8 text-right shrink-0">
              {formatAudioTime(speech.currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={speech.duration || 1}
              step={0.25}
              value={Math.min(speech.currentTime, speech.duration || 1)}
              onChange={(e) => seekStickySpeech(Number(e.target.value))}
              aria-label="موقعیت پخش صدا"
              className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer bg-neutral-300/80 dark:bg-neutral-700 text-neutral-900 dark:text-white accent-neutral-900 dark:accent-white"
              style={{
                background: `linear-gradient(to right, currentColor ${progressPct}%, rgba(128,128,128,0.28) ${progressPct}%)`,
              }}
            />
            <span className="text-[10.5px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 w-8 shrink-0">
              {formatAudioTime(speech.duration)}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {!compact && speech.availableVoices.length > 0 && (
            <select
              value={speech.selectedVoiceUri}
              onChange={(e) => setStickySpeechVoice(e.target.value, noteId, speechText)}
              aria-label="انتخاب صدای فارسی"
              title="انتخاب صدای فارسی"
              className="h-7 max-w-[140px] px-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-700 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 focus:outline-none cursor-pointer truncate"
            >
              {speech.availableVoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={toggleStickyAutoAdvance}
            aria-pressed={speech.autoAdvance}
            className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
              speech.autoAdvance
                ? 'bg-neutral-900 border-neutral-900 text-white dark:bg-white dark:border-white dark:text-neutral-950'
                : 'bg-white dark:bg-neutral-900 border-neutral-200/80 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-700'
            }`}
            title="پخش خودکار کارت بعدی پس از پایان این یادداشت"
          >
            <ListOrdered className="w-3.5 h-3.5 shrink-0" />
            <span className={compact ? 'hidden sm:inline' : ''}>خودکار</span>
          </button>

          {speech.hasNextInQueue && (
            <button
              type="button"
              onClick={() => skipToNextStickyInQueue()}
              className="w-7 h-7 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center justify-center cursor-pointer transition-colors"
              title="رفتن به کارت بعدی"
              aria-label="رفتن به کارت بعدی"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={cycleStickySpeechRate}
            className="h-7 min-w-[36px] px-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-700 text-[11px] font-mono font-bold tabular-nums text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-700 cursor-pointer transition-colors"
            title="تغییر سرعت پخش"
            dir="ltr"
          >
            {speech.rate}x
          </button>

          <button
            type="button"
            onClick={stopStickySpeech}
            className="w-7 h-7 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200/70 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-neutral-700 flex items-center justify-center cursor-pointer transition-colors"
            title="توقف و بستن پخش‌کننده"
            aria-label="توقف و بستن پخش‌کننده"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

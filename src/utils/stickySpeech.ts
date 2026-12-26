import { useSyncExternalStore } from 'react';

export const STICKY_TTS_RATES = [0.85, 1, 1.25, 1.5] as const;

const VOICE_STORAGE_KEY = 'study_sticky_tts_voice';
const RATE_STORAGE_KEY = 'study_sticky_tts_rate';
const AUTO_ADVANCE_STORAGE_KEY = 'study_sticky_tts_auto_next';
const AUTO_ADVANCE_PAUSE_MS = 450;
const MAX_CHUNK_CHARS = 1200;
const MAX_MEM_CACHE_ITEMS = 60;
const IDB_NAME = 'studyspace_tts_cache_v4';
const IDB_STORE = 'audio_chunks';

export type SpeechStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export interface StickySpeechQueueItem {
  id: string;
  title: string;
  text: string;
}

export interface SpeechVoiceOption {
  id: string;
  name: string;
}

export const PERSIAN_NEURAL_VOICES: readonly SpeechVoiceOption[] = [
  { id: 'fa-IR-DilaraNeural', name: 'دلارا (فارسی · زن)' },
  { id: 'fa-IR-FaridNeural', name: 'فرید (فارسی · مرد)' },
] as const;

const DEFAULT_VOICE_ID = PERSIAN_NEURAL_VOICES[0].id;

export interface StickySpeechState {
  activeNoteId: string | null;
  status: SpeechStatus;
  currentTime: number;
  duration: number;
  currentChunkIndex: number;
  totalChunks: number;
  loadingMessage: string | null;
  errorMessage: string | null;
  selectedVoiceUri: string;
  availableVoices: readonly SpeechVoiceOption[];
  rate: number;
  autoAdvance: boolean;
  hasNextInQueue: boolean;
}

function loadSavedVoiceId(): string {
  try {
    const saved = localStorage.getItem(VOICE_STORAGE_KEY) || '';
    if (PERSIAN_NEURAL_VOICES.some((v) => v.id === saved)) {
      return saved;
    }
  } catch {}
  return DEFAULT_VOICE_ID;
}

function loadSavedRate(): number {
  try {
    const saved = Number(localStorage.getItem(RATE_STORAGE_KEY));
    if (STICKY_TTS_RATES.includes(saved as (typeof STICKY_TTS_RATES)[number])) {
      return saved;
    }
  } catch {}
  return 1;
}

function loadSavedAutoAdvance(): boolean {
  try {
    return localStorage.getItem(AUTO_ADVANCE_STORAGE_KEY) === 'true';
  } catch {}
  return false;
}

const COMMON_ZWNJ_VERBS =
  'شود|شوند|شویم|شوم|شوی|شوید|شد|شدند|شدیم|شدم|شدی|شدید|' +
  'کند|کنند|کنیم|کنم|کنی|کنید|کرد|کردند|کردیم|کردم|کردی|کردید|' +
  'تواند|توانند|توانیم|توانم|توانی|توانید|توان|' +
  'باشد|باشند|باشیم|باشم|باشی|باشید|' +
  'دهد|دهند|دهیم|دهم|دهی|دهید|داد|دادند|دادیم|دادم|دادی|دادید|' +
  'گیرد|گیرند|گیریم|گیرم|گیری|گیرید|گرفت|گرفتند|' +
  'رود|روند|رویم|روم|روی|روید|رفت|رفتند|' +
  'آید|آیند|آییم|آیم|آیی|آیید|آمد|آمدند|' +
  'گوید|گویند|گوییم|گویم|گویی|گویید|گفت|گفتند|' +
  'داند|دانند|دانیم|دانم|دانی|دانید|دانست|دانستند|' +
  'خواهد|خواهند|خواهیم|خواهم|خواهی|خواهید|خواست|خواستند|' +
  'دارد|دارند|داریم|دارم|داری|دارید|داشت|داشتند|' +
  'بیند|بینند|بینیم|بینم|بینی|بینید|' +
  'خواند|خوانند|خوانیم|خوانم|خوانی|خوانید|' +
  'نویسد|نویسند|نویسیم|نویسم|نویسی|نویسید|' +
  'سازد|سازند|سازیم|سازم|سازی|سازید';

const ZWNJ_VERB_REGEX = new RegExp(
  `(^|[\\s،.؛:!؟\\(\\[«])((?:ن)?می)\\s+(${COMMON_ZWNJ_VERBS})(?=$|[\\s،.؛:!؟\\)\\]»])`,
  'g'
);

function normalizeTextForSpeech(text: string): string {
  return text
    .replace(/\u064a/g, '\u06cc')
    .replace(/\u0649/g, '\u06cc')
    .replace(/\u0643/g, '\u06a9')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0640/g, '')
    .replace(/\u200f|\u200e/g, '')
    // Use Persian punctuation inside Persian text for accurate question/clause intonation
    .replace(/([\u0600-\u06FF])\s*\?(?=\s|$|[\u0600-\u06FF])/g, '$1؟')
    .replace(/([\u0600-\u06FF])\s*;\s*/g, '$1؛ ')
    .replace(/([\u0600-\u06FF]),\s*(?=[\u0600-\u06FF0-9۰-۹])/g, '$1، ')
    .replace(/([0-9۰-۹])\s*[%٪]/g, '$1 درصد')
    .replace(ZWNJ_VERB_REGEX, '$1$2\u200c$3')
    .replace(/([،.؛:!?؟])\s*[.،]+/g, '$1')
    .replace(/\s+([،.؛:!?؟])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function estimateChunkDurationSec(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.2, words / 2.35);
}

function splitTextIntoChunks(text: string): string[] {
  const normalized = normalizeTextForSpeech(text);
  if (!normalized) return [];
  if (normalized.length <= MAX_CHUNK_CHARS) return [normalized];

  const rawParts = normalized.split(/(?<=[.!؟?؛\n])\s+/);
  const chunks: string[] = [];
  let buffer = '';

  for (const part of rawParts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const candidate = buffer ? `${buffer} ${trimmed}` : trimmed;
    if (candidate.length <= MAX_CHUNK_CHARS) {
      buffer = candidate;
      continue;
    }
    if (buffer) {
      chunks.push(buffer.trim());
      buffer = '';
    }
    if (trimmed.length <= MAX_CHUNK_CHARS) {
      buffer = trimmed;
      continue;
    }
    const subParts = trimmed.split(/(?<=[،,])\s+/);
    for (const sub of subParts) {
      const subCandidate = buffer ? `${buffer} ${sub}` : sub;
      if (subCandidate.length <= MAX_CHUNK_CHARS) {
        buffer = subCandidate;
      } else {
        if (buffer) chunks.push(buffer.trim());
        if (sub.length <= MAX_CHUNK_CHARS) {
          buffer = sub;
        } else {
          const words = sub.split(' ');
          let wordBuf = '';
          for (const w of words) {
            const wc = wordBuf ? `${wordBuf} ${w}` : w;
            if (wc.length <= MAX_CHUNK_CHARS) {
              wordBuf = wc;
            } else {
              if (wordBuf) chunks.push(wordBuf.trim());
              wordBuf = w;
            }
          }
          buffer = wordBuf;
        }
      }
    }
  }

  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks;
}

// Persistent IndexedDB cache so previously played sticky notes replay instantly and offline
let idbPromise: Promise<IDBDatabase | null> | null = null;

function openAudioCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbPromise) return idbPromise;

  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

async function readFromIdbCache(key: string): Promise<Blob | null> {
  const db = await openAudioCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        resolve(req.result instanceof Blob ? req.result : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeToIdbCache(key: string, blob: Blob): Promise<void> {
  const db = await openAudioCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, key);
  } catch {
    // Non-fatal
  }
}

let state: StickySpeechState = {
  activeNoteId: null,
  status: 'idle',
  currentTime: 0,
  duration: 0,
  currentChunkIndex: 0,
  totalChunks: 0,
  loadingMessage: null,
  errorMessage: null,
  selectedVoiceUri: typeof window !== 'undefined' ? loadSavedVoiceId() : DEFAULT_VOICE_ID,
  availableVoices: PERSIAN_NEURAL_VOICES,
  rate: typeof window !== 'undefined' ? loadSavedRate() : 1,
  autoAdvance: typeof window !== 'undefined' ? loadSavedAutoAdvance() : false,
  hasNextInQueue: false,
};

let currentChunks: string[] = [];
let chunkDurationsSec: number[] = [];
let currentChunkIdx = 0;
let currentRunToken = 0;
let lastPlayedText = '';
let currentNoteId: string | null = null;
let autoAdvanceTimerId: number | null = null;
let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeMediaSource: MediaElementAudioSourceNode | null = null;
let activeAbortController: AbortController | null = null;
let speechQueue: StickySpeechQueueItem[] = [];
let onQueueAdvanceListener: ((noteId: string) => void) | null = null;

// Singleton Web Audio loudness boost chain (raises quiet TTS output without clipping)
const SPEECH_LOUDNESS_GAIN = 2.2; // ~+6.8 dB clean boost
let boostAudioCtx: AudioContext | null = null;
let boostGainNode: GainNode | null = null;
let boostCompressorNode: DynamicsCompressorNode | null = null;

function ensureBoostChain(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    if (!boostAudioCtx || boostAudioCtx.state === 'closed') {
      boostAudioCtx = new AudioCtx();
      boostGainNode = boostAudioCtx.createGain();
      boostGainNode.gain.value = SPEECH_LOUDNESS_GAIN;

      boostCompressorNode = boostAudioCtx.createDynamicsCompressor();
      boostCompressorNode.threshold.value = -2;
      boostCompressorNode.knee.value = 6;
      boostCompressorNode.ratio.value = 10;
      boostCompressorNode.attack.value = 0.004;
      boostCompressorNode.release.value = 0.14;

      boostGainNode.connect(boostCompressorNode);
      boostCompressorNode.connect(boostAudioCtx.destination);
    }
    if (boostAudioCtx.state === 'suspended') {
      void boostAudioCtx.resume().catch(() => {});
    }
    return boostAudioCtx;
  } catch {
    return null;
  }
}

function attachLoudnessBoost(audio: HTMLAudioElement) {
  audio.volume = 1;
  const ctx = ensureBoostChain();
  if (!ctx || !boostGainNode) return;
  try {
    const source = ctx.createMediaElementSource(audio);
    source.connect(boostGainNode);
    activeMediaSource = source;
  } catch {
    // Graceful fallback: plain audio playback at volume = 1
  }
}

const memCache = new Map<string, Blob>();
const inflightFetches = new Map<string, Promise<Blob>>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function findNextQueueItem(noteId: string | null): StickySpeechQueueItem | null {
  if (!noteId || speechQueue.length <= 1) return null;
  const idx = speechQueue.findIndex((item) => item.id === noteId);
  if (idx === -1) return null;
  for (let i = idx + 1; i < speechQueue.length; i += 1) {
    if (speechQueue[i].text.trim()) {
      return speechQueue[i];
    }
  }
  return null;
}

function updateState(patch: Partial<StickySpeechState>) {
  const nextActiveId =
    patch.activeNoteId !== undefined ? patch.activeNoteId : state.activeNoteId;
  const hasNextInQueue = Boolean(findNextQueueItem(nextActiveId));
  state = { ...state, ...patch, hasNextInQueue };
  emit();
}

function computeTotalDurationSec(): number {
  const sum = chunkDurationsSec.reduce((acc, d) => acc + d, 0);
  return Math.max(0.5, sum);
}

function computeElapsedBeforeChunk(index: number): number {
  let sum = 0;
  for (let i = 0; i < index && i < chunkDurationsSec.length; i += 1) {
    sum += chunkDurationsSec[i];
  }
  return sum;
}

function clearTimers() {
  if (autoAdvanceTimerId !== null) {
    window.clearTimeout(autoAdvanceTimerId);
    autoAdvanceTimerId = null;
  }
}

function abortPendingFetch() {
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {}
    activeAbortController = null;
  }
}

function cleanupAudioElement() {
  if (activeMediaSource) {
    try {
      activeMediaSource.disconnect();
    } catch {}
    activeMediaSource = null;
  }
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.ontimeupdate = null;
    activeAudio.onloadedmetadata = null;
    try {
      activeAudio.pause();
      activeAudio.src = '';
    } catch {}
    activeAudio = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {}
    activeObjectUrl = null;
  }
}

function applyAudioPlaybackRate(audio: HTMLAudioElement, rate: number) {
  audio.playbackRate = rate;
  const mediaEl = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  if ('preservesPitch' in mediaEl) mediaEl.preservesPitch = true;
  if ('webkitPreservesPitch' in mediaEl) mediaEl.webkitPreservesPitch = true;
  if ('mozPreservesPitch' in mediaEl) mediaEl.mozPreservesPitch = true;
}

function getCacheKey(voiceId: string, text: string): string {
  return `${voiceId}::${text}`;
}

function saveToMemCache(key: string, blob: Blob) {
  if (memCache.size >= MAX_MEM_CACHE_ITEMS) {
    const oldest = memCache.keys().next().value;
    if (oldest) memCache.delete(oldest);
  }
  memCache.set(key, blob);
}

async function fetchSpeechBlob(
  voiceId: string,
  text: string,
  signal?: AbortSignal
): Promise<Blob> {
  const key = getCacheKey(voiceId, text);
  const inMem = memCache.get(key);
  if (inMem) return inMem;

  const inIdb = await readFromIdbCache(key);
  if (inIdb && inIdb.size > 0) {
    saveToMemCache(key, inIdb);
    return inIdb;
  }

  const existing = inflightFetches.get(key);
  if (existing && !signal) return existing;

  const requestPromise = (async () => {
    const resp = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice: voiceId, text }),
      signal,
    });

    if (!resp.ok) {
      let msg =
        resp.status === 404 || resp.status === 405
          ? 'پخش صوتی ابری در نسخه آفلاین و گیت‌هاب پیجز در دسترس نیست.'
          : 'ساخت صدای فارسی با خطا مواجه شد.';
      try {
        const errData = (await resp.json()) as { error?: string };
        if (errData?.error) msg = errData.error;
      } catch {}
      throw new Error(msg);
    }

    const blob = await resp.blob();
    if (blob.size === 0) {
      throw new Error('فایل صوتی دریافتی خالی بود.');
    }

    saveToMemCache(key, blob);
    void writeToIdbCache(key, blob);
    return blob;
  })();

  if (!signal) {
    inflightFetches.set(key, requestPromise);
    requestPromise.finally(() => inflightFetches.delete(key));
  }

  return requestPromise;
}

function handlePlaybackFinished(runToken: number) {
  if (runToken !== currentRunToken) return;
  clearTimers();
  cleanupAudioElement();

  if (state.autoAdvance) {
    const nextItem = findNextQueueItem(currentNoteId);
    if (nextItem) {
      updateState({
        status: 'loading',
        currentTime: 0,
        loadingMessage: 'در حال رفتن به یادداشت بعدی...',
        errorMessage: null,
      });
      autoAdvanceTimerId = window.setTimeout(() => {
        autoAdvanceTimerId = null;
        if (runToken !== currentRunToken || !state.autoAdvance) return;
        onQueueAdvanceListener?.(nextItem.id);
        void toggleStickySpeech(nextItem.id, nextItem.text);
      }, AUTO_ADVANCE_PAUSE_MS);
      return;
    }
  }

  updateState({
    status: 'idle',
    currentTime: 0,
    currentChunkIndex: 0,
    loadingMessage: null,
  });
}

async function playFromChunk(
  index: number,
  offsetSec: number,
  runToken: number,
  voiceId: string
) {
  if (runToken !== currentRunToken) return;
  if (index >= currentChunks.length) {
    handlePlaybackFinished(runToken);
    return;
  }

  currentChunkIdx = index;
  const chunkText = currentChunks[index];
  const key = getCacheKey(voiceId, chunkText);

  if (!memCache.has(key)) {
    updateState({
      status: 'loading',
      currentChunkIndex: index,
      loadingMessage: index === 0 ? 'در حال آماده‌سازی صدا...' : 'در حال بارگذاری ادامه...',
      errorMessage: null,
    });
  }

  abortPendingFetch();
  const abortController = new AbortController();
  activeAbortController = abortController;

  try {
    const blob = await fetchSpeechBlob(voiceId, chunkText, abortController.signal);
    if (runToken !== currentRunToken) return;
    if (activeAbortController === abortController) {
      activeAbortController = null;
    }

    cleanupAudioElement();
    const objectUrl = URL.createObjectURL(blob);
    activeObjectUrl = objectUrl;

    const audio = new Audio(objectUrl);
    activeAudio = audio;
    applyAudioPlaybackRate(audio, state.rate);
    attachLoudnessBoost(audio);

    const baseOffset = computeElapsedBeforeChunk(index);

    audio.onloadedmetadata = () => {
      if (runToken !== currentRunToken) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        chunkDurationsSec[index] = audio.duration;
        const totalDur = computeTotalDurationSec();
        if (offsetSec > 0 && offsetSec < audio.duration) {
          audio.currentTime = offsetSec;
        }
        updateState({ duration: totalDur });
      }
    };

    audio.ontimeupdate = () => {
      if (runToken !== currentRunToken || state.status !== 'playing') return;
      const totalDur = computeTotalDurationSec();
      const curTime = Math.min(totalDur, baseOffset + (audio.currentTime || 0));
      updateState({ currentTime: curTime, duration: totalDur });
    };

    audio.onended = () => {
      if (runToken !== currentRunToken) return;
      if (index + 1 < currentChunks.length) {
        void playFromChunk(index + 1, 0, runToken, voiceId);
      } else {
        handlePlaybackFinished(runToken);
      }
    };

    audio.onerror = () => {
      if (runToken !== currentRunToken) return;
      cleanupAudioElement();
      updateState({
        status: 'error',
        loadingMessage: null,
        errorMessage: 'پخش صدا با خطا مواجه شد. دوباره تلاش کنید.',
      });
    };

    await audio.play();
    if (runToken !== currentRunToken) {
      cleanupAudioElement();
      return;
    }

    updateState({
      status: 'playing',
      currentChunkIndex: index,
      currentTime: Math.min(computeTotalDurationSec(), baseOffset + offsetSec),
      duration: computeTotalDurationSec(),
      loadingMessage: null,
      errorMessage: null,
    });

    // Prefetch next chunk in the background for seamless reading
    if (index + 1 < currentChunks.length) {
      const nextText = currentChunks[index + 1];
      if (!memCache.has(getCacheKey(voiceId, nextText))) {
        void fetchSpeechBlob(voiceId, nextText).catch(() => {});
      }
    }
  } catch (err) {
    if (runToken !== currentRunToken) return;
    if (err instanceof DOMException && err.name === 'AbortError') return;
    updateState({
      status: 'error',
      loadingMessage: null,
      errorMessage:
        err instanceof Error && err.message
          ? err.message
          : 'ارتباط برای تولید صدای فارسی برقرار نشد.',
    });
  }
}

export function setStickySpeechQueue(items: StickySpeechQueueItem[]): void {
  speechQueue = items.filter((item) => item.id && item.text.trim());
  const hasNextInQueue = Boolean(findNextQueueItem(state.activeNoteId));
  if (hasNextInQueue !== state.hasNextInQueue) {
    state = { ...state, hasNextInQueue };
    emit();
  }
}

export function setStickyAutoAdvanceListener(
  listener: ((noteId: string) => void) | null
): void {
  onQueueAdvanceListener = listener;
}

export function toggleStickyAutoAdvance(): void {
  const next = !state.autoAdvance;
  try {
    localStorage.setItem(AUTO_ADVANCE_STORAGE_KEY, String(next));
  } catch {}
  updateState({ autoAdvance: next });
}

export function skipToNextStickyInQueue(): boolean {
  const nextItem = findNextQueueItem(state.activeNoteId);
  if (!nextItem) return false;
  clearTimers();
  abortPendingFetch();
  cleanupAudioElement();
  onQueueAdvanceListener?.(nextItem.id);
  void toggleStickySpeech(nextItem.id, nextItem.text);
  return true;
}

/**
 * Converts sticky note title and rich HTML content into clean, natural spoken text
 * with brief pauses at headings, list items, and table cells.
 */
export function buildStickySpeechText(title?: string, content?: string): string {
  const cleanTitle = (title || '').replace(/\s+/g, ' ').trim();
  let body = content || '';

  if (body) {
    if (typeof DOMParser !== 'undefined') {
      const parser = new DOMParser();
      const doc = parser.parseFromString(body, 'text/html');
      doc.querySelectorAll('img, svg, script, style').forEach((n) => n.remove());

      // Convert line breaks softly: keep natural comma breath unless line already ends a sentence
      doc.querySelectorAll('br').forEach((br) => {
        const prevText = (br.previousSibling?.textContent || '').trim();
        const endsSentence = /[.!؟?:؛]$/.test(prevText);
        br.replaceWith(endsSentence ? ' ' : '، ');
      });

      doc.querySelectorAll('td, th').forEach((cell) => {
        const txt = (cell.textContent || '').trim();
        if (txt && !/[،.؛:!?؟]$/.test(txt)) {
          cell.append('، ');
        }
      });

      // Only append sentence stop on leaf block elements to avoid duplicate periods on nested wrappers
      const blocks = doc.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6');
      blocks.forEach((block) => {
        const hasChildBlock = block.querySelector('p, div, li, tr, h1, h2, h3, h4, h5, h6');
        if (hasChildBlock) return;
        const txt = (block.textContent || '').trim();
        if (txt && !/[.!؟?:؛،]$/.test(txt)) {
          block.append('. ');
        } else if (txt) {
          block.append(' ');
        }
      });

      body = doc.body.textContent || '';
    } else {
      body = body.replace(/<[^>]+>/g, ' ');
    }
  }

  const cleanBody = body
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/([،.؛:!?؟])\s*[.،]+/g, '$1')
    .replace(/\s+([،.؛:!?؟])/g, '$1')
    .replace(/^\s*[.،؛:]+\s*/, '')
    .trim();

  const isDefaultTitle = !cleanTitle || cleanTitle === 'یادداشت چسبان';
  if (cleanBody && !isDefaultTitle && !cleanBody.startsWith(cleanTitle)) {
    const titleSep = /[.!؟?:؛]$/.test(cleanTitle) ? ' ' : '. ';
    return `${cleanTitle}${titleSep}${cleanBody}`;
  }
  if (cleanBody) return cleanBody;
  if (!isDefaultTitle) return cleanTitle;
  return '';
}

export async function toggleStickySpeech(
  noteId: string,
  text: string,
  forceRestart = false
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) {
    updateState({
      activeNoteId: noteId,
      status: 'error',
      errorMessage: 'متن این یادداشت برای خواندن خالی است.',
    });
    return;
  }

  // Unlock/resume Web Audio boost inside the user gesture for mobile browsers
  ensureBoostChain();

  // Toggle play/pause if same note and same text already active
  if (
    !forceRestart &&
    state.activeNoteId === noteId &&
    lastPlayedText === trimmed
  ) {
    if (state.status === 'playing' && activeAudio) {
      activeAudio.pause();
      updateState({ status: 'paused' });
      return;
    }

    if (state.status === 'paused' && activeAudio) {
      try {
        applyAudioPlaybackRate(activeAudio, state.rate);
        await activeAudio.play();
        updateState({ status: 'playing', errorMessage: null });
        return;
      } catch {
        // Fall through to replay chunk
      }
    }
  }

  currentRunToken += 1;
  const runToken = currentRunToken;
  clearTimers();
  abortPendingFetch();
  cleanupAudioElement();

  currentNoteId = noteId;
  lastPlayedText = trimmed;
  currentChunks = splitTextIntoChunks(trimmed);
  chunkDurationsSec = currentChunks.map(estimateChunkDurationSec);
  currentChunkIdx = 0;

  if (currentChunks.length === 0) {
    updateState({
      activeNoteId: noteId,
      status: 'error',
      errorMessage: 'متن این یادداشت قابل خواندن نیست.',
    });
    return;
  }

  updateState({
    activeNoteId: noteId,
    status: 'loading',
    currentTime: 0,
    duration: computeTotalDurationSec(),
    currentChunkIndex: 0,
    totalChunks: currentChunks.length,
    loadingMessage: 'در حال آماده‌سازی صدا...',
    errorMessage: null,
  });

  void playFromChunk(0, 0, runToken, state.selectedVoiceUri);
}

export function stopStickySpeech(): void {
  currentRunToken += 1;
  clearTimers();
  abortPendingFetch();
  cleanupAudioElement();
  currentChunks = [];
  chunkDurationsSec = [];
  currentChunkIdx = 0;
  currentNoteId = null;
  lastPlayedText = '';
  updateState({
    activeNoteId: null,
    status: 'idle',
    currentTime: 0,
    duration: 0,
    currentChunkIndex: 0,
    totalChunks: 0,
    loadingMessage: null,
    errorMessage: null,
  });
}

export function seekStickySpeech(seconds: number): void {
  if (currentChunks.length === 0) return;
  const totalDur = computeTotalDurationSec();
  const clamped = Math.max(0, Math.min(totalDur, seconds));

  let acc = 0;
  let targetChunk = 0;
  let offsetInChunk = 0;
  for (let i = 0; i < chunkDurationsSec.length; i += 1) {
    const d = chunkDurationsSec[i];
    if (clamped < acc + d || i === chunkDurationsSec.length - 1) {
      targetChunk = i;
      offsetInChunk = Math.max(0, clamped - acc);
      break;
    }
    acc += d;
  }

  if (targetChunk === currentChunkIdx && activeAudio && Number.isFinite(activeAudio.duration)) {
    activeAudio.currentTime = Math.min(activeAudio.duration - 0.05, offsetInChunk);
    updateState({ currentTime: clamped });
    return;
  }

  currentRunToken += 1;
  const runToken = currentRunToken;
  clearTimers();
  abortPendingFetch();
  cleanupAudioElement();
  updateState({
    currentTime: clamped,
    currentChunkIndex: targetChunk,
  });
  void playFromChunk(targetChunk, offsetInChunk, runToken, state.selectedVoiceUri);
}

export function setStickySpeechRate(rate: number): void {
  try {
    localStorage.setItem(RATE_STORAGE_KEY, String(rate));
  } catch {}
  if (activeAudio) {
    applyAudioPlaybackRate(activeAudio, rate);
  }
  updateState({ rate });
}

export function cycleStickySpeechRate(): void {
  const idx = STICKY_TTS_RATES.indexOf(state.rate as (typeof STICKY_TTS_RATES)[number]);
  const next = STICKY_TTS_RATES[(idx + 1) % STICKY_TTS_RATES.length];
  setStickySpeechRate(next);
}

export function setStickySpeechVoice(
  voiceId: string,
  noteId?: string,
  text?: string
): void {
  if (!PERSIAN_NEURAL_VOICES.some((v) => v.id === voiceId)) return;
  try {
    localStorage.setItem(VOICE_STORAGE_KEY, voiceId);
  } catch {}

  const shouldReplay =
    Boolean(noteId && text) &&
    state.activeNoteId === noteId &&
    (state.status === 'playing' || state.status === 'paused' || state.status === 'loading');

  updateState({ selectedVoiceUri: voiceId });

  if (shouldReplay && noteId && text) {
    void toggleStickySpeech(noteId, text, true);
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): StickySpeechState {
  return state;
}

export function useStickySpeech(): StickySpeechState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

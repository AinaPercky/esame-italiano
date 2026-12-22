export interface ListeningAudioTrack {
  id: string;
  title: string;
  url: string;
  filename?: string;
  transcript?: string;
  max_plays?: number | null;
  time_limit_seconds?: number | null;
}

export interface QuestionAudioFields {
  audio_track_id?: string;
  audio_url?: string;
  audio_title?: string;
  audio_filename?: string;
  audio_max_plays?: number | null;
  audio_time_limit_seconds?: number | null;
}

export type AudioUploadScope = 'lessons' | 'quizzes' | 'exercises' | 'exams';

export const LEARNING_AUDIO_BUCKET = 'learning-audio';
export const MAX_AUDIO_FILE_BYTES = 20 * 1024 * 1024; // 20 Mo
export const ALLOWED_MP3_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/x-mpeg',
  'audio/mpeg3',
  'audio/x-mpeg-3'
]);

export function makeAudioTrackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `aud-${crypto.randomUUID()}`;
  }
  return `aud-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isSafeAudioUrl(url?: string | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isLikelyMp3Url(url?: string | null): boolean {
  if (!isSafeAudioUrl(url)) return false;
  try {
    const parsed = new URL(url!.trim());
    const pathname = parsed.pathname.toLowerCase();
    return pathname.endsWith('.mp3') || pathname.includes(`/storage/v1/object/public/${LEARNING_AUDIO_BUCKET}/`);
  } catch {
    return false;
  }
}

export function sanitizeAudioFilename(filename: string): string {
  const base = (filename || 'audio.mp3')
    .replace(/^.*[\\/]/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');

  const withoutExt = base.replace(/\.mp3$/i, '').replace(/^[-.]+|[-.]+$/g, '');
  const safeStem = (withoutExt || 'audio').slice(0, 80).replace(/[-.]+$/g, '') || 'audio';
  return `${safeStem}.mp3`;
}

export function validateMp3File(file: { name: string; type?: string; size: number }): { valid: boolean; error?: string } {
  const name = (file?.name || '').trim().toLowerCase();
  if (!name.endsWith('.mp3')) {
    return { valid: false, error: 'Seuls les fichiers audio au format MP3 (.mp3) sont acceptés.' };
  }
  const mime = (file?.type || '').trim().toLowerCase();
  if (mime && !ALLOWED_MP3_MIME_TYPES.has(mime)) {
    return { valid: false, error: `Type de fichier audio non autorisé (${mime}). Importez un fichier MP3 valide.` };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'Le fichier MP3 est vide.' };
  }
  if (file.size > MAX_AUDIO_FILE_BYTES) {
    const maxMb = Math.round(MAX_AUDIO_FILE_BYTES / (1024 * 1024));
    return { valid: false, error: `Le fichier MP3 dépasse la taille maximale autorisée (${maxMb} Mo).` };
  }
  return { valid: true };
}

export function normalizeMaxPlays(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || value === 0 || value === '0') {
    return null;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  const rounded = Math.floor(numeric);
  if (rounded < 1) return null;
  return Math.min(20, rounded);
}

export function normalizeAudioTimeLimitSeconds(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || value === 0 || value === '0') {
    return null;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  const rounded = Math.floor(numeric);
  if (rounded < 10) return null;
  return Math.min(7200, rounded);
}

export function formatAudioTime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

export function extractAudioTracksFromQuestions(
  questions: QuestionAudioFields[],
  existingTracks: ListeningAudioTrack[] = []
): ListeningAudioTrack[] {
  const byId = new Map<string, ListeningAudioTrack>();
  const urlToId = new Map<string, string>();

  existingTracks.forEach((track) => {
    if (!track?.url || !isSafeAudioUrl(track.url)) return;
    const id = (track.id || '').trim() || makeAudioTrackId();
    const url = track.url.trim();
    byId.set(id, {
      id,
      title: (track.title || '').trim() || 'Extrait audio',
      url,
      filename: track.filename ? sanitizeAudioFilename(track.filename) : undefined,
      transcript: track.transcript || undefined,
      max_plays: normalizeMaxPlays(track.max_plays),
      time_limit_seconds: normalizeAudioTimeLimitSeconds(track.time_limit_seconds)
    });
    urlToId.set(url, id);
  });

  questions.forEach((question, index) => {
    const rawUrl = (question?.audio_url || '').trim();
    if (!rawUrl || !isSafeAudioUrl(rawUrl)) return;
    const explicitId = (question.audio_track_id || '').trim();
    const existingId = (explicitId && byId.has(explicitId) ? explicitId : undefined) || urlToId.get(rawUrl);
    if (existingId) {
      const current = byId.get(existingId)!;
      if (!current.title && question.audio_title) current.title = question.audio_title.trim();
      if (!current.filename && question.audio_filename) current.filename = question.audio_filename;
      if (current.max_plays == null && question.audio_max_plays != null) {
        current.max_plays = normalizeMaxPlays(question.audio_max_plays);
      }
      if (current.time_limit_seconds == null && question.audio_time_limit_seconds != null) {
        current.time_limit_seconds = normalizeAudioTimeLimitSeconds(question.audio_time_limit_seconds);
      }
      return;
    }
    const id = explicitId || makeAudioTrackId();
    byId.set(id, {
      id,
      title: (question.audio_title || '').trim() || `Audio ${byId.size + 1 || index + 1}`,
      url: rawUrl,
      filename: question.audio_filename ? sanitizeAudioFilename(question.audio_filename) : undefined,
      max_plays: normalizeMaxPlays(question.audio_max_plays),
      time_limit_seconds: normalizeAudioTimeLimitSeconds(question.audio_time_limit_seconds)
    });
    urlToId.set(rawUrl, id);
  });

  return Array.from(byId.values());
}

export function resolveQuestionsWithAudioTracks<T extends QuestionAudioFields>(
  questions: T[],
  tracks?: ListeningAudioTrack[]
): T[] {
  const trackMap = new Map<string, ListeningAudioTrack>();
  const urlToTrack = new Map<string, ListeningAudioTrack>();
  (tracks || []).forEach((track) => {
    if (track?.id && isSafeAudioUrl(track.url)) {
      const id = track.id.trim();
      const url = track.url.trim();
      trackMap.set(id, track);
      if (!urlToTrack.has(url)) urlToTrack.set(url, track);
    }
  });

  return questions.map((question) => {
    const trackId = (question.audio_track_id || '').trim();
    const rawQuestionUrl = (question.audio_url || '').trim();
    const linked = (trackId ? trackMap.get(trackId) : undefined) || (rawQuestionUrl ? urlToTrack.get(rawQuestionUrl) : undefined);
    const rawUrl = (rawQuestionUrl || linked?.url || '').trim();

    if (!rawUrl || !isSafeAudioUrl(rawUrl)) {
      if (!question.audio_url && !question.audio_track_id && !question.audio_title && !question.audio_filename && question.audio_max_plays == null) {
        return question;
      }
      const next = { ...question };
      delete next.audio_track_id;
      delete next.audio_url;
      delete next.audio_title;
      delete next.audio_filename;
      delete next.audio_max_plays;
      delete next.audio_time_limit_seconds;
      return next;
    }

    return {
      ...question,
      audio_track_id: trackId || linked?.id,
      audio_url: rawUrl,
      audio_title: (question.audio_title || linked?.title || '').trim() || 'Extrait audio',
      ...(question.audio_filename || linked?.filename
        ? { audio_filename: sanitizeAudioFilename(question.audio_filename || linked?.filename || 'audio.mp3') }
        : {}),
      audio_max_plays: normalizeMaxPlays(
        question.audio_max_plays != null ? question.audio_max_plays : linked?.max_plays
      ),
      audio_time_limit_seconds: normalizeAudioTimeLimitSeconds(
        question.audio_time_limit_seconds != null ? question.audio_time_limit_seconds : linked?.time_limit_seconds
      )
    };
  });
}

export function mergeMissingAudioMetadata<T extends QuestionAudioFields & { id?: string }>(
  targetQuestions: T[],
  sourceQuestions: Array<QuestionAudioFields & { id?: string }>
): T[] {
  if (!sourceQuestions.length || !targetQuestions.length) return targetQuestions;
  const sourceById = new Map<string, QuestionAudioFields>();
  sourceQuestions.forEach((question) => {
    const id = (question?.id || '').trim();
    if (id && isSafeAudioUrl(question.audio_url)) {
      sourceById.set(id, question);
    }
  });
  if (sourceById.size === 0) return targetQuestions;

  return targetQuestions.map((question) => {
    const id = (question?.id || '').trim();
    const fallback = id ? sourceById.get(id) : undefined;
    if (!fallback || !isSafeAudioUrl(fallback.audio_url)) return question;
    const targetHasValid = isSafeAudioUrl(question.audio_url);
    const targetIsPlaceholder = targetHasValid && isPlaceholderAudioUrl(question.audio_url);
    const fallbackIsPlaceholder = isPlaceholderAudioUrl(fallback.audio_url);
    if (targetHasValid && !(targetIsPlaceholder && !fallbackIsPlaceholder)) return question;
    return {
      ...question,
      audio_track_id: fallback.audio_track_id,
      audio_url: fallback.audio_url,
      audio_title: fallback.audio_title,
      ...(fallback.audio_filename ? { audio_filename: fallback.audio_filename } : {}),
      audio_max_plays: normalizeMaxPlays(fallback.audio_max_plays),
      audio_time_limit_seconds: normalizeAudioTimeLimitSeconds(fallback.audio_time_limit_seconds)
    };
  });
}

export function getQuizAudioSummary(questions: QuestionAudioFields[] = []): {
  linkedQuestions: number;
  totalQuestions: number;
  trackCount: number;
  hasPlaceholder: boolean;
} {
  const keys = new Set<string>();
  let linkedQuestions = 0;
  let hasPlaceholder = false;
  questions.forEach((question) => {
    const key = getAudioGroupKey(question);
    if (!key) return;
    linkedQuestions += 1;
    keys.add(key);
    if (isPlaceholderAudioUrl(question.audio_url)) hasPlaceholder = true;
  });
  return {
    linkedQuestions,
    totalQuestions: questions.length,
    trackCount: keys.size,
    hasPlaceholder
  };
}

export function isPlaceholderAudioUrl(url?: string | null): boolean {
  if (!url || !isSafeAudioUrl(url)) return false;
  try {
    const host = new URL(url.trim()).hostname.toLowerCase();
    return host === 'example.com' || host.endsWith('.example.com') || host === 'exemple.com' || host.endsWith('.exemple.com');
  } catch {
    return false;
  }
}

export function applyTrackMetadataToQuestions<T extends QuestionAudioFields>(
  questions: T[],
  track: ListeningAudioTrack
): T[] {
  if (!track?.id) return questions;
  return questions.map((question) => {
    const matchesById = question.audio_track_id === track.id;
    const matchesByUrl = !question.audio_track_id && Boolean(question.audio_url) && question.audio_url === track.url;
    if (!matchesById && !matchesByUrl) return question;
    return {
      ...question,
      audio_track_id: track.id,
      audio_url: track.url.trim(),
      audio_title: track.title.trim() || 'Extrait audio',
      ...(track.filename ? { audio_filename: sanitizeAudioFilename(track.filename) } : {}),
      audio_max_plays: normalizeMaxPlays(track.max_plays),
      audio_time_limit_seconds: normalizeAudioTimeLimitSeconds(track.time_limit_seconds)
    };
  });
}

export function detachTrackFromQuestions<T extends QuestionAudioFields>(
  questions: T[],
  trackId: string,
  trackUrl?: string
): T[] {
  return questions.map((question) => {
    const matchesId = question.audio_track_id === trackId;
    const matchesUrl = Boolean(trackUrl) && question.audio_url === trackUrl && !question.audio_track_id;
    if (!matchesId && !matchesUrl) return question;
    const next = { ...question };
    delete next.audio_track_id;
    delete next.audio_url;
    delete next.audio_title;
    delete next.audio_filename;
    delete next.audio_max_plays;
    delete next.audio_time_limit_seconds;
    return next;
  });
}

export function countQuestionsForTrack(questions: QuestionAudioFields[], track: Pick<ListeningAudioTrack, 'id' | 'url'>): number {
  return questions.filter(
    (q) => q.audio_track_id === track.id || (!q.audio_track_id && Boolean(q.audio_url) && q.audio_url === track.url)
  ).length;
}

export function getAudioTrackFromQuestion(question?: QuestionAudioFields | null): ListeningAudioTrack | null {
  if (!question?.audio_url || !isSafeAudioUrl(question.audio_url)) return null;
  return {
    id: (question.audio_track_id || '').trim() || question.audio_url.trim(),
    title: (question.audio_title || '').trim() || 'Extrait audio',
    url: question.audio_url.trim(),
    filename: question.audio_filename,
    max_plays: normalizeMaxPlays(question.audio_max_plays),
    time_limit_seconds: normalizeAudioTimeLimitSeconds(question.audio_time_limit_seconds)
  };
}

export function getAudioGroupKey(question?: QuestionAudioFields | null): string | null {
  if (!question?.audio_url || !isSafeAudioUrl(question.audio_url)) return null;
  const trackId = (question.audio_track_id || '').trim();
  return trackId ? `id:${trackId}` : `url:${question.audio_url.trim()}`;
}

export interface ContiguousAudioGroup<T extends QuestionAudioFields> {
  key: string;
  startIndex: number;
  endIndex: number;
  items: T[];
  track: ListeningAudioTrack;
}

export function getContiguousAudioGroup<T extends QuestionAudioFields>(
  items: T[],
  index: number
): ContiguousAudioGroup<T> | null {
  const current = items[index];
  const key = getAudioGroupKey(current);
  if (!key) return null;

  let startIndex = index;
  while (startIndex > 0 && getAudioGroupKey(items[startIndex - 1]) === key) {
    startIndex -= 1;
  }

  let endIndex = index;
  while (endIndex < items.length - 1 && getAudioGroupKey(items[endIndex + 1]) === key) {
    endIndex += 1;
  }

  const groupItems = items.slice(startIndex, endIndex + 1);
  if (groupItems.length < 2) return null;

  const track = getAudioTrackFromQuestion(groupItems[0]);
  if (!track) return null;

  // Inherit time limit / max plays if defined on any question in the group
  const explicitTime = groupItems.find((item) => normalizeAudioTimeLimitSeconds(item.audio_time_limit_seconds) !== null)?.audio_time_limit_seconds;
  if (track.time_limit_seconds == null && explicitTime != null) {
    track.time_limit_seconds = normalizeAudioTimeLimitSeconds(explicitTime);
  }
  const explicitMaxPlays = groupItems.find((item) => normalizeMaxPlays(item.audio_max_plays) !== null)?.audio_max_plays;
  if (track.max_plays == null && explicitMaxPlays != null) {
    track.max_plays = normalizeMaxPlays(explicitMaxPlays);
  }

  return { key, startIndex, endIndex, items: groupItems, track };
}

export function getAudioGroupTotalSeconds<T extends QuestionAudioFields & { time_limit_seconds?: number | null }>(
  items: T[],
  trackTimeLimit: number | null | undefined,
  getItemSeconds: (item: T) => number
): number {
  const configured = normalizeAudioTimeLimitSeconds(trackTimeLimit);
  if (configured !== null) return configured;
  const fromItem = items.find((item) => normalizeAudioTimeLimitSeconds(item.audio_time_limit_seconds) !== null)?.audio_time_limit_seconds;
  const normalizedItem = normalizeAudioTimeLimitSeconds(fromItem);
  if (normalizedItem !== null) return normalizedItem;
  return Math.max(10, items.reduce((sum, item) => sum + Math.max(1, getItemSeconds(item)), 0));
}

export function computeRecommendedAudioGroupSeconds(
  audioDurationSeconds: number | null | undefined,
  questionCount: number,
  maxPlays?: number | null
): number | null {
  if (audioDurationSeconds === null || audioDurationSeconds === undefined || !Number.isFinite(audioDurationSeconds) || audioDurationSeconds <= 0) {
    return null;
  }
  const normalizedMaxPlays = normalizeMaxPlays(maxPlays);
  const listens = normalizedMaxPlays !== null ? Math.min(3, Math.max(1, normalizedMaxPlays)) : 2;
  const count = Math.max(1, Math.floor(questionCount || 1));
  const answerMarginSeconds = Math.max(40, count * 20);
  const raw = Math.ceil(audioDurationSeconds) * listens + answerMarginSeconds;
  const rounded = Math.ceil(raw / 10) * 10;
  return Math.min(7200, Math.max(10, rounded));
}

export function computeEffectiveAssessmentTotalSeconds<T extends QuestionAudioFields & { time_limit_seconds?: number | null }>(
  items: T[],
  getItemSeconds: (item: T) => number
): number {
  let sum = 0;
  let i = 0;
  while (i < items.length) {
    const grp = getContiguousAudioGroup(items, i);
    if (grp && grp.startIndex === i) {
      sum += getAudioGroupTotalSeconds(grp.items, grp.track.time_limit_seconds, getItemSeconds);
      i = grp.endIndex + 1;
    } else {
      sum += Math.max(1, getItemSeconds(items[i]));
      i += 1;
    }
  }
  return sum;
}

export function shuffleQuestionsPreservingAudioGroups<T extends QuestionAudioFields>(
  items: T[],
  shuffleFn: <U>(array: U[]) => U[]
): T[] {
  if (items.length <= 1) return [...items];
  const hasAnyAudio = items.some((item) => getAudioGroupKey(item) !== null);
  if (!hasAnyAudio) return shuffleFn(items);

  const audioBuckets = new Map<string, T[]>();
  const blocks: Array<{ kind: 'single'; item: T } | { kind: 'group'; key: string }> = [];

  for (const item of items) {
    const key = getAudioGroupKey(item);
    if (!key) {
      blocks.push({ kind: 'single', item });
      continue;
    }
    if (!audioBuckets.has(key)) {
      audioBuckets.set(key, []);
      blocks.push({ kind: 'group', key });
    }
    audioBuckets.get(key)!.push(item);
  }

  const shuffledBlocks = shuffleFn(blocks);
  return shuffledBlocks.flatMap((block) =>
    block.kind === 'single' ? [block.item] : (audioBuckets.get(block.key) || [])
  );
}

export function readStoredAudioPlayCount(storageKey?: string): number {
  if (!storageKey || typeof window === 'undefined') return 0;
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function writeStoredAudioPlayCount(storageKey: string | undefined, count: number): void {
  if (!storageKey || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(storageKey, String(Math.max(0, Math.floor(count))));
  } catch {
    // ignore storage quota errors
  }
}

import React, { useRef, useState } from 'react';
import { AlertTriangle, Headphones, Link2, Loader2, Trash2, UploadCloud } from 'lucide-react';
import {
  AudioUploadScope,
  computeRecommendedAudioGroupSeconds,
  formatAudioTime,
  formatFileSize,
  isSafeAudioUrl,
  normalizeAudioTimeLimitSeconds,
  normalizeMaxPlays
} from '../../utils/audioMedia';
import { uploadMp3Audio } from '../../services/audioUploadService';
import { AudioPlayer } from './AudioPlayer';

export interface AudioUploaderValue {
  url: string;
  title?: string;
  filename?: string;
  max_plays?: number | null;
  time_limit_seconds?: number | null;
}

export interface AudioUploaderProps {
  scope: AudioUploadScope;
  value: AudioUploaderValue;
  onChange: (next: AudioUploaderValue) => void;
  onRemove?: () => void;
  label?: string;
  helperText?: string;
  showTitleField?: boolean;
  showMaxPlaysField?: boolean;
  showTimeLimitField?: boolean;
  showUrlFallback?: boolean;
  recommendedQuestionCount?: number;
  compact?: boolean;
  className?: string;
}

export const AudioUploader: React.FC<AudioUploaderProps> = ({
  scope,
  value,
  onChange,
  onRemove,
  label = 'Fichier audio MP3',
  helperText = 'Format MP3 uniquement (.mp3), taille maximale 20 Mo.',
  showTitleField = true,
  showMaxPlaysField = false,
  showTimeLimitField = false,
  showUrlFallback = true,
  recommendedQuestionCount = 1,
  compact = false,
  className = ''
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSize, setLastSize] = useState<number | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlDraft, setUrlDraft] = useState(value.url || '');
  const [isDragActive, setIsDragActive] = useState(false);
  const [detectedDuration, setDetectedDuration] = useState<number | null>(null);

  const hasValidAudio = isSafeAudioUrl(value.url);
  const configuredTimeLimit = normalizeAudioTimeLimitSeconds(value.time_limit_seconds);
  const recommendedSeconds = detectedDuration
    ? computeRecommendedAudioGroupSeconds(detectedDuration, recommendedQuestionCount, value.max_plays)
    : null;
  const isTimeShorterThanAudio = Boolean(
    showTimeLimitField &&
    detectedDuration !== null &&
    configuredTimeLimit !== null &&
    configuredTimeLimit < Math.ceil(detectedDuration)
  );

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const uploaded = await uploadMp3Audio(file, scope);
      setLastSize(uploaded.size);
      const inferredTitle = (value.title || '').trim() || uploaded.filename.replace(/\.mp3$/i, '').replace(/[-_]+/g, ' ');
      onChange({
        ...value,
        url: uploaded.url,
        filename: uploaded.filename,
        title: inferredTitle
      });
      setUrlDraft(uploaded.url);
    } catch (uploadErr) {
      setError(uploadErr instanceof Error ? uploadErr.message : 'Erreur lors du téléversement MP3.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const applyUrlDraft = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      setError('Veuillez saisir une URL HTTP ou HTTPS vers un fichier MP3.');
      return;
    }
    if (!isSafeAudioUrl(trimmed)) {
      setError('URL invalide. Utilisez un lien commençant par https:// ou http://.');
      return;
    }
    setError(null);
    onChange({
      ...value,
      url: trimmed,
      title: (value.title || '').trim() || 'Extrait audio'
    });
    setShowUrlInput(false);
  };

  const handleClear = () => {
    setError(null);
    setLastSize(null);
    setUrlDraft('');
    if (onRemove) {
      onRemove();
    } else {
      onChange({ url: '', title: '', filename: undefined, max_plays: null, time_limit_seconds: null });
    }
  };

  return (
    <div className={`space-y-3 rounded-2xl border border-[#d8e6ee] bg-white ${compact ? 'p-3' : 'p-4'} ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Headphones className="h-4 w-4 text-[#0b3c5d]" aria-hidden="true" />
          <span className="text-xs font-extrabold uppercase tracking-wide text-[#072a3f]">{label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showUrlFallback && (
            <button
              type="button"
              onClick={() => {
                setUrlDraft(value.url || '');
                setShowUrlInput((prev) => !prev);
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#d8e6ee] bg-[#f8fbfd] px-2.5 text-[11px] font-bold text-[#0b3c5d] transition hover:bg-[#edf5fa]"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showUrlInput ? 'Fermer lien' : 'Lien MP3'}</span>
            </button>
          )}
          {hasValidAudio && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retirer</span>
            </button>
          )}
        </div>
      </div>

      {showTitleField && (
        <div className={`grid gap-2.5 ${showMaxPlaysField && showTimeLimitField ? 'sm:grid-cols-[1fr_150px_190px]' : showMaxPlaysField || showTimeLimitField ? 'sm:grid-cols-[1fr_190px]' : ''}`}>
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-[#46657a]">Titre de l’audio</span>
            <input
              type="text"
              value={value.title || ''}
              onChange={(event) => onChange({ ...value, title: event.target.value })}
              placeholder="Ex. Dialogue 1 — Au café à Rome"
              className="w-full rounded-xl border border-[#d8e6ee] bg-[#f8fbfd] px-3 py-2 text-sm text-[#072a3f] outline-none focus:border-[#0b3c5d] focus:bg-white"
            />
          </label>
          {showMaxPlaysField && (
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-[#46657a]">Écoutes max (vide = illimité)</span>
              <input
                type="number"
                min={1}
                max={20}
                value={value.max_plays ?? ''}
                onChange={(event) => onChange({ ...value, max_plays: normalizeMaxPlays(event.target.value) })}
                placeholder="Illimité"
                className="w-full rounded-xl border border-[#d8e6ee] bg-[#f8fbfd] px-3 py-2 text-sm text-[#072a3f] outline-none focus:border-[#0b3c5d] focus:bg-white"
              />
            </label>
          )}
          {showTimeLimitField && (
            <label className="block">
              <span className="mb-1 flex items-center justify-between gap-1 text-[11px] font-bold text-[#46657a]">
                <span>Temps groupe (s)</span>
                {normalizeAudioTimeLimitSeconds(value.time_limit_seconds) !== null && (
                  <span className="tabular-nums text-[#0b3c5d]">
                    {formatAudioTime(value.time_limit_seconds)}
                  </span>
                )}
              </span>
              <input
                type="number"
                min={10}
                max={7200}
                step={10}
                value={value.time_limit_seconds ?? ''}
                onChange={(event) => onChange({
                  ...value,
                  time_limit_seconds: event.target.value === '' ? null : normalizeAudioTimeLimitSeconds(event.target.value)
                })}
                placeholder="Auto (somme)"
                title="Temps total en secondes pour écouter/réécouter l’audio et répondre à toutes les questions liées."
                className="w-full rounded-xl border border-[#d8e6ee] bg-[#f8fbfd] px-3 py-2 text-sm tabular-nums text-[#072a3f] outline-none focus:border-[#0b3c5d] focus:bg-white"
              />
            </label>
          )}
        </div>
      )}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragActive(true);
        }}
        onDragLeave={() => setIsDragActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragActive(false);
          const dropped = event.dataTransfer.files?.[0];
          void handleFileSelected(dropped);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-4 text-center transition ${
          isDragActive
            ? 'border-[#2fa36b] bg-[#eefaf3]'
            : 'border-[#c8dce8] bg-[#f8fbfd] hover:border-[#0b3c5d]/50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".mp3,audio/mpeg,audio/mp3"
          className="hidden"
          onChange={(event) => void handleFileSelected(event.target.files?.[0])}
        />

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#072a3f] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#0b3c5d] disabled:opacity-60"
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Téléversement en cours…</span>
            </>
          ) : (
            <>
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              <span>{hasValidAudio ? 'Remplacer le fichier MP3' : 'Importer un fichier MP3'}</span>
            </>
          )}
        </button>

        <p className="mt-2 text-[11px] font-medium text-[#527084]">
          {helperText}
          {lastSize ? ` · Dernier fichier : ${formatFileSize(lastSize)}` : ''}
        </p>
      </div>

      {showUrlInput && (
        <div className="flex flex-col gap-2 rounded-xl border border-[#d8e6ee] bg-[#f8fbfd] p-3 sm:flex-row">
          <input
            type="url"
            value={urlDraft}
            onChange={(event) => setUrlDraft(event.target.value)}
            placeholder="https://exemple.com/audio/ecoute.mp3"
            className="flex-1 rounded-xl border border-[#d8e6ee] bg-white px-3 py-2 text-sm text-[#072a3f] outline-none focus:border-[#0b3c5d]"
          />
          <button
            type="button"
            onClick={applyUrlDraft}
            className="min-h-[40px] rounded-xl bg-[#2fa36b] px-4 text-xs font-extrabold text-white transition hover:bg-[#258a59]"
          >
            Utiliser ce lien
          </button>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700" role="alert">
          {error}
        </p>
      )}

      {showTimeLimitField && detectedDuration !== null && recommendedSeconds !== null && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold ${
            isTimeShorterThanAudio
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-[#d8e6ee] bg-[#f3f8fb] text-[#46657a]'
          }`}
        >
          <span className="flex items-center gap-1.5">
            {isTimeShorterThanAudio && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />}
            <span>
              {isTimeShorterThanAudio ? (
                <>
                  Temps insuffisant : l’audio dure <strong>{formatAudioTime(detectedDuration)}</strong> mais le groupe est limité à <strong>{formatAudioTime(configuredTimeLimit)}</strong>.
                </>
              ) : (
                <>
                  Durée de l’audio : <strong className="tabular-nums text-[#072a3f]">{formatAudioTime(detectedDuration)}</strong> · Temps conseillé pour réécoute + réponses : <strong className="tabular-nums text-[#072a3f]">{formatAudioTime(recommendedSeconds)}</strong>
                </>
              )}
            </span>
          </span>
          {configuredTimeLimit !== recommendedSeconds && (
            <button
              type="button"
              onClick={() => onChange({ ...value, time_limit_seconds: recommendedSeconds })}
              className="shrink-0 rounded-lg border border-[#c8dce8] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#0b3c5d] transition hover:bg-[#eaf2f7]"
            >
              Appliquer {formatAudioTime(recommendedSeconds)}
            </button>
          )}
        </div>
      )}

      {hasValidAudio && (
        <AudioPlayer
          src={value.url}
          title={value.title || 'Aperçu audio'}
          filename={value.filename}
          maxPlays={null}
          compact
          showDownloadLink
          onDurationLoaded={(nextDuration) => setDetectedDuration(nextDuration)}
        />
      )}
    </div>
  );
};

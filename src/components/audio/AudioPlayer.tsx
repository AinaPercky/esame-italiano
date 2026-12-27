import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  FileText,
  Headphones,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  formatAudioTime,
  isSafeAudioUrl,
  normalizeMaxPlays,
  readStoredAudioPlayCount,
  writeStoredAudioPlayCount
} from '../../utils/audioMedia';

export interface AudioPlayerProps {
  src: string;
  title?: string;
  subtitle?: string;
  filename?: string;
  transcript?: string;
  maxPlays?: number | null;
  playCountKey?: string;
  compact?: boolean;
  showSpeedControl?: boolean;
  showDownloadLink?: boolean;
  onDurationLoaded?: (durationSeconds: number) => void;
  className?: string;
}

const SPEED_OPTIONS = [0.75, 0.85, 1, 1.15, 1.25, 1.5] as const;

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  src,
  title,
  subtitle,
  filename,
  transcript,
  maxPlays,
  playCountKey,
  compact = false,
  showSpeedControl = true,
  showDownloadLink = false,
  onDurationLoaded,
  className = ''
}) => {
  const safeSrc = isSafeAudioUrl(src) ? src.trim() : '';
  const limit = normalizeMaxPlays(maxPlays);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const transcriptId = useId();
  const hasCountedCurrentPlayRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [showTranscript, setShowTranscript] = useState(false);
  const [playsUsed, setPlaysUsed] = useState<number>(() => readStoredAudioPlayCount(playCountKey));

  const isLimitReached = limit !== null && playsUsed >= limit && !isPlaying;

  useEffect(() => {
    setPlaysUsed(readStoredAudioPlayCount(playCountKey));
  }, [playCountKey]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setErrorMessage(null);
    setIsLoading(Boolean(safeSrc));
    hasCountedCurrentPlayRef.current = false;
  }, [safeSrc]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.playbackRate = playbackRate;
  }, [playbackRate, safeSrc]);

  if (!safeSrc) {
    return (
      <div className={`rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 ${className}`}>
        Lien audio invalide ou manquant.
      </div>
    );
  }

  const incrementPlaysIfNeeded = () => {
    if (hasCountedCurrentPlayRef.current) return;
    hasCountedCurrentPlayRef.current = true;
    if (limit === null) return;
    setPlaysUsed((prev) => {
      const next = prev + 1;
      writeStoredAudioPlayCount(playCountKey, next);
      return next;
    });
  };

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setErrorMessage(null);

    if (isPlaying) {
      audio.pause();
      return;
    }

    if (limit !== null && playsUsed >= limit && !hasCountedCurrentPlayRef.current) {
      return;
    }

    try {
      setIsLoading(true);
      await audio.play();
      incrementPlaysIfNeeded();
    } catch {
      setIsLoading(false);
      setIsPlaying(false);
      setErrorMessage('Impossible de lire cet audio. Vérifiez votre connexion ou réessayez.');
    }
  };

  const handleRestart = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (limit !== null && playsUsed >= limit && !isPlaying) return;
    audio.currentTime = 0;
    setCurrentTime(0);
    if (!isPlaying && !isLimitReached) {
      hasCountedCurrentPlayRef.current = false;
      try {
        await audio.play();
        incrementPlaysIfNeeded();
      } catch {
        setErrorMessage('Lecture audio impossible.');
      }
    }
  };

  const handleSeek = (event: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    const nextTime = Number(event.target.value);
    if (!audio || !Number.isFinite(nextTime)) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const stepSpeed = (delta: -1 | 1) => {
    const exactIndex = SPEED_OPTIONS.indexOf(playbackRate as (typeof SPEED_OPTIONS)[number]);
    const currentIndex = exactIndex >= 0 ? exactIndex : SPEED_OPTIONS.indexOf(1);
    const nextIndex = Math.min(SPEED_OPTIONS.length - 1, Math.max(0, currentIndex + delta));
    setPlaybackRate(SPEED_OPTIONS[nextIndex]);
  };

  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div
      className={`rounded-2xl border border-[#c8dce8] bg-gradient-to-br from-[#f3f8fb] to-white shadow-sm ${
        compact ? 'p-3' : 'p-4'
      } ${className}`}
      role="region"
      aria-label={title ? `Lecteur audio : ${title}` : 'Lecteur audio'}
    >
      <audio
        ref={audioRef}
        src={safeSrc}
        preload="metadata"
        onLoadStart={() => setIsLoading(true)}
        onCanPlay={() => setIsLoading(false)}
        onLoadedMetadata={(event) => {
          setIsLoading(false);
          const nextDuration = Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0;
          setDuration(nextDuration);
          if (nextDuration > 0 && onDurationLoaded) onDurationLoaded(nextDuration);
        }}
        onDurationChange={(event) => {
          const nextDuration = Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0;
          if (nextDuration > 0) {
            setDuration(nextDuration);
            if (onDurationLoaded) onDurationLoaded(nextDuration);
          }
        }}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime);
        }}
        onPlay={() => {
          setIsPlaying(true);
          setIsLoading(false);
          setErrorMessage(null);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          hasCountedCurrentPlayRef.current = false;
        }}
        onError={() => {
          setIsLoading(false);
          setIsPlaying(false);
          setErrorMessage('Le fichier MP3 est introuvable ou ne peut pas être lu.');
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#072a3f]/10 text-[#072a3f]">
            <Headphones className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-[#072a3f]">
              {title || 'Extrait audio à écouter'}
            </p>
            {(subtitle || filename) && (
              <p className="truncate text-[11px] font-medium text-[#527084]">
                {subtitle || filename}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {limit !== null && (
            <span
              className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                playsUsed >= limit
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-[#c8dce8] bg-white text-[#0b3c5d]'
              }`}
              title="Nombre d’écoutes autorisées"
            >
              Écoutes : {Math.min(playsUsed, limit)}/{limit}
            </span>
          )}
          {showDownloadLink && (
            <a
              href={safeSrc}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-[#d8e6ee] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0b3c5d] transition-colors hover:bg-[#edf5fa]"
            >
              Ouvrir MP3
            </a>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-3 gap-y-3 sm:flex sm:gap-3">
        <button
          type="button"
          onClick={togglePlay}
          disabled={isLimitReached}
          aria-label={isPlaying ? 'Mettre en pause' : 'Lire l’audio'}
          className="row-span-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#072a3f] text-white shadow-sm transition hover:bg-[#0b3c5d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2fa36b] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 sm:row-auto sm:h-12 sm:w-12"
        >
          {isLoading && !isPlaying ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : isPlaying ? (
            <Pause className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Play className="h-5 w-5 translate-x-0.5" aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 space-y-1.5 sm:flex-1">
          <div className="relative flex h-8 items-center">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-[#d8e6ee]">
              <div
                className="h-full rounded-full bg-[#2fa36b] transition-[width] duration-100"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 0}
              step={0.1}
              value={Math.min(currentTime, duration || 0)}
              onChange={handleSeek}
              disabled={duration <= 0}
              aria-label="Position de lecture audio"
              aria-valuetext={`${formatAudioTime(currentTime)} sur ${duration > 0 ? formatAudioTime(duration) : 'durée inconnue'}`}
              className="audio-player-seek relative z-[1] h-8 w-full cursor-pointer bg-transparent accent-[#2fa36b] disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums text-[#527084]">
            <span>{formatAudioTime(currentTime)}</span>
            <span>{duration > 0 ? formatAudioTime(duration) : '--:--'}</span>
          </div>
        </div>

        <div className="col-span-2 grid grid-cols-3 items-center gap-2 sm:col-span-1 sm:ml-auto sm:flex sm:shrink-0 sm:gap-1">
          <button
            type="button"
            onClick={handleRestart}
            disabled={isLimitReached}
            title="Recommencer depuis le début"
            aria-label="Recommencer depuis le début"
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#d8e6ee] bg-white px-2 text-[#072a3f] transition hover:bg-[#edf5fa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2fa36b] disabled:cursor-not-allowed disabled:opacity-50 sm:h-10 sm:w-10 sm:px-0"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-semibold sm:sr-only">Reprendre</span>
          </button>

          {showSpeedControl && (
            <div
              className="inline-flex h-11 min-w-0 items-center justify-center rounded-xl border border-[#d8e6ee] bg-white sm:h-10"
              role="group"
              aria-label="Vitesse de lecture"
            >
              <button
                type="button"
                onClick={() => stepSpeed(-1)}
                disabled={playbackRate <= SPEED_OPTIONS[0]}
                aria-label="Ralentir la lecture"
                className="inline-flex h-full min-w-[30px] items-center justify-center rounded-l-xl px-1 text-sm font-extrabold text-[#072a3f] transition hover:bg-[#edf5fa] disabled:opacity-35"
              >
                −
              </button>
              <span
                className="min-w-[38px] text-center text-[11px] font-extrabold tabular-nums text-[#072a3f]"
                title="Vitesse de lecture actuelle"
              >
                {Math.round(playbackRate * 100)}%
              </span>
              <button
                type="button"
                onClick={() => stepSpeed(1)}
                disabled={playbackRate >= SPEED_OPTIONS[SPEED_OPTIONS.length - 1]}
                aria-label="Accélérer la lecture"
                className="inline-flex h-full min-w-[30px] items-center justify-center rounded-r-xl px-1 text-sm font-extrabold text-[#072a3f] transition hover:bg-[#edf5fa] disabled:opacity-35"
              >
                +
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={toggleMute}
            title={isMuted ? 'Réactiver le son' : 'Couper le son'}
            aria-label={isMuted ? 'Réactiver le son' : 'Couper le son'}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#d8e6ee] bg-white px-2 text-[#072a3f] transition hover:bg-[#edf5fa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2fa36b] sm:h-10 sm:w-10 sm:px-0"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="text-[11px] font-semibold sm:sr-only">{isMuted ? 'Son' : 'Muet'}</span>
          </button>
        </div>
      </div>

      {isLimitReached && (
        <p className="mt-2 text-xs font-semibold text-rose-700">
          Nombre maximal d’écoutes atteint pour cet extrait.
        </p>
      )}

      {errorMessage && (
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {transcript && transcript.trim() && (
        <div className="mt-3 border-t border-[#e0eaf0] pt-2.5">
          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            aria-expanded={showTranscript}
            aria-controls={transcriptId}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b3c5d] transition hover:text-[#072a3f]"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showTranscript ? 'Masquer la transcription' : 'Afficher la transcription'}</span>
          </button>
          {showTranscript && (
            <p
              id={transcriptId}
              className="mt-2 whitespace-pre-wrap rounded-xl border border-[#e0eaf0] bg-white p-3 text-sm leading-relaxed text-[#2c4a5e]"
            >
              {transcript}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

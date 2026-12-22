import React, { useState } from 'react';
import { Headphones, Plus, Trash2, AlertTriangle, Link2 } from 'lucide-react';
import {
  AudioUploadScope,
  ListeningAudioTrack,
  QuestionAudioFields,
  countQuestionsForTrack,
  formatAudioTime,
  isPlaceholderAudioUrl,
  isSafeAudioUrl,
  makeAudioTrackId,
  normalizeAudioTimeLimitSeconds
} from '../../utils/audioMedia';
import { AudioUploader } from './AudioUploader';

export interface QuizAudioTracksManagerProps {
  scope: AudioUploadScope;
  tracks: ListeningAudioTrack[];
  questions: QuestionAudioFields[];
  onAddOrUpdateTrack: (track: ListeningAudioTrack) => void;
  onRemoveTrack: (track: ListeningAudioTrack) => void;
  onAddQuestionForTrack?: (track: ListeningAudioTrack) => void;
  onAssignUnlinkedQuestions?: (track: ListeningAudioTrack) => void;
  title?: string;
  description?: string;
}

export const QuizAudioTracksManager: React.FC<QuizAudioTracksManagerProps> = ({
  scope,
  tracks,
  questions,
  onAddOrUpdateTrack,
  onRemoveTrack,
  onAddQuestionForTrack,
  onAssignUnlinkedQuestions,
  title = 'Pistes audio MP3 (écoute)',
  description = 'Importez un ou plusieurs fichiers MP3, puis associez une ou plusieurs questions à chaque piste.'
}) => {
  const unlinkedCount = questions.filter((q) => !q.audio_url || !isSafeAudioUrl(q.audio_url)).length;
  const [expanded, setExpanded] = useState(tracks.length > 0);
  const [draftUrl, setDraftUrl] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftFilename, setDraftFilename] = useState<string | undefined>(undefined);
  const [draftMaxPlays, setDraftMaxPlays] = useState<number | null>(null);
  const [draftTimeLimit, setDraftTimeLimit] = useState<number | null>(null);
  const [pendingRemoveTrackId, setPendingRemoveTrackId] = useState<string | null>(null);

  const handleNewTrackUploaded = (next: {
    url: string;
    title?: string;
    filename?: string;
    max_plays?: number | null;
    time_limit_seconds?: number | null;
  }) => {
    setDraftUrl(next.url);
    setDraftTitle(next.title || '');
    setDraftFilename(next.filename);
    setDraftMaxPlays(next.max_plays ?? null);
    setDraftTimeLimit(next.time_limit_seconds ?? null);

    if (next.url) {
      const track: ListeningAudioTrack = {
        id: makeAudioTrackId(),
        title: (next.title || '').trim() || `Audio ${tracks.length + 1}`,
        url: next.url.trim(),
        filename: next.filename,
        max_plays: next.max_plays ?? null,
        time_limit_seconds: next.time_limit_seconds ?? null
      };
      onAddOrUpdateTrack(track);
      setDraftUrl('');
      setDraftTitle('');
      setDraftFilename(undefined);
      setDraftMaxPlays(null);
      setDraftTimeLimit(null);
      setExpanded(true);
    }
  };

  return (
    <section className="rounded-2xl border border-[#c8dce8] bg-[#f6fafd] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Headphones className="h-4 w-4 shrink-0 text-[#0b3c5d]" aria-hidden="true" />
            <h4 className="text-sm font-extrabold text-[#072a3f]">{title}</h4>
            <span className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-[#0b3c5d] border border-[#d8e6ee] tabular-nums">
              {tracks.length} piste{tracks.length > 1 ? 's' : ''}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#527084]">{description}</p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#d8e6ee] bg-white px-3 text-xs font-bold text-[#0b3c5d] transition hover:bg-[#edf5fa]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{expanded ? 'Réduire' : 'Ajouter un MP3'}</span>
        </button>
      </div>

      {tracks.length > 0 && (
        <div className="space-y-3">
          {tracks.map((track, index) => {
            const linkedCount = countQuestionsForTrack(questions, track);
            const groupSecs = normalizeAudioTimeLimitSeconds(track.time_limit_seconds);
            const isPlaceholder = isPlaceholderAudioUrl(track.url);
            const isConfirmingRemove = pendingRemoveTrackId === track.id;
            return (
              <div key={track.id} className="rounded-2xl border border-[#d8e6ee] bg-white p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#072a3f] px-2 py-0.5 text-[11px] font-extrabold text-white">
                      Audio {index + 1}
                    </span>
                    <span className={`text-xs font-bold ${linkedCount === 0 ? 'text-amber-700' : 'text-[#46657a]'}`}>
                      {linkedCount} question{linkedCount > 1 ? 's' : ''} associée{linkedCount > 1 ? 's' : ''}
                    </span>
                    {linkedCount >= 2 && (
                      <span className="rounded-md bg-[#e9f8f0] px-2 py-0.5 text-[10px] font-extrabold text-[#176b45] border border-[#b9e0cc]">
                        Vue groupée · {groupSecs ? `chrono ${formatAudioTime(groupSecs)}` : 'chrono auto'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onAssignUnlinkedQuestions && unlinkedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onAssignUnlinkedQuestions(track)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#c8dce8] bg-[#eef5fa] px-2.5 text-[11px] font-bold text-[#0b3c5d] transition hover:bg-[#dcebf5]"
                      >
                        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Lier les {unlinkedCount} sans audio</span>
                      </button>
                    )}
                    {onAddQuestionForTrack && (
                      <button
                        type="button"
                        onClick={() => onAddQuestionForTrack(track)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#2fa36b] px-2.5 text-[11px] font-extrabold text-white transition hover:bg-[#258a59]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ajouter une question liée</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (linkedCount > 0) {
                          setPendingRemoveTrackId(isConfirmingRemove ? null : track.id);
                        } else {
                          onRemoveTrack(track);
                        }
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Supprimer</span>
                    </button>
                  </div>
                </div>

                {isConfirmingRemove && (
                  <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
                    <span className="font-semibold">
                      Supprimer cette piste détachera <strong>{linkedCount} question{linkedCount > 1 ? 's' : ''}</strong>. Pour changer le fichier MP3 sans perdre le lien, utilisez plutôt <strong>« Remplacer le fichier MP3 »</strong> ci-dessous.
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPendingRemoveTrackId(null)}
                        className="min-h-[30px] rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingRemoveTrackId(null);
                          onRemoveTrack(track);
                        }}
                        className="min-h-[30px] rounded-lg bg-rose-600 px-2.5 text-[11px] font-extrabold text-white hover:bg-rose-700"
                      >
                        Détacher et supprimer
                      </button>
                    </div>
                  </div>
                )}

                {isPlaceholder && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      URL de démonstration détectée (<code className="font-mono">example.com</code>). Cliquez sur <strong>« Remplacer le fichier MP3 »</strong> ci-dessous pour téléverser votre vrai fichier audio tout en conservant les {linkedCount} question{linkedCount > 1 ? 's' : ''} liée{linkedCount > 1 ? 's' : ''}.
                    </span>
                  </div>
                )}

                {linkedCount === 0 && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Aucune question n’est liée à cet audio : il n’apparaîtra pas aux élèves tant qu’il n’est pas sélectionné dans « Audio associé » sur vos questions.
                    </span>
                  </div>
                )}

                <AudioUploader
                  scope={scope}
                  label="Modifier cette piste"
                  value={{
                    url: track.url,
                    title: track.title,
                    filename: track.filename,
                    max_plays: track.max_plays ?? null,
                    time_limit_seconds: track.time_limit_seconds ?? null
                  }}
                  onChange={(next) => {
                    if (!next.url) {
                      if (linkedCount > 0) {
                        setPendingRemoveTrackId(track.id);
                      } else {
                        onRemoveTrack(track);
                      }
                      return;
                    }
                    onAddOrUpdateTrack({
                      ...track,
                      url: next.url,
                      title: next.title ?? track.title,
                      filename: next.filename,
                      max_plays: next.max_plays ?? null,
                      time_limit_seconds: next.time_limit_seconds ?? null
                    });
                  }}
                  onRemove={() => {
                    if (linkedCount > 0) {
                      setPendingRemoveTrackId(track.id);
                    } else {
                      onRemoveTrack(track);
                    }
                  }}
                  showMaxPlaysField
                  showTimeLimitField
                  recommendedQuestionCount={Math.max(1, linkedCount)}
                  compact
                />
              </div>
            );
          })}
        </div>
      )}

      {expanded && (
        <AudioUploader
          scope={scope}
          label="Nouvelle piste audio MP3"
          helperText="Une fois importée, associez plusieurs questions pour les afficher ensemble sous le lecteur avec un chronomètre commun."
          value={{
            url: draftUrl,
            title: draftTitle,
            filename: draftFilename,
            max_plays: draftMaxPlays,
            time_limit_seconds: draftTimeLimit
          }}
          onChange={handleNewTrackUploaded}
          showMaxPlaysField
          showTimeLimitField
          compact
        />
      )}
    </section>
  );
};

export interface QuestionAudioSelectorProps {
  tracks: ListeningAudioTrack[];
  selectedTrackId?: string;
  selectedAudioUrl?: string;
  onSelectTrack: (track: ListeningAudioTrack | null) => void;
}

export const QuestionAudioSelector: React.FC<QuestionAudioSelectorProps> = ({
  tracks,
  selectedTrackId,
  selectedAudioUrl,
  onSelectTrack
}) => {
  if (tracks.length === 0) return null;

  const currentId =
    tracks.find((track) => track.id === selectedTrackId)?.id ||
    tracks.find((track) => selectedAudioUrl && track.url === selectedAudioUrl)?.id ||
    '';

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#d8e6ee] bg-[#f3f8fb] px-3 py-2">
      <Headphones className="h-4 w-4 shrink-0 text-[#0b3c5d]" aria-hidden="true" />
      <label className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-xs font-bold text-[#072a3f]">
        <span className="shrink-0">Audio associé :</span>
        <select
          value={currentId}
          onChange={(event) => {
            const track = tracks.find((item) => item.id === event.target.value) || null;
            onSelectTrack(track);
          }}
          className="min-w-[180px] flex-1 rounded-lg border border-[#c8dce8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#072a3f] outline-none focus:border-[#0b3c5d]"
        >
          <option value="">Aucun audio (question écrite)</option>
          {tracks.map((track, idx) => (
            <option key={track.id} value={track.id}>
              Audio {idx + 1} — {track.title}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
};

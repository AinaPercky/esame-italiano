import React from 'react';
import { Clock, CheckCircle2, RotateCcw } from 'lucide-react';
import { AudioPlayer } from './AudioPlayer';
import { formatAudioTime, ListeningAudioTrack } from '../../utils/audioMedia';

export interface GroupedListeningPanelProps {
  track?: ListeningAudioTrack;
  playCountKey?: string;
  heading?: string;
  subtitle?: string;
  totalQuestions: number;
  answeredCount: number;
  /** Optional boolean array indicating answered state per question for segmented progress bar */
  answeredMap?: boolean[];
  /** Optional correctness array for lesson/review feedback coloring */
  correctnessMap?: Array<'correct' | 'incorrect' | 'pending'>;
  /** Optional shared countdown seconds for the entire audio group */
  groupSecondsRemaining?: number | null;
  groupTotalSeconds?: number | null;
  /** Optional callback to restart timer in formative contexts (lessons) */
  onRestartTimer?: () => void;
  /** Optional transcript displayed in the player */
  transcript?: string;
  /** Optional extra header content (e.g., instructions, support text) */
  instructions?: React.ReactNode;
  onDurationLoaded?: (durationSeconds: number) => void;
  children: React.ReactNode;
  className?: string;
  kind?: 'audio' | 'reading' | 'exercise';
}

export const GroupedListeningPanel: React.FC<GroupedListeningPanelProps> = ({
  track,
  playCountKey,
  heading = 'Avez-vous bien compris l’audio ?',
  subtitle,
  totalQuestions,
  answeredCount,
  answeredMap,
  correctnessMap,
  groupSecondsRemaining = null,
  groupTotalSeconds = null,
  onRestartTimer,
  transcript,
  instructions,
  onDurationLoaded,
  children,
  className = '',
  kind = track ? 'audio' : 'exercise'
}) => {
  const hasTimer = groupSecondsRemaining !== null && groupTotalSeconds !== null && groupTotalSeconds > 0;
  const ratio = hasTimer ? Math.max(0, Math.min(1, groupSecondsRemaining! / groupTotalSeconds!)) : 1;
  const isDanger = hasTimer && (groupSecondsRemaining! <= 15 || ratio <= 0.15);
  const isWarning = hasTimer && !isDanger && ratio <= 0.3;
  const isExpired = hasTimer && groupSecondsRemaining! <= 0;

  const segments = totalQuestions > 0
    ? Array.from({ length: totalQuestions }, (_, idx) => {
        const status = correctnessMap?.[idx];
        if (status === 'correct') return 'bg-[#2fa36b]';
        if (status === 'incorrect') return 'bg-rose-500';
        if (answeredMap ? answeredMap[idx] : idx < answeredCount) return 'bg-[#0b3c5d]';
        return 'bg-[#dce7ee]';
      })
    : [];

  return (
    <div className={`space-y-5 ${className}`}>
      {/* Prominent top listening block with player + shared timer */}
      {track ? <div className="rounded-3xl border border-[#d6e4ed] bg-[#f4f8fb] p-3.5 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#072a3f] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
              Écoute groupée · {totalQuestions} question{totalQuestions > 1 ? 's' : ''}
            </span>
            {subtitle && (
              <p className="mt-1.5 text-xs font-medium text-[#46657a]">{subtitle}</p>
            )}
          </div>

          {hasTimer && (
            <div className="flex shrink-0 items-center gap-2">
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold tabular-nums transition-colors ${
                  isExpired || isDanger
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : isWarning
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : 'border-[#c8dce8] bg-white text-[#072a3f]'
                }`}
                role="timer"
                aria-live="off"
                aria-label="Temps restant pour écouter et répondre à toutes les questions"
              >
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{formatAudioTime(groupSecondsRemaining)}</span>
                <span className="font-semibold opacity-75">
                  / {formatAudioTime(groupTotalSeconds)}
                </span>
              </div>
              {onRestartTimer && (
                <button
                  type="button"
                  onClick={onRestartTimer}
                  title="Relancer le chronomètre"
                  aria-label="Relancer le chronomètre"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#c8dce8] bg-white text-[#0b3c5d] transition hover:bg-[#eaf2f7]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        <AudioPlayer
          key={track.url}
          src={track.url}
          title={track.title}
          filename={track.filename}
          transcript={transcript ?? track.transcript}
          maxPlays={track.max_plays}
          playCountKey={playCountKey}
          showSpeedControl
          onDurationLoaded={onDurationLoaded}
        />

        {instructions}

        {isExpired && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
            Temps écoulé pour ce groupe d’écoute. Vos réponses enregistrées vont être prises en compte.
          </div>
        )}
      </div> : <div className="space-y-3 rounded-3xl border border-[#d6e4ed] bg-[#f4f8fb] p-3.5 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#072a3f] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
              {kind === 'reading' ? 'Compréhension écrite' : 'Exercices groupés'} · {totalQuestions} questions
            </span>
            {subtitle && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#46657a]">{subtitle}</p>}
          </div>
          {hasTimer && <div className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold tabular-nums ${isExpired || isDanger ? 'border-rose-300 bg-rose-50 text-rose-700' : isWarning ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-[#c8dce8] bg-white text-[#072a3f]'}`} role="timer" aria-live="off" aria-label="Temps restant pour lire le texte et répondre aux questions"><Clock className="h-3.5 w-3.5" aria-hidden="true"/><span>{formatAudioTime(groupSecondsRemaining)}</span><span className="font-semibold opacity-75">/ {formatAudioTime(groupTotalSeconds)}</span></div>}
        </div>
        {instructions}
        {isExpired && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">Temps écoulé. Vos réponses enregistrées seront prises en compte.</div>}
      </div>}

      {/* Segmented progress header matching reference screenshot */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-[#072a3f] sm:text-lg">{heading}</h3>
          <span className="inline-flex items-center gap-1.5 text-sm font-extrabold tabular-nums text-[#0b3c5d]">
            {answeredCount >= totalQuestions && totalQuestions > 0 && (
              <CheckCircle2 className="h-4 w-4 text-[#2fa36b]" aria-hidden="true" />
            )}
            {answeredCount} / {totalQuestions}
          </span>
        </div>
        {segments.length > 0 && (
          <div className="flex items-center gap-1.5" aria-label={`Progression : ${answeredCount} sur ${totalQuestions}`}>
            {segments.map((cls, idx) => (
              <span
                key={idx}
                className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${cls}`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Responsive 2-column grid of question cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {children}
      </div>
    </div>
  );
};

export interface GroupedQuestionCardProps {
  number: number;
  prompt: string;
  points?: number;
  answered?: boolean;
  status?: 'correct' | 'incorrect' | 'pending';
  fullWidth?: boolean;
  feedbackText?: string;
  children: React.ReactNode;
}

export const GroupedQuestionCard: React.FC<GroupedQuestionCardProps> = ({
  number,
  prompt,
  points,
  answered = false,
  status = 'pending',
  fullWidth = false,
  feedbackText,
  children
}) => {
  const borderCls =
    status === 'correct'
      ? 'border-[#2fa36b] bg-[#f4fbf7]'
      : status === 'incorrect'
        ? 'border-rose-300 bg-rose-50/40'
        : answered
          ? 'border-[#8cb5cf] bg-white'
          : 'border-[#dce7ee] bg-white';

  const badgeCls =
    status === 'correct'
      ? 'bg-[#2fa36b] text-white'
      : status === 'incorrect'
        ? 'bg-rose-500 text-white'
        : answered
          ? 'bg-[#072a3f] text-white'
          : 'bg-[#e7eff4] text-[#46657a]';

  return (
    <article className={`rounded-2xl border p-4 shadow-[0_2px_10px_rgba(7,42,63,0.03)] transition-colors space-y-3.5 ${borderCls} ${fullWidth ? 'lg:col-span-2' : ''}`}>
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-extrabold tabular-nums ${badgeCls}`}>
            {number}
          </span>
          <p className="text-sm font-bold leading-snug text-[#072a3f] sm:text-[15px]">{prompt}</p>
        </div>
        {points !== undefined && points > 0 && (
          <span className="shrink-0 rounded-lg border border-[#dce7ee] bg-[#f7fafc] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#527084]">
            {points} pt{points > 1 ? 's' : ''}
          </span>
        )}
      </div>

      <div>{children}</div>

      {feedbackText && (
        <p className={`rounded-xl px-3 py-2 text-xs font-semibold ${
          status === 'correct' ? 'bg-[#e6f6ee] text-[#176b45]' : 'bg-rose-50 text-rose-700'
        }`}>
          {feedbackText}
        </p>
      )}
    </article>
  );
};

export interface GroupedQcmOptionsProps {
  options: Array<{ value: string; label: string }>;
  selectedValue: string;
  onSelect: (value: string) => void;
  disabled?: boolean;
  /** Optional correctness reveal in formative mode */
  revealStatus?: 'correct' | 'incorrect' | 'pending';
  correctValues?: string[];
}

const OPTION_LETTERS = 'abcdefghijklmnopqrstuvwxyz';

export const GroupedQcmOptions: React.FC<GroupedQcmOptionsProps> = ({
  options,
  selectedValue,
  onSelect,
  disabled = false,
  revealStatus = 'pending',
  correctValues
}) => {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {options.map((opt, idx) => {
        const isSelected = Boolean(selectedValue) && selectedValue === opt.value;
        const letter = OPTION_LETTERS[idx] || String(idx + 1);
        const isMarkedCorrect = revealStatus !== 'pending' && Boolean(correctValues?.includes(opt.value));
        const isMarkedWrong = revealStatus === 'incorrect' && isSelected && !isMarkedCorrect;

        const cardCls = isMarkedCorrect
          ? 'border-[#2fa36b] bg-[#e9f8f0] text-[#105435]'
          : isMarkedWrong
            ? 'border-rose-400 bg-rose-50 text-rose-800'
            : isSelected
              ? 'border-[#072a3f] bg-[#edf4f9] text-[#072a3f] ring-1 ring-[#072a3f]'
              : 'border-[#d8e6ee] bg-white text-[#1e3b4e] hover:border-[#8cb5cf] hover:bg-[#f6fafd]';

        const letterCls = isMarkedCorrect
          ? 'bg-[#2fa36b] text-white border-[#2fa36b]'
          : isMarkedWrong
            ? 'bg-rose-500 text-white border-rose-500'
            : isSelected
              ? 'bg-[#072a3f] text-white border-[#072a3f]'
              : 'bg-[#f1f6f9] text-[#527084] border-[#dce7ee]';

        return (
          <button
            key={`${opt.value}-${idx}`}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(opt.value)}
            aria-pressed={isSelected}
            className={`flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[13px] font-semibold leading-snug transition disabled:cursor-not-allowed disabled:opacity-75 ${cardCls}`}
          >
            <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-extrabold uppercase ${letterCls}`}>
              {letter}
            </span>
            <span className="min-w-0 flex-1 break-words">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};
